// POST { wallet, picks: [{ id, up, confidence }] } -> unsigned transaction for the player to sign.
import { body, handler, isWallet } from '../lib/http.js'
import { buildForecastTx } from '../lib/chain.js'
import { now } from '../lib/game.js'
import { dayKey } from '../lib/round.js'

export default handler(async (req) => {
  if (req.method !== 'POST') throw Object.assign(new Error('POST only'), { status: 405 })
  const { wallet, picks } = await body(req)
  if (!isWallet(wallet)) throw new Error('invalid wallet')
  if (!Array.isArray(picks)) throw new Error('picks must be an array')
  const day = dayKey(now())
  const clean = picks.map((p) => ({ confidence: Number(p.confidence), id: String(p.id), up: Boolean(p.up) }))
  const { tx, memo } = await buildForecastTx({ wallet, day, picks: clean })
  return { day, memo, transaction: tx }
})
