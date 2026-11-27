import {
  AudioInputSource,
  CreateStartUpPageContainer,
  RebuildPageContainer,
  OsEventTypeList,
  TextContainerProperty,
  TextContainerUpgrade,
  waitForEvenAppBridge,
} from '@evenrealities/even_hub_sdk'
import { ApiError, RecallApi } from './api'
import { Capture } from './core/capture'
import { reduce, type Effect, type Event, type Gesture, type State } from './core/machine'
import { CONTAINERS, type ContainerKey } from './core/page'
import { render, type View } from './core/render'

const API_BASE = (import.meta.env.VITE_API_BASE as string | undefined)?.replace(/\/+$/, '') || 'http://localhost:3000'
const TOKEN_KEY = 'recall.deviceToken'
const demoTranscripts = String(import.meta.env.VITE_DEMO_TRANSCRIPTS || '').split('|').map((s) => s.trim()).filter(Boolean)

const bridge = await waitForEvenAppBridge()
let token: string | undefined = (await bridge.getLocalStorage(TOKEN_KEY)) || undefined
const api = new RecallApi(API_BASE, () => token, demoTranscripts)

// ------------------------------------------------------------------ display
const initial = render({ name: 'booting' })
const containers = (Object.keys(CONTAINERS) as ContainerKey[]).map((k) => new TextContainerProperty({ ...CONTAINERS[k], content: initial[k] || ' ' }))
const created = await bridge.createStartUpPageContainer(new CreateStartUpPageContainer({ containerTotalNum: containers.length, textObject: containers }))
if (created !== 0) {
  // A page already exists after a hot reload or relaunch (createStartUpPageContainer
  // returns 1): rebuild it with the same layout instead of leaving a dead display.
  const rebuilt = await bridge.rebuildPageContainer(new RebuildPageContainer({ containerTotalNum: containers.length, textObject: containers }))
  if (!rebuilt) console.error('[recall] page setup failed', created)
}

let shown: View = initial
let writing: Promise<unknown> = Promise.resolve()
function paint(view: View) {
  // Serialize writes; only send containers whose text changed.
  writing = writing.then(async () => {
    for (const k of Object.keys(CONTAINERS) as ContainerKey[]) {
      if (view[k] === shown[k]) continue
      const c = CONTAINERS[k]
      const ok = await bridge.textContainerUpgrade(new TextContainerUpgrade({ containerID: c.containerID, containerName: c.containerName, content: view[k] || ' ' }))
      if (ok) shown = { ...shown, [k]: view[k] }
    }
  }).catch((err) => console.error('[recall] paint failed', err))
}

// ------------------------------------------------------------------ machine
let state: State = { name: 'booting' }
const capture = new Capture()

function dispatch(e: Event) {
  const out = reduce(state, e)
  state = out.state
  paint(render(state))
  for (const fx of out.effects) void run(fx)
}

const fail = (err: unknown) => {
  if (err instanceof ApiError && err.status === 401) return startPairing()
  dispatch({ type: 'error', message: err instanceof Error ? err.message : 'Something went wrong' })
}

async function startPairing() {
  try {
    const r = await api.pairStart()
    token = r.deviceToken
    await bridge.setLocalStorage(TOKEN_KEY, r.deviceToken)
    state = { name: 'booting' }
    dispatch({ type: 'pairingStarted', code: r.code })
  } catch (err) {
    dispatch({ type: 'error', message: err instanceof Error ? err.message : 'Pairing failed' })
  }
}

async function run(fx: Effect): Promise<void> {
  try {
    switch (fx.type) {
      case 'startPairing':
        return startPairing()
      case 'pollPairing': {
        const s = await api.pairStatus()
        if (s.paired) dispatch({ type: 'paired' })
        return
      }
      case 'loadNext': {
        const r = await api.next()
        return dispatch({ type: 'nextLoaded', meeting: r.meeting, declines: r.declines })
      }
      case 'loadOptions': {
        const r = await api.lateOptions(fx.eventId)
        return dispatch({ type: 'optionsLoaded', options: r.options })
      }
      case 'stage': {
        const r = await api.stage(fx.eventId, fx.optionId)
        return dispatch({ type: 'staged', actionId: r.actionId, text: r.confirmText })
      }
      case 'confirm': {
        const r = await api.confirm(fx.actionId)
        return dispatch({ type: 'confirmed', actionId: r.actionId, text: r.resultText, undoSeconds: r.undoSeconds })
      }
      case 'undo': {
        const r = await api.undo(fx.actionId)
        return dispatch({ type: 'undone', text: r.resultText })
      }
      case 'capture': {
        const r = await api.capture(fx.state, fx.captureId)
        const by = r.pending[r.pending.length - 1]?.byName
        if (by) dispatch({ type: 'declined', byName: by })
        return
      }
      case 'micStart':
        capture.discard()
        await bridge.audioControl(true, AudioInputSource.Glasses)
        return
      case 'micStop': {
        await bridge.audioControl(false)
        if (!fx.send) return capture.discard()
        const { pcm, stats } = capture.finish()
        console.info('[recall] capture', stats)
        const result = await api.voice(pcm, { mode: fx.mode, captureId: fx.captureId, eventId: fx.eventId, personId: fx.personId })
        return dispatch({ type: 'voiceResult', result })
      }
      case 'saveNote': {
        const r = await api.saveNote(fx.noteId)
        return dispatch({ type: 'noteSaved', text: r.resultText })
      }
      case 'discardNote':
        await api.discardNote(fx.noteId)
        return
      case 'openSameCard': {
        const r = await api.openSameCard(fx.personId, fx.eventId)
        return dispatch({ type: 'sameCardLoaded', card: r.lens })
      }
      case 'lockSameCard': {
        const r = await api.lockSameCard(fx.cardId)
        return dispatch({ type: 'sameCardLoaded', card: r.lens })
      }
      case 'exit':
        await bridge.shutDownPageContainer(1)
        return
    }
  } catch (err) {
    fail(err)
  }
}

// ------------------------------------------------------------------ input
// CLICK_EVENT is 0 and protobuf omits zero values, so a tap arrives with
// eventType undefined. Resolve the default inside the envelope check only.
function typeOf(envelope?: { eventType?: OsEventTypeList }): OsEventTypeList | null {
  if (!envelope) return null
  return envelope.eventType ?? OsEventTypeList.CLICK_EVENT
}

const GESTURES: Partial<Record<OsEventTypeList, Gesture>> = {
  [OsEventTypeList.CLICK_EVENT]: 'click',
  [OsEventTypeList.DOUBLE_CLICK_EVENT]: 'doubleClick',
  [OsEventTypeList.SCROLL_TOP_EVENT]: 'swipeUp',
  [OsEventTypeList.SCROLL_BOTTOM_EVENT]: 'swipeDown',
  [OsEventTypeList.LONG_PRESS_EVENT]: 'longPress',
  [OsEventTypeList.LONG_PRESS_RELEASE_EVENT]: 'longPressRelease',
}

bridge.onEvenHubEvent((event) => {
  const audio = event.audioEvent
  if (audio?.audioPcm) {
    if (state.name === 'listening') capture.push(audio.audioPcm, audio.speakerRole)
    return
  }
  const t = typeOf(event.sysEvent) ?? typeOf(event.textEvent) ?? typeOf(event.listEvent)
  if (t === null) return
  if (t === OsEventTypeList.FOREGROUND_ENTER_EVENT) return dispatch({ type: 'foreground' })
  if (t === OsEventTypeList.FOREGROUND_EXIT_EVENT) {
    if (state.name === 'listening') dispatch({ type: 'gesture', gesture: 'doubleClick' }) // cancel: nothing kept
    return
  }
  if (t === OsEventTypeList.SYSTEM_EXIT_EVENT || t === OsEventTypeList.ABNORMAL_EXIT_EVENT) {
    // The user confirmed exit (or the host closed us): stop the mic and every timer.
    void bridge.audioControl(false)
    timers.forEach(clearInterval)
    return
  }
  const g = GESTURES[t]
  if (g) dispatch({ type: 'gesture', gesture: g })
})

// ------------------------------------------------------------------ timers
const timers: ReturnType<typeof setInterval>[] = []
timers.push(setInterval(() => dispatch({ type: 'tick' }), 1000))
timers.push(setInterval(() => {
  if (state.name === 'pairing' || state.name === 'next' || state.name === 'idle' || state.name === 'attendee') dispatch({ type: 'refresh' })
}, 30_000))
timers.push(setInterval(() => {
  if (state.name === 'pairing') dispatch({ type: 'refresh' })
  // While listening, check whether someone nearby asked not to be noted.
  if (state.name === 'listening') void run({ type: 'capture', state: 'listening', captureId: state.captureId })
}, 2000))

// ------------------------------------------------------------------ boot
if (!token) {
  await startPairing()
} else {
  try {
    const s = await api.pairStatus()
    if (s.paired) dispatch({ type: 'paired' })
    else await startPairing()
  } catch (err) {
    fail(err)
  }
}
