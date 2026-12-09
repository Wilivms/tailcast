// Local stand-in for Vercel: node dev-server.js  (reads .env.local if present)
import http from 'node:http'
import fs from 'node:fs'
if (fs.existsSync('.env.local')) for (const l of fs.readFileSync('.env.local', 'utf8').split('\n')) { const m = /^([A-Z_]+)=(.*)$/.exec(l); if (m && !process.env[m[1]]) process.env[m[1]] = m[2] }
const routes = ['round', 'today', 'token', 'leaderboard', 'player', 'prepare', 'submit', 'health']
http.createServer(async (req, res) => {
  const url = new URL(req.url, 'http://x')
  const name = url.pathname.replace(/^\/api\//, '')
  if (!routes.includes(name)) { res.statusCode = 404; return res.end('not found') }
  req.query = Object.fromEntries(url.searchParams)
  res.status = (c) => { res.statusCode = c; return res }
  res.json = (o) => { res.setHeader('content-type', 'application/json'); res.end(JSON.stringify(o)) }
  const mod = await import(`./api/${name}.js`)
  return mod.default(req, res)
}).listen(process.env.PORT || 8787, () => console.log('dev server on', process.env.PORT || 8787))
