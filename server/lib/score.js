// Scoring. Pure functions only (no I/O), so they can be tested at any simulated date.
//
// For each pick the player states a probability that the price goes up:
//   p_up = confidence        if they picked "up"
//   p_up = 1 - confidence    if they picked "down"
// Outcome o = 1 if the price 24 h later is higher than at commit time, else 0.
// Brier score b = (p_up - o)^2, between 0 (perfect) and 1 (confidently wrong).
// Points = round(100 * (1 - 4b)): +100 when right at 100 %, 0 for a coin flip at 50 %,
// and below zero when confidently wrong. Overconfidence costs more than it earns,
// so the best strategy is to be honest about how sure you are.

import { RESOLUTION_MS, ASSET_BY_ID, dayKey } from './round.js'

export function brier(up, confidencePct, wentUp) {
  const pUp = up ? confidencePct / 100 : 1 - confidencePct / 100
  const o = wentUp ? 1 : 0
  return (pUp - o) ** 2
}

export function points(b) {
  return Math.round(100 * (1 - 4 * b))
}

/** Nearest point of a [ms, price] series to a timestamp, if within maxGapMs. */
export function priceAt(series, ms, maxGapMs = 90 * 60 * 1000) {
  let best = null
  for (const [t, p] of series) {
    if (best === null || Math.abs(t - ms) < Math.abs(best[0] - ms)) best = [t, p]
  }
  if (!best || Math.abs(best[0] - ms) > maxGapMs) return null
  return best[1]
}

/**
 * Resolves one forecast.
 * forecast: { wallet, signature, blockTimeMs, day, picks }
 * seriesById: { [coinId]: [[ms, price], ...] }
 * Returns the forecast with status 'pending' | 'resolved' | 'void' and per-pick results.
 */
export function resolveForecast(forecast, seriesById, nowMs) {
  const resolveAt = forecast.blockTimeMs + RESOLUTION_MS
  if (nowMs < resolveAt + 60 * 60 * 1000) {
    return { ...forecast, resolveAt, status: 'pending', picks: forecast.picks.map((p) => ({ ...p })) }
  }
  let total = 0
  let brierSum = 0
  let counted = 0
  const picks = forecast.picks.map((p) => {
    const series = seriesById[p.id] || []
    const start = priceAt(series, forecast.blockTimeMs)
    const end = priceAt(series, resolveAt)
    if (start == null || end == null || start === end) {
      return { ...p, start, end, status: 'void' }
    }
    const wentUp = end > start
    const b = brier(p.up, p.confidence, wentUp)
    const pts = points(b)
    total += pts
    brierSum += b
    counted++
    return { ...p, start, end, wentUp, correct: wentUp === p.up, brier: b, points: pts, status: 'resolved' }
  })
  return {
    ...forecast,
    resolveAt,
    status: counted ? 'resolved' : 'void',
    picks,
    points: total,
    brier: counted ? brierSum / counted : null,
  }
}

/** Keeps the first forecast per wallet per round, and only those committed during their own round. */
export function dedupeForecasts(forecasts) {
  const sorted = [...forecasts].sort((a, b) => a.blockTimeMs - b.blockTimeMs)
  const seen = new Set()
  const out = []
  for (const f of sorted) {
    if (dayKey(f.blockTimeMs) !== f.day) continue
    const k = `${f.wallet}:${f.day}`
    if (seen.has(k)) continue
    seen.add(k)
    out.push(f)
  }
  return out
}

/** Consecutive UTC days with a forecast, ending today or yesterday. */
export function streak(days, nowMs) {
  const set = new Set(days)
  let d = new Date(nowMs)
  let key = dayKey(d.getTime())
  if (!set.has(key)) {
    d = new Date(nowMs - 24 * 60 * 60 * 1000)
    key = dayKey(d.getTime())
    if (!set.has(key)) return 0
  }
  let n = 0
  let t = d.getTime()
  while (set.has(dayKey(t))) {
    n++
    t -= 24 * 60 * 60 * 1000
  }
  return n
}

/** Calibration buckets: for each confidence level, how often the player was right. */
export function calibration(resolvedForecasts) {
  const buckets = {}
  for (const f of resolvedForecasts) {
    for (const p of f.picks) {
      if (p.status !== 'resolved') continue
      const b = (buckets[p.confidence] ||= { confidence: p.confidence, n: 0, hits: 0 })
      b.n++
      if (p.correct) b.hits++
    }
  }
  return Object.values(buckets)
    .sort((a, b) => a.confidence - b.confidence)
    .map((b) => ({ ...b, hitRate: b.hits / b.n }))
}

export function playerStats(wallet, forecasts, nowMs) {
  const mine = forecasts.filter((f) => f.wallet === wallet)
  const resolved = mine.filter((f) => f.status === 'resolved')
  const picks = resolved.flatMap((f) => f.picks.filter((p) => p.status === 'resolved'))
  return {
    wallet,
    forecasts: mine.length,
    resolved: resolved.length,
    pending: mine.filter((f) => f.status === 'pending').length,
    points: resolved.reduce((s, f) => s + f.points, 0),
    brier: picks.length ? picks.reduce((s, p) => s + p.brier, 0) / picks.length : null,
    hitRate: picks.length ? picks.filter((p) => p.correct).length / picks.length : null,
    streak: streak(
      mine.map((f) => f.day),
      nowMs,
    ),
    calibration: calibration(resolved),
  }
}

export function leaderboard(forecasts, nowMs) {
  const wallets = [...new Set(forecasts.map((f) => f.wallet))]
  return wallets
    .map((w) => playerStats(w, forecasts, nowMs))
    .sort((a, b) => b.points - a.points || (a.brier ?? 1) - (b.brier ?? 1))
    .map(({ calibration: _c, ...s }, i) => ({ rank: i + 1, ...s }))
}

export function describeAsset(id) {
  return ASSET_BY_ID[id] || { id, symbol: id.toUpperCase(), name: id, kind: 'token' }
}
