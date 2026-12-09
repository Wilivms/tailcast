import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useMobileWallet } from '@wallet-ui/react-native-kit'

import { api, type Pick } from './api'
import { commitForecast } from './commit-forecast'
import { scheduleForecastNotifications } from './notifications'

export function useRound() {
  return useQuery({ queryFn: api.round, queryKey: ['tailcast', 'round'], refetchInterval: 60_000, staleTime: 30_000 })
}

export function useToday() {
  return useQuery({ queryFn: api.today, queryKey: ['tailcast', 'today'], refetchInterval: 120_000, staleTime: 60_000 })
}

/** Safety facts for an on-chain token (only trending pools have them). */
export function useTokenSafety(address?: string, pool?: string) {
  return useQuery({
    enabled: !!address,
    queryFn: () => api.token(address as string, pool),
    queryKey: ['tailcast', 'token', address],
    staleTime: 30 * 60_000,
  })
}

export function usePlayer(wallet?: string) {
  return useQuery({
    enabled: !!wallet,
    queryFn: () => api.player(wallet as string),
    queryKey: ['tailcast', 'player', wallet],
    refetchInterval: 60_000,
  })
}

export function useLeaderboard() {
  return useQuery({ queryFn: api.leaderboard, queryKey: ['tailcast', 'leaderboard'], refetchInterval: 120_000 })
}

export function useCommitForecast() {
  const wallet = useMobileWallet()
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async ({ picks, sponsor, symbols }: { picks: Pick[]; sponsor: string; symbols: string[] }) => {
      if (!wallet.account) throw new Error('Connect a wallet first')
      const result = await commitForecast({ account: wallet.account, picks, sponsor, wallet })
      const notified = await scheduleForecastNotifications(Date.now(), symbols)
      return { ...result, notified }
    },
    onSuccess: () => {
      // The server reads forecasts from the chain, and devnet RPC indexing lags a few seconds: refresh a few times.
      for (const ms of [2500, 7000, 15000, 30000]) {
        setTimeout(() => void queryClient.invalidateQueries({ queryKey: ['tailcast'] }), ms)
      }
    },
  })
}
