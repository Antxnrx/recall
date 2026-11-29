import { readFileSync, readdirSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { pairedUser, setup, sleep } from './helpers.js'

describe('next meeting', () => {
  it('returns the next meeting with attendee cards built from the vault', async () => {
    const { deps } = await setup()
    const { user } = await pairedUser(deps)
    const sarah = await deps.store.createPerson({ ownerUserId: user.id, displayName: 'Sarah K', email: 'sarah@layerzero.example', company: 'LayerZero', roleBadge: 'Protocol', connectedVia: 'qr' })
    await deps.store.createMemory({ ownerUserId: user.id, personId: sarah.id, content: 'ships in March', topics: [], consentStatus: 'approved' })
    await deps.store.createCommitment({ ownerUserId: user.id, personId: sarah.id, who: 'me', what: 'send the audit report', quote: "I'll send the audit report", status: 'open' })
    const next = await deps.meetings.next(user)
    expect(next?.event.title).toBe('Design review')
    expect(next?.minutesUntil).toBe(8)
    const card = next!.attendees.find((a) => a.name === 'Sarah K')!
    expect(card.line1).toBe('Sarah K · LayerZero · Protocol')
    expect(card.lastNote).toBe('ships in March')
    expect(card.youOwe).toEqual(['send the audit report'])
    expect(next!.attendees.find((a) => a.email === 'mira@daoshub.example')?.line1).toBe('Mira T · daoshub')
  })
})

describe('wearer time zone', () => {
  it('takes the time zone from the calendar when the user is still on the UTC default, and keeps an explicit one', async () => {
    const { deps, calendar } = await setup()
    const { user } = await pairedUser(deps)
    for (const e of calendar.events.values()) calendar.events.set(e.id, { ...e, timeZone: 'Asia/Kolkata' })
    const fresh = await deps.store.updateUser(user.id, { tz: 'UTC' })
    await deps.meetings.next(fresh)
    expect(fresh.tz).toBe('Asia/Kolkata')
    expect((await deps.store.getUser(user.id))!.tz).toBe('Asia/Kolkata')
    const dubai = await deps.store.updateUser(user.id, { tz: 'Asia/Dubai' })
    await deps.meetings.next(dubai)
    expect((await deps.store.getUser(user.id))!.tz).toBe('Asia/Dubai')
  })
})

describe('running late', () => {
  it('offers conflict-aware pushes when you organise the meeting', async () => {
    const { deps, calendar, now } = await setup()
    const { user } = await pairedUser(deps)
    // Put another meeting right after Design review so Push 15 collides but Push 10 fits.
    const at = (m: number) => new Date(now.getTime() + m * 60_000).toISOString()
    calendar.add({ id: 'standup', title: 'Standup', start: at(50), end: at(60), allDay: false, organizerSelf: true, attendees: [], selfResponse: 'accepted' })
    const { options } = await deps.meetings.lateOptions(user, 'demo-design-review')
    expect(options.map((o) => o.id)).toEqual(['push10', 'push15', 'late10'])
    expect(options[0].conflictWith).toBeUndefined()
    expect(options[1].conflictWith).toBe('Standup')
    expect(options[1].label).toContain('hits Standup')
    for (const o of options) expect(Buffer.byteLength(o.label)).toBeLessThanOrEqual(63)
  })

  it('offers notes to the organiser when you are not the organiser', async () => {
    const { deps } = await setup()
    const { user } = await pairedUser(deps)
    const { options } = await deps.meetings.lateOptions(user, 'demo-intro-raj')
    expect(options.map((o) => o.label)).toEqual(['Tell Raj: 5 min late', 'Tell Raj: 10 min late', 'Tell Raj: 15 min late'])
  })

  it('moves the event with guest notification, reads it back, and undoes it exactly', async () => {
    const { deps, calendar } = await setup()
    const { user } = await pairedUser(deps)
    const before = await calendar.getEvent(user.id, 'demo-design-review')
    const staged = await deps.meetings.stage(user, 'demo-design-review', 'push15')
    expect(staged.confirmText).toBe('Move "Design review" to 14:23?')
    // Nothing is written before confirm.
    expect((await calendar.getEvent(user.id, 'demo-design-review')).start).toBe(before.start)

    const { resultText } = await deps.meetings.confirm(user, staged.action.id)
    expect(resultText).toBe('Moved → 14:23 · guests notified')
    const moved = await calendar.getEvent(user.id, 'demo-design-review')
    expect(new Date(moved.start).getTime() - new Date(before.start).getTime()).toBe(15 * 60_000)
    expect(calendar.notifications).toHaveLength(1)

    const undo = await deps.meetings.undo(user, staged.action.id)
    expect(undo.resultText).toBe('Undone · back to 14:08')
    const restored = await calendar.getEvent(user.id, 'demo-design-review')
    expect(restored.start).toBe(before.start)
    expect(restored.end).toBe(before.end)
    await expect(deps.meetings.undo(user, staged.action.id)).rejects.toThrow(/undone/)
  })

  it('refuses to overwrite a meeting that changed since it was read (etag)', async () => {
    const { deps, calendar } = await setup()
    const { user } = await pairedUser(deps)
    const staged = await deps.meetings.stage(user, 'demo-design-review', 'push10')
    const ev = await calendar.getEvent(user.id, 'demo-design-review')
    await calendar.patchTimes(user.id, ev.id, ev.start, new Date(new Date(ev.end).getTime() + 60_000).toISOString(), ev.etag) // someone else edits
    await expect(deps.meetings.confirm(user, staged.action.id)).rejects.toMatchObject({ code: 'changed' })
    expect((await deps.store.getAction(staged.action.id))?.status).toBe('failed')
  })

  it('queues the late note and only sends it after the undo window', async () => {
    const { deps, mailer } = await setup({ noteSendDelayMs: 40 })
    const { user } = await pairedUser(deps)
    const staged = await deps.meetings.stage(user, 'demo-intro-raj', 'late10')
    expect(staged.confirmText).toBe("Tell Raj you're 10 min late?")
    await deps.meetings.confirm(user, staged.action.id)
    expect(mailer.drafts.size).toBe(1)
    expect(mailer.sent).toHaveLength(0)
    await sleep(80)
    expect(mailer.sent).toHaveLength(1)
    expect(mailer.sent[0].to).toBe('raj@daoshub.example')
    expect(mailer.sent[0].body).toContain('about 10 minutes late')
  })

  it('cancels the late note if undone in time — nothing is sent', async () => {
    const { deps, mailer } = await setup({ noteSendDelayMs: 60 })
    const { user } = await pairedUser(deps)
    const staged = await deps.meetings.stage(user, 'demo-intro-raj', 'late5')
    await deps.meetings.confirm(user, staged.action.id)
    const undo = await deps.meetings.undo(user, staged.action.id)
    expect(undo.resultText).toBe('Cancelled · nothing sent')
    await sleep(100)
    expect(mailer.sent).toHaveLength(0)
    expect(mailer.drafts.size).toBe(0)
  })

  it('only the owner can confirm an action', async () => {
    const { deps } = await setup()
    const { user } = await pairedUser(deps)
    const { user: other } = await pairedUser(deps, 'Eve Other', 2)
    const staged = await deps.meetings.stage(user, 'demo-design-review', 'push10')
    await expect(deps.meetings.confirm(other, staged.action.id)).rejects.toMatchObject({ code: 'not_found' })
  })

  it('never deletes events or edits attendees anywhere in the code', () => {
    const dir = join(import.meta.dirname, '..', 'src')
    const files = readdirSync(dir, { recursive: true }).map(String).filter((f) => f.endsWith('.ts'))
    // Only the calendar provider talks to Google Calendar…
    for (const f of files) {
      if (f.endsWith('calendar.ts')) continue
      expect(readFileSync(join(dir, f), 'utf8'), f).not.toMatch(/calendar\/v3/)
    }
    // …it never deletes, and its only write sends start/end times.
    const cal = readFileSync(join(dir, 'providers', 'calendar.ts'), 'utf8')
    expect(cal).not.toMatch(/['"]DELETE['"]/)
    expect(cal.match(/method: '(PATCH|POST|PUT)'/g)).toEqual(["method: 'PATCH'"])
    expect(cal).toMatch(/const body = \{ start: \{[^\n]*\}, end: \{[^\n]*\} \}/)
  })
})
