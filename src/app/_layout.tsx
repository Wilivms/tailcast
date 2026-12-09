import '../global.css'

import Ionicons from '@expo/vector-icons/Ionicons'
import * as Notifications from 'expo-notifications'
import { useRouter } from 'expo-router'
import { Tabs } from 'expo-router/js-tabs'
import { Inter_400Regular, Inter_500Medium, Inter_600SemiBold, Inter_700Bold, useFonts } from '@expo-google-fonts/inter'
import * as SplashScreen from 'expo-splash-screen'
import { useEffect } from 'react'
import { Uniwind } from 'uniwind'

import { AppProviders } from '@/features/core/data-access/app-providers'
import { C } from '@/features/tailcast/ui/theme'

Uniwind.setTheme('dark')
void SplashScreen.preventAutoHideAsync().catch(() => undefined)

export default function Layout() {
  const [loaded, error] = useFonts({ Inter_400Regular, Inter_500Medium, Inter_600SemiBold, Inter_700Bold })
  useEffect(() => {
    if (loaded || error) void SplashScreen.hideAsync().catch(() => undefined)
  }, [loaded, error])
  if (!loaded && !error) return null
  return (
    <AppProviders>
      <AppTabs />
    </AppProviders>
  )
}

function useNotificationRouting() {
  const router = useRouter()
  useEffect(() => {
    const sub = Notifications.addNotificationResponseReceivedListener((response) => {
      const screen = response.notification.request.content.data?.screen
      router.navigate(screen === 'results' ? '/results' : '/')
    })
    return () => sub.remove()
  }, [router])
}

type IconName = React.ComponentProps<typeof Ionicons>['name']

function icon(on: IconName, off: IconName) {
  function TabIcon({ color, focused, size }: { color: unknown; focused: boolean; size: number }) {
    return <Ionicons color={color as string} name={focused ? on : off} size={size} />
  }
  return TabIcon
}

function AppTabs() {
  useNotificationRouting()
  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        sceneStyle: { backgroundColor: C.bg },
        tabBarActiveTintColor: C.text,
        tabBarHideOnKeyboard: true,
        tabBarInactiveTintColor: C.faint,
        tabBarStyle: { backgroundColor: C.bg, borderTopColor: C.bg, elevation: 0 },
        tabBarLabelStyle: { fontFamily: 'Inter_500Medium', fontSize: 11 },
      }}
    >
      <Tabs.Screen name="index" options={{ tabBarIcon: icon('flash', 'flash-outline'), title: 'Play' }} />
      <Tabs.Screen name="results" options={{ tabBarIcon: icon('stats-chart', 'stats-chart-outline'), title: 'Results' }} />
      <Tabs.Screen name="ranks" options={{ tabBarIcon: icon('trophy', 'trophy-outline'), title: 'Ranks' }} />
      <Tabs.Screen name="profile" options={{ tabBarIcon: icon('person-circle', 'person-circle-outline'), title: 'You' }} />
      <Tabs.Screen name="settings" options={{ href: null }} />
    </Tabs>
  )
}
