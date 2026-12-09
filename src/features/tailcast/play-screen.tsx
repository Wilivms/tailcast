import Ionicons from '@expo/vector-icons/Ionicons'
import { useMobileWallet } from '@wallet-ui/react-native-kit'
import { useRouter } from 'expo-router'
import { useEffect, useMemo, useState } from 'react'
import { ActivityIndicator, Animated, Easing, Linking, Pressable, ScrollView, StyleSheet, Text, useWindowDimensions, View } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'

import { explorerTx, type Asset, type Pick, type Today } from './data-access/api'
import { useCommitForecast, usePlayer, useToday, useTokenSafety } from './data-access/use-tailcast'
import { Setup } from './play-setup'
import { refreshWidget } from './widget/refresh-widget'
import { DIAL_MAX, LiftDial } from './ui/lift-dial'
import { EASE_OUT, Enter, Pop, useReduceMotion } from './ui/motion'
import { AssetLogo, Attribution, Body, Button, ConnectButton, EdgeGlow, KindChip, Price, Screen, Sparkline, useNow } from './ui/primitives'
import { C, FONT, formatCountdown, formatPct, formatUsd, usMarketOpen } from './ui/theme'

type Labeled = { id: string; symbol: string; image?: string }

const ptsIf = (c: number, right: boolean) => Math.round(100 * (1 - 4 * (right ? 1 - c / 100 : c / 100) ** 2))

export function PlayScreen() {
  const insets = useSafeAreaInsets()
  const wallet = useMobileWallet()
  const round = useToday()
  const player = usePlayer(wallet.account?.address)
  const address = wallet.account?.address
  const played = player.data?.playedToday
  useEffect(() => {
    if (address) void refreshWidget(address).catch(() => undefined)
  }, [address, played])
  // The page scrolls while choosing assets; it stays still while the dial is in use, so drags reach the dial.
  const [scrollable, setScrollable] = useState(false)
  const [drag] = useState(() => new Animated.Value(0))
  const [surge] = useState(() => new Animated.Value(0))
  const up = drag.interpolate({ extrapolate: 'clamp', inputRange: [-DIAL_MAX, 0], outputRange: [1, 0] })
  const down = drag.interpolate({ extrapolate: 'clamp', inputRange: [0, DIAL_MAX], outputRange: [0, 1] })

  let body: React.ReactNode
  if (!wallet.account) body = <Intro connect={wallet.connect} />
  else if (round.isLoading || player.isLoading) body = <ActivityIndicator color={C.text} style={{ marginTop: 160 }} />
  else if (round.error) body = <ErrorState message={(round.error as Error).message} retry={() => void round.refetch()} />
  else if (round.data && player.data?.playedToday) body = <LockedIn today={round.data} />
  else if (round.data) body = <Game drag={drag} onScrollable={setScrollable} surge={surge} today={round.data} />

  return (
    <Screen>
      <EdgeGlow down={down} surge={surge} up={up} />
      <ScrollView
        contentContainerStyle={{ flexGrow: 1, gap: 14, paddingBottom: 24, paddingHorizontal: 22, paddingTop: insets.top + 10 }}
        scrollEnabled={scrollable || !wallet.account || !!player.data?.playedToday}
        showsVerticalScrollIndicator={false}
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
        {['Your markets.', 'One day.', 'How sure are you?'].map((line, i) => (
          <Enter delay={120 + i * 140} distance={22} key={line}>
            <Text style={styles.hero}>{line}</Text>
          </Enter>
        ))}
        <Enter delay={620}>
          <Body>
          Pick a deck, or hand-pick up to ten of about a hundred long-tail assets: Solana memecoins, DePIN, AI agents,
          tokenized stocks, SKR and today&apos;s trending on-chain pools. Lift for higher, pull for lower, and the further
          you go the surer you are. Tomorrow, your Brier score tells you how well calibrated you were.
          </Body>
        </Enter>
      </View>
      <Enter delay={760} style={{ gap: 12, marginBottom: 12 }}>
        <ConnectButton connect={connect} label="Connect wallet to play" />
        <Text style={styles.footnote}>Forecasts are signed on Solana devnet. Tailcast pays the fee.</Text>
      </Enter>
    </View>
  )
}

function AssetRail({ assets, picks, index }: { assets: Asset[]; picks: Pick[]; index: number }) {
  const size = assets.length <= 5 ? 34 : assets.length <= 7 ? 28 : 22
  return (
    <View style={[styles.rail, { gap: assets.length <= 5 ? 10 : 4 }]}>
      {assets.map((a, i) => {
        const pick = picks[i]
        return (
          <View key={a.id} style={[styles.railItem, i === index && styles.railItemOn]}>
            <AssetLogo dim={i !== index && !pick} image={a.image} size={size} symbol={a.symbol} />
            {pick ? (
              <Pop style={[styles.badge, { backgroundColor: pick.up ? C.up : C.down }]}>
                <Ionicons color={C.onLight} name={pick.up ? 'arrow-up' : 'arrow-down'} size={10} />
              </Pop>
            ) : null}
          </View>
        )
      })}
    </View>
  )
}

function PickList({ picks, bySymbol, stagger = 0 }: { picks: Pick[]; bySymbol: Record<string, Labeled>; stagger?: number }) {
  return (
    <View style={{ alignSelf: 'stretch', gap: picks.length > 6 ? 7 : 12 }}>
      {picks.map((p, i) => {
        const a = bySymbol[p.id]
        return (
          <Enter delay={stagger ? 180 + i * stagger : 0} distance={stagger ? 10 : 0} key={p.id} style={styles.pickRow}>
            <AssetLogo image={a?.image} size={picks.length > 6 ? 24 : 30} symbol={a?.symbol ?? p.id} />
            <Text style={styles.pickSymbol}>{a?.symbol ?? p.id}</Text>
            <Ionicons color={p.up ? C.up : C.down} name={p.up ? 'arrow-up' : 'arrow-down'} size={15} />
            <Text style={styles.pickConf}>{p.confidence}%</Text>
          </Enter>
        )
      })}
    </View>
  )
}

function Game({
  today,
  drag,
  surge,
  onScrollable,
}: {
  today: Today
  drag: Animated.Value
  surge: Animated.Value
  onScrollable: (on: boolean) => void
}) {
  'use no memo'
  const router = useRouter()
  const commit = useCommitForecast()
  const { width } = useWindowDimensions()
  const [hand, setHand] = useState<Asset[] | null>(null)
  useEffect(() => {
    onScrollable(!hand)
    return () => onScrollable(false)
  }, [hand, onScrollable])
  const [picks, setPicks] = useState<Pick[]>([])
  const now = useNow()
  const assets = hand ?? []
  const index = picks.length
  const asset = assets[index]
  const done = index >= assets.length
  const bySymbol = useMemo(() => Object.fromEntries(assets.map((a) => [a.id, a])), [assets])
  const reduce = useReduceMotion()
  const [move] = useState(() => new Animated.Value(0))
  const [fade] = useState(() => new Animated.Value(1))

  // A short flare of light each time a call is locked.
  function flare(to = 0.55, hold = 0) {
    if (reduce) return
    Animated.sequence([
      Animated.timing(surge, { duration: 140, easing: EASE_OUT, toValue: to, useNativeDriver: true }),
      Animated.delay(hold),
      Animated.timing(surge, { duration: 900, easing: Easing.out(Easing.quad), toValue: hold ? 0.25 : 0, useNativeDriver: true }),
    ]).start()
  }

  // The card leaves in the direction of the call; the next one arrives from the other side.
  function decide(up: boolean, confidence: number) {
    flare(0.25 + (confidence - 50) / 100)
    const id = asset!.id
    if (reduce) return setPicks((p) => [...p, { confidence, id, up }])
    Animated.parallel([
      Animated.timing(move, { duration: 200, easing: Easing.in(Easing.quad), toValue: up ? -80 : 80, useNativeDriver: true }),
      Animated.timing(fade, { duration: 180, toValue: 0, useNativeDriver: true }),
    ]).start(() => {
      setPicks((p) => [...p, { confidence, id, up }])
      move.setValue(up ? 60 : -60)
      Animated.parallel([
        Animated.spring(move, { friction: 8, tension: 70, toValue: 0, useNativeDriver: true }),
        Animated.timing(fade, { delay: 40, duration: 320, easing: EASE_OUT, toValue: 1, useNativeDriver: true }),
      ]).start()
    })
  }

  if (commit.data) {
    return (
      <View style={styles.center}>
        <SealedCheck />
        <Enter delay={250}>
          <Text style={styles.title}>Locked in</Text>
        </Enter>
        <Body center>
          Your {picks.length} call{picks.length > 1 ? 's are' : ' is'} on Solana, signed by your wallet.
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

  if (!hand) {
    return (
      <Setup
        onStart={(a) => {
          setPicks([])
          setHand(a)
        }}
        today={today}
      />
    )
  }

  if (!done && asset) {
    const change = asset.change24h ?? 0
    return (
      <View style={{ flex: 1, gap: 14 }}>
        <View style={{ gap: 10 }}>
          <AssetRail assets={assets} index={index} picks={picks} />
          <Text style={styles.meta}>
            Call {index + 1} of {assets.length}, round closes in {formatCountdown(today.closesAt - now)}
          </Text>
        </View>
        <Animated.View style={{ alignItems: 'center', gap: 6, opacity: fade, transform: [{ translateY: move }] }}>
          <View style={{ alignItems: 'center', flexDirection: 'row', gap: 10 }}>
            <AssetLogo image={asset.image} size={28} symbol={asset.symbol} />
            <Text style={styles.symbol}>{asset.symbol}</Text>
            <KindChip kind={asset.id === 'seeker' ? 'seeker' : asset.deck === 'stocks' && /gold/.test(asset.id) ? 'gold' : asset.kind} />
          </View>
          <Price size={50} value={asset.price} />
          <Text style={styles.meta}>
            <Text style={{ color: change >= 0 ? C.up : C.down }}>{formatPct(change)}</Text> today
            {asset.change7d != null ? `, ${formatPct(asset.change7d)} this week` : ''}
            {asset.liquidityUsd ? `, ${formatUsd(asset.liquidityUsd)} liquidity` : ''}
          </Text>
          <AssetInsight asset={asset} key={asset.id} now={now} width={width - 44} />
        </Animated.View>
        <LiftDial drag={drag} hint={index === 0} onCommit={decide} symbol={asset.symbol} />
      </View>
    )
  }

  const best = picks.reduce((s, p) => s + ptsIf(p.confidence, true), 0)
  const worst = picks.reduce((s, p) => s + ptsIf(p.confidence, false), 0)

  return (
    <View style={{ flex: 1, gap: 18 }}>
      <Enter distance={70} style={styles.sheet}>
        <View style={styles.grabber} />
        <Text style={styles.title}>Your forecast</Text>
        <PickList bySymbol={bySymbol} picks={picks} stagger={70} />
        <View style={styles.range}>
          <Text style={styles.rangeText}>
            <Text style={{ color: C.text }}>+{best}</Text> if all right
          </Text>
          <Text style={styles.rangeText}>
            <Text style={{ color: C.text }}>{worst}</Text> if all wrong
          </Text>
        </View>
      </Enter>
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
          onCommit={() => {
            flare(1, 300)
            commit.mutate(
              { picks, sponsor: today.sponsor, symbols: picks.map((p) => bySymbol[p.id]?.symbol ?? p.id) },
              { onError: () => flare(0, 0) },
            )
          }}
        />
      )}
      <View style={{ flexDirection: 'row', gap: 28, justifyContent: 'center' }}>
        <Pressable disabled={commit.isPending} hitSlop={10} onPress={() => setPicks([])}>
          <Text style={styles.meta}>Redo my calls</Text>
        </Pressable>
        <Pressable
          disabled={commit.isPending}
          hitSlop={10}
          onPress={() => {
            setPicks([])
            setHand(null)
          }}
        >
          <Text style={styles.meta}>Change assets</Text>
        </Pressable>
      </View>
    </View>
  )
}

/**
 * What else the player should know before calling: the crowd's lean, a safety check for on-chain tokens,
 * and a note when the US market is closed for tokenized stocks.
 */
function AssetInsight({ asset, width, now }: { asset: Asset; width: number; now: number }) {
  const safety = useTokenSafety(asset.deck === 'trending' ? asset.tokenAddress : undefined, asset.pool)
  const spark = (asset.sparkline?.length ? asset.sparkline : (safety.data?.sparkline ?? [])).filter(
    (_, i, a) => i % Math.max(1, Math.floor(a.length / 84)) === 0,
  )
  const s = safety.data
  return (
    <View style={{ alignSelf: 'stretch', gap: 10, marginTop: 4 }}>
      <Sparkline data={spark} height={asset.deck === 'trending' ? 44 : 56} width={width} />
      {asset.crowd ? <CrowdBar calls={asset.crowd.calls} calibrated={asset.crowd.calibratedUpPct} upPct={asset.crowd.upPct} /> : null}
      {asset.deck === 'trending' ? (
        s ? (
          <View style={styles.safety}>
            <SafetyFact good={(s.gtScore ?? 0) >= 60} label="Score" value={s.gtScore == null ? '–' : String(s.gtScore)} />
            <SafetyFact good={s.mintAuthority === 'no'} label="Mint" value={s.mintAuthority === 'no' ? 'off' : s.mintAuthority === 'yes' ? 'on' : '?'} />
            <SafetyFact good={s.freezeAuthority === 'no'} label="Freeze" value={s.freezeAuthority === 'no' ? 'off' : s.freezeAuthority === 'yes' ? 'on' : '?'} />
            <SafetyFact good={(s.top10Pct ?? 100) < 40} label="Top 10" value={s.top10Pct == null ? '–' : `${Math.round(s.top10Pct)}%`} />
          </View>
        ) : (
          <Text style={styles.meta}>{safety.isLoading ? 'Checking the token…' : 'No safety data for this token'}</Text>
        )
      ) : null}
      {asset.deck === 'stocks' && !asset.id.includes('gold') && !usMarketOpen(now) ? (
        <Text style={styles.meta}>US market closed: the token still trades, often more thinly.</Text>
      ) : null}
    </View>
  )
}

function SafetyFact({ label, value, good }: { label: string; value: string; good: boolean }) {
  return (
    <View style={{ alignItems: 'center', flex: 1, gap: 2 }}>
      <Text style={[styles.safetyValue, { color: good ? C.text : C.down }]}>{value}</Text>
      <Text style={styles.safetyLabel}>{label}</Text>
    </View>
  )
}

/** Share of today's calls that say higher, turquoise vs violet. */
function CrowdBar({ upPct, calls, calibrated }: { upPct: number; calls: number; calibrated: number | null }) {
  return (
    <View style={{ gap: 6 }}>
      <View style={styles.crowdTrack}>
        <View style={{ backgroundColor: C.up, flex: upPct }} />
        <View style={{ backgroundColor: C.down, flex: 100 - upPct }} />
      </View>
      <Text style={[styles.meta, { fontSize: 12 }]}>
        {upPct}% of {calls} calls say higher{calibrated != null ? `, sharp players ${calibrated}%` : ''}
      </Text>
    </View>
  )
}

/** The checkmark lands with a spring while a ring of light spreads out behind it. */
function SealedCheck() {
  'use no memo'
  const reduce = useReduceMotion()
  const [ring] = useState(() => new Animated.Value(0))
  useEffect(() => {
    if (reduce) return
    Animated.loop(Animated.timing(ring, { duration: 1600, easing: Easing.out(Easing.quad), toValue: 1, useNativeDriver: true }), { iterations: 3 }).start()
  }, [ring, reduce])
  const scale = ring.interpolate({ inputRange: [0, 1], outputRange: [1, 2.6] })
  const opacity = ring.interpolate({ inputRange: [0, 0.2, 1], outputRange: [0, 0.6, 0] })
  return (
    <View style={{ alignItems: 'center', height: 120, justifyContent: 'center', width: 120 }}>
      <Animated.View style={[styles.ring, { opacity, transform: [{ scale }] }]} />
      <Pop style={styles.check}>
        <Ionicons color={C.onLight} name="checkmark" size={36} />
      </Pop>
    </View>
  )
}

function LockedIn({ today: round }: { today: Today }) {
  const wallet = useMobileWallet()
  const player = usePlayer(wallet.account?.address)
  const router = useRouter()
  const now = useNow()
  const today = player.data?.history.find((f) => f.day === round.day)
  const bySymbol: Record<string, Labeled> = {
    ...Object.fromEntries(Object.entries(player.data?.labels ?? {}).map(([id, l]) => [id, { ...l, id }])),
    ...Object.fromEntries(round.assets.map((a) => [a.id, a])),
  }
  const crowdById = Object.fromEntries(round.assets.map((a) => [a.id, a.crowd]))
  // Where the best-calibrated players lean the other way from you.
  const dissent = (today?.picks ?? []).flatMap((p) => {
    const c = crowdById[p.id]
    if (!c || c.calibratedUpPct == null || c.calibratedCalls < 2) return []
    const theyUp = c.calibratedUpPct >= 55
    const theyDown = c.calibratedUpPct <= 45
    if ((p.up && theyDown) || (!p.up && theyUp)) return [{ id: p.id, pct: theyUp ? c.calibratedUpPct : 100 - c.calibratedUpPct, up: theyUp }]
    return []
  })
  const [h, m] = formatCountdown(today ? today.resolveAt + 3600_000 - now : 0).split(' ')
  return (
    <View style={{ flex: 1, gap: 22, justifyContent: 'center' }}>
      <Enter style={{ alignItems: 'center', gap: 4 }}>
        <Text style={styles.meta}>Results in</Text>
        <Text style={styles.countdown}>
          {h}
          <Text style={{ color: C.faint }}> {m ?? ''}</Text>
        </Text>
        <Text style={styles.meta}>Next round opens in {formatCountdown(round.closesAt - now)}</Text>
      </Enter>
      {today ? (
        <Enter delay={150} distance={40} style={styles.sheet}>
          <PickList bySymbol={bySymbol} picks={today.picks} stagger={60} />
        </Enter>
      ) : null}
      {dissent.map((d) => (
        <Enter delay={400} key={d.id} style={styles.alert}>
          <Ionicons color={d.up ? C.up : C.down} name="pulse" size={16} />
          <Text style={styles.alertText}>
            Sharp players lean {d.up ? 'higher' : 'lower'} on {bySymbol[d.id]?.symbol ?? d.id} ({d.pct}%), against your call.
          </Text>
        </Enter>
      ))}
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
  alert: { alignItems: 'center', backgroundColor: C.card, borderRadius: 18, flexDirection: 'row', gap: 10, padding: 14 },
  alertText: { color: C.text, flex: 1, fontFamily: FONT.regular, fontSize: 13, lineHeight: 18 },
  crowdTrack: { borderRadius: 3, flexDirection: 'row', gap: 2, height: 6, overflow: 'hidden' },
  safety: { backgroundColor: C.card, borderRadius: 18, flexDirection: 'row', paddingVertical: 10 },
  safetyLabel: { color: C.muted, fontFamily: FONT.regular, fontSize: 11 },
  safetyValue: { fontFamily: FONT.display, fontSize: 15 },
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
  ring: { borderColor: C.up, borderRadius: 36, borderWidth: 2, height: 72, position: 'absolute', width: 72 },
  rail: { flexDirection: 'row', gap: 10, justifyContent: 'center' },
  railItem: { borderColor: 'transparent', borderRadius: 22, borderWidth: 2, padding: 3 },
  railItemOn: { borderColor: C.text },
  range: { borderTopColor: C.line, borderTopWidth: 1, flexDirection: 'row', justifyContent: 'space-between', marginTop: 4, paddingTop: 14 },
  rangeText: { color: C.muted, fontFamily: FONT.regular, fontSize: 14 },
  sheet: { backgroundColor: C.sheet, borderRadius: 32, gap: 12, padding: 22 },
  symbol: { color: C.text, fontFamily: FONT.display, fontSize: 17 },
  title: { color: C.text, fontFamily: FONT.display, fontSize: 24, letterSpacing: -0.8, textAlign: 'center' },
})
