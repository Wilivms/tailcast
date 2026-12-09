import { handler } from '../lib/http.js'
import { currentRound } from '../lib/game.js'

export default handler(async (req, res) => {
  res.setHeader('Cache-Control', 's-maxage=60, stale-while-revalidate=300')
  return currentRound()
})
