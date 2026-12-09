import Constants from 'expo-constants'

// The app never talks to Coingecko directly: the API key stays on the Tailcast server.
export const API_URL: string =
  (Constants.expoConfig?.extra as { apiUrl?: string } | undefined)?.apiUrl ?? 'https://tailcast-dun.vercel.app'

export type AssetKind = 'memecoin' | 'defi' | 'infra' | 'depin' | 'stock' | 'gold' | 'seeker' | 'token'

export interface RoundAsset {
  id: string
  symbol: string
  name: string
  kind: AssetKind
  price?: number
  image?: string
  change24h?: number
  change7d?: number | null
  marketCap?: number
  volume24h?: number
  sparkline?: number[]
}

export interface Round {
  day: number
  closesAt: number
  resolutionHours: number
  confidenceLevels: number[]
  assets: RoundAsset[]
  sponsor: string
  cluster: string
  attribution: string
}

export interface Pick {
  id: string
  up: boolean
  confidence: number
}

export interface ResolvedPick extends Pick {
  status?: 'resolved' | 'void'
  start?: number | null
  end?: number | null
  wentUp?: boolean
  correct?: boolean
  brier?: number
  points?: number
}

export interface Forecast {
  wallet: string
  signature: string
  blockTimeMs: number
  day: number
  resolveAt: number
  status: 'pending' | 'resolved' | 'void'
  picks: ResolvedPick[]
  points?: number
  brier?: number | null
}

export interface CalibrationBucket {
  confidence: number
  n: number
  hits: number
  hitRate: number
}

export interface PlayerStats {
  wallet: string
  forecasts: number
  resolved: number
  pending: number
  points: number
  brier: number | null
  hitRate: number | null
  streak: number
  calibration?: CalibrationBucket[]
}

export interface PlayerResponse {
  stats: PlayerStats
  rank: number | null
  players: number
  playedToday: boolean
  history: Forecast[]
  attribution: string
}

export interface LeaderboardRow extends PlayerStats {
  rank: number
}

export interface LeaderboardResponse {
  updatedAt: number
  players: LeaderboardRow[]
  attribution: string
}

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(`${API_URL}${path}`, {
    ...init,
    headers: { 'content-type': 'application/json', ...(init?.headers ?? {}) },
  })
  const json = (await res.json().catch(() => ({}))) as T & { error?: string }
  if (!res.ok) throw new Error(json.error ?? `Tailcast server error ${res.status}`)
  return json
}

export const api = {
  round: () => request<Round>('/api/round'),
  player: (wallet: string) => request<PlayerResponse>(`/api/player?wallet=${wallet}`),
  leaderboard: () => request<LeaderboardResponse>('/api/leaderboard'),
  prepare: (wallet: string, picks: Pick[]) =>
    request<{ day: number; memo: string; transaction: string }>('/api/prepare', {
      body: JSON.stringify({ picks, wallet }),
      method: 'POST',
    }),
  submit: (transaction: string) =>
    request<{ signature: string; day: number; memo: string }>('/api/submit', {
      body: JSON.stringify({ transaction }),
      method: 'POST',
    }),
}

export const explorerTx = (signature: string) => `https://explorer.solana.com/tx/${signature}?cluster=devnet`
