import { useMobileWallet } from '@wallet-ui/react-native-kit'
import { ActivityIndicator, RefreshControl, ScrollView, StyleSheet, Text, View } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'

import { useLeaderboard } from './data-access/use-tailcast'
import { Attribution, Body, Card, H1, Screen } from './ui/primitives'
import { C, shortAddress } from './ui/theme'

export function RanksScreen() {
  const insets = useSafeAreaInsets()
  const wallet = useMobileWallet()
  const board = useLeaderboard()
  const rows = board.data?.players ?? []

  return (
    <Screen>
      <ScrollView
        contentContainerStyle={{ gap: 14, padding: 18, paddingBottom: 40, paddingTop: insets.top + 12 }}
        refreshControl={<RefreshControl onRefresh={() => void board.refetch()} refreshing={board.isRefetching} tintColor={C.up} />}
      >
        <H1>Leaderboard</H1>
        <Body>
          Ranked by points, then by Brier score. Rebuilt from the forecasts on Solana devnet, so anyone can check it.
        </Body>
        {board.isLoading ? <ActivityIndicator color={C.up} /> : null}
        {board.error ? <Body color={C.down}>{(board.error as Error).message}</Body> : null}
        <Card style={{ gap: 0, padding: 6 }}>
          <View style={[styles.row, { paddingVertical: 8 }]}>
            <Text style={[styles.th, { width: 34 }]}>#</Text>
            <Text style={[styles.th, { flex: 1 }]}>Player</Text>
            <Text style={[styles.th, styles.num]}>Pts</Text>
            <Text style={[styles.th, styles.num]}>Brier</Text>
            <Text style={[styles.th, styles.num]}>Hit</Text>
          </View>
          {rows.length === 0 && !board.isLoading ? <Body center>No players yet. Be the first.</Body> : null}
          {rows.map((r) => {
            const me = r.wallet === wallet.account?.address
            return (
              <View key={r.wallet} style={[styles.row, me && styles.me]}>
                <Text style={[styles.rank, r.rank <= 3 && { color: C.gold }]}>{r.rank}</Text>
                <View style={{ flex: 1 }}>
                  <Text style={{ color: C.text, fontWeight: '700' }}>{me ? 'You' : shortAddress(r.wallet)}</Text>
                  <Text style={{ color: C.faint, fontSize: 11 }}>
                    {r.resolved} scored · {r.pending} pending{r.streak ? ` · 🔥${r.streak}` : ''}
                  </Text>
                </View>
                <Text style={[styles.numText, styles.num, { color: r.points >= 0 ? C.up : C.down }]}>{r.points}</Text>
                <Text style={[styles.numText, styles.num]}>{r.brier == null ? '—' : r.brier.toFixed(3)}</Text>
                <Text style={[styles.numText, styles.num]}>{r.hitRate == null ? '—' : `${Math.round(r.hitRate * 100)}%`}</Text>
              </View>
            )
          })}
        </Card>
        <Attribution />
      </ScrollView>
    </Screen>
  )
}

const styles = StyleSheet.create({
  me: { backgroundColor: C.cardHigh, borderRadius: 14 },
  num: { textAlign: 'right', width: 56 },
  numText: { color: C.text, fontWeight: '700' },
  rank: { color: C.muted, fontSize: 16, fontWeight: '900', width: 34 },
  row: { alignItems: 'center', flexDirection: 'row', paddingHorizontal: 10, paddingVertical: 12 },
  th: { color: C.faint, fontSize: 11, fontWeight: '700', textTransform: 'uppercase' },
})
