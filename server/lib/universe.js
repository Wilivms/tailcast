// The playable universe: about 100 assets grouped in decks, rebuilt from Coingecko categories
// and from today's trending Solana pools. Players pick a deck (easy mode) or hand-pick assets (pro mode).

import { categoryMarkets, markets, trendingSolanaPools } from './coingecko.js'

export const MAX_PICKS = 10
export const DECK_SIZES = [3, 5, 10]

const STABLE = new Set(['USDC', 'USDT', 'PYUSD', 'USDE', 'USDS', 'DAI', 'FDUSD', 'USDG', 'EURC', 'USD1', 'USDY', 'SUSDE'])
const isStable = (m) => STABLE.has(m.symbol) || (m.price > 0.97 && m.price < 1.03 && Math.abs(m.change7d ?? 0) < 1)
const isWrappedOrStaked = (m) => /staked|wrapped|bridged|jito staked|liquid staking|msol|jitosol|bsol|inf\b/i.test(m.name) || /SOL$/.test(m.symbol) && m.symbol !== 'SOL'

export const DECKS = [
  { id: 'memes', name: 'Memecoins', blurb: 'Solana memes, from dog coins to cat coins.' },
  { id: 'solana', name: 'Solana & Seeker', blurb: 'SOL, DeFi blue chips and SKR, the Seeker token.' },
  { id: 'depin', name: 'DePIN', blurb: 'Real-world networks running on Solana.' },
  { id: 'ai', name: 'AI agents', blurb: 'Agent tokens and AI memes.' },
  { id: 'stocks', name: 'Stocks & gold', blurb: 'Tokenized equities and gold, trading around the clock.' },
  { id: 'trending', name: 'Trending on-chain', blurb: 'Today’s hottest Solana pools. The real long tail, with a safety check.' },
]

// Hand-picked Solana-native projects; the category also holds bridged and multichain tokens.
const AI_CORE = ['elizaos', 'ai16z', 'griffain', 'swarms', 'zerebro', 'arc', 'act-i-the-ai-prophecy', 'goatseus-maximus', 'cookie', 'virtuals-protocol', 'aixbt', 'fartcoin']
const SOLANA_CORE = ['seeker', 'solana', 'jupiter-exchange-solana', 'jito-governance-token', 'raydium', 'orca', 'drift-protocol', 'kamino', 'meteora', 'pyth-network', 'wormhole', 'pump-fun', 'metaplex', 'tensor', 'marinade', 'sanctum-2', 'solayer', 'sonic-svm', 'parcl', 'zeta']

let memo = { at: 0, value: null }

/** Builds the universe. Cached 10 minutes per server instance. */
export async function universe() {
  if (memo.value && Date.now() - memo.at < 10 * 60_000) return memo.value
  const [sol, solanaCore, aiCore, memes, depin, ai, aiMemes, stocks, gold, trending] = await Promise.all([
    categoryMarkets('solana-ecosystem', 250),
    markets(SOLANA_CORE),
    markets(AI_CORE).catch(() => []),
    categoryMarkets('solana-meme-coins', 30),
    categoryMarkets('depin', 100),
    categoryMarkets('ai-agents', 100),
    categoryMarkets('ai-meme-coins', 100),
    categoryMarkets('xstocks-ecosystem', 30),
    categoryMarkets('tokenized-gold', 5),
    trendingSolanaPools().catch(() => []),
  ])
  const solIds = new Set(sol.map((m) => m.id))
  const clean = (list) => list.filter((m) => m.price && !isStable(m) && !isWrappedOrStaked(m))
  const take = (list, n, exclude = new Set()) => {
    const out = []
    for (const m of clean(list)) {
      if (out.length >= n) break
      if (exclude.has(m.id) || out.some((x) => x.id === m.id)) continue
      out.push(m)
    }
    return out
  }
  const memeDeck = take(memes, 20)
  const memeIds = new Set(memeDeck.map((m) => m.id))
  const depinDeck = take(depin.filter((m) => solIds.has(m.id)), 12)
  const aiDeck = take([...aiCore, ...ai, ...aiMemes].filter((m) => solIds.has(m.id) || AI_CORE.includes(m.id)).sort((a, b) => (b.marketCap ?? 0) - (a.marketCap ?? 0)), 12, memeIds)
  const taken = new Set([...memeIds, ...depinDeck.map((m) => m.id), ...aiDeck.map((m) => m.id)])
  const byId = Object.fromEntries(solanaCore.map((m) => [m.id, m]))
  const solanaDeck = SOLANA_CORE.map((id) => byId[id])
    .filter(Boolean)
    .filter((m) => !taken.has(m.id))
    .map((m) => (m.id === 'seeker' ? { ...m, symbol: 'SKR', name: 'Seeker' } : m))
  const stockDeck = [...take(stocks, 14), ...take(gold, 2)]
  const trendingDeck = dedupeBy(
    trending.filter((p) => p.liquidityUsd >= 20_000 && p.price > 0 && p.tokenAddress),
    (p) => p.tokenAddress,
  ).slice(0, 20)

  const tag = (deck, list) => list.map((m) => ({ ...m, deck, kind: deck }))
  const decks = {
    memes: tag('memes', memeDeck),
    solana: tag('solana', solanaDeck),
    depin: tag('depin', depinDeck),
    ai: tag('ai', aiDeck),
    stocks: tag('stocks', stockDeck),
    trending: tag('trending', trendingDeck),
  }
  const assets = Object.values(decks).flat()
  const value = {
    updatedAt: Date.now(),
    maxPicks: MAX_PICKS,
    deckSizes: DECK_SIZES,
    decks: DECKS.map((d) => ({ ...d, count: decks[d.id].length, ids: decks[d.id].map((a) => a.id) })),
    assets,
  }
  memo = { at: Date.now(), value }
  return value
}

function dedupeBy(list, key) {
  const seen = new Set()
  return list.filter((x) => {
    const k = key(x)
    if (seen.has(k)) return false
    seen.add(k)
    return true
  })
}
