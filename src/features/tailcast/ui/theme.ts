export const C = {
  bg: '#07090F',
  card: '#10141D',
  cardHigh: '#161B27',
  line: '#232A3A',
  text: '#F4F6FA',
  muted: '#8A93A6',
  faint: '#5A6377',
  up: '#9BE15D', // gecko green
  down: '#FF5C7A',
  accent: '#B49CFF', // Solana violet
  gold: '#F5C451',
  seeker: '#64E3D9',
}

export const KIND_LABEL: Record<string, { label: string; color: string }> = {
  memecoin: { color: '#FF9F5A', label: 'Memecoin' },
  defi: { color: C.accent, label: 'Solana DeFi' },
  infra: { color: C.accent, label: 'Solana infra' },
  depin: { color: '#5AC8FF', label: 'DePIN' },
  stock: { color: '#7FB2FF', label: 'Tokenized stock' },
  gold: { color: C.gold, label: 'Tokenized gold' },
  seeker: { color: C.seeker, label: 'Seeker · SKR' },
  token: { color: C.muted, label: 'Token' },
}

export const CONFIDENCE_LABEL: Record<number, string> = {
  55: 'Lean',
  65: 'Likely',
  75: 'Confident',
  90: 'Sure',
}

export function formatPrice(p?: number | null) {
  if (p == null || !Number.isFinite(p)) return '—'
  if (p >= 1000) return `$${p.toLocaleString('en-US', { maximumFractionDigits: 0 })}`
  if (p >= 1) return `$${p.toFixed(2)}`
  if (p >= 0.01) return `$${p.toFixed(4)}`
  // long-tail prices: keep 3 significant digits
  return `$${p.toPrecision(3)}`
}

export function formatPct(p?: number | null, digits = 1) {
  if (p == null || !Number.isFinite(p)) return '—'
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
