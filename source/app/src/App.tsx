import { useEffect } from 'react'
import { Navigate, Outlet, Route, Routes, useNavigate, useSearchParams } from 'react-router-dom'
import { useData } from './data/DataProvider'
import { ids } from './data/store'
import { Shell, Immersive } from './components/Shell'
import { Btn } from './components/Ui'
import { Login, RecoverPassword } from './screens/Login'
import { Signup } from './screens/Signup'
import { Camera } from './screens/Camera'
import { Preview } from './screens/Preview'
import { Share } from './screens/Share'
import { Threads, Thread } from './screens/Threads'
import { Player } from './screens/Player'
import { Days, DayPlayer } from './screens/Days'
import { Me, Viewers } from './screens/Me'
import { People, Friend } from './screens/People'
import { Keeps } from './screens/Keeps'
import { Search } from './screens/Search'
import { Settings } from './screens/Settings'
import { Legal } from './screens/Legal'
import { Lists } from './screens/Lists'
import type { CopyKey } from './i18n'

function Authed() {
  const { api } = useData()
  if (!api.session()) return <Navigate to="/login" replace />
  return <Outlet />
}

function Guest() {
  const { api } = useData()
  if (api.session()) return <Navigate to="/" replace />
  return <Outlet />
}

function Toast() {
  const { state, api, t } = useData()
  const nav = useNavigate()
  useEffect(() => {
    if (!state.toast) return
    const id = window.setTimeout(() => api.toast(null), 4000)
    return () => window.clearTimeout(id)
  }, [state.toast, api])
  if (!state.toast) return null
  const known = state.toast as CopyKey
  const text = known in { reported: 1, sendFailed: 1, resetSent: 1, sparkFading: 1, screenshotTaken: 1 }
    ? t(known)
    : state.toast
  return (
    <div className="toast" role={state.toast === 'sendFailed' ? 'alert' : 'status'}>
      <div>
        <div>{text}</div>
        {state.toast === 'sparkFading' ? (
          <Btn size="sm" style={{ marginTop: 'var(--space-2)' }} onClick={() => { api.toast(null); nav('/') }}>{t('sendFlash')}</Btn>
        ) : null}
      </div>
    </div>
  )
}

function DirLang() {
  const { dir, locale, api, mode } = useData()
  const [params] = useSearchParams()
  const nav = useNavigate()
  useEffect(() => {
    document.documentElement.lang = locale
    document.documentElement.dir = dir
    document.title = locale === 'ar' ? 'ومضة لامعة' : 'Shiny Flash'
  }, [dir, locale])
  useEffect(() => {
    if (mode === 'live') return
    const auto = params.get('as')
    if (!auto) return
    const map: Record<string, string> = { ibrahim: ids.ibrahim, lina: ids.lina, zahra: ids.zahra }
    if (map[auto] && api.session()?.id !== map[auto]) {
      api.enterAs(map[auto])
    }
  }, [params, api, nav, mode])
  return null
}

export function App() {
  const { state } = useData()
  if (state.passwordRecovery) {
    return (
      <>
        <DirLang />
        <Immersive><RecoverPassword /></Immersive>
        <Toast />
      </>
    )
  }
  return (
    <>
      <DirLang />
      <Routes>
        <Route element={<Guest />}>
          <Route path="/login" element={<Immersive><Login /></Immersive>} />
          <Route path="/signup" element={<Immersive><Signup /></Immersive>} />
        </Route>
        <Route element={<Authed />}>
          <Route element={<Shell />}>
            <Route path="/" element={<Camera />} />
            <Route path="/threads" element={<Threads />} />
            <Route path="/threads/:id" element={<Thread />} />
            <Route path="/days" element={<Days />} />
            <Route path="/me" element={<Me />} />
            <Route path="/me/day" element={<Viewers />} />
            <Route path="/people" element={<People />} />
            <Route path="/people/:id" element={<Friend />} />
            <Route path="/keeps" element={<Keeps />} />
            <Route path="/search" element={<Search />} />
            <Route path="/settings" element={<Settings />} />
            <Route path="/lists" element={<Lists />} />
          </Route>
          <Route path="/preview" element={<Immersive><Preview /></Immersive>} />
          <Route path="/share" element={<Immersive><Share /></Immersive>} />
          <Route path="/watch/:deliveryId" element={<Immersive><Player /></Immersive>} />
          <Route path="/days/:userId" element={<Immersive><DayPlayer /></Immersive>} />
        </Route>
        <Route path="/legal" element={<Immersive><Legal /></Immersive>} />
        <Route path="/legal/:doc" element={<Immersive><Legal /></Immersive>} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
      <Toast />
    </>
  )
}
