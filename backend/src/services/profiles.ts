/** Reads a Telegram user's public profile (photo + bio) through the bot. */
export interface Profiles {
  get(telegramId: number): Promise<{ photoDataUrl?: string; bio?: string }>
}

export const MAX_PHOTO_BYTES = 150_000

export class FakeProfiles implements Profiles {
  constructor(private data: Record<number, { photoDataUrl?: string; bio?: string }> = {}) {}
  async get(telegramId: number) {
    return this.data[telegramId] ?? {}
  }
}
