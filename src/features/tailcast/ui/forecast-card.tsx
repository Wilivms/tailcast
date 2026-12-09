import * as Haptics from 'expo-haptics'
import { useEffect, useMemo, useRef, useState } from 'react'
import { Animated, PanResponder, Pressable, StyleSheet, Text, useWindowDimensions, View } from 'react-native'

import type { RoundAsset } from '../data-access/api'
import { AssetLogo, KindChip, Sparkline } from './primitives'
import { C, CONFIDENCE_LABEL, formatPct, formatPrice , FONT } from './theme'

const THRESHOLD = 110

export function ForecastCard({
  asset,
  confidence,
  levels,
  onConfidence,
  onDecide,
  position,
  total,
}: {
  asset: RoundAsset
  confidence: number
  levels: number[]
  onConfidence: (c: number) => void
  onDecide: (up: boolean) => void
  position: number
  total: number
}) {
  const { width } = useWindowDimensions()
  'use no memo' // Animated values and PanResponder are mutable by design; keep this component out of the React Compiler.
  const [pan] = useState(() => new Animated.ValueXY())
  const decideRef = useRef(onDecide)
  useEffect(() => {
    decideRef.current = onDecide
  }, [onDecide])

  const responder = useMemo(
    () =>
      PanResponder.create({
        onMoveShouldSetPanResponder: (_, g) => Math.abs(g.dx) > 8 && Math.abs(g.dx) > Math.abs(g.dy),
        onPanResponderMove: Animated.event([null, { dx: pan.x, dy: pan.y }], { useNativeDriver: false }),
        onPanResponderRelease: (_, g) => {
          if (Math.abs(g.dx) > THRESHOLD) {
            const up = g.dx > 0
            Animated.timing(pan, {
              duration: 180,
              toValue: { x: (up ? 1 : -1) * width * 1.2, y: g.dy },
              useNativeDriver: false,
            }).start(() => {
              pan.setValue({ x: 0, y: 0 })
              decideRef.current(up)
            })
            void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium).catch(() => undefined)
          } else {
            Animated.spring(pan, { friction: 6, toValue: { x: 0, y: 0 }, useNativeDriver: false }).start()
          }
        },
      }),
    [pan, width],
  )

  const rotate = pan.x.interpolate({ extrapolate: 'clamp', inputRange: [-width, 0, width], outputRange: ['-14deg', '0deg', '14deg'] })
  const upOpacity = pan.x.interpolate({ extrapolate: 'clamp', inputRange: [0, THRESHOLD], outputRange: [0, 1] })
  const downOpacity = pan.x.interpolate({ extrapolate: 'clamp', inputRange: [-THRESHOLD, 0], outputRange: [1, 0] })

  const change = asset.change24h ?? 0
  const trend = (asset.change7d ?? change) >= 0 ? C.up : C.down
  const spark = (asset.sparkline ?? []).filter((_, i, a) => i % Math.max(1, Math.floor(a.length / 84)) === 0)

  function press(up: boolean) {
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => undefined)
    onDecide(up)
  }

  return (
    <View style={{ gap: 14 }}>
      <Animated.View
        {...responder.panHandlers}
        style={[styles.card, { transform: [{ translateX: pan.x }, { translateY: Animated.multiply(pan.y, 0.15) }, { rotate }] }]}
      >
        <Animated.View style={[styles.stamp, styles.stampUp, { opacity: upOpacity }]}>
          <Text style={[styles.stampText, { color: C.up }]}>Higher</Text>
        </Animated.View>
        <Animated.View style={[styles.stamp, styles.stampDown, { opacity: downOpacity }]}>
          <Text style={[styles.stampText, { color: C.down }]}>Lower</Text>
        </Animated.View>

        <View style={styles.row}>
          <AssetLogo image={asset.image} symbol={asset.symbol} />
          <View style={{ flex: 1, gap: 4 }}>
            <Text style={styles.symbol}>{asset.symbol}</Text>
            <Text numberOfLines={1} style={styles.name}>
              {asset.name}
            </Text>
          </View>
          <Text style={styles.counter}>
            {position}/{total}
          </Text>
        </View>
        <KindChip kind={asset.kind} />
        <View style={{ gap: 2 }}>
          <Text style={styles.price}>{formatPrice(asset.price)}</Text>
          <Text style={[styles.change, { color: change >= 0 ? C.up : C.down }]}>
            {formatPct(change)} today · {formatPct(asset.change7d)} 7d
          </Text>
        </View>
        <Sparkline color={trend} data={spark} height={96} width={width - 76} />
        <Text style={styles.question}>Higher or lower in 24 hours?</Text>
      </Animated.View>

      <View style={styles.levels}>
        {levels.map((l) => (
          <Pressable
            accessibilityLabel={`${CONFIDENCE_LABEL[l] ?? ''} ${l} percent`}
            key={l}
            onPress={() => onConfidence(l)}
            style={[styles.level, confidence === l && styles.levelOn]}
          >
            <Text style={[styles.levelPct, confidence === l && { color: C.onLight }]}>{l}%</Text>
            <Text style={[styles.levelName, confidence === l && { color: C.onLight }]}>{CONFIDENCE_LABEL[l]}</Text>
          </Pressable>
        ))}
      </View>

      <View style={styles.actions}>
        <Pressable accessibilityRole="button" onPress={() => press(false)} style={[styles.action, { borderColor: C.down }]}>
          <Text style={[styles.actionText, { color: C.down }]}>↓ Lower</Text>
        </Pressable>
        <Pressable accessibilityRole="button" onPress={() => press(true)} style={[styles.action, { backgroundColor: C.up, borderColor: C.up }]}>
          <Text style={[styles.actionText, { color: C.onLight }]}>Higher ↑</Text>
        </Pressable>
      </View>
      <Text style={styles.hint}>Pick how sure you are, then swipe right for higher or left for lower.</Text>
    </View>
  )
}

const styles = StyleSheet.create({
  action: { alignItems: 'center', borderRadius: 999, borderWidth: 1.5, flex: 1, paddingVertical: 17 },
  actionText: { fontFamily: FONT.display, fontSize: 17 },
  actions: { flexDirection: 'row', gap: 12 },
  card: { backgroundColor: C.cardSolid, borderColor: C.line, borderRadius: 32, borderWidth: 1, gap: 14, overflow: 'hidden', padding: 22 },
  change: { fontFamily: FONT.medium, fontSize: 14 },
  counter: { color: C.faint, fontFamily: FONT.medium, fontSize: 14 },
  hint: { color: C.faint, fontSize: 12, textAlign: 'center' },
  level: { alignItems: 'center', backgroundColor: C.card, borderColor: C.line, borderRadius: 999, borderWidth: 1, flex: 1, paddingVertical: 10 },
  levelName: { color: C.muted, fontSize: 11 },
  levelOn: { backgroundColor: C.accent, borderColor: C.accent },
  levelPct: { color: C.text, fontFamily: FONT.display, fontSize: 17 },
  levels: { flexDirection: 'row', gap: 8 },
  name: { color: C.muted, fontSize: 14 },
  price: { color: C.text, fontFamily: FONT.displayHeavy, fontSize: 44, letterSpacing: -1.5, lineHeight: 48 },
  question: { color: C.text, fontFamily: FONT.medium, fontSize: 16 },
  row: { alignItems: 'center', flexDirection: 'row', gap: 12 },
  stamp: { borderRadius: 999, borderWidth: 2, paddingHorizontal: 14, paddingVertical: 6, position: 'absolute', top: 22, zIndex: 2 },
  stampDown: { backgroundColor: 'rgba(255,138,138,0.12)', borderColor: C.down, right: 18, transform: [{ rotate: '8deg' }] },
  stampText: { fontFamily: FONT.displayHeavy, fontSize: 20, letterSpacing: 1 },
  stampUp: { backgroundColor: 'rgba(124,224,195,0.12)', borderColor: C.up, left: 18, transform: [{ rotate: '-8deg' }] },
  symbol: { color: C.text, fontFamily: FONT.display, fontSize: 22 },
})
