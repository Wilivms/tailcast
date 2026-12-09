'use no memo'
import { FlexWidget, TextWidget } from 'react-native-android-widget'

import type { WidgetState } from './widget-data'

const WHITE = '#FFFFFF'
const MUTED = '#8E8E93'
const UP = '#3FE0C5'
const DOWN = '#8B7CFF'

function countdown(ms: number) {
  if (ms <= 0) return 'now'
  const h = Math.floor(ms / 3600_000)
  const m = Math.floor((ms % 3600_000) / 60_000)
  return h ? `${h}h ${String(m).padStart(2, '0')}m` : `${m}m`
}

/**
 * Home-screen widget: today's calls and the time left until they are scored,
 * or an open round with the crowd's strongest lean. Tapping opens the app.
 */
export function TailcastWidget({ state }: { state: WidgetState }) {
  const { today, player, now } = state
  const mine = player?.history.find((f) => f.day === today?.day)
  const labels: Record<string, string> = {}
  for (const [id, l] of Object.entries(player?.labels ?? {})) labels[id] = l.symbol
  for (const a of today?.assets ?? []) labels[a.id] = a.symbol
  const hot = (today?.assets ?? [])
    .filter((a) => a.crowd)
    .sort((a, b) => (b.crowd?.calls ?? 0) - (a.crowd?.calls ?? 0))[0]

  let title: string
  let sub: string
  if (!today) {
    title = 'Tailcast'
    sub = 'Open the app to load today’s round'
  } else if (mine) {
    title = `Results in ${countdown(mine.resolveAt + 3600_000 - now)}`
    sub = `${mine.picks.length} call${mine.picks.length > 1 ? 's' : ''} signed on Solana`
  } else {
    title = 'Your calls are open'
    sub = `Round closes in ${countdown(today.closesAt - now)}`
  }

  return (
    <FlexWidget
      clickAction="OPEN_APP"
      style={{
        backgroundGradient: { from: '#000000', orientation: 'TOP_BOTTOM', to: '#0B1A3A' },
        borderRadius: 28,
        flexDirection: 'column',
        height: 'match_parent',
        justifyContent: 'space-between',
        padding: 16,
        width: 'match_parent',
      }}
    >
      <FlexWidget style={{ flexDirection: 'row', justifyContent: 'space-between', width: 'match_parent' }}>
        <TextWidget style={{ color: WHITE, fontSize: 14, fontWeight: '600' }} text="tailcast" />
        {player?.stats.streak ? (
          <TextWidget style={{ color: MUTED, fontSize: 12 }} text={`${player.stats.streak}-day streak`} />
        ) : null}
      </FlexWidget>
      <FlexWidget style={{ flexDirection: 'column' }}>
        <TextWidget style={{ color: WHITE, fontSize: 22, fontWeight: '600' }} text={title} />
        <TextWidget style={{ color: MUTED, fontSize: 12 }} text={sub} />
      </FlexWidget>
      {mine ? (
        <FlexWidget style={{ flexDirection: 'row', flexGap: 10 }}>
          {mine.picks.slice(0, 5).map((p) => (
            <TextWidget
              key={p.id}
              style={{ color: p.up ? UP : DOWN, fontSize: 13, fontWeight: '600' }}
              text={`${p.up ? '↑' : '↓'}${labels[p.id] ?? p.id.slice(0, 5)}`}
            />
          ))}
          {mine.picks.length > 5 ? <TextWidget style={{ color: MUTED, fontSize: 13 }} text={`+${mine.picks.length - 5}`} /> : null}
        </FlexWidget>
      ) : hot?.crowd ? (
        <TextWidget
          style={{ color: hot.crowd.upPct >= 50 ? UP : DOWN, fontSize: 13 }}
          text={`Crowd: ${hot.crowd.upPct >= 50 ? hot.crowd.upPct : 100 - hot.crowd.upPct}% say ${hot.symbol} goes ${hot.crowd.upPct >= 50 ? 'higher' : 'lower'}`}
        />
      ) : (
        <TextWidget style={{ color: MUTED, fontSize: 12 }} text="Data by Coingecko API" />
      )}
    </FlexWidget>
  )
}
