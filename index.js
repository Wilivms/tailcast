// index.js
import './polyfill'
import { Platform } from 'react-native'
import 'expo-router/entry'

if (Platform.OS === 'android') {
  // Home-screen widget: rendered in a headless task, even when the app is closed.
  const { registerWidgetTaskHandler } = require('react-native-android-widget')
  registerWidgetTaskHandler(require('./src/features/tailcast/widget/widget-task-handler').widgetTaskHandler)
}
