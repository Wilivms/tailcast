// Pure black, monochrome type, colour only from light.
// Higher calls glow turquoise, lower calls glow violet; everything else is white on black.
export const C = {
  bg: '#000000',
  sheet: '#0E0E10',
  card: '#111113',
  cardHigh: '#1C1C1F',
  cardSolid: '#141416',
  line: 'rgba(255,255,255,0.08)',
  text: '#FFFFFF',
  muted: '#8E8E93',
  faint: '#4A4A4F',
  up: '#3FE0C5', // turquoise light: higher
  down: '#8B7CFF', // violet light: lower
  blue: '#2E6BFF',
  accent: '#FFFFFF',
  gold: '#FFFFFF',
  seeker: '#8FE8F0',
  onLight: '#000000',
}

export const FONT = {
  regular: 'Inter_400Regular',
  medium: 'Inter_500Medium',
  display: 'Inter_600SemiBold',
  displayHeavy: 'Inter_700Bold',
}

export const KIND_LABEL: Record<string, { label: string; color: string }> = {
  memecoin: { color: C.muted, label: 'Memecoin' },
  defi: { color: C.muted, label: 'Solana DeFi' },
  infra: { color: C.muted, label: 'Solana infra' },
  depin: { color: C.muted, label: 'DePIN' },
  stock: { color: C.muted, label: 'Tokenized stock' },
  gold: { color: C.muted, label: 'Tokenized gold' },
  seeker: { color: C.seeker, label: 'Seeker token' },
  token: { color: C.muted, label: 'Token' },
}

export const CONFIDENCE_LABEL: Record<number, string> = {
  55: 'Lean',
  65: 'Likely',
  75: 'Confident',
  90: 'Sure',
}

/** Splits a price into [dim lead, bright main, dim tail], like $1,850 + .00 or $0.00000 + 189. */
export function splitPrice(p?: number | null): [string, string, string] {
  if (p == null || !Number.isFinite(p)) return ['', '–', '']
  if (p >= 1) {
    const [i, d] = p.toFixed(2).split('.')
    return ['', `$${Number(i).toLocaleString('en-US')}`, `.${d}`]
  }
  if (p >= 0.01) {
    const s = p.toFixed(5)
    return ['', `$${s.slice(0, 4)}`, s.slice(4)]
  }
  const digits = -Math.floor(Math.log10(p)) + 2 // keep 3 significant digits
  const m = /^(0\.0*)(\d+)$/.exec(p.toFixed(digits))
  return m ? [`$${m[1]}`, m[2], ''] : ['', `$${p.toPrecision(3)}`, '']
}

export function formatPrice(p?: number | null) {
  if (p == null || !Number.isFinite(p)) return '–'
  if (p >= 1000) return `$${p.toLocaleString('en-US', { maximumFractionDigits: 0 })}`
  if (p >= 1) return `$${p.toFixed(2)}`
  if (p >= 0.01) return `$${p.toFixed(4)}`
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
