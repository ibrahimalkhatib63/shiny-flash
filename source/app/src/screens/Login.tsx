import { useEffect, useState, type FormEvent } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { useData } from '../data/DataProvider'
import { ids } from '../data/store'
import { Btn, Field } from '../components/Ui'

export function Login() {
  const { api, t, mode } = useData()
  const nav = useNavigate()
  const [params] = useSearchParams()
  const live = mode === 'live'
  useEffect(() => {
    if (live) return
    const auto = params.get('as')
    if (!auto || api.session()) return
    const map: Record<string, string> = { ibrahim: ids.ibrahim, lina: ids.lina, zahra: ids.zahra }
    if (map[auto]) {
      api.enterAs(map[auto])
      nav('/', { replace: true })
    }
  }, [params, api, nav, live])

  const [username, setUsername] = useState(live ? '' : 'ibrahim')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState(live ? '' : 'flash24')
  const [error, setError] = useState('')
  const [reset, setReset] = useState(false)
  const [busy, setBusy] = useState(false)

  async function submit(e: FormEvent) {
    e.preventDefault()
    setBusy(true)
    const res = await api.login(live ? email : username, password)
    setBusy(false)
    if (!res.ok) { setError(t(res.error)); return }
    nav('/', { replace: true })
  }

  async function onForgot() {
    const result = await api.forgotPassword(live ? email : undefined)
    if (result === 'required') { setError(t('required')); return }
    setReset(true)
  }

  return (
    <form className="auth" onSubmit={(e) => { void submit(e) }}>
      <p className="muted" style={{ letterSpacing: '0.08em', textTransform: 'uppercase', fontSize: 'var(--text-xs)' }}>{t('appName')}</p>
      <h1>{t('login')}</h1>
      {live ? (
        <Field label={t('emailOrUsername')} name="email" type="text" inputMode="email" autoCapitalize="none" autoComplete="username" value={email} onChange={(e) => setEmail(e.target.value)} />
      ) : (
        <Field label={t('username')} name="username" autoComplete="username" value={username} onChange={(e) => setUsername(e.target.value)} />
      )}
      <Field label={t('password')} name="password" type="password" autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} error={error} />
      <p className="muted">{live ? t('passwordHintLive') : t('passwordHint')}</p>
      {live ? <p className="muted">{t('liveMode')}</p> : null}
      <Btn className="btn btn-lg" type="submit" disabled={busy} style={{ width: '100%' }}>{t('login')}</Btn>
      {live ? <p className="muted">{t('forgotHint')}</p> : null}
      <button type="button" className="btn btn-ghost" onClick={() => { void onForgot() }}>{t('forgot')}</button>
      {reset ? <p role="status" className="muted">{live ? t('resetSentLive') : t('resetSent')}</p> : null}
      {live ? null : (
        <>
          <p className="muted">{t('loginAs')}</p>
          <div className="stack">
            <Btn variant="secondary" onClick={() => { api.enterAs(ids.ibrahim); nav('/', { replace: true }) }}>{t('fullAccount')} — إبراهيم</Btn>
            <Btn variant="secondary" onClick={() => { api.enterAs(ids.zahra); nav('/', { replace: true }) }}>{t('emptyAccount')} — زهرة</Btn>
          </div>
        </>
      )}
      <Link to="/signup">{t('signup')}</Link>
    </form>
  )
}

export function Signup() {
  const { api, t, mode } = useData()
  const nav = useNavigate()
  const [params] = useSearchParams()
  const live = mode === 'live'
  useEffect(() => {
    if (live) return
    const auto = params.get('as')
    if (!auto || api.session()) return
    const map: Record<string, string> = { ibrahim: ids.ibrahim, lina: ids.lina, zahra: ids.zahra }
    if (map[auto]) {
      api.enterAs(map[auto])
      nav('/', { replace: true })
    }
  }, [params, api, nav, live])

  const [email, setEmail] = useState('')
  const [username, setUsername] = useState('')
  const [displayName, setDisplayName] = useState('')
  const [password, setPassword] = useState('')
  const [birthday, setBirthday] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  async function submit(e: FormEvent) {
    e.preventDefault()
    setBusy(true)
    const res = await api.signup({ username, displayName, password, birthday, email: live ? email : undefined })
    setBusy(false)
    if (!res.ok) { setError(t(res.error)); return }
    nav('/', { replace: true })
  }

  const confirmedPending = error === t('confirmEmail') || error === t('rateLimited')

  return (
    <form className="auth" onSubmit={(e) => { void submit(e) }}>
      <h1>{t('signup')}</h1>
      {live ? (
        <Field label={t('email')} name="email" type="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} />
      ) : null}
      <Field label={t('username')} name="username" value={username} onChange={(e) => setUsername(e.target.value)} autoComplete="username" />
      <Field label={t('displayName')} name="displayName" value={displayName} onChange={(e) => setDisplayName(e.target.value)} />
      <Field label={t('password')} name="password" type="password" value={password} onChange={(e) => setPassword(e.target.value)} autoComplete="new-password" />
      <Field label={t('birthday')} name="birthday" type="date" value={birthday} onChange={(e) => setBirthday(e.target.value)} error={confirmedPending ? undefined : error} />
      {confirmedPending ? <p role="status">{error}</p> : null}
      <p className="muted">{t('ageGate')}</p>
      <Btn className="btn btn-lg" type="submit" disabled={busy} style={{ width: '100%' }}>{t('signup')}</Btn>
      <Link to="/login">{t('login')}</Link>
    </form>
  )
}

export function RecoverPassword() {
  const { api, t } = useData()
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [done, setDone] = useState(false)

  async function submit(e: FormEvent) {
    e.preventDefault()
    setBusy(true)
    const res = await api.completePassword(password)
    setBusy(false)
    if (res !== 'ok') { setError(t('required')); return }
    setDone(true)
  }

  return (
    <form className="auth" onSubmit={(e) => { void submit(e) }}>
      <h1>{t('newPassword')}</h1>
      <Field label={t('newPassword')} name="new-password" type="password" autoComplete="new-password" value={password} onChange={(e) => setPassword(e.target.value)} error={error} />
      <Btn className="btn btn-lg" type="submit" disabled={busy} style={{ width: '100%' }}>{t('savePassword')}</Btn>
      {done ? (
        <>
          <p role="status">{t('passwordUpdated')}</p>
          <Btn className="btn btn-lg" type="button" variant="secondary" style={{ width: '100%' }} onClick={() => api.endRecovery()}>{t('continueBtn')}</Btn>
        </>
      ) : null}
    </form>
  )
}
