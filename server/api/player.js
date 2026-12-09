import { handler, isWallet } from '../lib/http.js'
import { player } from '../lib/game.js'

export default handler(async (req, res) => {
  const wallet = req.query.wallet
  if (!isWallet(wallet)) throw new Error('wallet query parameter is required')
  res.setHeader('Cache-Control', 's-maxage=20, stale-while-revalidate=120')
  return player(wallet)
})
