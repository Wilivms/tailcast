// Coingecko API client. The key only lives here, on the server (never in the APK).
// COINGECKO_PLAN = "pro" (Analyst/Lite key from the hackathon), "demo", or unset (public, low limits).

const PLAN = process.env.COINGECKO_PLAN || (process.env.COINGECKO_API_KEY ? 'pro' : 'public')
const KEY = process.env.COINGECKO_API_KEY || ''
const BASE = PLAN === 'pro' ? 'https://pro-api.coingecko.com/api/v3' : 'https://api.coingecko.com/api/v3'

const cache = new Map()

async function get(path, { ttlMs = 60_000, fetchImpl = fetch } = {}) {
  const hit = cache.get(path)
  if (hit && hit.expires > Date.now()) return hit.value
  const headers = { accept: 'application/json' }
  if (KEY && PLAN === 'pro') headers['x-cg-pro-api-key'] = KEY
  if (KEY && PLAN === 'demo') headers['x-cg-demo-api-key'] = KEY
  let res
  for (let attempt = 0; attempt < 3; attempt++) {
    res = await fetchImpl(`${BASE}${path}`, { headers })
    if (res.status !== 429) break
    await new Promise((r) => setTimeout(r, 1500 * (attempt + 1)))
  }
  if (!res.ok) {
    if (hit) return hit.value // serve stale rather than fail
    throw new Error(`Coingecko ${res.status} on ${path.split('?')[0]}`)
  }
  const value = await res.json()
  cache.set(path, { value, expires: Date.now() + ttlMs })
  return value
}

/** Live market data for a list of coin ids, with a 7-day hourly sparkline. */
export async function markets(ids) {
  const q = `/coins/markets?vs_currency=usd&ids=${ids.join(',')}&sparkline=true&price_change_percentage=24h,7d`
  const rows = await get(q, { ttlMs: 60_000 })
  return rows.map((r) => ({
    id: r.id,
    price: r.current_price,
    image: r.image,
    change24h: r.price_change_percentage_24h_in_currency ?? r.price_change_percentage_24h,
    change7d: r.price_change_percentage_7d_in_currency ?? null,
    marketCap: r.market_cap,
    volume24h: r.total_volume,
    sparkline: r.sparkline_in_7d?.price ?? [],
  }))
}

/**
 * Hourly price series for a coin between two timestamps (ms).
 * Coingecko returns hourly points for ranges between 1 and 90 days, so the range is widened to at least 2 days.
 * Past hours never change, so a series that ends more than 2 h ago is cached for a day.
 */
export async function hourlySeries(id, fromMs, toMs) {
  const HOUR = 3600_000
  const from = Math.floor((fromMs - 2 * HOUR) / HOUR) * HOUR
  let to = Math.ceil((toMs + 2 * HOUR) / HOUR) * HOUR
  if (to - from < 2 * 24 * HOUR) to = from + 2 * 24 * HOUR
  const settled = to < Date.now() - 2 * HOUR
  const q = `/coins/${id}/market_chart/range?vs_currency=usd&from=${from / 1000}&to=${to / 1000}`
  const data = await get(q, { ttlMs: settled ? 24 * HOUR : 10 * 60_000 })
  return data.prices || []
}

export const ATTRIBUTION = 'Data by Coingecko API'
export const plan = PLAN
