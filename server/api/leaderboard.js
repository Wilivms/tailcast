import { handler } from '../lib/http.js'
import { board } from '../lib/game.js'

export default handler(async (req, res) => {
  res.setHeader('Cache-Control', 's-maxage=30, stale-while-revalidate=60')
  return board()
})
