import Ionicons from '@expo/vector-icons/Ionicons'
import * as Haptics from 'expo-haptics'
import { useEffect, useMemo, useRef, useState } from 'react'
import { Animated, PanResponder, StyleSheet, Text, View } from 'react-native'

import type { Asset } from '../data-access/api'
import { EASE_OUT, useReduceMotion } from './motion'
import { AssetLogo } from './primitives'
import { C, FONT, formatPct } from './theme'

const TAU = Math.PI * 2
const CARD_W = 108
const CARD_H = 142

// Sampled every 10 degrees: Animated can interpolate between samples but cannot compute sin or cos itself.
const SAMPLES = Array.from({ length: 37 }, (_, k) => (k * TAU) / 36)
const angleOf = (x: number) => (x > Math.PI ? x - TAU : x) // 0..2π -> -π..π, 0 is the front

/**
 * A ring of asset cards you spin with a finger, in the spirit of a 3D photo carousel.
 * The card at the front is the focused one; tapping it (or the button below the ring) toggles it.
 * Everything moves on the native driver: one rotation value, and per card a modulo plus sampled interpolations.
 */
export function CoinRing({
  items,
  selected,
  onFocusChange,
  onTapFront,
  radius = 180,
}: {
  items: Asset[]
  selected: Set<string>
  onFocusChange: (asset: Asset) => void
  onTapFront: (asset: Asset) => void
  radius?: number
}) {
  'use no memo'
  const n = Math.max(items.length, 1)
  const step = TAU / n
  const reduce = useReduceMotion()
  const [rot] = useState(() => new Animated.Value(0))
  const rotRef = useRef(0)
  const startRef = useRef(0)
  const focusRef = useRef(0)
  const touchRef = useRef({ x: 0, w: 0 })
  const [focus, setFocus] = useState(0)
  // Fewer cards sit closer together; many cards spread over a wider ring.
  const R = Math.max(120, Math.min(radius, (CARD_W * 0.9) / step))

  const focusOf = (r: number) => (((Math.round(-r / step) % n) + n) % n)
  const latest = useRef({ items, onFocusChange, onTapFront })
  latest.current = { items, onFocusChange, onTapFront }

  function setFocusIndex(i: number, haptic: boolean) {
    if (i === focusRef.current) return
    focusRef.current = i
    setFocus(i)
    if (haptic) void Haptics.selectionAsync().catch(() => undefined)
    const a = latest.current.items[i]
    if (a) latest.current.onFocusChange(a)
  }

  function spinTo(target: number) {
    rotRef.current = target
    setFocusIndex(focusOf(target), false)
    if (reduce) return rot.setValue(target)
    Animated.spring(rot, { friction: 9, tension: 55, toValue: target, useNativeDriver: true }).start()
  }

  // The parent remounts the ring for each deck (key = deck id); a short spin-in makes it read as a ring.
  const key = items.map((a) => a.id).join(',')
  useEffect(() => {
    if (reduce || items.length < 2) return
    rot.setValue(-step * 2.5)
    Animated.timing(rot, { duration: 900, easing: EASE_OUT, toValue: 0, useNativeDriver: true }).start()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const pan = useMemo(
    () =>
      PanResponder.create({
        onMoveShouldSetPanResponder: (_, g) => Math.abs(g.dx) > 6 && Math.abs(g.dx) > Math.abs(g.dy),
        onPanResponderGrant: (e) => {
          touchRef.current.x = e.nativeEvent.locationX
          startRef.current = rotRef.current
          rot.stopAnimation((v) => {
            rotRef.current = v
            startRef.current = v
          })
        },
        onPanResponderMove: (_, g) => {
          const r = startRef.current + g.dx / R
          rotRef.current = r
          rot.setValue(r)
          setFocusIndex(focusOf(r), true)
        },
        onPanResponderRelease: (_, g) => {
          const { x, w } = touchRef.current
          if (Math.abs(g.dx) < 6 && Math.abs(g.dy) < 6) {
            // A tap: on the front card it toggles it, on a side card it brings that card to the front.
            const off = x - w / 2
            if (Math.abs(off) < CARD_W / 2) {
              const a = latest.current.items[focusRef.current]
              if (a) latest.current.onTapFront(a)
              return
            }
            return spinTo(Math.round(rotRef.current / step) * step + (off > 0 ? -step : step))
          }
          const fling = Math.max(-1.6, Math.min(1.6, (g.vx * 260) / R))
          spinTo(Math.round((startRef.current + g.dx / R + fling) / step) * step)
        },
        onPanResponderTerminate: () => spinTo(Math.round(rotRef.current / step) * step),
        onStartShouldSetPanResponder: () => true,
        // A vertical drag goes back to the page scroll; a horizontal one keeps spinning the ring.
        onPanResponderTerminationRequest: (_, g) => Math.abs(g.dy) > Math.abs(g.dx) + 4,
      }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [R, step, n, reduce],
  )

  // Built once per deck: recreating animated nodes on every render would stutter while spinning.
  const motion = useMemo(
    () =>
      items.map((_, i) => {
        const phase = Animated.modulo(Animated.add(rot, i * step + TAU * 1000), TAU)
        const ip = (f: (angle: number) => number) => phase.interpolate({ inputRange: SAMPLES, outputRange: SAMPLES.map((x) => f(angleOf(x))) })
        return {
          opacity: ip((t) => (Math.cos(t) < 0.2 ? 0 : Math.min(1, 0.08 + ((Math.cos(t) - 0.2) / 0.8) ** 1.4))),
          transform: [
            { perspective: 900 },
            { translateX: ip((t) => R * Math.sin(t)) },
            { rotateY: phase.interpolate({ inputRange: SAMPLES, outputRange: SAMPLES.map((x) => `${((angleOf(x) * 180) / Math.PI) * 0.9}deg`) }) },
            { scale: ip((t) => 0.62 + 0.38 * Math.max(0, Math.cos(t)) ** 2) },
          ],
        }
      }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [key, R, step],
  )

  // Draw back cards first so the front card is on top.
  const order = items
    .map((a, i) => {
      const d = Math.min((i - focus + n) % n, (focus - i + n) % n)
      return { a, d, i }
    })
    .sort((x, y) => y.d - x.d)

  const front = items[focus]

  return (
    <View
      accessibilityActions={[
        { label: 'Next asset', name: 'increment' },
        { label: 'Previous asset', name: 'decrement' },
      ]}
      accessibilityHint="Swipe left or right to spin, tap the front card to add it"
      accessibilityLabel={front ? `${front.symbol}, ${selected.has(front.id) ? 'picked' : 'not picked'}` : 'Asset ring'}
      accessibilityRole="adjustable"
      onAccessibilityAction={(e) => spinTo(rotRef.current + (e.nativeEvent.actionName === 'increment' ? -step : step))}
      onLayout={(e) => {
        touchRef.current.w = e.nativeEvent.layout.width
      }}
      style={styles.stage}
      {...pan.panHandlers}
    >
      {order.map(({ a, i }) => {
        const picked = selected.has(a.id)
        const change = a.change24h ?? 0
        return (
          <Animated.View
            key={a.id}
            pointerEvents="none"
            style={[
              styles.card,
              picked && styles.cardPicked,
              motion[i],
            ]}
          >
            <AssetLogo image={a.image} size={46} symbol={a.symbol} />
            <Text numberOfLines={1} style={styles.symbol}>
              {a.symbol}
            </Text>
            <Text style={[styles.change, { color: change >= 0 ? C.up : C.down }]}>{formatPct(change)}</Text>
            {picked ? (
              <View style={styles.check}>
                <Ionicons color={C.onLight} name="checkmark" size={13} />
              </View>
            ) : null}
          </Animated.View>
        )
      })}
    </View>
  )
}

const styles = StyleSheet.create({
  card: {
    alignItems: 'center',
    backgroundColor: C.card,
    borderColor: C.line,
    borderRadius: 26,
    borderWidth: 1,
    gap: 8,
    height: CARD_H,
    justifyContent: 'center',
    position: 'absolute',
    width: CARD_W,
  },
  cardPicked: { borderColor: C.up, borderWidth: 1.5, shadowColor: C.up, shadowOpacity: 0.7, shadowRadius: 18 },
  change: { fontFamily: FONT.medium, fontSize: 13 },
  check: { alignItems: 'center', backgroundColor: C.up, borderRadius: 11, height: 22, justifyContent: 'center', position: 'absolute', right: 10, top: 10, width: 22 },
  stage: { alignItems: 'center', height: CARD_H + 40, justifyContent: 'center', overflow: 'visible' },
  symbol: { color: C.text, fontFamily: FONT.display, fontSize: 16, maxWidth: CARD_W - 16 },
})
