export function cors(res) {
  res.setHeader('Access-Control-Allow-Origin', '*')
  res.setHeader('Access-Control-Allow-Methods', 'GET,POST,OPTIONS')
  res.setHeader('Access-Control-Allow-Headers', 'content-type')
}

export function handler(fn) {
  return async (req, res) => {
    cors(res)
    if (req.method === 'OPTIONS') return res.status(204).end()
    try {
      const out = await fn(req, res)
      if (out !== undefined && !res.headersSent) res.status(200).json(out)
    } catch (e) {
      const status = e.status || 400
      // Never let a CDN keep an error around.
      if (!res.headersSent) res.setHeader('Cache-Control', 'no-store')
      res.status(status).json({ error: e.message || String(e) })
    }
  }
}

export async function body(req) {
  if (req.body && typeof req.body === 'object') return req.body
  if (typeof req.body === 'string') return JSON.parse(req.body)
  const chunks = []
  for await (const c of req) chunks.push(c)
  return JSON.parse(Buffer.concat(chunks).toString('utf8') || '{}')
}

export function isWallet(s) {
  return typeof s === 'string' && /^[1-9A-HJ-NP-Za-km-z]{32,44}$/.test(s)
}
