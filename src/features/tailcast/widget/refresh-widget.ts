import { Platform } from 'react-native'
import { requestWidgetUpdate } from 'react-native-android-widget'

import { TailcastWidget } from './tailcast-widget'
import { loadWidgetState, rememberWallet } from './widget-data'
import { createElement } from 'react'

/** Called by the app when the wallet or the day's forecast changes. */
export async function refreshWidget(wallet?: string) {
  if (Platform.OS !== 'android') return
  rememberWallet(wallet)
  const state = await loadWidgetState()
  await requestWidgetUpdate({ renderWidget: () => createElement(TailcastWidget, { state }), widgetName: 'Tailcast' }).catch(() => undefined)
}
