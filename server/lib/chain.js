// Solana side. Forecasts are Memo-program transactions on devnet, signed by the player.
// The fee is paid by a sponsor key held here, so players don't need SOL to play.
// Every forecast therefore touches the sponsor address, which makes the full game history
// readable from the chain alone: getSignaturesForAddress(sponsor) is the leaderboard's source of truth.

import {
  Connection,
  Keypair,
  PublicKey,
  TransactionMessage,
  VersionedTransaction,
  TransactionInstruction,
} from '@solana/web3.js'
import bs58 from 'bs58'
import nacl from 'tweetnacl'

import { decodeMemo, encodeMemo, memoFromLogs, validateForecast } from './memo.js'

export const MEMO_PROGRAM_ID = new PublicKey('MemoSq4gqABAXKb96qnH8TysNcWxMyWCqXgDLGmfcHr')
export const RPC_URL = process.env.SOLANA_RPC_URL || 'https://api.devnet.solana.com'
export const connection = new Connection(RPC_URL, 'confirmed')

export function sponsor() {
  const secret = process.env.SPONSOR_SECRET_KEY
  if (!secret) throw new Error('SPONSOR_SECRET_KEY is not set')
  return Keypair.fromSecretKey(bs58.decode(secret))
}

export function sponsorAddress() {
  if (process.env.SPONSOR_PUBLIC_KEY) return new PublicKey(process.env.SPONSOR_PUBLIC_KEY)
  return sponsor().publicKey
}

/** Builds the unsigned forecast transaction: sponsor pays, player signs the memo. */
export async function buildForecastTx({ wallet, day, picks }) {
  validateForecast({ day, picks })
  const player = new PublicKey(wallet)
  const memo = encodeMemo(day, picks)
  const ix = new TransactionInstruction({
    programId: MEMO_PROGRAM_ID,
    keys: [{ pubkey: player, isSigner: true, isWritable: false }],
    data: Buffer.from(memo, 'utf8'),
  })
  const { blockhash, lastValidBlockHeight } = await connection.getLatestBlockhash('confirmed')
  const message = new TransactionMessage({
    payerKey: sponsorAddress(),
    recentBlockhash: blockhash,
    instructions: [ix],
  }).compileToV0Message()
  const tx = new VersionedTransaction(message)
  return { tx: Buffer.from(tx.serialize()).toString('base64'), memo, lastValidBlockHeight }
}

/**
 * Checks a transaction signed by the player before the sponsor co-signs it:
 * it must be exactly one memo instruction, paid by the sponsor, signed by the player,
 * with a valid forecast for the current round.
 */
export function inspectSignedForecast(base64, { todayKey }) {
  const tx = VersionedTransaction.deserialize(Buffer.from(base64, 'base64'))
  const msg = tx.message
  const keys = msg.staticAccountKeys
  if (!keys[0].equals(sponsorAddress())) throw new Error('fee payer must be the Tailcast sponsor')
  if (msg.compiledInstructions.length !== 1) throw new Error('expected exactly one instruction')
  if (msg.addressTableLookups.length) throw new Error('lookup tables not allowed')
  const ix = msg.compiledInstructions[0]
  if (!keys[ix.programIdIndex].equals(MEMO_PROGRAM_ID)) throw new Error('only the Memo program is allowed')
  if (ix.accountKeyIndexes.length !== 1) throw new Error('memo must have exactly one signer')
  const playerIndex = ix.accountKeyIndexes[0]
  if (playerIndex === 0 || playerIndex >= msg.header.numRequiredSignatures) throw new Error('player must sign')
  const player = keys[playerIndex]
  const sig = tx.signatures[playerIndex]
  if (!sig || sig.every((b) => b === 0)) throw new Error('missing player signature')
  if (!nacl.sign.detached.verify(msg.serialize(), sig, player.toBytes())) throw new Error('bad player signature')
  const memo = Buffer.from(ix.data).toString('utf8')
  const forecast = decodeMemo(memo)
  validateForecast(forecast)
  if (forecast.day !== todayKey) throw new Error(`round ${forecast.day} is closed, today is ${todayKey}`)
  return { tx, player: player.toBase58(), forecast, memo }
}

export async function cosignAndSend(tx) {
  tx.sign([sponsor()])
  const signature = await connection.sendRawTransaction(tx.serialize(), { skipPreflight: false, maxRetries: 3 })
  const latest = await connection.getLatestBlockhash('confirmed')
  await connection.confirmTransaction({ signature, ...latest }, 'confirmed')
  return signature
}

const txCache = new Map()
let recent = { at: 0, value: null }
let inflight = null

const sleep = (ms) => new Promise((r) => setTimeout(r, ms))

/** One getTransaction with backoff: the public devnet RPC rate-limits this method hard. */
async function fetchTx(signature) {
  for (let attempt = 0; attempt < 5; attempt++) {
    try {
      return await connection.getTransaction(signature, { commitment: 'confirmed', maxSupportedTransactionVersion: 0 })
    } catch (e) {
      if (!/429|Too many requests/i.test(String(e?.message))) throw e
      await sleep(400 * 2 ** attempt + Math.random() * 200)
    }
  }
  return undefined
}

/**
 * Reads every forecast ever sent (newest first), following pagination.
 * Transactions never change once confirmed, so each one is fetched once per server instance;
 * the whole list is reused for 15 s and concurrent callers share one read.
 */
export async function readForecasts(opts) {
  if (recent.value && Date.now() - recent.at < 15_000) return recent.value
  if (!inflight) {
    inflight = readForecastsUncached(opts)
      .then((v) => {
        recent = { at: Date.now(), value: v }
        return v
      })
      .catch((e) => {
        if (recent.value) return recent.value // serve the last good read rather than fail
        throw e
      })
      .finally(() => {
        inflight = null
      })
  }
  return inflight
}

async function readForecastsUncached({ max = 2000 } = {}) {
  const address = sponsorAddress()
  const sigs = []
  let before
  while (sigs.length < max) {
    const page = await connection.getSignaturesForAddress(address, { before, limit: 1000 }, 'confirmed')
    if (!page.length) break
    // The signature list already carries the memo text, so funding transfers and other noise are skipped
    // without fetching their transactions. Self-paid forecasts also carry a memo.
    sigs.push(...page.filter((s) => !s.err && (s.memo == null || s.memo.includes('tailcast:'))))
    before = page[page.length - 1].signature
    if (page.length < 1000) break
  }
  const forecasts = []
  const missing = sigs.filter((s) => !txCache.has(s.signature))
  // Two at a time keeps us under the public RPC's per-method limit.
  for (let i = 0; i < missing.length; i += 2) {
    const batch = missing.slice(i, i + 2)
    const txs = await Promise.all(batch.map((s) => fetchTx(s.signature)))
    txs.forEach((t, j) => {
      if (t) txCache.set(batch[j].signature, t)
    })
  }
  for (const s of sigs) {
    const t = txCache.get(s.signature)
    if (!t || !t.blockTime) continue
    const memo = memoFromLogs(t.meta?.logMessages)
    if (!memo) continue
    let parsed
    try {
      parsed = decodeMemo(memo)
      validateForecast(parsed)
    } catch {
      continue
    }
    const keys = t.transaction.message.staticAccountKeys || t.transaction.message.accountKeys
    // The player is the signer that is not the sponsor (sponsored path), or the fee payer (self-paid path).
    const sponsorKey = address.toBase58()
    const signers = keys
      .slice(0, t.transaction.message.header.numRequiredSignatures)
      .filter((k) => k.toBase58() !== sponsorKey)
    if (!signers.length) continue
    forecasts.push({
      wallet: signers[0].toBase58(),
      signature: s.signature,
      blockTimeMs: t.blockTime * 1000,
      day: parsed.day,
      picks: parsed.picks,
    })
  }
  return forecasts
}
