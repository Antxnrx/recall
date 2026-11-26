export interface Mailer {
  createDraft(userId: string, to: string, subject: string, body: string): Promise<string>
  sendDraft(userId: string, draftId: string): Promise<void>
  deleteDraft(userId: string, draftId: string): Promise<void>
}

/** RFC 2822 message, base64url-encoded as Gmail expects. Header values are sanitized. */
export function buildRawMessage(to: string, subject: string, body: string): string {
  const clean = (s: string) => s.replace(/[\r\n]+/g, ' ').trim()
  const encodedSubject = `=?UTF-8?B?${Buffer.from(clean(subject)).toString('base64')}?=`
  const msg = [`To: ${clean(to)}`, `Subject: ${encodedSubject}`, 'MIME-Version: 1.0', 'Content-Type: text/plain; charset="UTF-8"', 'Content-Transfer-Encoding: 8bit', '', body].join('\r\n')
  return Buffer.from(msg, 'utf8').toString('base64url')
}

export class GmailMailer implements Mailer {
  private base = 'https://gmail.googleapis.com/gmail/v1/users/me/drafts'
  constructor(private token: (userId: string) => Promise<string>, private fetchImpl: typeof fetch = fetch) {}

  private async call(userId: string, path: string, init: RequestInit) {
    const res = await this.fetchImpl(`${this.base}${path}`, {
      ...init,
      headers: { Authorization: `Bearer ${await this.token(userId)}`, 'Content-Type': 'application/json' },
    })
    if (!res.ok) throw new Error(`Gmail ${res.status}: ${(await res.text()).slice(0, 200)}`)
    return res.status === 204 ? {} : res.json()
  }

  async createDraft(userId: string, to: string, subject: string, body: string) {
    const data = (await this.call(userId, '', { method: 'POST', body: JSON.stringify({ message: { raw: buildRawMessage(to, subject, body) } }) })) as { id: string }
    return data.id
  }
  async sendDraft(userId: string, draftId: string) {
    await this.call(userId, '/send', { method: 'POST', body: JSON.stringify({ id: draftId }) })
  }
  async deleteDraft(userId: string, draftId: string) {
    await this.call(userId, `/${encodeURIComponent(draftId)}`, { method: 'DELETE' })
  }
}

export class FakeMailer implements Mailer {
  drafts = new Map<string, { to: string; subject: string; body: string }>()
  sent: { to: string; subject: string; body: string }[] = []
  private n = 1
  async createDraft(_userId: string, to: string, subject: string, body: string) {
    const id = `draft-${this.n++}`
    this.drafts.set(id, { to, subject, body })
    return id
  }
  async sendDraft(_userId: string, draftId: string) {
    const d = this.drafts.get(draftId)
    if (!d) throw new Error('draft not found')
    this.sent.push(d)
    this.drafts.delete(draftId)
  }
  async deleteDraft(_userId: string, draftId: string) {
    this.drafts.delete(draftId)
  }
}
