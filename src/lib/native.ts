import { App } from '@capacitor/app'
import { Browser } from '@capacitor/browser'
import { Capacitor } from '@capacitor/core'
import { useEffect, useRef, type MouseEvent } from 'react'

export const isNative = Capacitor.isNativePlatform()

/** Opens job links in a Chrome Custom Tab on Android so users return to the deck with one back press. */
export function openExternal(event: MouseEvent<HTMLAnchorElement>) {
  if (!isNative) return
  event.preventDefault()
  void Browser.open({ url: event.currentTarget.href, toolbarColor: '#10B981' })
}

// Android back button: the most recently registered active handler wins; with none, the app exits.
const backHandlers: Array<{ current: () => void }> = []

if (isNative) {
  void App.addListener('backButton', () => {
    const top = backHandlers.at(-1)
    if (top) top.current()
    else void App.exitApp()
  })
}

export function useBackHandler(active: boolean, handler: () => void) {
  const ref = useRef(handler)
  useEffect(() => {
    ref.current = handler
  })
  useEffect(() => {
    if (!active) return
    const entry = { current: () => ref.current() }
    backHandlers.push(entry)
    return () => {
      backHandlers.splice(backHandlers.indexOf(entry), 1)
    }
  }, [active])
}
