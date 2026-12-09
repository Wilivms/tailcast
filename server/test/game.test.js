import { test } from 'node:test'
import assert from 'node:assert/strict'
import { Keypair, PublicKey, TransactionInstruction, TransactionMessage, VersionedTransaction } from '@solana/web3.js'
import bs58 from 'bs58'

import { dayKey, dayStartMs, roundAssets, ALL_ASSETS, DAY_MS, CONFIDENCE_LEVELS } from '../lib/round.js'
import { decodeMemo, encodeMemo, memoFromLogs, validateForecast } from '../lib/memo.js'
import { brier, points, resolveForecast, dedupeForecasts, streak, leaderboard, playerStats } from '../lib/score.js'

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
  assert.throws(() => validateForecast({ day, picks: picks.slice(1) }))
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
  assert.throws(() => inspectSignedForecast(build('tailcast:1:' + day + ':bonk+75'), { todayKey: day }))
  // flip one byte of the memo after signing -> signature no longer valid
  const raw = Buffer.from(build(memo), 'base64')
  const idx = raw.indexOf(Buffer.from('+75'))
  raw[idx] = '-'.charCodeAt(0)
  assert.throws(() => inspectSignedForecast(raw.toString('base64'), { todayKey: day }), /signature/)
  assert.ok(new PublicKey(ok.player))
  assert.ok(CONFIDENCE_LEVELS.length === 4)
})
