import type { Api } from 'grammy'
import { MAX_PHOTO_BYTES, type Profiles } from '../services/profiles.js'

/**
 * Photo and bio via the Bot API, as the person's own privacy settings allow.
 * The photo is downloaded once and stored, so the bot token never reaches a client.
 */
export class TelegramProfiles implements Profiles {
  constructor(private api: Api, private token: string) {}

  async get(telegramId: number) {
    const out: { photoDataUrl?: string; bio?: string } = {}
    try {
      const { photos } = await this.api.getUserProfilePhotos(telegramId, { limit: 1 })
      const sizes = photos[0] ?? []
      const pick = sizes.find((s) => s.width >= 160) ?? sizes[sizes.length - 1]
      if (pick) {
        const f = await this.api.getFile(pick.file_id)
        if (f.file_path && (f.file_size ?? 0) <= MAX_PHOTO_BYTES) {
          const res = await fetch(`https://api.telegram.org/file/bot${this.token}/${f.file_path}`, { signal: AbortSignal.timeout(5000) })
          const buf = Buffer.from(await res.arrayBuffer())
          if (res.ok && buf.length <= MAX_PHOTO_BYTES) out.photoDataUrl = `data:image/jpeg;base64,${buf.toString('base64')}`
        }
      }
    } catch (err) {
      console.warn('[profiles] photo', telegramId, (err as Error).message)
    }
    try {
      const chat = await this.api.getChat(telegramId)
      if ('bio' in chat && typeof chat.bio === 'string' && chat.bio.trim()) out.bio = chat.bio.trim().slice(0, 300)
    } catch (err) {
      console.warn('[profiles] bio', telegramId, (err as Error).message)
    }
    return out
  }
}
