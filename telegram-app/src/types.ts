export type RoleBadge = 'Builder' | 'Trader' | 'Creator' | 'Investor' | 'Protocol' | 'Other'

export interface Person {
  id: string
  user_id: string
  name: string
  telegram_id?: number
  telegram_username?: string
  role_badge: RoleBadge
  topics: string[]
  level: number
  message_count: number
  mutual_groups: string[]
  avatar_url?: string
  created_at: string
  updated_at: string
}

export interface Memory {
  id: string
  person_id: string
  folder_id?: string
  content: string
  source: 'voice' | 'telegram' | 'manual'
  captured_at: string
}

export interface Folder {
  id: string
  user_id: string
  name: string
  date_start: string
  date_end: string
  people: Person[]
  created_at: string
  updated_at: string
}

export interface PersonDetail extends Person {
  memories: Memory[]
  latest_memory?: string
}
