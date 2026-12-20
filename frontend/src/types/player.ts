export interface Player {
  id?: number
  created_at?: string | null
  updated_at?: string | null
  name: string
  age?: number | null
  nationality?: string | null
  current_club?: string | null
  position?: string | null
  position_tm?: string | null
  position_fbref?: string | null
  height?: string | null
  weight?: string | null
  market_value?: string | null
  goals?: number | null
  assists?: number | null
  appearances?: number | null
  minutes_played?: number | null
  yellow_cards?: number | null
  red_cards?: number | null
  goals_per_match?: number | null
  assists_per_match?: number | null
  contract_expires?: string | null
  image_url?: string | null
  scouting_report?: string | null
  stats_available?: boolean | null
  stats_season?: string | null
  stats_source?: string | null
  source_wikipedia?: string | null
  report_generated_at?: string | null
  source_transfermarkt?: string | null
}

export type AiStatus = 'ready' | 'unconfigured' | 'report_unavailable'

export type AppView =
  | 'search'
  | 'dashboard'
  | 'globe'
  | 'reports'
  | 'watchlist'
  | 'compare'
  | 'talent'
  | 'documents'
  | 'author'

export interface ScrapePlayerResponse {
  player: Player
  ai_status?: AiStatus
}

export interface HealthResponse {
  status: string
  database: string
  openai: string
}

export interface ActivityEvent {
  id: string
  label: string
  timestamp: number
  playerName?: string
}

export interface StoredDocument {
  id: string
  name: string
  type: string
  size: number
  uploadedAt: number
  status: 'pending' | 'analyzing' | 'complete' | 'error'
  summary?: string
  insights?: string[]
  error?: string
}

export interface CopilotMessage {
  id: string
  role: 'user' | 'assistant' | 'system'
  content: string
  thinking?: boolean
  sources?: string[]
}
