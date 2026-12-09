import { useMobileWallet } from '@wallet-ui/react-native-kit'
import { Linking, Pressable, RefreshControl, ScrollView, StyleSheet, Text, View } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'

import { Enter, useCountUp } from './ui/motion'
import { ASSET_SYMBOL } from './ui/symbols'
import { explorerTx, type AssetLabel, type Forecast } from './data-access/api'
import { usePlayer } from './data-access/use-tailcast'
import { Attribution, Body, Card, H1, Label, Screen, useNow } from './ui/primitives'
import { C, formatCountdown, formatPct , FONT } from './ui/theme'

export function ResultsScreen() {
  const insets = useSafeAreaInsets()
  const wallet = useMobileWallet()
  const player = usePlayer(wallet.account?.address)
  const now = useNow()
  const history = player.data?.history ?? []

  return (
    <Screen>
      <ScrollView
        contentContainerStyle={{ gap: 14, padding: 18, paddingBottom: 40, paddingTop: insets.top + 12 }}
        refreshControl={<RefreshControl onRefresh={() => void player.refetch()} refreshing={player.isRefetching} tintColor={C.up} />}
      >
        <H1>Results</H1>
        {!wallet.account ? (
          <Body>Connect your wallet on the Play tab to see your results.</Body>
        ) : history.length === 0 && !player.isLoading ? (
          <Body>No forecasts yet. Your first round is on the Play tab.</Body>
        ) : null}
        {history.map((f, i) => (
          <Enter delay={i < 6 ? i * 80 : 0} key={f.signature}>
            <ForecastResult forecast={f} labels={player.data?.labels ?? {}} now={now} />
          </Enter>
        ))}
        <Attribution />
      </ScrollView>
    </Screen>
  )
}

function CountedPoints({ value }: { value: number }) {
  const v = useCountUp(value)
  return (
    <>
      {v >= 0 ? '+' : ''}
      {v} pts
    </>
  )
}

function ForecastResult({ forecast: f, now, labels }: { forecast: Forecast; now: number; labels: Record<string, AssetLabel> }) {
  const date = `${String(f.day).slice(6)}/${String(f.day).slice(4, 6)}`
  return (
    <Card style={{ gap: 12 }}>
      <View style={styles.head}>
        <Label>Round of {date}</Label>
        {f.status === 'resolved' ? (
          <Text style={{ color: (f.points ?? 0) >= 0 ? C.up : C.down, fontFamily: FONT.displayHeavy, fontSize: 24 }}>
            <CountedPoints value={f.points ?? 0} />
          </Text>
        ) : f.status === 'pending' ? (
          <Text style={{ color: C.gold, fontWeight: '800' }}>results in {formatCountdown(f.resolveAt + 3600_000 - now)}</Text>
        ) : (
          <Text style={{ color: C.muted, fontWeight: '700' }}>void (no price data)</Text>
        )}
      </View>
      {f.picks.map((p) => {
        const move = p.start && p.end ? ((p.end - p.start) / p.start) * 100 : null
        const color = p.status !== 'resolved' ? C.muted : p.correct ? C.up : C.down
        return (
          <View key={p.id} style={styles.row}>
            <Text numberOfLines={1} style={{ color: C.text, fontWeight: '700', width: 82 }}>{labels[p.id]?.symbol ?? ASSET_SYMBOL[p.id] ?? (p.id.startsWith('p:') ? `${p.id.slice(2, 6)}…` : p.id)}</Text>
            <Text style={{ color: p.up ? C.up : C.down, fontWeight: '700', width: 70 }}>
              {p.up ? '↑' : '↓'} {p.confidence}%
            </Text>
            <Text style={{ color: C.muted, flex: 1 }}>{move == null ? '' : `moved ${formatPct(move, 2)}`}</Text>
            <Text style={{ color, fontWeight: '800', textAlign: 'right', width: 56 }}>
              {p.status === 'resolved' ? `${(p.points ?? 0) >= 0 ? '+' : ''}${p.points}` : p.status === 'void' ? 'void' : '…'}
            </Text>
          </View>
        )
      })}
      {f.status === 'resolved' && f.brier != null ? (
        <Text style={{ color: C.muted, fontSize: 12 }}>Brier score {f.brier.toFixed(3)} (0 is perfect, 0.25 is a coin flip)</Text>
      ) : null}
      <Pressable onPress={() => void Linking.openURL(explorerTx(f.signature))}>
        <Text style={{ color: C.accent, fontSize: 12, fontWeight: '700' }}>On-chain proof ↗</Text>
      </Pressable>
    </Card>
  )
}

const styles = StyleSheet.create({
  head: { alignItems: 'center', flexDirection: 'row', justifyContent: 'space-between' },
  row: { alignItems: 'center', flexDirection: 'row', gap: 6 },
})
