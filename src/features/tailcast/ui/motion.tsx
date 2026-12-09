import { useEffect, useState, type ReactNode } from 'react'
import { AccessibilityInfo, Animated, Easing, type StyleProp, type ViewStyle } from 'react-native'
import { Path, type PathProps } from 'react-native-svg'

/** Follows Android's "Remove animations" setting. */
export function useReduceMotion() {
  const [reduce, setReduce] = useState(false)
  useEffect(() => {
    void AccessibilityInfo.isReduceMotionEnabled().then(setReduce).catch(() => undefined)
    const sub = AccessibilityInfo.addEventListener('reduceMotionChanged', setReduce)
    return () => sub.remove()
  }, [])
  return reduce
}

export const EASE_OUT = Easing.bezier(0.22, 1, 0.36, 1)

/** Fade and rise into place once, after `delay` ms. */
export function Enter({ children, delay = 0, distance = 16, style }: { children: ReactNode; delay?: number; distance?: number; style?: StyleProp<ViewStyle> }) {
  'use no memo'
  const reduce = useReduceMotion()
  const [t] = useState(() => new Animated.Value(0))
  useEffect(() => {
    if (reduce) return t.setValue(1)
    Animated.timing(t, { delay, duration: 620, easing: EASE_OUT, toValue: 1, useNativeDriver: true }).start()
  }, [t, delay, reduce])
  const translateY = t.interpolate({ inputRange: [0, 1], outputRange: [distance, 0] })
  return <Animated.View style={[style, { opacity: t, transform: [{ translateY }] }]}>{children}</Animated.View>
}

/** Pops in with a spring the first time it mounts. */
export function Pop({ children, style }: { children: ReactNode; style?: StyleProp<ViewStyle> }) {
  'use no memo'
  const reduce = useReduceMotion()
  const [s] = useState(() => new Animated.Value(reduce ? 1 : 0))
  useEffect(() => {
    if (reduce) return s.setValue(1)
    Animated.spring(s, { friction: 4, tension: 180, toValue: 1, useNativeDriver: true }).start()
  }, [s, reduce])
  return <Animated.View style={[style, { opacity: s, transform: [{ scale: s }] }]}>{children}</Animated.View>
}

/** Counts a number up from 0 when it first shows. */
export function useCountUp(target: number, duration = 900) {
  const reduce = useReduceMotion()
  const [value, setValue] = useState(reduce ? target : 0)
  useEffect(() => {
    if (reduce) return setValue(target)
    const v = new Animated.Value(0)
    const id = v.addListener(({ value: x }) => setValue(Math.round(x)))
    Animated.timing(v, { duration, easing: EASE_OUT, toValue: target, useNativeDriver: false }).start()
    return () => v.removeListener(id)
  }, [target, duration, reduce])
  return value
}

const AnimatedSvgPath = Animated.createAnimatedComponent(Path)

/** An SVG path that draws itself from start to end. */
export function DrawPath({ length = 1200, duration = 900, ...props }: PathProps & { length?: number; duration?: number }) {
  'use no memo'
  const reduce = useReduceMotion()
  const [off] = useState(() => new Animated.Value(reduce ? 0 : length))
  useEffect(() => {
    if (reduce) return off.setValue(0)
    off.setValue(length)
    Animated.timing(off, { duration, easing: EASE_OUT, toValue: 0, useNativeDriver: false }).start()
  }, [off, length, duration, reduce, props.d])
  return <AnimatedSvgPath {...props} strokeDasharray={`${length}, ${length}`} strokeDashoffset={off} />
}
