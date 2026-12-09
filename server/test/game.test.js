import { test } from 'node:test'
import assert from 'node:assert/strict'
import { Keypair, PublicKey, TransactionInstruction, TransactionMessage, VersionedTransaction } from '@solana/web3.js'
import bs58 from 'bs58'

import { dayKey, dayStartMs, roundAssets, ALL_ASSETS, DAY_MS, CONFIDENCE_LEVELS } from '../lib/round.js'
import { decodeMemo, encodeMemo, memoFromLogs, validateForecast } from '../lib/memo.js'
import { brier, points, resolveForecast, dedupeForecasts, streak, leaderboard, playerStats, crowdSignal, MIN_SCORED_PICKS } from '../lib/score.js'

const HOUR = 3600_000
const START = Date.UTC(2026, 11, 9, 9, 30) // day the tests were written
const ids = new Set(ALL_ASSETS.map((a) => a.id))

function picksFor(day, conf = 75) {
  return roundAssets(day).map((a, i) => ({ id: a.id, up: i % 2 === 0, confidence: conf }))
}

// Flat-then-moving hourly series so outcomes are known in advance.
function series(fromMs, hours, startPrice, perHour) {
  const out = []
  for (let h = 0; h <= hours; h++) out.push([fromMs + h * HOUR, startPrice * (1 + perHour) ** h])
  return out
}

test('scoring: coin flip is 0, perfect is 100, confident miss is negative', () => {
  assert.equal(points(brier(true, 50, true)), 0)
  assert.equal(points(brier(true, 100, true)), 100)
  assert.equal(points(brier(true, 90, true)), 96)
  assert.equal(points(brier(true, 90, false)), -224)
  assert.equal(points(brier(false, 75, false)), 75)
})

test('memo round-trips and is validated', () => {
  const day = dayKey(START)
  const picks = picksFor(day)
  const memo = encodeMemo(day, picks)
  assert.ok(memo.length < 200, 'memo stays short')
  assert.deepEqual(decodeMemo(memo), { day, picks })
  assert.ok(validateForecast(decodeMemo(memo)))
  assert.ok(validateForecast({ day, picks: picks.slice(0, 1) }), 'one pick is enough')
  assert.throws(() => validateForecast({ day, picks: [] }))
  const eleven = Array.from({ length: 11 }, (_, i) => ({ id: `coin-${i}`, up: true, confidence: 65 }))
  assert.throws(() => validateForecast({ day, picks: eleven }), /at most 10/)
  assert.throws(() => validateForecast({ day, picks: [{ id: 'BONK', up: true, confidence: 65 }] }), /bad asset id/)
  assert.throws(() => validateForecast({ day, picks: [...picks.slice(1), { ...picks[1] }] }))
  assert.throws(() => validateForecast({ day, picks: picks.map((p) => ({ ...p, confidence: 50 })) }))
  assert.throws(() => decodeMemo('hello'))
  assert.equal(memoFromLogs([`Program log: Memo (len ${memo.length}): "${memo}"`]), memo)
})

// Advance the clock one day at a time, from today to a month after, as for a real deployment.
test('every day from today to +1 month: round, memo, resolution and streak behave', () => {
  const daysSeen = []
  for (let d = 0; d <= 31; d++) {
    const nowMs = START + d * DAY_MS
    const day = dayKey(nowMs)
    daysSeen.push(day)
    assert.equal(dayKey(dayStartMs(day)), day)
    const assets = roundAssets(day)
    assert.equal(assets.length, 5)
    assert.equal(new Set(assets.map((a) => a.id)).size, 5)
    assert.ok(assets.every((a) => ids.has(a.id)))
    assert.equal(assets.at(-1).id, 'seeker')
    assert.deepEqual(roundAssets(day), assets, 'deterministic')

    const picks = picksFor(day)
    const memo = encodeMemo(day, picks)
    assert.deepEqual(decodeMemo(memo).day, day)

    const f = { wallet: 'W', signature: `s${d}`, blockTimeMs: nowMs, day, picks }
    const s = Object.fromEntries(picks.map((p, i) => [p.id, series(nowMs - 3 * HOUR, 30, 1 + i, 0.001)]))
    assert.equal(resolveForecast(f, s, nowMs + 10 * HOUR).status, 'pending')
    assert.equal(resolveForecast(f, s, nowMs + 24 * HOUR + 30 * 60_000).status, 'pending')
    const r = resolveForecast(f, s, nowMs + 25 * HOUR)
    assert.equal(r.status, 'resolved')
    // all prices went up: "up" picks (even index) are right, "down" picks wrong
    r.picks.forEach((p, i) => assert.equal(p.correct, i % 2 === 0))
    assert.equal(r.points, 3 * 75 + 2 * -125)
  }
  // year boundary is crossed in this window
  assert.ok(daysSeen.includes(20261231) && daysSeen.includes(20270101))
  const lastNow = START + 31 * DAY_MS
  assert.equal(streak(daysSeen, lastNow), 32)
  assert.equal(streak(daysSeen.slice(0, -2), lastNow), 0)
})

test('dedupe keeps the first forecast per wallet per day and rejects back-dated rounds', () => {
  const day = dayKey(START)
  const a = { wallet: 'A', blockTimeMs: START, day, picks: picksFor(day) }
  const a2 = { ...a, blockTimeMs: START + HOUR }
  const stale = { wallet: 'B', blockTimeMs: START + DAY_MS, day, picks: picksFor(day) }
  const out = dedupeForecasts([a2, a, stale])
  assert.equal(out.length, 1)
  assert.equal(out[0].blockTimeMs, START)
})

test('missing price data voids a pick instead of inventing a result', () => {
  const day = dayKey(START)
  const f = { wallet: 'W', blockTimeMs: START, day, picks: picksFor(day) }
  const r = resolveForecast(f, {}, START + 2 * DAY_MS)
  assert.equal(r.status, 'void')
  assert.ok(r.picks.every((p) => p.status === 'void'))
})

test('leaderboard ranks by points then Brier', () => {
  const day = dayKey(START)
  const s = Object.fromEntries(picksFor(day).map((p) => [p.id, series(START - HOUR, 30, 2, 0.001)]))
  const good = resolveForecast({ wallet: 'G', blockTimeMs: START, day, picks: picksFor(day).map((p) => ({ ...p, up: true, confidence: 90 })) }, s, START + 2 * DAY_MS)
  const bad = resolveForecast({ wallet: 'B', blockTimeMs: START, day, picks: picksFor(day).map((p) => ({ ...p, up: false, confidence: 90 })) }, s, START + 2 * DAY_MS)
  const lb = leaderboard([bad, good], START + 2 * DAY_MS)
  assert.deepEqual(lb.map((r) => r.wallet), ['G', 'B'])
  const stats = playerStats('G', [good], START + 2 * DAY_MS)
  assert.equal(stats.hitRate, 1)
  assert.equal(stats.calibration[0].confidence, 90)
})

test('signed forecast inspection accepts a genuine player signature and rejects tampering', async () => {
  const sponsorKp = Keypair.generate()
  process.env.SPONSOR_SECRET_KEY = bs58.encode(sponsorKp.secretKey)
  const { inspectSignedForecast, MEMO_PROGRAM_ID } = await import('../lib/chain.js')
  const playerKp = Keypair.generate()
  const day = dayKey(START)
  const memo = encodeMemo(day, picksFor(day))
  const build = (text, signer = playerKp) => {
    const ix = new TransactionInstruction({
      programId: MEMO_PROGRAM_ID,
      keys: [{ pubkey: signer.publicKey, isSigner: true, isWritable: false }],
      data: Buffer.from(text),
    })
    const msg = new TransactionMessage({ payerKey: sponsorKp.publicKey, recentBlockhash: bs58.encode(Buffer.alloc(32, 7)), instructions: [ix] }).compileToV0Message()
    const tx = new VersionedTransaction(msg)
    tx.sign([signer])
    return Buffer.from(tx.serialize()).toString('base64')
  }
  const ok = inspectSignedForecast(build(memo), { todayKey: day })
  assert.equal(ok.player, playerKp.publicKey.toBase58())
  assert.throws(() => inspectSignedForecast(build(memo), { todayKey: day + 1 }), /closed/)
  assert.throws(() => inspectSignedForecast(build('tailcast:1:' + day + ':bonk+50'), { todayKey: day }))
  // ten on-chain pool picks still fit in one transaction
  const pools = Array.from({ length: 10 }, () => ({ id: `p:${Keypair.generate().publicKey.toBase58()}`, up: false, confidence: 90 }))
  const big = build(encodeMemo(day, pools))
  assert.ok(Buffer.from(big, 'base64').length <= 1232, 'fits the 1232-byte packet limit')
  assert.equal(inspectSignedForecast(big, { todayKey: day }).forecast.picks.length, 10)
  // flip one byte of the memo after signing -> signature no longer valid
  const raw = Buffer.from(build(memo), 'base64')
  const idx = raw.indexOf(Buffer.from('+75'))
  raw[idx] = '-'.charCodeAt(0)
  assert.throws(() => inspectSignedForecast(raw.toString('base64'), { todayKey: day }), /signature/)
  assert.ok(new PublicKey(ok.player))
  assert.ok(CONFIDENCE_LEVELS.length === 4)
})

test('pool picks round-trip through the memo', () => {
  const day = dayKey(START)
  const pool = 'FktzPPXejbQLNhbBQdqJyJbhmwMmcykzzMuLBpk5X7Gb'
  const picks = [{ id: `p:${pool}`, up: true, confidence: 55 }, { id: 'seeker', up: false, confidence: 90 }, { id: 'dogwifcoin', up: true, confidence: 65 }]
  const back = decodeMemo(encodeMemo(day, picks))
  assert.deepEqual(back.picks, picks)
  assert.ok(validateForecast(back))
})

test('leaderboard ranks by average points and keeps players under the minimum as provisional', () => {
  const series = (id) => [[START - HOUR, 1], [START + 25 * HOUR, 2]] // every asset went up
  const mk = (wallet, n, d, conf, up = true) => {
    const day = dayKey(START + d * DAY_MS)
    const picks = Array.from({ length: n }, (_, i) => ({ id: `c${i}`, up, confidence: conf }))
    const t = START + d * DAY_MS
    const s = Object.fromEntries(picks.map((p) => [p.id, [[t - HOUR, 1], [t + 25 * HOUR, 2]]]))
    return resolveForecast({ wallet, signature: wallet + d, blockTimeMs: t, day, picks }, s, START + 40 * DAY_MS)
  }
  // A: 10 calls at 90% right (mean 96). B: 20 calls at 65% right (mean 51, more total points). C: 3 calls at 90% (provisional).
  const all = [mk('A', 10, 0, 90), mk('B', 10, 0, 65), mk('B', 10, 1, 65), mk('C', 3, 0, 90)]
  const lb = leaderboard(all, START + 40 * DAY_MS)
  assert.deepEqual(lb.map((r) => r.wallet), ['A', 'B', 'C'])
  assert.equal(lb[0].meanPoints, 96)
  assert.ok(lb[1].points > lb[0].points, 'B has more total points but ranks lower')
  assert.equal(lb[2].qualified, false)
  assert.equal(MIN_SCORED_PICKS, 10)
  void series
})

test('crowd signal needs at least 3 calls and weights calibrated players', () => {
  const day = dayKey(START + 5 * DAY_MS)
  const t = START + 5 * DAY_MS
  const f = (wallet, up, conf) => ({ wallet, signature: wallet + 'x', blockTimeMs: t, day, picks: [{ id: 'bonk', up, confidence: conf }], status: 'pending' })
  const two = crowdSignal([f('a', true, 90), f('b', true, 90)], day, t)
  assert.equal(two.bonk, undefined)
  const three = crowdSignal([f('a', true, 90), f('b', true, 90), f('c', false, 90)], day, t)
  assert.equal(three.bonk.calls, 3)
  assert.equal(three.bonk.upPct, 63) // (0.9 + 0.9 + 0.1) / 3
  assert.equal(three.bonk.calibratedUpPct, null) // nobody has a track record yet
})
