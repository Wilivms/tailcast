import Ionicons from '@expo/vector-icons/Ionicons'
import { useMobileWallet } from '@wallet-ui/react-native-kit'
import { useRouter } from 'expo-router'
import { useMemo, useState } from 'react'
import { ActivityIndicator, Animated, Linking, Pressable, ScrollView, StyleSheet, Text, useWindowDimensions, View } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'

import { explorerTx, type Pick, type Round, type RoundAsset } from './data-access/api'
import { useCommitForecast, usePlayer, useRound } from './data-access/use-tailcast'
import { DIAL_MAX, LiftDial } from './ui/lift-dial'
import { AssetLogo, Attribution, Body, Button, ConnectButton, EdgeGlow, KindChip, Price, Screen, Sparkline, useNow } from './ui/primitives'
import { C, FONT, formatCountdown, formatPct } from './ui/theme'

const ptsIf = (c: number, right: boolean) => Math.round(100 * (1 - 4 * (right ? 1 - c / 100 : c / 100) ** 2))

export function PlayScreen() {
  const insets = useSafeAreaInsets()
  const wallet = useMobileWallet()
  const round = useRound()
  const player = usePlayer(wallet.account?.address)
  const [drag] = useState(() => new Animated.Value(0))
  const up = drag.interpolate({ extrapolate: 'clamp', inputRange: [-DIAL_MAX, 0], outputRange: [1, 0] })
  const down = drag.interpolate({ extrapolate: 'clamp', inputRange: [0, DIAL_MAX], outputRange: [0, 1] })

  let body: React.ReactNode
  if (!wallet.account) body = <Intro connect={wallet.connect} />
  else if (round.isLoading || player.isLoading) body = <ActivityIndicator color={C.text} style={{ marginTop: 160 }} />
  else if (round.error) body = <ErrorState message={(round.error as Error).message} retry={() => void round.refetch()} />
  else if (round.data && player.data?.playedToday) body = <LockedIn round={round.data} />
  else if (round.data) body = <Game drag={drag} round={round.data} />

  return (
    <Screen>
      <EdgeGlow down={down} up={up} />
      <ScrollView
        contentContainerStyle={{ flexGrow: 1, gap: 18, paddingBottom: 24, paddingHorizontal: 22, paddingTop: insets.top + 10 }}
        scrollEnabled={false}
      >
        <Header streak={player.data?.stats.streak ?? 0} />
        <View style={{ flex: 1 }}>{body}</View>
        <Attribution />
      </ScrollView>
    </Screen>
  )
}

function Header({ streak }: { streak: number }) {
  return (
    <View style={styles.header}>
      <Text style={styles.brand}>tailcast</Text>
      {streak > 0 ? (
        <View style={styles.pill}>
          <Ionicons color={C.text} name="flame" size={13} />
          <Text style={styles.pillText}>
            {streak} day{streak > 1 ? 's' : ''}
          </Text>
        </View>
      ) : null}
    </View>
  )
}

function Intro({ connect }: { connect: () => Promise<unknown> }) {
  return (
    <View style={{ flex: 1, gap: 28, justifyContent: 'space-between' }}>
      <View style={{ gap: 14, marginTop: 40 }}>
        <Text style={styles.hero}>Five markets.{'\n'}One day.{'\n'}How sure are you?</Text>
        <Body>
          Every day you get five assets from the long tail: Solana memecoins, DeFi and DePIN tokens, a tokenized stock or
          gold, and SKR. Lift for higher, pull for lower, and the further you go the surer you are. Tomorrow, your Brier
          score tells you how well calibrated you were.
        </Body>
      </View>
      <View style={{ gap: 12, marginBottom: 12 }}>
        <ConnectButton connect={connect} label="Connect wallet to play" />
        <Text style={styles.footnote}>Forecasts are signed on Solana devnet. Tailcast pays the fee.</Text>
      </View>
    </View>
  )
}

function AssetRail({ assets, picks, index }: { assets: RoundAsset[]; picks: Pick[]; index: number }) {
  return (
    <View style={styles.rail}>
      {assets.map((a, i) => {
        const pick = picks[i]
        return (
          <View key={a.id} style={[styles.railItem, i === index && styles.railItemOn]}>
            <AssetLogo dim={i !== index && !pick} image={a.image} size={34} symbol={a.symbol} />
            {pick ? (
              <View style={[styles.badge, { backgroundColor: pick.up ? C.up : C.down }]}>
                <Ionicons color={C.onLight} name={pick.up ? 'arrow-up' : 'arrow-down'} size={10} />
              </View>
            ) : null}
          </View>
        )
      })}
    </View>
  )
}

function PickList({ picks, bySymbol }: { picks: Pick[]; bySymbol: Record<string, RoundAsset> }) {
  return (
    <View style={{ alignSelf: 'stretch', gap: 12 }}>
      {picks.map((p) => {
        const a = bySymbol[p.id]
        return (
          <View key={p.id} style={styles.pickRow}>
            <AssetLogo image={a?.image} size={30} symbol={a?.symbol ?? p.id} />
            <Text style={styles.pickSymbol}>{a?.symbol ?? p.id}</Text>
            <Ionicons color={p.up ? C.up : C.down} name={p.up ? 'arrow-up' : 'arrow-down'} size={15} />
            <Text style={styles.pickConf}>{p.confidence}%</Text>
          </View>
        )
      })}
    </View>
  )
}

function Game({ round, drag }: { round: Round; drag: Animated.Value }) {
  const router = useRouter()
  const commit = useCommitForecast()
  const { width } = useWindowDimensions()
  const [picks, setPicks] = useState<Pick[]>([])
  const now = useNow()
  const index = picks.length
  const asset = round.assets[index]
  const done = index >= round.assets.length
  const bySymbol = useMemo(() => Object.fromEntries(round.assets.map((a) => [a.id, a])), [round.assets])

  if (commit.data) {
    return (
      <View style={styles.center}>
        <View style={styles.check}>
          <Ionicons color={C.onLight} name="checkmark" size={36} />
        </View>
        <Text style={styles.title}>Locked in</Text>
        <Body center>
          Your five calls are on Solana, signed by your wallet.
          {commit.data.notified ? ' We will ping you when the results land, in about 25 hours.' : ' Results land in about 25 hours.'}
        </Body>
        <Pressable onPress={() => void Linking.openURL(explorerTx(commit.data.signature))}>
          <Text style={styles.link}>View on Solana Explorer</Text>
        </Pressable>
        <View style={{ alignSelf: 'stretch', marginTop: 12 }}>
          <Button label="See the leaderboard" onPress={() => router.navigate('/ranks')} variant="ghost" />
        </View>
      </View>
    )
  }

  if (!done && asset) {
    const change = asset.change24h ?? 0
    const spark = (asset.sparkline ?? []).filter((_, i, a) => i % Math.max(1, Math.floor(a.length / 84)) === 0)
    return (
      <View style={{ flex: 1, gap: 18 }}>
        <View style={{ gap: 10 }}>
          <AssetRail assets={round.assets} index={index} picks={picks} />
          <Text style={styles.meta}>Round closes in {formatCountdown(round.closesAt - now)}</Text>
        </View>
        <View key={asset.id} style={{ alignItems: 'center', gap: 6 }}>
          <View style={{ alignItems: 'center', flexDirection: 'row', gap: 10 }}>
            <AssetLogo image={asset.image} size={28} symbol={asset.symbol} />
            <Text style={styles.symbol}>{asset.symbol}</Text>
            <KindChip kind={asset.kind} />
          </View>
          <Price size={54} value={asset.price} />
          <Text style={styles.meta}>
            <Text style={{ color: change >= 0 ? C.up : C.down }}>{formatPct(change)}</Text> today, {formatPct(asset.change7d)}{' '}
            this week
          </Text>
          <View style={{ marginTop: 6 }}>
            <Sparkline data={spark} height={64} width={width - 44} />
          </View>
        </View>
        <LiftDial
          drag={drag}
          onCommit={(up, confidence) => setPicks((p) => [...p, { confidence, id: asset.id, up }])}
          symbol={asset.symbol}
        />
      </View>
    )
  }

  const best = picks.reduce((s, p) => s + ptsIf(p.confidence, true), 0)
  const worst = picks.reduce((s, p) => s + ptsIf(p.confidence, false), 0)

  return (
    <View style={{ flex: 1, gap: 18 }}>
      <View style={styles.sheet}>
        <View style={styles.grabber} />
        <Text style={styles.title}>Your forecast</Text>
        <PickList bySymbol={bySymbol} picks={picks} />
        <View style={styles.range}>
          <Text style={styles.rangeText}>
            <Text style={{ color: C.text }}>+{best}</Text> if all right
          </Text>
          <Text style={styles.rangeText}>
            <Text style={{ color: C.text }}>{worst}</Text> if all wrong
          </Text>
        </View>
      </View>
      {commit.error ? <Text style={styles.error}>{(commit.error as Error).message}</Text> : null}
      {commit.isPending ? (
        <View style={[styles.center, { flex: 0, marginTop: 40 }]}>
          <ActivityIndicator color={C.text} />
          <Text style={styles.meta}>Waiting for your wallet</Text>
        </View>
      ) : (
        <LiftDial
          drag={drag}
          mode="sign"
          onCommit={() => commit.mutate({ picks, sponsor: round.sponsor, symbols: picks.map((p) => bySymbol[p.id]?.symbol ?? p.id) })}
        />
      )}
      <Pressable disabled={commit.isPending} onPress={() => setPicks([])}>
        <Text style={[styles.meta, { textAlign: 'center' }]}>Start over</Text>
      </Pressable>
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
  const [h, m] = formatCountdown(today ? today.resolveAt + 3600_000 - now : 0).split(' ')
  return (
    <View style={{ flex: 1, gap: 22, justifyContent: 'center' }}>
      <View style={{ alignItems: 'center', gap: 4 }}>
        <Text style={styles.meta}>Results in</Text>
        <Text style={styles.countdown}>
          {h}
          <Text style={{ color: C.faint }}> {m ?? ''}</Text>
        </Text>
        <Text style={styles.meta}>Next round opens in {formatCountdown(round.closesAt - now)}</Text>
      </View>
      {today ? (
        <View style={styles.sheet}>
          <PickList bySymbol={bySymbol} picks={today.picks} />
        </View>
      ) : null}
      <Button label="Past results" onPress={() => router.navigate('/results')} variant="ghost" />
    </View>
  )
}

function ErrorState({ message, retry }: { message: string; retry: () => void }) {
  return (
    <View style={[styles.center, { gap: 12 }]}>
      <Text style={styles.title}>Today&apos;s round did not load</Text>
      <Body center>{message}</Body>
      <Button label="Try again" onPress={retry} variant="ghost" />
    </View>
  )
}

const styles = StyleSheet.create({
  badge: { alignItems: 'center', borderColor: C.bg, borderRadius: 9, borderWidth: 2, bottom: -2, height: 18, justifyContent: 'center', position: 'absolute', right: -2, width: 18 },
  brand: { color: C.text, fontFamily: FONT.display, fontSize: 20, letterSpacing: -0.6 },
  center: { alignItems: 'center', flex: 1, gap: 14, justifyContent: 'center' },
  check: { alignItems: 'center', backgroundColor: C.text, borderRadius: 36, height: 72, justifyContent: 'center', shadowColor: C.up, shadowOpacity: 0.9, shadowRadius: 30, width: 72 },
  countdown: { color: C.text, fontFamily: FONT.display, fontSize: 64, letterSpacing: -3, lineHeight: 70 },
  error: { color: C.muted, fontFamily: FONT.regular, fontSize: 13, textAlign: 'center' },
  footnote: { color: C.faint, fontFamily: FONT.regular, fontSize: 12, textAlign: 'center' },
  grabber: { alignSelf: 'center', backgroundColor: C.faint, borderRadius: 2, height: 4, marginBottom: 6, width: 36 },
  header: { alignItems: 'center', flexDirection: 'row', justifyContent: 'space-between' },
  hero: { color: C.text, fontFamily: FONT.display, fontSize: 44, letterSpacing: -2, lineHeight: 48 },
  link: { color: C.text, fontFamily: FONT.medium, fontSize: 14, textDecorationLine: 'underline' },
  meta: { color: C.muted, fontFamily: FONT.regular, fontSize: 13, textAlign: 'center' },
  pickConf: { color: C.muted, fontFamily: FONT.medium, fontSize: 15, textAlign: 'right', width: 44 },
  pickRow: { alignItems: 'center', flexDirection: 'row', gap: 12 },
  pickSymbol: { color: C.text, flex: 1, fontFamily: FONT.display, fontSize: 16 },
  pill: { alignItems: 'center', backgroundColor: C.cardHigh, borderRadius: 999, flexDirection: 'row', gap: 6, paddingHorizontal: 12, paddingVertical: 6 },
  pillText: { color: C.text, fontFamily: FONT.medium, fontSize: 13 },
  rail: { flexDirection: 'row', gap: 10, justifyContent: 'center' },
  railItem: { borderColor: 'transparent', borderRadius: 22, borderWidth: 2, padding: 3 },
  railItemOn: { borderColor: C.text },
  range: { borderTopColor: C.line, borderTopWidth: 1, flexDirection: 'row', justifyContent: 'space-between', marginTop: 4, paddingTop: 14 },
  rangeText: { color: C.muted, fontFamily: FONT.regular, fontSize: 14 },
  sheet: { backgroundColor: C.sheet, borderRadius: 32, gap: 12, padding: 22 },
  symbol: { color: C.text, fontFamily: FONT.display, fontSize: 17 },
  title: { color: C.text, fontFamily: FONT.display, fontSize: 24, letterSpacing: -0.8, textAlign: 'center' },
})
