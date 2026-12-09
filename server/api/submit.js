// POST { transaction } (signed by the player) -> sponsor co-signs, sends to devnet, returns the signature.
import { body, handler } from '../lib/http.js'
import { cosignAndSend, inspectSignedForecast, readForecasts } from '../lib/chain.js'
import { now } from '../lib/game.js'
import { dayKey } from '../lib/round.js'

export default handler(async (req) => {
  if (req.method !== 'POST') throw Object.assign(new Error('POST only'), { status: 405 })
  const { transaction } = await body(req)
  if (typeof transaction !== 'string') throw new Error('transaction (base64) is required')
  const todayKey = dayKey(now())
  const { tx, player, forecast, memo } = inspectSignedForecast(transaction, { todayKey })
  const existing = await readForecasts({ max: 1000 })
  if (existing.some((f) => f.wallet === player && f.day === todayKey)) {
    throw Object.assign(new Error('you already played this round, come back tomorrow'), { status: 409 })
  }
  const signature = await cosignAndSend(tx)
  return { signature, player, day: forecast.day, memo, cluster: 'devnet' }
})
