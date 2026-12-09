import { useMobileWallet } from '@wallet-ui/react-native-kit'
import * as Haptics from 'expo-haptics'
import { useRouter } from 'expo-router'
import { useMemo, useState } from 'react'
import { ActivityIndicator, Linking, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'

import { WalletUiConnectButton } from '@/features/wallet/ui/wallet-ui-connect-button'

import { explorerTx, type Pick, type Round } from './data-access/api'
import { useCommitForecast, usePlayer, useRound } from './data-access/use-tailcast'
import { ForecastCard } from './ui/forecast-card'
import { AssetLogo, Attribution, Body, Button, Card, H1, Label, Screen, useNow } from './ui/primitives'
import { C, CONFIDENCE_LABEL, formatCountdown } from './ui/theme'

const ptsIf = (c: number, right: boolean) => Math.round(100 * (1 - 4 * (right ? 1 - c / 100 : c / 100) ** 2))

export function PlayScreen() {
  const insets = useSafeAreaInsets()
  const wallet = useMobileWallet()
  const round = useRound()
  const player = usePlayer(wallet.account?.address)

  return (
    <Screen>
      <ScrollView contentContainerStyle={{ gap: 18, padding: 18, paddingBottom: 40, paddingTop: insets.top + 12 }}>
        <Header streak={player.data?.stats.streak ?? 0} />
        {!wallet.account ? (
          <Intro connect={wallet.connect} />
        ) : round.isLoading || player.isLoading ? (
          <ActivityIndicator color={C.up} style={{ marginTop: 80 }} />
        ) : round.error ? (
          <ErrorCard message={(round.error as Error).message} retry={() => void round.refetch()} />
        ) : round.data && player.data?.playedToday ? (
          <LockedIn round={round.data} />
        ) : round.data ? (
          <Game round={round.data} />
        ) : null}
        <Attribution />
      </ScrollView>
    </Screen>
  )
}

function Header({ streak }: { streak: number }) {
  return (
    <View style={{ alignItems: 'center', flexDirection: 'row', justifyContent: 'space-between' }}>
      <View>
        <Text style={styles.brand}>
          tail<Text style={{ color: C.up }}>cast</Text>
        </Text>
        <Text style={{ color: C.muted, fontSize: 12 }}>Forecast the long tail. Daily.</Text>
      </View>
      {streak > 0 ? (
        <View style={styles.streak}>
          <Text style={{ color: C.gold, fontSize: 14, fontWeight: '800' }}>🔥 {streak}</Text>
          <Text style={{ color: C.muted, fontSize: 10 }}>day streak</Text>
        </View>
      ) : null}
    </View>
  )
}

function Intro({ connect }: { connect: () => Promise<unknown> }) {
  return (
    <View style={{ gap: 18 }}>
      <Card style={{ gap: 14 }}>
        <H1>Five markets. One day. How well calibrated are you?</H1>
        <Body>
          Every day Tailcast deals you five assets from the long tail of markets: Solana memecoins, DeFi and DePIN tokens,
          a tokenized stock or gold, and SKR. Call each one higher or lower in 24 hours, and say how sure you are.
        </Body>
      </Card>
      {[
        ['1', 'Swipe your calls', 'Higher or lower, with a confidence from 55% to 90%.'],
        ['2', 'Lock them on Solana', 'One signature in your wallet writes the forecast on chain. Tailcast pays the fee.'],
        ['3', 'Get scored tomorrow', 'A push lands 24 h later with your Brier score. Overconfidence costs more than it earns.'],
      ].map(([n, t, d]) => (
        <View key={n} style={styles.step}>
          <Text style={styles.stepN}>{n}</Text>
          <View style={{ flex: 1, gap: 2 }}>
            <Text style={{ color: C.text, fontSize: 16, fontWeight: '700' }}>{t}</Text>
            <Text style={{ color: C.muted, fontSize: 13 }}>{d}</Text>
          </View>
        </View>
      ))}
      <WalletUiConnectButton connect={connect} size="lg">
        Connect wallet to play
      </WalletUiConnectButton>
    </View>
  )
}

function Game({ round }: { round: Round }) {
  const wallet = useMobileWallet()
  const router = useRouter()
  const commit = useCommitForecast()
  const [picks, setPicks] = useState<Pick[]>([])
  const [confidence, setConfidence] = useState(65)
  const now = useNow()
  const index = picks.length
  const asset = round.assets[index]
  const done = index >= round.assets.length
  const bySymbol = useMemo(() => Object.fromEntries(round.assets.map((a) => [a.id, a])), [round.assets])

  if (commit.data) {
    return (
      <Card style={{ alignItems: 'center', gap: 14 }}>
        <Text style={{ fontSize: 48 }}>🦎</Text>
        <H1>Locked in.</H1>
        <Body center>
          Your five calls are on Solana devnet, signed by your wallet.
          {commit.data.notified ? ' We will ping you when the results land in about 25 hours.' : ' Check back in about 25 hours for your results.'}
        </Body>
        <Pressable onPress={() => void Linking.openURL(explorerTx(commit.data.signature))}>
          <Text style={{ color: C.accent, fontWeight: '700' }}>View the transaction on Solana Explorer ↗</Text>
        </Pressable>
        <Text style={{ color: C.faint, fontSize: 11, textAlign: 'center' }}>{commit.data.memo}</Text>
        <Button label="See the leaderboard" onPress={() => router.navigate('/ranks')} variant="ghost" />
      </Card>
    )
  }

  if (!done && asset) {
    return (
      <View style={{ gap: 12 }}>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
          <Label>Round {String(round.day).slice(4, 6)}/{String(round.day).slice(6)}</Label>
          <Label color={C.faint}>closes in {formatCountdown(round.closesAt - now)}</Label>
        </View>
        <Progress done={index} total={round.assets.length} />
        <ForecastCard
          asset={asset}
          confidence={confidence}
          key={asset.id}
          levels={round.confidenceLevels}
          onConfidence={setConfidence}
          onDecide={(up) => setPicks((p) => [...p, { confidence, id: asset.id, up }])}
          position={index + 1}
          total={round.assets.length}
        />
      </View>
    )
  }

  const best = picks.reduce((s, p) => s + ptsIf(p.confidence, true), 0)
  const worst = picks.reduce((s, p) => s + ptsIf(p.confidence, false), 0)

  return (
    <View style={{ gap: 14 }}>
      <H1>Your calls</H1>
      <Card style={{ gap: 12 }}>
        {picks.map((p) => {
          const a = bySymbol[p.id]
          return (
            <View key={p.id} style={styles.pickRow}>
              <AssetLogo image={a?.image} size={34} symbol={a?.symbol ?? p.id} />
              <Text style={{ color: C.text, flex: 1, fontSize: 16, fontWeight: '700' }}>{a?.symbol ?? p.id}</Text>
              <Text style={{ color: p.up ? C.up : C.down, fontSize: 16, fontWeight: '800' }}>{p.up ? '↑ Higher' : '↓ Lower'}</Text>
              <Text style={{ color: C.muted, textAlign: 'right', width: 86 }}>
                {p.confidence}% {CONFIDENCE_LABEL[p.confidence]}
              </Text>
            </View>
          )
        })}
      </Card>
      <Card style={{ flexDirection: 'row', gap: 12 }}>
        <View style={{ flex: 1 }}>
          <Text style={{ color: C.up, fontSize: 22, fontWeight: '800' }}>+{best}</Text>
          <Text style={{ color: C.muted, fontSize: 12 }}>if every call is right</Text>
        </View>
        <View style={{ flex: 1 }}>
          <Text style={{ color: C.down, fontSize: 22, fontWeight: '800' }}>{worst}</Text>
          <Text style={{ color: C.muted, fontSize: 12 }}>if every call is wrong</Text>
        </View>
      </Card>
      {commit.error ? <Text style={{ color: C.down }}>{(commit.error as Error).message}</Text> : null}
      <Button
        disabled={commit.isPending}
        label={commit.isPending ? 'Waiting for your wallet…' : 'Sign & lock in on Solana'}
        onPress={() => {
          void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => undefined)
          commit.mutate({ picks, sponsor: round.sponsor, symbols: picks.map((p) => bySymbol[p.id]?.symbol ?? p.id) })
        }}
      />
      <Button disabled={commit.isPending} label="Start over" onPress={() => setPicks([])} variant="ghost" />
      <Body center color={C.faint}>
        Signing with {wallet.account?.label ?? 'your wallet'} writes a memo on Solana devnet. Tailcast sponsors the fee.
      </Body>
    </View>
  )
}

function Progress({ done, total }: { done: number; total: number }) {
  return (
    <View style={{ flexDirection: 'row', gap: 6 }}>
      {Array.from({ length: total }, (_, i) => (
        <View key={i} style={{ backgroundColor: i < done ? C.up : C.line, borderRadius: 3, flex: 1, height: 5 }} />
      ))}
    </View>
  )
}

function LockedIn({ round }: { round: Round }) {
  const wallet = useMobileWallet()
  const player = usePlayer(wallet.account?.address)
  const router = useRouter()
  const now = useNow()
  const today = player.data?.history.find((f) => f.day === round.day)
  const bySymbol = Object.fromEntries(round.assets.map((a) => [a.id, a]))
  return (
    <View style={{ gap: 14 }}>
      <Card style={{ gap: 10 }}>
        <Label color={C.up}>Today&apos;s calls are locked</Label>
        <H1>Results in {today ? formatCountdown(today.resolveAt + 3600_000 - now) : '~24h'}</H1>
        <Body>Next round opens in {formatCountdown(round.closesAt - now)}.</Body>
      </Card>
      {today ? (
        <Card style={{ gap: 12 }}>
          {today.picks.map((p) => {
            const a = bySymbol[p.id]
            return (
              <View key={p.id} style={styles.pickRow}>
                <AssetLogo image={a?.image} size={30} symbol={a?.symbol ?? p.id} />
                <Text style={{ color: C.text, flex: 1, fontWeight: '700' }}>{a?.symbol ?? p.id}</Text>
                <Text style={{ color: p.up ? C.up : C.down, fontWeight: '800' }}>{p.up ? '↑' : '↓'} {p.confidence}%</Text>
              </View>
            )
          })}
        </Card>
      ) : null}
      <Button label="See past results" onPress={() => router.navigate('/results')} variant="ghost" />
    </View>
  )
}

function ErrorCard({ message, retry }: { message: string; retry: () => void }) {
  return (
    <Card style={{ gap: 10 }}>
      <Label color={C.down}>Could not load today&apos;s round</Label>
      <Body>{message}</Body>
      <Button label="Try again" onPress={retry} variant="ghost" />
    </Card>
  )
}

const styles = StyleSheet.create({
  brand: { color: C.text, fontSize: 30, fontWeight: '900', letterSpacing: -1 },
  pickRow: { alignItems: 'center', flexDirection: 'row', gap: 10 },
  step: { alignItems: 'center', backgroundColor: C.card, borderColor: C.line, borderRadius: 18, borderWidth: 1, flexDirection: 'row', gap: 14, padding: 14 },
  stepN: { backgroundColor: C.cardHigh, borderRadius: 14, color: C.up, fontSize: 16, fontWeight: '900', height: 28, lineHeight: 28, textAlign: 'center', width: 28 },
  streak: { alignItems: 'center', backgroundColor: C.card, borderColor: C.line, borderRadius: 14, borderWidth: 1, paddingHorizontal: 10, paddingVertical: 6 },
})
