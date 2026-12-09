import { useMobileWallet } from '@wallet-ui/react-native-kit'
import { ScrollView, Text, useWindowDimensions, View } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import Svg, { Circle, Line, Text as SvgText } from 'react-native-svg'

import { WalletFeatureAccount } from '@/features/wallet/wallet-feature-account'
import { WalletUiConnectButton } from '@/features/wallet/ui/wallet-ui-connect-button'

import type { CalibrationBucket } from './data-access/api'
import { usePlayer } from './data-access/use-tailcast'
import { Attribution, Body, Card, H1, Label, Screen, Stat } from './ui/primitives'
import { C } from './ui/theme'

export function ProfileScreen() {
  const insets = useSafeAreaInsets()
  const wallet = useMobileWallet()
  const player = usePlayer(wallet.account?.address)
  const s = player.data?.stats
  const { width } = useWindowDimensions()

  return (
    <Screen>
      <ScrollView contentContainerStyle={{ gap: 14, padding: 18, paddingBottom: 40, paddingTop: insets.top + 12 }}>
        <H1>You</H1>
        {wallet.account ? (
          <WalletFeatureAccount account={wallet.account} disconnect={wallet.disconnect} />
        ) : (
          <WalletUiConnectButton connect={wallet.connect} size="lg">
            Connect wallet
          </WalletUiConnectButton>
        )}
        {s ? (
          <>
            <Card style={{ flexDirection: 'row', gap: 10 }}>
              <Stat color={s.points >= 0 ? C.up : C.down} label="Points" value={String(s.points)} />
              <Stat label={player.data?.rank ? `of ${player.data.players}` : 'Rank'} value={player.data?.rank ? `#${player.data.rank}` : '—'} />
              <Stat color={C.gold} label="Streak" value={`${s.streak}d`} />
            </Card>
            <Card style={{ flexDirection: 'row', gap: 10 }}>
              <Stat label="Brier score" value={s.brier == null ? '—' : s.brier.toFixed(3)} />
              <Stat label="Hit rate" value={s.hitRate == null ? '—' : `${Math.round(s.hitRate * 100)}%`} />
              <Stat label="Rounds" value={String(s.forecasts)} />
            </Card>
            <Card style={{ gap: 10 }}>
              <Label>Calibration</Label>
              <Body>
                When you say 75%, are you right 75% of the time? Dots on the dashed line mean you are well calibrated.
                Below it, you are overconfident.
              </Body>
              <CalibrationChart buckets={s.calibration ?? []} size={width - 72} />
            </Card>
          </>
        ) : null}
        <Card style={{ gap: 8 }}>
          <Label>How scoring works</Label>
          <Body>
            Each call turns into a probability that the price goes up. After 24 hours Tailcast compares it with what
            happened (prices from Coingecko) and computes the Brier score: (probability − outcome)². Points are 100 × (1 −
            4 × Brier): a 50/50 guess scores 0, a right call at 90% scores +96, a wrong one at 90% scores −224. Honest
            confidence wins over time.
          </Body>
        </Card>
        <Attribution />
      </ScrollView>
    </Screen>
  )
}

function CalibrationChart({ buckets, size }: { buckets: CalibrationBucket[]; size: number }) {
  const pad = 30
  const h = Math.min(size, 260)
  const w = size
  const x = (c: number) => pad + ((c - 50) / 50) * (w - pad - 10)
  const y = (r: number) => h - pad - r * (h - pad - 10)
  if (!buckets.length) return <Body color={C.faint}>Your chart appears after your first scored round.</Body>
  return (
    <View>
      <Svg height={h} width={w}>
        <Line stroke={C.line} x1={pad} x2={w - 10} y1={h - pad} y2={h - pad} />
        <Line stroke={C.line} x1={pad} x2={pad} y1={10} y2={h - pad} />
        <Line stroke={C.faint} strokeDasharray="5,5" x1={x(50)} x2={x(100)} y1={y(0.5)} y2={y(1)} />
        {[50, 75, 100].map((c) => (
          <SvgText fill={C.faint} fontSize={10} key={c} textAnchor="middle" x={x(c)} y={h - 12}>
            {c}%
          </SvgText>
        ))}
        {[0, 0.5, 1].map((r) => (
          <SvgText fill={C.faint} fontSize={10} key={r} textAnchor="end" x={pad - 4} y={y(r) + 3}>
            {Math.round(r * 100)}
          </SvgText>
        ))}
        {buckets.map((b) => (
          <Circle
            cx={x(b.confidence)}
            cy={y(b.hitRate)}
            fill={b.hitRate * 100 >= b.confidence - 5 ? C.up : C.down}
            key={b.confidence}
            r={5 + Math.min(10, b.n)}
            opacity={0.85}
          />
        ))}
      </Svg>
      <Text style={{ color: C.faint, fontSize: 11, textAlign: 'center' }}>stated confidence → how often right (dot size = number of calls)</Text>
    </View>
  )
}
