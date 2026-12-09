import { handler } from '../lib/http.js'
import { sponsorAddress, RPC_URL } from '../lib/chain.js'
import { plan } from '../lib/coingecko.js'
import { now } from '../lib/game.js'

export default handler(async () => ({ ok: true, now: now(), sponsor: sponsorAddress().toBase58(), coingeckoPlan: plan, rpc: RPC_URL.includes('devnet') ? 'devnet' : 'custom' }))
