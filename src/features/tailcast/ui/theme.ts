// "Market weather": Tailcast forecasts markets the way a weather app forecasts the sky.
// Twilight indigo base, a sky glow at the top of each screen, frosted cards, big rounded numerals.
export const C = {
  bg: '#0E1430', // twilight indigo
  bgDeep: '#0A0F26',
  card: 'rgba(255,255,255,0.06)', // frosted glass on the indigo
  cardHigh: 'rgba(255,255,255,0.10)',
  cardSolid: '#18203F',
  line: 'rgba(255,255,255,0.10)',
  text: '#EEF1FF',
  muted: '#9AA3C7',
  faint: '#6A739A',
  up: '#7CE0C3', // mint: clearing skies
  down: '#FF8A8A', // soft coral: storm
  accent: '#C9B8FF', // lavender: your confidence
  gold: '#FFD38A', // streaks
  seeker: '#8FE8F0',
  glowA: '#3B4BD8',
  glowB: '#7A5CFF',
  onLight: '#0E1430',
}

export const FONT = {
  display: 'BricolageGrotesque_700Bold',
  displayHeavy: 'BricolageGrotesque_800ExtraBold',
  medium: 'BricolageGrotesque_500Medium',
}

export const KIND_LABEL: Record<string, { label: string; color: string }> = {
  memecoin: { color: '#FFB38A', label: 'Memecoin' },
  defi: { color: C.accent, label: 'Solana DeFi' },
  infra: { color: C.accent, label: 'Solana infra' },
  depin: { color: '#8FC8FF', label: 'DePIN' },
  stock: { color: '#A9C4FF', label: 'Tokenized stock' },
  gold: { color: C.gold, label: 'Tokenized gold' },
  seeker: { color: C.seeker, label: 'Seeker token' },
  token: { color: C.muted, label: 'Token' },
}

export const CONFIDENCE_LABEL: Record<number, string> = {
  55: 'Lean',
  65: 'Likely',
  75: 'Confident',
  90: 'Sure',
}

export function formatPrice(p?: number | null) {
  if (p == null || !Number.isFinite(p)) return '–'
  if (p >= 1000) return `$${p.toLocaleString('en-US', { maximumFractionDigits: 0 })}`
  if (p >= 1) return `$${p.toFixed(2)}`
  if (p >= 0.01) return `$${p.toFixed(4)}`
  // long-tail prices: keep 3 significant digits
  return `$${p.toPrecision(3)}`
}

export function formatPct(p?: number | null, digits = 1) {
  if (p == null || !Number.isFinite(p)) return '–'
  return `${p > 0 ? '+' : ''}${p.toFixed(digits)}%`
}

export function formatCountdown(ms: number) {
  if (ms <= 0) return 'now'
  const h = Math.floor(ms / 3600_000)
  const m = Math.floor((ms % 3600_000) / 60_000)
  if (h >= 1) return `${h}h ${String(m).padStart(2, '0')}m`
  return `${m}m`
}

export function shortAddress(a: string) {
  return `${a.slice(0, 4)}…${a.slice(-4)}`
}
