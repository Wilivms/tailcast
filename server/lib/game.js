import { hourlySeries, markets, ATTRIBUTION } from './coingecko.js'
import { readForecasts, sponsorAddress } from './chain.js'
import { RESOLUTION_MS, dayKey, dayStartMs, roundAssets, CONFIDENCE_LEVELS, DAY_MS } from './round.js'
import { dedupeForecasts, leaderboard, playerStats, resolveForecast } from './score.js'

export const now = () => (process.env.TAILCAST_NOW_MS ? Number(process.env.TAILCAST_NOW_MS) : Date.now())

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

/** Fetches the price history needed to score every forecast, one request per coin. */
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
    const from = Math.max(w.from, w.to - 89 * DAY_MS) // Coingecko keeps hourly points for ranges up to 90 days
    try {
      out[id] = await hourlySeries(id, from, w.to)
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

export async function board(nowMs = now()) {
  const all = await scoredForecasts(nowMs)
  return { updatedAt: nowMs, players: leaderboard(all, nowMs), attribution: ATTRIBUTION }
}

export async function player(wallet, nowMs = now()) {
  const all = await scoredForecasts(nowMs)
  const mine = all.filter((f) => f.wallet === wallet).sort((a, b) => b.blockTimeMs - a.blockTimeMs)
  const ranks = leaderboard(all, nowMs)
  const me = ranks.find((r) => r.wallet === wallet)
  return {
    stats: playerStats(wallet, all, nowMs),
    rank: me?.rank ?? null,
    players: ranks.length,
    playedToday: mine.some((f) => f.day === dayKey(nowMs)),
    history: mine,
    attribution: ATTRIBUTION,
  }
}
