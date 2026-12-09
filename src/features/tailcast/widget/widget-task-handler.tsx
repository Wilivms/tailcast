import type { WidgetTaskHandlerProps } from 'react-native-android-widget'

import { TailcastWidget } from './tailcast-widget'
import { loadWidgetState } from './widget-data'

export async function widgetTaskHandler({ widgetAction, renderWidget }: WidgetTaskHandlerProps) {
  if (widgetAction === 'WIDGET_DELETED') return
  renderWidget(<TailcastWidget state={await loadWidgetState()} />)
}
