// On-chain format of a forecast, written in the Memo program so anyone can read it in an explorer:
//   tailcast:1:20261209:bonk+75,dogwifcoin-55,raydium+65,nvidia-xstock-90,seeker+75
// "+" means the player expects the price to be higher 24 h after the transaction, "-" lower.
// The number is the player's confidence in that direction, in percent.

import { CONFIDENCE_LEVELS } from './round.js'

export const MAX_PICKS = 10
// A pick is a Coingecko coin id ("bonk") or a Solana pool for on-chain long-tail tokens ("p:<pool address>").
export const PICK_ID = /^(?:[a-z0-9][a-z0-9-]{0,60}|p:[1-9A-HJ-NP-Za-km-z]{32,44})$/

export const MEMO_PREFIX = 'tailcast:1:'

export function encodeMemo(day, picks) {
  const body = picks.map((p) => `${p.id}${p.up ? '+' : '-'}${p.confidence}`).join(',')
  return `${MEMO_PREFIX}${day}:${body}`
}

/** Returns { day, picks } or throws with a readable reason. */
export function decodeMemo(text) {
  if (typeof text !== 'string' || !text.startsWith(MEMO_PREFIX)) throw new Error('not a Tailcast memo')
  const rest = text.slice(MEMO_PREFIX.length)
  const sep = rest.indexOf(':')
  if (sep < 0) throw new Error('missing round')
  const day = Number(rest.slice(0, sep))
  if (!Number.isInteger(day) || day < 20260101 || day > 20991231) throw new Error('bad round')
  const picks = rest
    .slice(sep + 1)
    .split(',')
    .map((part) => {
      const m = /^(p:[1-9A-HJ-NP-Za-km-z]{32,44}|[a-z0-9-]+?)([+-])(\d{2})$/.exec(part)
      if (!m) throw new Error(`bad pick "${part}"`)
      return { id: m[1], up: m[2] === '+', confidence: Number(m[3]) }
    })
  return { day, picks }
}

/** Checks a forecast: 1 to 10 distinct picks, allowed confidence levels. Throws on the first problem. */
export function validateForecast({ day, picks }) {
  if (!Number.isInteger(day)) throw new Error('bad round')
  if (!Array.isArray(picks) || picks.length < 1) throw new Error('pick at least one asset')
  if (picks.length > MAX_PICKS) throw new Error(`at most ${MAX_PICKS} picks a day`)
  const seen = new Set()
  for (const p of picks) {
    if (!PICK_ID.test(p.id)) throw new Error(`bad asset id "${p.id}"`)
    if (seen.has(p.id)) throw new Error(`${p.id} picked twice`)
    if (!CONFIDENCE_LEVELS.includes(p.confidence)) throw new Error(`confidence ${p.confidence} not allowed`)
    seen.add(p.id)
  }
  return true
}

/** Extracts the memo text from a transaction's log messages. */
export function memoFromLogs(logs = []) {
  for (const line of logs) {
    const m = /^Program log: Memo \(len \d+\): "(.*)"$/.exec(line)
    if (m && m[1].startsWith(MEMO_PREFIX)) return m[1]
  }
  return null
}
