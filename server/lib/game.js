import { ATTRIBUTION, hourlySeries, markets, poolHourlySeries, poolInfo } from './coingecko.js'
import { readForecasts, sponsorAddress } from './chain.js'
import { CONFIDENCE_LEVELS, DAY_MS, RESOLUTION_MS, dayKey, dayStartMs, roundAssets } from './round.js'
import { crowdSignal, dedupeForecasts, leaderboard, playerStats, resolveForecast } from './score.js'
import { universe } from './universe.js'

export const now = () => (process.env.TAILCAST_NOW_MS ? Number(process.env.TAILCAST_NOW_MS) : Date.now())

/** v1 compatibility: the fixed five-asset round. */
export async function currentRound(nowMs = now()) {
  const day = dayKey(nowMs)
  const assets = roundAssets(day)
  const live = await markets(assets.map((a) => a.id))
  const byId = Object.fromEntries(live.map((m) => [m.id, m]))
  return {
    day,
    closesAt: dayStartMs(day) + DAY_MS,
    resolutionHours: RESOLUTION_MS / 3600_000,
    confidenceLevels: CONFIDENCE_LEVELS,
    assets: assets.map((a) => ({ ...a, ...(byId[a.id] || {}) })),
    sponsor: sponsorAddress().toBase58(),
    cluster: 'devnet',
    attribution: ATTRIBUTION,
  }
}

/** Everything the app needs to start a day: decks, ~100 assets, crowd signal, round timing. */
export async function today(nowMs = now()) {
  const day = dayKey(nowMs)
  const [u, crowd] = await Promise.all([universe(), crowdToday(nowMs).catch(() => ({}))])
  return {
    day,
    closesAt: dayStartMs(day) + DAY_MS,
    resolutionHours: RESOLUTION_MS / 3600_000,
    confidenceLevels: CONFIDENCE_LEVELS,
    maxPicks: u.maxPicks,
    deckSizes: u.deckSizes,
    decks: u.decks,
    assets: u.assets.map((a) => ({ ...a, crowd: crowd[a.id] ?? null })),
    sponsor: sponsorAddress().toBase58(),
    cluster: 'devnet',
    attribution: ATTRIBUTION,
  }
}

const isPool = (id) => id.startsWith('p:')

/** Fetches the price history needed to score every forecast, one request per asset. */
export async function seriesFor(forecasts, nowMs) {
  const windows = {}
  for (const f of forecasts) {
    const end = Math.min(f.blockTimeMs + RESOLUTION_MS, nowMs)
    for (const p of f.picks) {
      const w = (windows[p.id] ||= { from: f.blockTimeMs, to: end })
      w.from = Math.min(w.from, f.blockTimeMs)
      w.to = Math.max(w.to, end)
    }
  }
  const out = {}
  for (const [id, w] of Object.entries(windows)) {
    const from = Math.max(w.from, w.to - 40 * DAY_MS) // hourly history is kept for recent weeks
    try {
      out[id] = isPool(id) ? await poolHourlySeries(id.slice(2), from, w.to) : await hourlySeries(id, from, w.to)
    } catch {
      out[id] = []
    }
  }
  return out
}

export async function scoredForecasts(nowMs = now()) {
  const forecasts = dedupeForecasts(await readForecasts())
  const due = forecasts.filter((f) => nowMs >= f.blockTimeMs + RESOLUTION_MS + 3600_000)
  const series = await seriesFor(due, nowMs)
  return forecasts.map((f) => resolveForecast(f, series, nowMs))
}

export async function crowdToday(nowMs = now()) {
  const all = await scoredForecasts(nowMs)
  return crowdSignal(all, dayKey(nowMs), nowMs)
}

export async function board(nowMs = now()) {
  const all = await scoredForecasts(nowMs)
  return { updatedAt: nowMs, players: leaderboard(all, nowMs), attribution: ATTRIBUTION }
}

/** Display names and logos for asset ids, including on-chain pools that are no longer trending. */
export async function labelsFor(ids) {
  const u = await universe().catch(() => ({ assets: [] }))
  const known = Object.fromEntries(u.assets.map((a) => [a.id, { symbol: a.symbol, name: a.name, image: a.image, deck: a.deck }]))
  const out = {}
  const missingCoins = []
  for (const id of ids) {
    if (known[id]) out[id] = known[id]
    else if (!isPool(id)) missingCoins.push(id)
  }
  if (missingCoins.length) {
    const rows = await markets(missingCoins).catch(() => [])
    for (const r of rows) out[r.id] = { symbol: r.symbol, name: r.name, image: r.image }
  }
  for (const id of ids.filter((i) => isPool(i) && !out[i]).slice(0, 15)) {
    const p = await poolInfo(id.slice(2)).catch(() => null)
    if (p) out[id] = { symbol: p.symbol, name: p.name, image: p.image, deck: 'trending' }
  }
  return out
}

export async function player(wallet, nowMs = now()) {
  const all = await scoredForecasts(nowMs)
  const mine = all.filter((f) => f.wallet === wallet).sort((a, b) => b.blockTimeMs - a.blockTimeMs)
  const ranks = leaderboard(all, nowMs)
  const me = ranks.find((r) => r.wallet === wallet)
  const labels = await labelsFor([...new Set(mine.flatMap((f) => f.picks.map((p) => p.id)))])
  return {
    stats: playerStats(wallet, all, nowMs),
    rank: me?.rank ?? null,
    qualified: me?.qualified ?? false,
    players: ranks.length,
    playedToday: mine.some((f) => f.day === dayKey(nowMs)),
    history: mine,
    labels,
    attribution: ATTRIBUTION,
  }
}
