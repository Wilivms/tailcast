import { useEffect, useState, type ReactNode } from 'react'
import { Image, Pressable, StyleSheet, Text, View, type ViewStyle } from 'react-native'
import Svg, { Defs, LinearGradient, Path, Stop } from 'react-native-svg'

import { LinearGradient as Glow } from 'expo-linear-gradient'

import { C, FONT, KIND_LABEL } from './theme'

export function Screen({ children }: { children: ReactNode }) {
  return (
    <View style={s.screen}>
      {/* sky glow behind the header, like dawn over the twilight */}
      <Glow
        colors={['rgba(122,92,255,0.42)', 'rgba(59,75,216,0.18)', C.bg]}
        locations={[0, 0.45, 1]}
        end={{ x: 0.7, y: 1 }}
        pointerEvents="none"
        start={{ x: 0.1, y: 0 }}
        style={s.glow}
      />
      {children}
    </View>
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
  return (
    <View style={[s.chip, { borderColor: k.color }]}>
      <Text style={[s.chipText, { color: k.color }]}>{k.label}</Text>
    </View>
  )
}

export function Button({
  label,
  onPress,
  variant = 'primary',
  disabled,
  color,
}: {
  label: string
  onPress: () => void
  variant?: 'primary' | 'ghost'
  disabled?: boolean
  color?: string
}) {
  const bg = variant === 'primary' ? (color ?? C.text) : 'transparent'
  return (
    <Pressable
      accessibilityRole="button"
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [
        s.button,
        { backgroundColor: bg, borderColor: variant === 'ghost' ? C.line : bg, opacity: disabled ? 0.4 : pressed ? 0.8 : 1 },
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

export function AssetLogo({ image, symbol, size = 44 }: { image?: string; symbol: string; size?: number }) {
  const [failed, setFailed] = useState(false)
  if (image && !failed) {
    return (
      <Image
        onError={() => setFailed(true)}
        source={{ uri: image }}
        style={{ backgroundColor: C.cardSolid, borderRadius: size / 2, height: size, width: size }}
      />
    )
  }
  return (
    <View style={[s.logoFallback, { borderRadius: size / 2, height: size, width: size }]}>
      <Text style={{ color: C.text, fontWeight: '700' }}>{symbol.slice(0, 2)}</Text>
    </View>
  )
}

export function Sparkline({ data, width, height, color }: { data: number[]; width: number; height: number; color: string }) {
  if (!data || data.length < 2) return <View style={{ height, width }} />
  const min = Math.min(...data)
  const max = Math.max(...data)
  const span = max - min || 1
  const step = width / (data.length - 1)
  const pts = data.map((v, i) => [i * step, height - 4 - ((v - min) / span) * (height - 8)])
  const line = pts.map(([x, y], i) => `${i ? 'L' : 'M'}${x.toFixed(1)},${y.toFixed(1)}`).join(' ')
  const area = `${line} L${width},${height} L0,${height} Z`
  return (
    <Svg height={height} width={width}>
      <Defs>
        <LinearGradient id="fill" x1="0" x2="0" y1="0" y2="1">
          <Stop offset="0" stopColor={color} stopOpacity={0.28} />
          <Stop offset="1" stopColor={color} stopOpacity={0} />
        </LinearGradient>
      </Defs>
      <Path d={area} fill="url(#fill)" />
      <Path d={line} fill="none" stroke={color} strokeLinejoin="round" strokeWidth={2} />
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

const s = StyleSheet.create({
  attribution: { color: C.faint, fontSize: 11, marginTop: 8, textAlign: 'center' },
  body: { fontSize: 15, lineHeight: 22 },
  button: { alignItems: 'center', borderRadius: 999, borderWidth: 1, paddingHorizontal: 22, paddingVertical: 16 },
  buttonText: { fontFamily: FONT.display, fontSize: 16, letterSpacing: 0.1 },
  card: { backgroundColor: C.card, borderColor: C.line, borderRadius: 28, borderWidth: 1, padding: 20 },
  chip: { alignSelf: 'flex-start', backgroundColor: 'rgba(255,255,255,0.05)', borderRadius: 999, borderWidth: 1, paddingHorizontal: 10, paddingVertical: 4 },
  chipText: { fontFamily: FONT.medium, fontSize: 12 },
  glow: { height: 520, left: 0, position: 'absolute', right: 0, top: 0 },
  h1: { color: C.text, fontFamily: FONT.display, fontSize: 30, letterSpacing: -0.8, lineHeight: 34 },
  label: { fontFamily: FONT.medium, fontSize: 14 },
  logoFallback: { alignItems: 'center', backgroundColor: C.cardSolid, justifyContent: 'center' },
  screen: { backgroundColor: C.bg, flex: 1 },
  stat: { alignItems: 'flex-start', flex: 1, gap: 2 },
  statLabel: { color: C.muted, fontSize: 13 },
  statValue: { fontFamily: FONT.display, fontSize: 26, letterSpacing: -0.5 },
})

/** Connect button in Tailcast colors, with the template's cancel handling. */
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
    <View style={{ gap: 8 }}>
      <Button label={label} onPress={() => void run()} />
      {error ? <Text style={{ color: C.down, fontSize: 13, textAlign: 'center' }}>{error}</Text> : null}
    </View>
  )
}
