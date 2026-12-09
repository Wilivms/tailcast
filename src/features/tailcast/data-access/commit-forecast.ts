import {
  AccountRole,
  address,
  getBase64Decoder,
  getBase64Encoder,
  getTransactionDecoder,
  getTransactionEncoder,
  type Instruction,
  type Transaction,
} from '@solana/kit'
import type { Account, useMobileWallet } from '@wallet-ui/react-native-kit'

import { api, type Pick } from './api'

type Wallet = ReturnType<typeof useMobileWallet>

const MEMO_PROGRAM = address('MemoSq4gqABAXKb96qnH8TysNcWxMyWCqXgDLGmfcHr')
const SYSTEM_PROGRAM = address('11111111111111111111111111111111')

export interface CommitResult {
  signature: string
  memo: string
  sponsored: boolean
}

/**
 * Locks a forecast on Solana devnet.
 *
 * Sponsored path (default): the server builds a Memo transaction whose fee payer is the Tailcast
 * sponsor; the wallet signs it through Mobile Wallet Adapter; the server checks the signature and
 * the forecast, co-signs as fee payer and sends it. The player needs no SOL.
 *
 * Fallback: if the sponsor is unavailable, the player pays the fee themselves with the same memo,
 * plus a 0-lamport transfer that tags the sponsor address so the forecast still shows up in the
 * on-chain game history.
 */
export async function commitForecast({
  account,
  picks,
  sponsor,
  wallet,
}: {
  account: Account
  picks: Pick[]
  sponsor: string
  wallet: Wallet
}): Promise<CommitResult> {
  let prepared: { memo: string; transaction: string }
  try {
    prepared = await api.prepare(account.address, picks)
  } catch (error) {
    if (isRuleError(error)) throw error
    return selfPaid({ account, memoText: null, picks, sponsor, wallet })
  }

  const bytes = getBase64Encoder().encode(prepared.transaction)
  const unsigned = getTransactionDecoder().decode(bytes) as Transaction
  const signed = await wallet.signTransactions(unsigned)
  const base64 = getBase64Decoder().decode(getTransactionEncoder().encode(signed))
  try {
    const { signature } = await api.submit(base64)
    return { memo: prepared.memo, signature, sponsored: true }
  } catch (error) {
    if (isRuleError(error)) throw error
    return selfPaid({ account, memoText: prepared.memo, picks, sponsor, wallet })
  }
}

function isRuleError(error: unknown) {
  const msg = error instanceof Error ? error.message : String(error)
  return /already played|closed|not in round|expected \d+ picks|confidence|picked twice|bad player signature/.test(msg)
}

async function selfPaid({
  account,
  memoText,
  picks,
  sponsor,
  wallet,
}: {
  account: Account
  memoText: string | null
  picks: Pick[]
  sponsor: string
  wallet: Wallet
}): Promise<CommitResult> {
  const memo = memoText ?? buildMemo(picks)
  const memoIx: Instruction = {
    accounts: [{ address: account.address, role: AccountRole.READONLY_SIGNER }],
    data: new TextEncoder().encode(memo),
    programAddress: MEMO_PROGRAM,
  }
  // System Program transfer of 0 lamports: instruction index 2, then u64 amount.
  const data = new Uint8Array(12)
  data[0] = 2
  const tagIx: Instruction = {
    accounts: [
      { address: account.address, role: AccountRole.WRITABLE_SIGNER },
      { address: address(sponsor), role: AccountRole.WRITABLE },
    ],
    data,
    programAddress: SYSTEM_PROGRAM,
  }
  const signature = await wallet.sendTransactions([memoIx, tagIx])
  return { memo, signature, sponsored: false }
}

function utcDayKey(ms: number) {
  const d = new Date(ms)
  return d.getUTCFullYear() * 10000 + (d.getUTCMonth() + 1) * 100 + d.getUTCDate()
}

export function buildMemo(picks: Pick[], nowMs = Date.now()) {
  return `tailcast:1:${utcDayKey(nowMs)}:${picks.map((p) => `${p.id}${p.up ? '+' : '-'}${p.confidence}`).join(',')}`
}
