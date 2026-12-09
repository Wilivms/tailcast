// Daily round definition. A round is one UTC day. Every player sees the same five assets that day.
// Selection is deterministic (hash of the date) so anyone can recompute it.

export const SKR = { id: 'seeker', symbol: 'SKR', name: 'Seeker', kind: 'seeker' }

export const TOKENS = [
  { id: 'bonk', symbol: 'BONK', name: 'Bonk', kind: 'memecoin' },
  { id: 'dogwifcoin', symbol: 'WIF', name: 'dogwifhat', kind: 'memecoin' },
  { id: 'popcat', symbol: 'POPCAT', name: 'Popcat', kind: 'memecoin' },
  { id: 'pudgy-penguins', symbol: 'PENGU', name: 'Pudgy Penguins', kind: 'memecoin' },
  { id: 'fartcoin', symbol: 'FARTCOIN', name: 'Fartcoin', kind: 'memecoin' },
  { id: 'official-trump', symbol: 'TRUMP', name: 'Official Trump', kind: 'memecoin' },
  { id: 'jupiter-exchange-solana', symbol: 'JUP', name: 'Jupiter', kind: 'defi' },
  { id: 'jito-governance-token', symbol: 'JTO', name: 'Jito', kind: 'defi' },
  { id: 'raydium', symbol: 'RAY', name: 'Raydium', kind: 'defi' },
  { id: 'pyth-network', symbol: 'PYTH', name: 'Pyth Network', kind: 'infra' },
  { id: 'render-token', symbol: 'RENDER', name: 'Render', kind: 'depin' },
  { id: 'helium', symbol: 'HNT', name: 'Helium', kind: 'depin' },
]

export const REAL_WORLD = [
  { id: 'nvidia-xstock', symbol: 'NVDAx', name: 'NVIDIA (tokenized)', kind: 'stock' },
  { id: 'tesla-xstock', symbol: 'TSLAx', name: 'Tesla (tokenized)', kind: 'stock' },
  { id: 'apple-xstock', symbol: 'AAPLx', name: 'Apple (tokenized)', kind: 'stock' },
  { id: 'tether-gold', symbol: 'XAUt', name: 'Tether Gold', kind: 'gold' },
]

export const ALL_ASSETS = [SKR, ...TOKENS, ...REAL_WORLD]
export const ASSET_BY_ID = Object.fromEntries(ALL_ASSETS.map((a) => [a.id, a]))

export const DAY_MS = 24 * 60 * 60 * 1000
export const RESOLUTION_MS = DAY_MS

/** UTC day key, e.g. 20261209 */
export function dayKey(ms) {
  const d = new Date(ms)
  return d.getUTCFullYear() * 10000 + (d.getUTCMonth() + 1) * 100 + d.getUTCDate()
}

export function dayStartMs(key) {
  const y = Math.floor(key / 10000)
  const m = Math.floor((key % 10000) / 100)
  const d = key % 100
  return Date.UTC(y, m - 1, d)
}

// Small deterministic PRNG (mulberry32) seeded by the day key.
function rng(seed) {
  let t = seed >>> 0
  return () => {
    t += 0x6d2b79f5
    let r = Math.imul(t ^ (t >>> 15), 1 | t)
    r ^= r + Math.imul(r ^ (r >>> 7), 61 | r)
    return ((r ^ (r >>> 14)) >>> 0) / 4294967296
  }
}

function pick(list, n, rand) {
  const copy = [...list]
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1))
    ;[copy[i], copy[j]] = [copy[j], copy[i]]
  }
  return copy.slice(0, n)
}

/** The five assets of a round: three Solana tokens, one real-world asset, and SKR. */
export function roundAssets(key) {
  const rand = rng(key * 2654435761)
  return [...pick(TOKENS, 3, rand), ...pick(REAL_WORLD, 1, rand), SKR]
}

export const CONFIDENCE_LEVELS = [55, 65, 75, 90]
