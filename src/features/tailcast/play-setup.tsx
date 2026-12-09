import Ionicons from '@expo/vector-icons/Ionicons'
import * as Haptics from 'expo-haptics'
import { useMemo, useState } from 'react'
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native'

import type { Asset, Deck, DeckId, Today } from './data-access/api'
import { CoinRing } from './ui/coin-ring'
import { Enter, Pop } from './ui/motion'
import { AssetLogo, Button, Price } from './ui/primitives'
import { C, FONT, formatPct } from './ui/theme'

type Mode = 'deck' | 'pro'

const tick = () => void Haptics.selectionAsync().catch(() => undefined)

/** Picks a random hand from a deck. */
function deal(ids: string[], size: number) {
  const pool = [...ids]
  for (let i = pool.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1))
    ;[pool[i], pool[j]] = [pool[j], pool[i]]
  }
  return pool.slice(0, size)
}

export function Setup({ today, onStart }: { today: Today; onStart: (assets: Asset[]) => void }) {
  const [mode, setMode] = useState<Mode>('deck')
  const byId = useMemo(() => Object.fromEntries(today.assets.map((a) => [a.id, a])), [today.assets])
  const start = (ids: string[]) => onStart(ids.map((id) => byId[id]).filter(Boolean))

  return (
    <View style={{ flex: 1, gap: 16 }}>
      <Enter>
        <Text style={styles.title}>{mode === 'deck' ? 'Pick a deck' : 'Pick your own'}</Text>
        <Text style={styles.sub}>
          {mode === 'deck'
            ? 'Choose a theme and how many calls you want. We deal the cards.'
            : `Spin the ring and tap up to ${today.maxPicks} assets.`}
        </Text>
      </Enter>
      <Segmented mode={mode} onChange={setMode} />
      {mode === 'deck' ? (
        <DeckMode byId={byId} decks={today.decks} onStart={start} sizes={today.deckSizes} />
      ) : (
        <ProMode byId={byId} decks={today.decks} max={today.maxPicks} onStart={start} />
      )}
    </View>
  )
}

function Segmented({ mode, onChange }: { mode: Mode; onChange: (m: Mode) => void }) {
  const opts: { id: Mode; label: string }[] = [
    { id: 'deck', label: 'Decks' },
    { id: 'pro', label: 'Pro pick' },
  ]
  return (
    <View accessibilityRole="tablist" style={styles.segment}>
      {opts.map((o) => (
        <Pressable
          accessibilityRole="tab"
          accessibilityState={{ selected: mode === o.id }}
          key={o.id}
          onPress={() => {
            tick()
            onChange(o.id)
          }}
          style={[styles.segmentItem, mode === o.id && styles.segmentOn]}
        >
          <Text style={[styles.segmentText, { color: mode === o.id ? C.onLight : C.muted }]}>{o.label}</Text>
        </Pressable>
      ))}
    </View>
  )
}

function DeckMode({
  decks,
  byId,
  sizes,
  onStart,
}: {
  decks: Deck[]
  byId: Record<string, Asset>
  sizes: number[]
  onStart: (ids: string[]) => void
}) {
  const [deckId, setDeckId] = useState<DeckId | null>(null)
  const [size, setSize] = useState(5)
  const deck = decks.find((d) => d.id === deckId)
  const usable = decks.filter((d) => d.count >= Math.min(...sizes))
  return (
    <View style={{ flex: 1, gap: 14 }}>
      <ScrollView contentContainerStyle={{ gap: 10, paddingBottom: 6 }} showsVerticalScrollIndicator={false} style={{ flex: 1 }}>
        {usable.map((d, i) => {
          const on = d.id === deckId
          return (
            <Enter delay={60 + i * 60} distance={12} key={d.id}>
              <Pressable
                accessibilityRole="radio"
                accessibilityState={{ checked: on }}
                onPress={() => {
                  tick()
                  setDeckId(d.id)
                }}
                style={({ pressed }) => [styles.deck, on && styles.deckOn, { transform: [{ scale: pressed ? 0.985 : 1 }] }]}
              >
                <Fan ids={d.ids.slice(0, 3)} byId={byId} />
                <View style={{ flex: 1, gap: 2 }}>
                  <Text style={styles.deckName}>{d.name}</Text>
                  <Text numberOfLines={2} style={styles.deckBlurb}>
                    {d.blurb}
                  </Text>
                </View>
                <Text style={styles.deckCount}>{d.count}</Text>
              </Pressable>
            </Enter>
          )
        })}
      </ScrollView>
      <View style={{ gap: 12 }}>
        <View style={styles.sizes}>
          {sizes.map((n) => {
            const disabled = !!deck && deck.count < n
            return (
              <Pressable
                accessibilityRole="radio"
                accessibilityState={{ checked: size === n, disabled }}
                disabled={disabled}
                key={n}
                onPress={() => {
                  tick()
                  setSize(n)
                }}
                style={[styles.size, size === n && styles.sizeOn, disabled && { opacity: 0.3 }]}
              >
                <Text style={[styles.sizeText, { color: size === n ? C.onLight : C.text }]}>{n}</Text>
                <Text style={[styles.sizeLabel, { color: size === n ? C.onLight : C.muted }]}>calls</Text>
              </Pressable>
            )
          })}
        </View>
        <Button
          disabled={!deck}
          label={deck ? `Deal ${Math.min(size, deck.count)} from ${deck.name}` : 'Choose a deck'}
          onPress={() => deck && onStart(deal(deck.ids, Math.min(size, deck.count)))}
        />
      </View>
    </View>
  )
}

/** Three logos fanned out like a hand of cards. */
function Fan({ ids, byId }: { ids: string[]; byId: Record<string, Asset> }) {
  return (
    <View style={{ height: 40, width: 66 }}>
      {ids.map((id, i) => {
        const a = byId[id]
        return (
          <View
            key={id}
            style={{ left: i * 13, position: 'absolute', top: 2, transform: [{ rotate: `${(i - 1) * 9}deg` }] }}
          >
            <View style={styles.fanRing}>
              <AssetLogo image={a?.image} size={34} symbol={a?.symbol ?? id} />
            </View>
          </View>
        )
      })}
    </View>
  )
}

function ProMode({
  decks,
  byId,
  max,
  onStart,
}: {
  decks: Deck[]
  byId: Record<string, Asset>
  max: number
  onStart: (ids: string[]) => void
}) {
  // Solana & Seeker first, so SKR greets the player.
  const ordered = useMemo(() => [...decks].sort((a, b) => (a.id === 'solana' ? -1 : b.id === 'solana' ? 1 : 0)), [decks])
  const [deckId, setDeckId] = useState<DeckId>(ordered[0]?.id ?? 'solana')
  const [picked, setPicked] = useState<string[]>([])
  const items = useMemo(() => (decks.find((d) => d.id === deckId)?.ids ?? []).map((id) => byId[id]).filter(Boolean), [decks, deckId, byId])
  const [focused, setFocused] = useState<Asset | undefined>(items[0])
  const selected = useMemo(() => new Set(picked), [picked])
  const full = picked.length >= max

  function toggle(a: Asset) {
    if (selected.has(a.id)) {
      void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => undefined)
      return setPicked((p) => p.filter((x) => x !== a.id))
    }
    if (full) return void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning).catch(() => undefined)
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium).catch(() => undefined)
    setPicked((p) => [...p, a.id])
  }

  const f = focused && items.some((a) => a.id === focused.id) ? focused : items[0]
  const change = f?.change24h ?? 0
  const isOn = f ? selected.has(f.id) : false

  return (
    <View style={{ flex: 1, gap: 12 }}>
      <ScrollView contentContainerStyle={{ gap: 8 }} horizontal showsHorizontalScrollIndicator={false} style={{ flexGrow: 0 }}>
        {ordered.map((d) => {
          const on = d.id === deckId
          const n = picked.filter((id) => d.ids.includes(id)).length
          return (
            <Pressable
              accessibilityRole="tab"
              accessibilityState={{ selected: on }}
              key={d.id}
              onPress={() => {
                tick()
                setDeckId(d.id)
              }}
              style={[styles.chip, on && styles.chipOn]}
            >
              <Text style={[styles.chipText, { color: on ? C.onLight : C.text }]}>{d.name}</Text>
              {n ? <Text style={[styles.chipCount, { color: on ? C.onLight : C.up }]}>{n}</Text> : null}
            </Pressable>
          )
        })}
      </ScrollView>

      <CoinRing items={items} key={deckId} onFocusChange={setFocused} onTapFront={toggle} selected={selected} />

      {f ? (
        <View style={{ alignItems: 'center', gap: 2 }}>
          <Text numberOfLines={1} style={styles.focusName}>
            {f.name}
          </Text>
          <Price size={30} value={f.price} />
          <Text style={styles.focusMeta}>
            <Text style={{ color: change >= 0 ? C.up : C.down }}>{formatPct(change)}</Text> today
            {f.crowd ? `, ${f.crowd.upPct}% of ${f.crowd.calls} calls say higher` : ''}
          </Text>
        </View>
      ) : null}

      <View style={{ flex: 1 }} />

      <View style={styles.tray}>
        <View style={{ flex: 1, flexDirection: 'row', flexWrap: 'wrap', gap: 4 }}>
          {picked.length === 0 ? <Text style={styles.trayHint}>Nothing picked yet</Text> : null}
          {picked.map((id) => (
            <Pop key={id}>
              <Pressable accessibilityLabel={`Remove ${byId[id]?.symbol ?? id}`} onPress={() => byId[id] && toggle(byId[id])}>
                <AssetLogo image={byId[id]?.image} size={26} symbol={byId[id]?.symbol ?? id} />
              </Pressable>
            </Pop>
          ))}
        </View>
        <Text style={styles.trayCount}>
          {picked.length}/{max}
        </Text>
      </View>

      <View style={{ flexDirection: 'row', gap: 10 }}>
        <Pressable
          accessibilityRole="button"
          disabled={!f || (!isOn && full)}
          onPress={() => f && toggle(f)}
          style={({ pressed }) => [styles.toggle, isOn && styles.toggleOn, { opacity: !f || (!isOn && full) ? 0.4 : pressed ? 0.75 : 1 }]}
        >
          <Ionicons color={isOn ? C.up : C.text} name={isOn ? 'checkmark' : 'add'} size={18} />
          <Text style={styles.toggleText}>{f ? f.symbol : ''}</Text>
        </Pressable>
        <View style={{ flex: 1 }}>
          <Button
            disabled={!picked.length}
            label={picked.length ? `Make ${picked.length} call${picked.length > 1 ? 's' : ''}` : 'Pick at least one'}
            onPress={() => onStart(picked)}
          />
        </View>
      </View>
    </View>
  )
}

const styles = StyleSheet.create({
  chip: { alignItems: 'center', backgroundColor: C.cardHigh, borderRadius: 999, flexDirection: 'row', gap: 6, paddingHorizontal: 14, paddingVertical: 9 },
  chipCount: { fontFamily: FONT.display, fontSize: 13 },
  chipOn: { backgroundColor: C.text },
  chipText: { fontFamily: FONT.medium, fontSize: 14 },
  deck: { alignItems: 'center', backgroundColor: C.card, borderColor: 'transparent', borderRadius: 24, borderWidth: 1.5, flexDirection: 'row', gap: 14, padding: 14 },
  deckBlurb: { color: C.muted, fontFamily: FONT.regular, fontSize: 13, lineHeight: 18 },
  deckCount: { color: C.faint, fontFamily: FONT.display, fontSize: 15 },
  deckName: { color: C.text, fontFamily: FONT.display, fontSize: 16 },
  deckOn: { borderColor: C.text },
  fanRing: { backgroundColor: C.bg, borderRadius: 19, padding: 2 },
  focusMeta: { color: C.muted, fontFamily: FONT.regular, fontSize: 13, textAlign: 'center' },
  focusName: { color: C.muted, fontFamily: FONT.medium, fontSize: 14 },
  segment: { backgroundColor: C.card, borderRadius: 999, flexDirection: 'row', padding: 4 },
  segmentItem: { alignItems: 'center', borderRadius: 999, flex: 1, paddingVertical: 10 },
  segmentOn: { backgroundColor: C.text },
  segmentText: { fontFamily: FONT.display, fontSize: 14 },
  size: { alignItems: 'center', backgroundColor: C.card, borderRadius: 20, flex: 1, paddingVertical: 10 },
  sizeLabel: { fontFamily: FONT.regular, fontSize: 12 },
  sizeOn: { backgroundColor: C.text },
  sizeText: { fontFamily: FONT.display, fontSize: 22, letterSpacing: -0.6 },
  sizes: { flexDirection: 'row', gap: 10 },
  sub: { color: C.muted, fontFamily: FONT.regular, fontSize: 14, lineHeight: 20, marginTop: 4 },
  title: { color: C.text, fontFamily: FONT.display, fontSize: 28, letterSpacing: -1 },
  toggle: { alignItems: 'center', backgroundColor: C.cardHigh, borderColor: 'transparent', borderRadius: 999, borderWidth: 1.5, flexDirection: 'row', gap: 6, justifyContent: 'center', minWidth: 104, paddingHorizontal: 16 },
  toggleOn: { borderColor: C.up },
  toggleText: { color: C.text, fontFamily: FONT.display, fontSize: 15 },
  tray: { alignItems: 'center', backgroundColor: C.card, borderRadius: 20, flexDirection: 'row', gap: 10, minHeight: 48, paddingHorizontal: 12, paddingVertical: 10 },
  trayCount: { color: C.muted, fontFamily: FONT.display, fontSize: 14 },
  trayHint: { color: C.faint, fontFamily: FONT.regular, fontSize: 13 },
})
