import * as Notifications from 'expo-notifications'
import { Platform } from 'react-native'

Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldPlaySound: true,
    shouldSetBadge: false,
    shouldShowBanner: true,
    shouldShowList: true,
  }),
})

const CHANNEL = 'tailcast'
const RESULT_DELAY_MS = 25 * 60 * 60 * 1000 // results are scored one hour after the 24 h window, once prices settle

async function ensurePermission() {
  if (Platform.OS === 'android') {
    await Notifications.setNotificationChannelAsync(CHANNEL, {
      importance: Notifications.AndroidImportance.HIGH,
      lightColor: '#9BE15D',
      name: 'Results and new rounds',
      vibrationPattern: [0, 120, 80, 120],
    })
  }
  const current = await Notifications.getPermissionsAsync()
  if (current.granted) return true
  const asked = await Notifications.requestPermissionsAsync()
  return asked.granted
}

/** Schedules the "results are in" push for a forecast, and tomorrow's round reminder. */
export async function scheduleForecastNotifications(committedAtMs: number, symbols: string[]) {
  try {
    if (!(await ensurePermission())) return false
    const resultsAt = new Date(committedAtMs + RESULT_DELAY_MS)
    await Notifications.scheduleNotificationAsync({
      content: {
        body: `${symbols.join(', ')}: see how your calls landed and what they did to your Brier score.`,
        data: { screen: 'results' },
        title: 'Your Tailcast results are in',
      },
      trigger: { channelId: CHANNEL, date: resultsAt, type: Notifications.SchedulableTriggerInputTypes.DATE },
    })
    // Next round opens at 00:00 UTC. Remind a few hours later, local time.
    const next = new Date()
    next.setUTCHours(24, 0, 0, 0)
    const remindAt = new Date(next.getTime() + 8 * 60 * 60 * 1000)
    await Notifications.scheduleNotificationAsync({
      content: {
        body: 'Five new long-tail markets are waiting. Keep your streak alive.',
        data: { screen: 'play' },
        title: 'New Tailcast round',
      },
      trigger: { channelId: CHANNEL, date: remindAt, type: Notifications.SchedulableTriggerInputTypes.DATE },
    })
    return true
  } catch {
    return false
  }
}
