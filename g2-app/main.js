// ═══════════════════════════════════════════════════════════════════════
// Recall G2 App — Even Hub Web App
// ═══════════════════════════════════════════════════════════════════════
//
// Even Hub SDK events (wire these up when running on real hardware):
//   imu          → e.detail.gyroscope.{x,y,z} in rad/s, .accelerometer.{x,y,z}
//   audio        → e.detail.pcm (ArrayBuffer, 16kHz PCM mono 16-bit)
//   tap          → single temple tap
//   doubletap    → double temple tap
//   longpress    → long temple press (hold)
//   swipe        → e.detail.direction ('up'|'down'|'left'|'right')
//
// Even Hub SDK methods (global `g2` object):
//   g2.imuControl(enabled, intervalMs)
//   g2.audioControl(enabled, source)   source = 'microphone'
//   g2.setContent(htmlString)          pushes HTML to glass display
//
// Browser simulation: arrow keys, space, D, N, R (see index.html hint)
// ═══════════════════════════════════════════════════════════════════════

const CONFIG = {
  API_URL: 'http://localhost:3001',
  AUTH_HEADER: 'dev',           // TODO: replace with real Telegram initData or device token
  ZONE_COUNT: 6,
  DEGREES_PER_ZONE: 60,
  DEAD_ZONE_DEGREES: 10,
  IMU_INTERVAL_MS: 50,
  AUDIO_CHUNK_MS: 2000,
}

// ── State ────────────────────────────────────────────────────────────────
const state = {
  zones: {},            // zone_index (0–5) → Person object from API
  currentZone: -1,
  yawAccumulator: 0,    // integrated from gyro
  yawBaseline: parseFloat(localStorage.getItem('yawBaseline') || '0'),
  isRecording: false,
  transcript: '',
  snippets: [],
  screen: 'idle',       // idle | person | recording | saving | saved | calibrated
  currentPerson: null,
}

// ── SDK wrapper ──────────────────────────────────────────────────────────
const sdk = {
  available: () => typeof g2 !== 'undefined',   // eslint-disable-line no-undef

  setDisplay(html) {
    document.getElementById('display').innerHTML = html
    if (sdk.available()) g2.setContent(html)    // eslint-disable-line no-undef
  },

  startIMU() {
    if (sdk.available()) g2.imuControl(true, CONFIG.IMU_INTERVAL_MS) // eslint-disable-line no-undef
  },

  startAudio() {
    if (sdk.available()) g2.audioControl(true, 'microphone') // eslint-disable-line no-undef
  },

  stopAudio() {
    if (sdk.available()) g2.audioControl(false, '') // eslint-disable-line no-undef
  },
}

// ── Init ─────────────────────────────────────────────────────────────────
async function init() {
  sdk.startIMU()
  bindEvents()
  renderIdle()

  try {
    await fetchZones()
  } catch (e) {
    console.error('Zone fetch failed:', e)
  }
}

// ── Zone API ─────────────────────────────────────────────────────────────
async function fetchZones() {
  const res = await fetch(`${CONFIG.API_URL}/api/zones`, {
    headers: { 'x-telegram-init-data': CONFIG.AUTH_HEADER },
  })
  if (!res.ok) throw new Error(`HTTP ${res.status}`)
  const data = await res.json()

  state.zones = {}
  ;(data || []).forEach(z => {
    if (z.people) state.zones[z.zone_index] = z.people
  })

  if (state.screen === 'idle') renderIdle()
}

// ── IMU / Zone detection ─────────────────────────────────────────────────
let lastImuTime = 0

window.addEventListener('imu', (e) => {
  const now = Date.now()
  const dt = lastImuTime ? (now - lastImuTime) / 1000 : 0
  lastImuTime = now

  const gyro = e.detail?.gyroscope
  if (!gyro) return

  // Integrate gyroscope z-axis (yaw) from rad/s to degrees
  state.yawAccumulator += gyro.z * dt * (180 / Math.PI)
  checkZone(state.yawAccumulator - state.yawBaseline)
})

function checkZone(relativeYawDeg) {
  const normalized = ((relativeYawDeg % 360) + 360) % 360
  const rawZone = Math.floor(normalized / CONFIG.DEGREES_PER_ZONE) % CONFIG.ZONE_COUNT

  // Skip zone change if we're in the dead zone (within ±DEAD_ZONE_DEGREES of a boundary)
  const inZoneDeg = normalized % CONFIG.DEGREES_PER_ZONE
  const nearBoundary =
    inZoneDeg < CONFIG.DEAD_ZONE_DEGREES ||
    inZoneDeg > CONFIG.DEGREES_PER_ZONE - CONFIG.DEAD_ZONE_DEGREES

  if (!nearBoundary && rawZone !== state.currentZone) {
    state.currentZone = rawZone
    onZoneChange(rawZone)
  }
}

function onZoneChange(zone) {
  if (state.isRecording) return  // don't interrupt recording

  const person = state.zones[zone]
  if (person) {
    state.currentPerson = person
    state.screen = 'person'
    renderPersonCard(person)
  } else {
    state.currentPerson = null
    state.screen = 'idle'
    renderIdle()
  }
}

// ── Audio / Voice pipeline ───────────────────────────────────────────────
let audioBuffer = []
let audioInterval = null

window.addEventListener('audio', (e) => {
  if (!state.isRecording) return
  const pcm = e.detail?.pcm
  if (!pcm) return

  // Convert ArrayBuffer to base64
  const bytes = new Uint8Array(pcm)
  let binary = ''
  bytes.forEach(b => { binary += String.fromCharCode(b) })
  audioBuffer.push(btoa(binary))
})

function startRecording() {
  state.isRecording = true
  state.screen = 'recording'
  state.transcript = ''
  state.snippets = []
  audioBuffer = []

  sdk.startAudio()
  renderBuilding()

  // Send accumulated PCM to backend every AUDIO_CHUNK_MS
  audioInterval = setInterval(flushAudioChunk, CONFIG.AUDIO_CHUNK_MS)
}

async function flushAudioChunk() {
  if (!audioBuffer.length) return
  const chunk = audioBuffer.splice(0).join('')

  try {
    const res = await fetch(`${CONFIG.API_URL}/api/voice/chunk`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-telegram-init-data': CONFIG.AUTH_HEADER,
      },
      body: JSON.stringify({ audio: chunk, sample_rate: 16000 }),
    })
    if (!res.ok) return

    const { transcript, snippet } = await res.json()
    if (transcript) state.transcript = transcript
    if (snippet) state.snippets.push(snippet)
    if (state.screen === 'recording') renderBuilding()
  } catch (e) {
    console.error('Voice chunk error:', e)
  }
}

function stopRecording() {
  clearInterval(audioInterval)
  audioInterval = null
  sdk.stopAudio()
  state.isRecording = false
}

async function saveRecording() {
  stopRecording()
  state.screen = 'saving'
  renderSaving()

  try {
    // Flush any remaining audio before finalizing
    await flushAudioChunk()

    const res = await fetch(`${CONFIG.API_URL}/api/voice/finalize`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-telegram-init-data': CONFIG.AUTH_HEADER,
      },
      body: JSON.stringify({
        transcript: state.transcript,
        zone_index: state.currentZone,
      }),
    })

    if (res.ok) {
      const { person } = await res.json()
      if (person) {
        state.zones[state.currentZone] = person
        renderSaved(person)
        await sleep(2000)
      }
    }
  } catch (e) {
    console.error('Save error:', e)
  }

  state.screen = 'idle'
  renderIdle()
}

function cancelRecording() {
  stopRecording()
  state.screen = 'idle'
  renderIdle()
}

// ── Gestures ─────────────────────────────────────────────────────────────
function bindEvents() {
  // Double-tap: calibrate (set current direction as zone 0)
  window.addEventListener('doubletap', () => {
    state.yawBaseline = state.yawAccumulator
    localStorage.setItem('yawBaseline', String(state.yawBaseline))
    state.screen = 'calibrated'
    renderCalibrated()
    setTimeout(() => {
      if (state.screen === 'calibrated') { state.screen = 'idle'; renderIdle() }
    }, 1200)
  })

  // Long press: start recording
  window.addEventListener('longpress', () => {
    if (!state.isRecording) startRecording()
  })

  // Single tap: save if recording, dismiss card if person view
  window.addEventListener('tap', () => {
    if (state.isRecording) {
      saveRecording()
    } else if (state.screen === 'person') {
      state.screen = 'idle'
      state.currentPerson = null
      renderIdle()
    }
  })

  // Swipe up: cancel recording
  window.addEventListener('swipe', (e) => {
    if (e.detail?.direction === 'up' && state.isRecording) {
      cancelRecording()
    }
  })

  // ── Browser keyboard simulation ────────────────────────────────────────
  if (sdk.available()) return  // skip keyboard sim on real hardware

  document.getElementById('sim-hint').style.display = 'block'

  window.addEventListener('keydown', (e) => {
    switch (e.key) {
      case 'ArrowRight':
        simulateZone((state.currentZone + 1 + CONFIG.ZONE_COUNT) % CONFIG.ZONE_COUNT)
        break
      case 'ArrowLeft':
        simulateZone((state.currentZone - 1 + CONFIG.ZONE_COUNT) % CONFIG.ZONE_COUNT)
        break
      case ' ':
        e.preventDefault()
        if (!state.isRecording) startRecording()
        else saveRecording()
        break
      case 'd':
      case 'D':
        window.dispatchEvent(new Event('doubletap'))
        break
      case 'n':
      case 'N':
        if (state.isRecording) saveRecording()
        break
      case 'r':
      case 'R':
        fetchZones().catch(console.error)
        break
    }
  })
}

function simulateZone(zone) {
  state.currentZone = zone
  onZoneChange(zone)
}

// ── Render ────────────────────────────────────────────────────────────────
const ZONE_ARROWS  = ['↑', '↗', '→', '↓', '←', '↖']
const ZONE_LABELS  = ['AHEAD', 'R-AHEAD', 'RIGHT', 'BEHIND', 'LEFT', 'L-AHEAD']

function renderIdle() {
  const populated = Array.from({ length: CONFIG.ZONE_COUNT }, (_, i) => {
    const p = state.zones[i]
    return p ? { zone: i, person: p } : null
  }).filter(Boolean)

  const count = populated.length

  // Build mini zone-map row: show up to 5 zones horizontally
  const zoneRow = count > 0
    ? populated.map(({ zone, person }) =>
        `<span class="zone-slot">${ZONE_ARROWS[zone]}&thinsp;${esc(person.name.split(' ')[0].toUpperCase())}</span>`
      ).join('<span class="zone-sep">·</span>')
    : null

  sdk.setDisplay(`
    <div class="screen idle">
      <div class="logo">RECALL</div>
      ${count > 0 ? `
        <div class="contact-count">${count} CONTACT${count !== 1 ? 'S' : ''} IN RANGE</div>
        <div class="zone-row">${zoneRow}</div>
      ` : `
        <div class="compass-empty">NO CONTACTS IN RANGE</div>
      `}
      <div class="hint">Turn to find people &nbsp;·&nbsp; Hold temple to record</div>
    </div>
  `)
}

function renderPersonCard(person) {
  const topics = (person.topics || []).slice(0, 3).join(' · ')
  const snippet = person.latest_memory || ''

  sdk.setDisplay(`
    <div class="screen person">
      <div class="person-name">${esc(person.name.toUpperCase())}</div>
      <div class="person-divider">━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━</div>
      <div class="person-role">${roleSymbol(person.role_badge)} ${esc(person.role_badge.toUpperCase())}${person.level ? `&nbsp;&nbsp;Lv ${person.level}` : ''}</div>
      ${topics ? `<div class="person-topics">${esc(topics)}</div>` : ''}
      ${snippet ? `<div class="person-snippet">"${esc(snippet.slice(0, 70))}${snippet.length > 70 ? '…' : ''}"</div>` : ''}
      <div class="hint">Tap to dismiss &nbsp;·&nbsp; Hold to record new</div>
    </div>
  `)
}

let scanFrame = 0
function renderBuilding() {
  const dots = '.'.repeat(scanFrame % 4)
  scanFrame++

  const latest = state.snippets[state.snippets.length - 1] || 'Listening…'
  const prev = state.snippets[state.snippets.length - 2] || ''

  sdk.setDisplay(`
    <div class="screen recording">
      <div class="scanning">● SCANNING${dots}</div>
      ${prev ? `<div class="snippet-prev">${esc(prev)}</div>` : ''}
      <div class="snippet-live">${esc(latest)}</div>
      <div class="hint">Tap to save &nbsp;·&nbsp; Swipe up to cancel</div>
    </div>
  `)

  if (state.isRecording) {
    setTimeout(() => { if (state.isRecording) renderBuilding() }, 500)
  }
}

function renderSaving() {
  sdk.setDisplay(`
    <div class="screen">
      <div class="big-icon">◎</div>
      <div class="big-label">SAVING</div>
    </div>
  `)
}

function renderSaved(person) {
  sdk.setDisplay(`
    <div class="screen">
      <div class="big-icon">✓</div>
      <div class="big-label">${esc(person.name.toUpperCase())}</div>
      <div class="sub-label">saved to zone ${state.currentZone}</div>
    </div>
  `)
}

function renderCalibrated() {
  sdk.setDisplay(`
    <div class="screen">
      <div class="big-icon">◎</div>
      <div class="big-label">CALIBRATED</div>
      <div class="sub-label">this direction is now zone 0</div>
    </div>
  `)
}

// ── Utils ─────────────────────────────────────────────────────────────────
function roleSymbol(role) {
  return { Builder: '⚙', Trader: '◈', Creator: '✦', Investor: '◆', Protocol: '⬡', Other: '○' }[role] ?? '○'
}

function esc(str) {
  return String(str).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')
}

function sleep(ms) {
  return new Promise(r => setTimeout(r, ms))
}

// ── Boot ──────────────────────────────────────────────────────────────────
init()
