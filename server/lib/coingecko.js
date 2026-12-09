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
  return rows.map(toMarket)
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

/** Top coins of a Coingecko category, by market cap. */
export async function categoryMarkets(category, perPage = 50) {
  const q = `/coins/markets?vs_currency=usd&category=${category}&order=market_cap_desc&per_page=${perPage}&page=1&sparkline=true&price_change_percentage=24h,7d`
  const rows = await get(q, { ttlMs: 10 * 60_000 })
  return rows.map(toMarket)
}

function toMarket(r) {
  return {
    id: r.id,
    symbol: (r.symbol || '').toUpperCase(),
    name: r.name,
    price: r.current_price,
    image: r.image,
    change24h: r.price_change_percentage_24h_in_currency ?? r.price_change_percentage_24h,
    change7d: r.price_change_percentage_7d_in_currency ?? null,
    marketCap: r.market_cap,
    volume24h: r.total_volume,
    sparkline: thin(r.sparkline_in_7d?.price ?? []),
  }
}

/** Keeps one point in four and 4 significant digits: enough for a 7-day sparkline. */
function thin(series, every = 4) {
  return series.filter((_, i) => i % every === 0 || i === series.length - 1).map((v) => Number(v.toPrecision(4)))
}

/** Trending Solana pools (GeckoTerminal data through the Coingecko on-chain API). */
export async function trendingSolanaPools() {
  const data = await get('/onchain/networks/solana/trending_pools?page=1&include=base_token', { ttlMs: 10 * 60_000 })
  const tokens = Object.fromEntries((data.included || []).filter((x) => x.type === 'token').map((t) => [t.id, t.attributes]))
  return (data.data || []).map((p) => {
    const a = p.attributes
    const baseId = p.relationships?.base_token?.data?.id
    const t = tokens[baseId] || {}
    return {
      id: `p:${a.address}`,
      pool: a.address,
      tokenAddress: t.address || baseId?.replace(/^solana_/, ''),
      symbol: (t.symbol || a.name.split(' / ')[0] || '?').toUpperCase(),
      name: t.name || a.name,
      image: t.image_url && t.image_url !== 'missing.png' ? t.image_url : undefined,
      price: Number(a.base_token_price_usd),
      change24h: Number(a.price_change_percentage?.h24 ?? 0),
      change1h: Number(a.price_change_percentage?.h1 ?? 0),
      liquidityUsd: Number(a.reserve_in_usd ?? 0),
      volume24h: Number(a.volume_usd?.h24 ?? 0),
      fdvUsd: a.fdv_usd ? Number(a.fdv_usd) : null,
      poolCreatedAt: a.pool_created_at,
      poolName: a.name,
      dex: p.relationships?.dex?.data?.id,
    }
  })
}

/** Pool details, used to label on-chain picks that are no longer trending. */
export async function poolInfo(pool) {
  const data = await get(`/onchain/networks/solana/pools/${pool}?include=base_token`, { ttlMs: 30 * 60_000 })
  const a = data.data?.attributes || {}
  const t = (data.included || []).find((x) => x.type === 'token')?.attributes || {}
  return {
    id: `p:${pool}`,
    pool,
    tokenAddress: t.address,
    symbol: (t.symbol || a.name?.split(' / ')[0] || '?').toUpperCase(),
    name: t.name || a.name,
    image: t.image_url && t.image_url !== 'missing.png' ? t.image_url : undefined,
    price: Number(a.base_token_price_usd),
    change24h: Number(a.price_change_percentage?.h24 ?? 0),
    liquidityUsd: Number(a.reserve_in_usd ?? 0),
    poolCreatedAt: a.pool_created_at,
  }
}

/** Token safety facts: GeckoTerminal score, mint/freeze authority, honeypot flag, holder concentration. */
export async function tokenSecurity(tokenAddress) {
  const data = await get(`/onchain/networks/solana/tokens/${tokenAddress}/info`, { ttlMs: 60 * 60_000 })
  const a = data.data?.attributes || {}
  const top10 = a.holders?.distribution_percentage?.top_10
  return {
    gtScore: a.gt_score != null ? Math.round(a.gt_score) : null,
    verified: Boolean(a.gt_verified),
    mintAuthority: a.mint_authority ?? 'unknown', // "no" means nobody can mint more
    freezeAuthority: a.freeze_authority ?? 'unknown', // "no" means nobody can freeze holders
    honeypot: a.is_honeypot ?? 'unknown',
    holders: a.holders?.count ?? null,
    top10Pct: top10 != null ? Number(top10) : null,
    developerPct: a.developer_holding_percentage != null ? Number(a.developer_holding_percentage) : null,
  }
}

/**
 * Hourly close prices of a pool between two timestamps, as [ms, price] points at the end of each hour.
 * Settled windows are cached for a day.
 */
/** Last 7 days of a pool as a sparkline (4-hour closes). */
export async function poolSparkline(pool) {
  const data = await get(`/onchain/networks/solana/pools/${pool}/ohlcv/hour?aggregate=4&limit=42&currency=usd`, { ttlMs: 30 * 60_000 })
  const list = data.data?.attributes?.ohlcv_list || []
  return list.sort((a, b) => a[0] - b[0]).map((c) => Number(Number(c[4]).toPrecision(4)))
}

export async function poolHourlySeries(pool, fromMs, toMs) {
  const HOUR = 3600_000
  const to = Math.ceil((toMs + 2 * HOUR) / HOUR) * HOUR
  const hours = Math.min(1000, Math.ceil((to - fromMs) / HOUR) + 4)
  const settled = to < Date.now() - 2 * HOUR
  const q = `/onchain/networks/solana/pools/${pool}/ohlcv/hour?aggregate=1&limit=${hours}&before_timestamp=${Math.floor(to / 1000)}&currency=usd`
  const data = await get(q, { ttlMs: settled ? 24 * HOUR : 10 * 60_000 })
  const list = data.data?.attributes?.ohlcv_list || []
  return list.map(([ts, , , , close]) => [ts * 1000 + HOUR, close]).sort((a, b) => a[0] - b[0])
}
