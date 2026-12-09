import { useEffect, useState, type ReactNode } from 'react'
import { Animated, Easing, Image, Pressable, StyleSheet, Text, View, type ViewStyle } from 'react-native'
import Svg, { Defs, LinearGradient, Path, RadialGradient, Rect, Stop } from 'react-native-svg'

import { DrawPath, useReduceMotion } from './motion'
import { C, FONT, KIND_LABEL, splitPrice } from './theme'

type Opacity = Animated.Value | Animated.AnimatedInterpolation<number> | number

export function Screen({ children }: { children: ReactNode }) {
  return <View style={s.screen}>{children}</View>
}

/**
 * Light pooling up from the bottom edge.
 * `up` and `down` (0..1) brighten the turquoise or violet layer while the player drags.
 */
export function EdgeGlow({
  up = 0,
  down = 0,
  base = 1,
  height = 560,
  surge,
}: {
  up?: Opacity
  down?: Opacity
  base?: number
  height?: number
  surge?: Animated.Value
}) {
  'use no memo'
  const reduce = useReduceMotion()
  const [breath] = useState(() => new Animated.Value(1))
  useEffect(() => {
    if (reduce) return
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(breath, { duration: 2600, easing: Easing.inOut(Easing.sin), toValue: 0.72, useNativeDriver: true }),
        Animated.timing(breath, { duration: 2600, easing: Easing.inOut(Easing.sin), toValue: 1, useNativeDriver: true }),
      ]),
    )
    loop.start()
    return () => loop.stop()
  }, [breath, reduce])
  // cx/rx are fractions of the width; the light source sits just below the bottom edge.
  const layer = (id: string, color: string, cx: number, rx: number, opacity: Opacity) => (
    <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, { opacity }]}>
      <Svg height="100%" preserveAspectRatio="none" viewBox="0 0 100 100" width="100%">
        <Defs>
          <RadialGradient cx={cx * 100} cy={108} gradientUnits="userSpaceOnUse" id={id} rx={rx * 100} ry={95}>
            <Stop offset="0" stopColor={color} stopOpacity={0.95} />
            <Stop offset="0.45" stopColor={color} stopOpacity={0.3} />
            <Stop offset="1" stopColor={color} stopOpacity={0} />
          </RadialGradient>
        </Defs>
        <Rect fill={`url(#${id})`} height={100} width={100} x={0} y={0} />
      </Svg>
    </Animated.View>
  )
  return (
    <>
      {surge ? (
        <Animated.View pointerEvents="none" style={[s.glow, { height: '100%', opacity: surge }]}>
          {layer('gSurgeA', C.up, 0.5, 1.1, 1)}
          {layer('gSurgeB', C.blue, 0.2, 0.9, 0.8)}
        </Animated.View>
      ) : null}
    <Animated.View pointerEvents="none" style={[s.glow, { height, opacity: breath }]}>
      {layer('gBlue', C.blue, 0.15, 0.6, base * 0.8)}
      {layer('gViolet', C.down, 0.88, 0.5, base * 0.55)}
      {layer('gTeal', C.up, 0.5, 0.38, base * 0.35)}
      {layer('gUp', C.up, 0.5, 0.85, up)}
      {layer('gDown', C.down, 0.5, 0.85, down)}
    </Animated.View>
    </>
  )
}

export function Card({ children, style }: { children: ReactNode; style?: ViewStyle }) {
  return <View style={[s.card, style]}>{children}</View>
}

export function H1({ children }: { children: ReactNode }) {
  return <Text style={s.h1}>{children}</Text>
}

export function Label({ children, color = C.muted }: { children: ReactNode; color?: string }) {
  return <Text style={[s.label, { color }]}>{children}</Text>
}

export function Body({ children, color = C.muted, center }: { children: ReactNode; color?: string; center?: boolean }) {
  return <Text style={[s.body, { color, textAlign: center ? 'center' : 'left' }]}>{children}</Text>
}

export function Attribution() {
  return <Text style={s.attribution}>Data by Coingecko API</Text>
}

export function KindChip({ kind }: { kind: string }) {
  const k = KIND_LABEL[kind] ?? KIND_LABEL.token
  return <Text style={[s.kind, { color: k.color }]}>{k.label}</Text>
}

/** Big price with dimmed leading zeros or decimals, like $1,850.00. */
export function Price({ value, size = 56, align = 'center' }: { value?: number; size?: number; align?: 'center' | 'left' }) {
  const [lead, main, tail] = splitPrice(value)
  return (
    <Text
      adjustsFontSizeToFit
      numberOfLines={1}
      style={{ color: C.text, fontFamily: FONT.display, fontSize: size, letterSpacing: -size * 0.045, lineHeight: size * 1.12, textAlign: align }}
    >
      <Text style={{ color: C.faint }}>{lead}</Text>
      {main}
      <Text style={{ color: C.faint }}>{tail}</Text>
    </Text>
  )
}

export function Button({
  label,
  onPress,
  variant = 'primary',
  disabled,
}: {
  label: string
  onPress: () => void
  variant?: 'primary' | 'ghost'
  disabled?: boolean
}) {
  return (
    <Pressable
      accessibilityRole="button"
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [
        s.button,
        variant === 'primary' ? s.buttonPrimary : s.buttonGhost,
        { opacity: disabled ? 0.4 : pressed ? 0.75 : 1, transform: [{ scale: pressed ? 0.98 : 1 }] },
      ]}
    >
      <Text style={[s.buttonText, { color: variant === 'primary' ? C.onLight : C.text }]}>{label}</Text>
    </Pressable>
  )
}

export function Stat({ label, value, color = C.text }: { label: string; value: string; color?: string }) {
  return (
    <View style={s.stat}>
      <Text style={[s.statValue, { color }]}>{value}</Text>
      <Text style={s.statLabel}>{label}</Text>
    </View>
  )
}

export function AssetLogo({ image, symbol, size = 44, dim }: { image?: string; symbol: string; size?: number; dim?: boolean }) {
  const [failed, setFailed] = useState(false)
  const style = { borderRadius: size / 2, height: size, opacity: dim ? 0.35 : 1, width: size }
  if (image && !failed) {
    return <Image onError={() => setFailed(true)} source={{ uri: image }} style={[style, { backgroundColor: C.cardHigh }]} />
  }
  return (
    <View style={[s.logoFallback, style]}>
      <Text style={{ color: C.text, fontFamily: FONT.display, fontSize: size * 0.32 }}>{symbol.slice(0, 2)}</Text>
    </View>
  )
}

export function Sparkline({ data, width, height, color = C.text }: { data: number[]; width: number; height: number; color?: string }) {
  if (!data || data.length < 2) return <View style={{ height, width }} />
  const min = Math.min(...data)
  const max = Math.max(...data)
  const span = max - min || 1
  const step = width / (data.length - 1)
  const pts = data.map((v, i) => [i * step, height - 6 - ((v - min) / span) * (height - 12)])
  const line = pts.map(([x, y], i) => `${i ? 'L' : 'M'}${x.toFixed(1)},${y.toFixed(1)}`).join(' ')
  const area = `${line} L${width},${height} L0,${height} Z`
  return (
    <Svg height={height} width={width}>
      <Defs>
        <LinearGradient id="spark" x1="0" x2="0" y1="0" y2="1">
          <Stop offset="0" stopColor={color} stopOpacity={0.14} />
          <Stop offset="1" stopColor={color} stopOpacity={0} />
        </LinearGradient>
      </Defs>
      <Path d={area} fill="url(#spark)" />
      <DrawPath d={line} fill="none" length={width * 3} stroke={color} strokeLinejoin="round" strokeOpacity={0.85} strokeWidth={1.5} />
    </Svg>
  )
}

/** Re-renders every `everyMs` so countdowns stay live. */
export function useNow(everyMs = 30_000) {
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), everyMs)
    return () => clearInterval(t)
  }, [everyMs])
  return now
}

/** Connect button with the template's cancel handling. */
export function ConnectButton({ connect, label = 'Connect wallet' }: { connect: () => Promise<unknown>; label?: string }) {
  const [error, setError] = useState<string | null>(null)
  async function run() {
    setError(null)
    try {
      await connect()
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e)
      setError(/cancel/i.test(msg) ? 'The wallet request was dismissed. Tap to try again.' : `Could not connect: ${msg}`)
    }
  }
  return (
    <View style={{ gap: 10 }}>
      <Button label={label} onPress={() => void run()} />
      {error ? <Text style={{ color: C.muted, fontFamily: FONT.regular, fontSize: 13, textAlign: 'center' }}>{error}</Text> : null}
    </View>
  )
}

const s = StyleSheet.create({
  attribution: { color: C.faint, fontFamily: FONT.regular, fontSize: 11, marginTop: 4, textAlign: 'center' },
  body: { fontFamily: FONT.regular, fontSize: 15, lineHeight: 22 },
  button: { alignItems: 'center', borderRadius: 999, paddingHorizontal: 24, paddingVertical: 17 },
  buttonGhost: { backgroundColor: C.cardHigh },
  buttonPrimary: { backgroundColor: C.text },
  buttonText: { fontFamily: FONT.display, fontSize: 16 },
  card: { backgroundColor: C.card, borderRadius: 28, padding: 20 },
  glow: { bottom: 0, left: 0, position: 'absolute', right: 0 },
  h1: { color: C.text, fontFamily: FONT.display, fontSize: 30, letterSpacing: -1, lineHeight: 35 },
  kind: { fontFamily: FONT.medium, fontSize: 13 },
  label: { fontFamily: FONT.medium, fontSize: 13 },
  logoFallback: { alignItems: 'center', backgroundColor: C.cardHigh, justifyContent: 'center' },
  screen: { backgroundColor: C.bg, flex: 1 },
  stat: { alignItems: 'flex-start', flex: 1, gap: 2 },
  statLabel: { color: C.muted, fontFamily: FONT.regular, fontSize: 13 },
  statValue: { fontFamily: FONT.display, fontSize: 26, letterSpacing: -0.8 },
})
