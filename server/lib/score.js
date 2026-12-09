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

export const MIN_SCORED_PICKS = 10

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
    scoredPicks: picks.length,
    meanPoints: picks.length ? Math.round((picks.reduce((s, p) => s + p.points, 0) / picks.length) * 10) / 10 : null,
    brier: picks.length ? picks.reduce((s, p) => s + p.brier, 0) / picks.length : null,
    hitRate: picks.length ? picks.filter((p) => p.correct).length / picks.length : null,
    streak: streak(
      mine.map((f) => f.day),
      nowMs,
    ),
    calibration: calibration(resolved),
  }
}

/**
 * Ranked by average points per scored call, so playing more calls is not an advantage by itself.
 * Players with fewer than MIN_SCORED_PICKS scored calls are listed after the ranked ones, as provisional.
 */
export function leaderboard(forecasts, nowMs) {
  const wallets = [...new Set(forecasts.map((f) => f.wallet))]
  const rows = wallets.map((w) => {
    const { calibration: _c, ...s } = playerStats(w, forecasts, nowMs)
    return { ...s, qualified: s.scoredPicks >= MIN_SCORED_PICKS }
  })
  const byMean = (a, b) => (b.meanPoints ?? -1e9) - (a.meanPoints ?? -1e9) || (a.brier ?? 1) - (b.brier ?? 1) || b.forecasts - a.forecasts
  const ranked = rows.filter((r) => r.qualified).sort(byMean)
  const provisional = rows.filter((r) => !r.qualified).sort(byMean)
  return [...ranked, ...provisional].map((r, i) => ({ rank: i + 1, ...r }))
}

/**
 * Crowd signal for each asset of the day: share of calls that say "higher",
 * and the same share among calibrated players (weighted by how much better than a coin flip they are).
 */
export function crowdSignal(forecasts, day, nowMs, minCalls = 3) {
  const skill = {}
  for (const w of new Set(forecasts.map((f) => f.wallet))) {
    const s = playerStats(w, forecasts, nowMs)
    if (s.scoredPicks >= MIN_SCORED_PICKS && s.brier != null && s.brier < 0.25) skill[w] = 0.25 - s.brier
  }
  const agg = {}
  for (const f of forecasts) {
    if (f.day !== day) continue
    for (const p of f.picks) {
      const a = (agg[p.id] ||= { id: p.id, calls: 0, up: 0, wUp: 0, w: 0, calibratedCalls: 0 })
      const pUp = p.up ? p.confidence / 100 : 1 - p.confidence / 100
      a.calls++
      a.up += pUp
      if (skill[f.wallet]) {
        a.calibratedCalls++
        a.w += skill[f.wallet]
        a.wUp += skill[f.wallet] * pUp
      }
    }
  }
  const out = {}
  for (const a of Object.values(agg)) {
    if (a.calls < minCalls) continue
    out[a.id] = {
      calls: a.calls,
      upPct: Math.round((a.up / a.calls) * 100),
      calibratedCalls: a.calibratedCalls,
      calibratedUpPct: a.w > 0 ? Math.round((a.wUp / a.w) * 100) : null,
    }
  }
  return out
}

export function describeAsset(id) {
  return ASSET_BY_ID[id] || { id, symbol: id.toUpperCase(), name: id, kind: 'token' }
}
