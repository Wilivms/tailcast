// GET ?address=<mint>&pool=<pool> -> safety facts for an on-chain token, plus the pool's 7-day sparkline.
import { handler } from '../lib/http.js'
import { poolSparkline, tokenSecurity } from '../lib/coingecko.js'

const ADDR = /^[1-9A-HJ-NP-Za-km-z]{32,44}$/

export default handler(async (req, res) => {
  const address = String(req.query.address || '')
  const pool = String(req.query.pool || '')
  if (!ADDR.test(address)) throw new Error('address query parameter is required')
  const [security, sparkline] = await Promise.all([
    tokenSecurity(address),
    ADDR.test(pool) ? poolSparkline(pool).catch(() => []) : Promise.resolve([]),
  ])
  res.setHeader('Cache-Control', 's-maxage=1800, stale-while-revalidate=86400')
  return { ...security, sparkline }
})
