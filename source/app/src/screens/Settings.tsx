import { useEffect, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { useData } from '../data/DataProvider'
import { ids } from '../data/store'
import { Top } from '../components/Shell'
import { Btn, Switch } from '../components/Ui'
import { getThemePref, setThemePref, type ThemePref } from '../lib/theme'
import { disablePush, enablePush, pushEnabled, pushSupported } from '../lib/push'

export function Settings() {
  const { api, t, locale, mode } = useData()
  const nav = useNavigate()
  const me = api.session()
  const [theme, setTheme] = useState<ThemePref>(getThemePref())
  const [push, setPush] = useState<'off' | 'on' | 'denied' | 'unsupported' | 'error'>('off')
  const [confirmName, setConfirmName] = useState('')
  const [showDelete, setShowDelete] = useState(false)
  const [msg, setMsg] = useState('')

  useEffect(() => {
    if (mode !== 'live') return
    if (!pushSupported()) { setPush('unsupported'); return }
    void pushEnabled().then((on) => setPush(on ? 'on' : (Notification.permission === 'denied' ? 'denied' : 'off')))
  }, [mode])

  if (!me) return null
  const accepted = api.friends('accepted')
  const selected = new Set(api.dayAudienceIds())

  function toggleAudience(userId: string) {
    const next = selected.has(userId)
      ? api.dayAudienceIds().filter((id) => id !== userId)
      : [...api.dayAudienceIds(), userId]
    void api.setDayAudience(next)
  }

  async function togglePush() {
    if (!me) return
    if (push === 'on') { await disablePush(); setPush('off'); return }
    const res = await enablePush(me.id)
    setPush(res === 'ok' ? 'on' : res)
  }

  async function exportData() {
    setMsg('')
    const data = await api.exportMyData()
    if (!data) { setMsg(t('exportFailed')); return }
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = 'shiny-flash-data.json'
    a.click()
    URL.revokeObjectURL(url)
  }

  async function deleteAccount() {
    setMsg('')
    const ok = await api.deleteMyAccount()
    if (!ok) { setMsg(t('deleteFailed')); return }
    nav('/login', { replace: true })
  }

  const pushNote = push === 'on' ? t('pushOn') : push === 'denied' ? t('pushDenied') : push === 'unsupported' ? t('pushUnsupported') : push === 'error' ? t('pushError') : ''

  return (
    <>
      <Top title={t('settings')} back />
      <div className="pad stack">
        <div className="row" style={{ justifyContent: 'space-between' }}>
          <span>{t('autoSave')}</span>
          <Switch checked={me.autoSaveStory} label={t('autoSave')} onToggle={() => api.updateMe({ autoSaveStory: !me.autoSaveStory })} />
        </div>
        <div>
          <p className="label">{t('whoCanSeeDay')}</p>
          <div className="row">
            <Btn size="sm" variant={me.storyPrivacy === 'friends' ? 'primary' : 'secondary'} onClick={() => api.updateMe({ storyPrivacy: 'friends' })}>{t('privacyFriends')}</Btn>
            <Btn size="sm" variant={me.storyPrivacy === 'custom' ? 'primary' : 'secondary'} onClick={() => api.updateMe({ storyPrivacy: 'custom' })}>{t('privacyCustom')}</Btn>
          </div>
          {me.storyPrivacy === 'custom' ? (
            <div className="stack" style={{ marginTop: 'var(--space-3)' }}>
              <p className="label">{t('chooseDayAudience')}</p>
              {accepted.length === 0 ? <p className="muted">{t('addPeople')}</p> : null}
              {accepted.map(({ profile }) => (
                <label key={profile.id} className="row" style={{ justifyContent: 'space-between' }}>
                  <span>{profile.displayName}</span>
                  <input
                    type="checkbox"
                    checked={selected.has(profile.id)}
                    aria-label={profile.displayName}
                    onChange={() => toggleAudience(profile.id)}
                  />
                </label>
              ))}
            </div>
          ) : null}
        </div>
        <div>
          <p className="label">{t('language')}</p>
          <div className="row">
            <Btn size="sm" variant={locale === 'ar' ? 'primary' : 'secondary'} onClick={() => api.setLocale('ar')}>العربية</Btn>
            <Btn size="sm" variant={locale === 'en' ? 'primary' : 'secondary'} onClick={() => api.setLocale('en')}>English</Btn>
          </div>
        </div>
        <div>
          <p className="label">{t('appearance')}</p>
          <div className="row" role="group" aria-label={t('appearance')}>
            {(['dark', 'light', 'system'] as ThemePref[]).map((pref) => (
              <Btn key={pref} size="sm" variant={theme === pref ? 'primary' : 'secondary'} aria-pressed={theme === pref} onClick={() => { setThemePref(pref); setTheme(pref) }}>
                {pref === 'dark' ? t('themeDark') : pref === 'light' ? t('themeLight') : t('themeSystem')}
              </Btn>
            ))}
          </div>
        </div>
        {mode === 'live' ? (
          <div>
            <p className="label">{t('pushTitle')}</p>
            <div className="row" style={{ justifyContent: 'space-between' }}>
              <span>{t('pushEnable')}</span>
              <Switch checked={push === 'on'} label={t('pushEnable')} onToggle={() => { void togglePush() }} />
            </div>
            {pushNote ? <p className="muted" role="status">{pushNote}</p> : null}
          </div>
        ) : null}
        <div>
          <p className="label">{t('myLists')}</p>
          <Link className="btn btn-secondary" to="/lists">{t('myLists')}</Link>
        </div>
        <div>
          <p className="label">{t('legalStubTitle')}</p>
          <nav className="stack" aria-label={t('legalStubTitle')}>
            <Link to="/legal/privacy">{t('legalPrivacy')}</Link>
            <Link to="/legal/guidelines">{t('legalGuidelines')}</Link>
            <Link to="/legal/terms">{t('legalTerms')}</Link>
          </nav>
        </div>
        {mode === 'live' ? (
          <div className="stack">
            <p className="label">{t('yourData')}</p>
            <Btn variant="secondary" onClick={() => { void exportData() }}>{t('exportData')}</Btn>
            {showDelete ? (
              <div className="stack">
                <p className="muted">{t('deleteWarn')}</p>
                <label className="label" htmlFor="del-confirm">{t('deleteConfirmLabel')}</label>
                <input id="del-confirm" className="search" dir="ltr" value={confirmName} onChange={(e) => setConfirmName(e.target.value)} autoComplete="off" />
                <Btn variant="danger" disabled={confirmName.trim() !== me.username} onClick={() => { void deleteAccount() }}>{t('deleteConfirmBtn')}</Btn>
              </div>
            ) : (
              <Btn variant="danger" onClick={() => setShowDelete(true)}>{t('deleteAccount')}</Btn>
            )}
            {msg ? <p className="err" role="alert">{msg}</p> : null}
          </div>
        ) : null}
        {mode === 'mock' ? (
          <>
            <div>
              <p className="label">{t('viewAs')}</p>
              <div className="stack">
                <Btn variant="secondary" onClick={() => api.enterAs(ids.ibrahim)}>إبراهيم</Btn>
                <Btn variant="secondary" onClick={() => api.enterAs(ids.lina)}>لينا</Btn>
                <Btn variant="secondary" onClick={() => api.enterAs(ids.zahra)}>زهرة</Btn>
              </div>
            </div>
            <Btn variant="secondary" onClick={() => { api.resetDemo(); nav('/login') }}>Reset demo</Btn>
          </>
        ) : <p className="muted">{t('liveMode')}</p>}
        <Btn variant="danger" onClick={() => { void api.logout().then(() => nav('/login')) }}>{t('logout')}</Btn>
      </div>
    </>
  )
}
