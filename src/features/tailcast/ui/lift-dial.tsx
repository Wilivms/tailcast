import Ionicons from '@expo/vector-icons/Ionicons'
import * as Haptics from 'expo-haptics'
import { useEffect, useMemo, useRef, useState } from 'react'
import { Animated, Easing, PanResponder, StyleSheet, Text, View } from 'react-native'

import { useReduceMotion } from './motion'

import { C, CONFIDENCE_LABEL, FONT } from './theme'

export const DIAL_MAX = 100
const DISC = 68
const LEVELS = [
  { at: 25, confidence: 55 },
  { at: 50, confidence: 65 },
  { at: 75, confidence: 75 },
  { at: 98, confidence: 90 },
]

function levelFor(dy: number) {
  let found: number | null = null
  for (const l of LEVELS) if (Math.abs(dy) >= l.at) found = l.confidence
  return found
}

/**
 * One gesture for a whole call: lift the disc for "higher", pull it down for "lower".
 * How far you move it is how sure you are (55, 65, 75 or 90 %).
 * In "sign" mode the disc only lifts, and a full lift confirms.
 */
export function LiftDial({
  drag,
  mode = 'forecast',
  disabled,
  onCommit,
  symbol,
  hint,
}: {
  hint?: boolean
  drag: Animated.Value
  mode?: 'forecast' | 'sign'
  disabled?: boolean
  onCommit: (up: boolean, confidence: number) => void
  symbol?: string
}) {
  'use no memo' // Animated values and PanResponder are mutable by design; keep this out of the React Compiler.
  const [level, setLevel] = useState<number | null>(null)
  const [dir, setDir] = useState<'up' | 'down' | null>(null)
  const levelRef = useRef<number | null>(null)
  const commitRef = useRef(onCommit)
  commitRef.current = onCommit
  const disabledRef = useRef(disabled)
  disabledRef.current = disabled

  const reduce = useReduceMotion()
  // Teach the gesture once: the disc nudges up, then down.
  useEffect(() => {
    if (!hint || reduce) return
    const nudge = Animated.sequence([
      Animated.delay(900),
      Animated.timing(drag, { duration: 380, easing: Easing.out(Easing.quad), toValue: -26, useNativeDriver: false }),
      Animated.timing(drag, { duration: 420, easing: Easing.inOut(Easing.quad), toValue: 20, useNativeDriver: false }),
      Animated.spring(drag, { friction: 5, tension: 90, toValue: 0, useNativeDriver: false }),
    ])
    nudge.start()
    return () => nudge.stop()
  }, [hint, reduce, drag])

  const responder = useMemo(() => {
    const clamp = (dy: number) => Math.max(mode === 'sign' ? -DIAL_MAX : -DIAL_MAX, Math.min(mode === 'sign' ? 0 : DIAL_MAX, dy))
    const reset = () => {
      levelRef.current = null
      setLevel(null)
      setDir(null)
      Animated.spring(drag, { friction: 7, tension: 80, toValue: 0, useNativeDriver: false }).start()
    }
    return PanResponder.create({
      onMoveShouldSetPanResponder: (_, g) => !disabledRef.current && Math.abs(g.dy) > 4,
      onPanResponderGrant: () => {
        drag.stopAnimation()
        void Haptics.selectionAsync().catch(() => undefined)
      },
      onPanResponderMove: (_, g) => {
        const dy = clamp(g.dy)
        drag.setValue(dy)
        const next = mode === 'sign' ? (Math.abs(dy) >= DIAL_MAX * 0.92 ? 100 : null) : levelFor(dy)
        if (next !== levelRef.current) {
          levelRef.current = next
          setLevel(next)
          if (next) void Haptics.impactAsync(next >= 90 ? Haptics.ImpactFeedbackStyle.Heavy : Haptics.ImpactFeedbackStyle.Light).catch(() => undefined)
        }
        setDir(dy < -4 ? 'up' : dy > 4 ? 'down' : null)
      },
      onPanResponderRelease: (_, g) => {
        const dy = clamp(g.dy)
        const conf = levelRef.current
        if (!conf) return reset()
        void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => undefined)
        Animated.timing(drag, { duration: 140, toValue: dy < 0 ? -DIAL_MAX : DIAL_MAX, useNativeDriver: false }).start(() => {
          commitRef.current(dy < 0, conf)
          levelRef.current = null
          setLevel(null)
          setDir(null)
          drag.setValue(0)
        })
      },
      onPanResponderTerminate: reset,
      onStartShouldSetPanResponder: () => !disabledRef.current,
    })
  }, [drag, mode])

  const color = dir === 'up' ? C.up : dir === 'down' ? C.down : C.muted
  const discScale = drag.interpolate({ extrapolate: 'clamp', inputRange: [-DIAL_MAX, 0, DIAL_MAX], outputRange: [1.08, 1, 1.08] })

  let readout: string
  if (mode === 'sign') readout = level ? 'Release to sign' : dir ? 'Keep lifting' : 'Lift to sign'
  else if (level && dir) readout = `${dir === 'up' ? 'Higher' : 'Lower'}  ${level}%`
  else if (dir) readout = dir === 'up' ? 'Higher…' : 'Lower…'
  else readout = symbol ? `Lift if ${symbol} rises, pull if it falls` : 'Lift for higher, pull for lower'

  const trackHeight = (mode === 'sign' ? DIAL_MAX : DIAL_MAX * 2) + DISC
  const center = mode === 'sign' ? DIAL_MAX + DISC / 2 : DIAL_MAX + DISC / 2

  return (
    <View style={{ alignItems: 'center', gap: 14 }}>
      <View style={{ alignItems: 'center', gap: 2, height: 52, justifyContent: 'flex-end' }}>
        <Text style={[styles.readout, { color: level ? color : dir ? C.text : C.muted, fontSize: level ? 26 : 15 }]}>{readout}</Text>
        {mode === 'forecast' && level ? <Text style={styles.sub}>{CONFIDENCE_LABEL[level]}</Text> : null}
      </View>
      <View style={{ alignItems: 'center', height: trackHeight, marginVertical: 10, width: 220 }}>
        {/* rail and confidence ticks */}
        <View style={[styles.rail, { height: trackHeight - DISC, top: DISC / 2 }]} />
        {(mode === 'sign' ? [{ at: DIAL_MAX, confidence: 0 }] : LEVELS).flatMap((l) =>
          (mode === 'sign' ? [-1] : [-1, 1]).map((side) => {
            const active = level != null && ((side < 0 && dir === 'up') || (side > 0 && dir === 'down')) && l.confidence <= level
            return (
              <View key={`${l.at}${side}`} style={[styles.tickRow, { top: center + side * l.at - 8 }]}>
                <View style={[styles.tick, { backgroundColor: active ? (side < 0 ? C.up : C.down) : 'rgba(255,255,255,0.18)' }]} />
                {mode === 'forecast' ? (
                  <Text style={[styles.tickText, { color: active ? C.text : C.faint }]}>{l.confidence}%</Text>
                ) : null}
              </View>
            )
          }),
        )}
        {mode === 'forecast' ? (
          <>
            <Text style={[styles.end, { color: dir === 'up' ? C.up : C.faint, top: -6 }]}>Higher</Text>
            <Text style={[styles.end, { bottom: -6, color: dir === 'down' ? C.down : C.faint }]}>Lower</Text>
          </>
        ) : null}
        <Animated.View
          {...responder.panHandlers}
          accessibilityActions={
            mode === 'sign'
              ? [{ label: 'Sign', name: 'activate' }]
              : [
                  { label: 'Higher, 65 percent', name: 'increment' },
                  { label: 'Lower, 65 percent', name: 'decrement' },
                ]
          }
          accessibilityLabel={mode === 'sign' ? 'Lift to sign' : 'Forecast dial. Lift for higher, pull down for lower.'}
          accessibilityRole="adjustable"
          onAccessibilityAction={(e) => {
            if (disabled) return
            if (e.nativeEvent.actionName === 'activate') onCommit(true, 100)
            if (e.nativeEvent.actionName === 'increment') onCommit(true, 65)
            if (e.nativeEvent.actionName === 'decrement') onCommit(false, 65)
          }}
          style={[
            styles.disc,
            {
              opacity: disabled ? 0.4 : 1,
              shadowColor: dir === 'down' ? C.down : C.up,
              top: center - DISC / 2,
              transform: [{ translateY: drag }, { scale: discScale }],
            },
          ]}
        >
          <Ionicons color={C.onLight} name="chevron-up" size={20} />
          {mode === 'forecast' ? <Ionicons color={C.onLight} name="chevron-down" size={20} style={{ marginTop: 2 }} /> : null}
        </Animated.View>
      </View>
    </View>
  )
}

const styles = StyleSheet.create({
  disc: {
    alignItems: 'center',
    backgroundColor: C.text,
    borderRadius: DISC / 2,
    elevation: 12,
    height: DISC,
    justifyContent: 'center',
    position: 'absolute',
    shadowOffset: { height: 0, width: 0 },
    shadowOpacity: 0.8,
    shadowRadius: 24,
    width: DISC,
  },
  rail: { backgroundColor: 'rgba(255,255,255,0.08)', borderRadius: 1, position: 'absolute', width: 2 },
  readout: { fontFamily: FONT.display, letterSpacing: -0.4 },
  sub: { color: C.muted, fontFamily: FONT.regular, fontSize: 13 },
  tick: { borderRadius: 1, height: 2, width: 22 },
  tickRow: { alignItems: 'center', flexDirection: 'row', gap: 10, height: 16, left: 110 - 11, position: 'absolute' },
  end: { fontFamily: FONT.medium, fontSize: 12, left: 0, position: 'absolute', right: 0, textAlign: 'center' },
  tickText: { fontFamily: FONT.medium, fontSize: 11 },
})
