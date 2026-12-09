import { handler } from '../lib/http.js'
import { board } from '../lib/game.js'

export default handler(async (req, res) => {
  res.setHeader('Cache-Control', 's-maxage=60, stale-while-revalidate=600')
  return board()
})
