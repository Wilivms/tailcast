import { createMMKV } from 'react-native-mmkv'

import { api, type PlayerResponse, type Today } from '../data-access/api'

// The widget runs in a headless task, so it reads the last connected wallet from local storage.
const storage = createMMKV({ id: 'tailcast-widget' })

export const rememberWallet = (address?: string) => {
  if (address) storage.set('wallet', address)
}

export interface WidgetState {
  now: number
  today: Today | null
  player: PlayerResponse | null
  wallet?: string
}

export async function loadWidgetState(): Promise<WidgetState> {
  const wallet = storage.getString('wallet')
  const [today, player] = await Promise.all([
    api.today().catch(() => null),
    wallet ? api.player(wallet).catch(() => null) : Promise.resolve(null),
  ])
  return { now: Date.now(), player, today, wallet }
}
