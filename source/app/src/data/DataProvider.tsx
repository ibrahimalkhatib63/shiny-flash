import { createContext, useContext, useEffect, useState, useSyncExternalStore, type ReactNode } from 'react'
import { copy, type CopyKey, type Locale } from '../i18n'
import { isLiveConfigured } from './client'
import { api as mockApi, subscribe as mockSubscribe, getState as mockGetState } from './store'
import { api as liveApi, subscribe as liveSubscribe, getState as liveGetState, boot as bootLive } from './supabaseApi'
import type { StoreState } from './types'

const useLive = isLiveConfigured
const api = useLive ? liveApi : mockApi
const subscribe = useLive ? liveSubscribe : mockSubscribe
const getState = useLive ? liveGetState : mockGetState

type DataCtx = {
  state: StoreState
  api: typeof mockApi | typeof liveApi
  locale: Locale
  t: (key: CopyKey) => string
  dir: 'rtl' | 'ltr'
  mode: 'live' | 'mock'
}

const Ctx = createContext<DataCtx | null>(null)

export function DataProvider({ children }: { children: ReactNode }) {
  const [ready, setReady] = useState(!useLive)
  useEffect(() => {
    if (!useLive) return
    let unsub: (() => void) | undefined
    let cancelled = false
    void bootLive().then((fn) => {
      if (cancelled) { fn(); return }
      unsub = fn
      setReady(true)
    })
    return () => {
      cancelled = true
      unsub?.()
    }
  }, [])

  const state = useSyncExternalStore(subscribe, getState, getState)
  const locale: Locale = state.localeOverride ?? (
    state.profiles.find((p) => p.id === state.sessionUserId)?.locale ?? 'ar'
  )
  const t = (key: CopyKey) => copy[locale][key]
  const dir = locale === 'ar' ? 'rtl' : 'ltr'

  if (!ready) {
    return (
      <div className="auth" dir={dir}>
        <p className="muted">{locale === 'en' ? 'Loading' : 'قيد التحميل'}</p>
      </div>
    )
  }

  return (
    <Ctx.Provider value={{ state, api, locale, t, dir, mode: useLive ? 'live' : 'mock' }}>
      {children}
    </Ctx.Provider>
  )
}

export function useData(): DataCtx {
  const ctx = useContext(Ctx)
  if (!ctx) throw new Error('useData needs DataProvider')
  return ctx
}
