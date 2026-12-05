import { Link } from 'react-router-dom'
import { useData } from '../data/DataProvider'
import { Top } from '../components/Shell'
import { Avatar, Btn, Empty, Icon, glyphs } from '../components/Ui'
import { QrCode } from '../components/QrCode'
import { useRef } from 'react'
import type { Notice } from '../data/types'
import type { CopyKey } from '../i18n'

const noticeKind: Record<string, CopyKey> = {
  snap_screenshot: 'noticeScreenshot',
  story_screenshot: 'noticeStoryScreenshot',
  snap_opened: 'noticeOpened',
  friend_request: 'noticeFriendRequest',
  friend_accepted: 'noticeFriendAccepted',
  chat_message: 'noticeChat',
  story_view: 'noticeStoryView',
}

function noticeLine(t: (key: CopyKey) => string, n: Notice) {
  const key = noticeKind[n.kind]
  return key ? `${n.body} · ${t(key)}` : n.body
}

export function Me() {
  const { api, t } = useData()
  const me = api.session()
  const notices = api.notices()
  const unread = notices.some((n) => !n.read)
  const mine = api.myDay()
  const fileRef = useRef<HTMLInputElement>(null)
  if (!me) return null

  function pickAvatar(file: File) {
    const reader = new FileReader()
    reader.onload = () => {
      const img = new Image()
      img.onload = () => {
        const size = 128
        const canvas = document.createElement('canvas')
        canvas.width = size
        canvas.height = size
        const ctx = canvas.getContext('2d')
        if (!ctx) return
        const scale = Math.max(size / img.naturalWidth, size / img.naturalHeight)
        const dw = img.naturalWidth * scale
        const dh = img.naturalHeight * scale
        ctx.drawImage(img, (size - dw) / 2, (size - dh) / 2, dw, dh)
        void api.setAvatar(canvas.toDataURL('image/jpeg', 0.78))
      }
      img.src = String(reader.result)
    }
    reader.readAsDataURL(file)
  }
  return (
    <>
      <Top
        title={t('profile')}
        end={
          <Link to="/settings" className="icon-btn plain" aria-label={t('settings')}>
            <Icon d={glyphs.gear} />
          </Link>
        }
      />
      <div className="pad stack" style={{ alignItems: 'center' }}>
        <Avatar initials={me.initials} src={me.avatar} size="lg" badge={unread} />
        <div className="row">
          <label className="btn btn-secondary btn-sm">
            {t('changeAvatar')}
            <input ref={fileRef} className="sr-only" type="file" accept="image/*" aria-label={t('changeAvatar')} onChange={(e) => { const f = e.target.files?.[0]; if (f) pickAvatar(f) }} />
          </label>
          {me.avatar ? <Btn size="sm" variant="ghost" onClick={() => { void api.setAvatar(null) }}>{t('removeAvatar')}</Btn> : null}
        </div>
        <h2 className="name" style={{ margin: 0 }}>{me.displayName}</h2>
        <p className="muted" dir="ltr">@{me.username}</p>
        <div className="row">
          <Link className="btn" to="/me/day">{t('myDay')}{mine.length ? ` · ${mine.length}` : ''}</Link>
          <Link className="btn btn-secondary" to="/people">{t('addPeople')}</Link>
        </div>
        <p className="muted">{t('inviteCode')}: {me.username.toUpperCase()}-FLASH</p>
        <QrCode username={me.username} label={t('myQr')} />
      </div>
      <section className="pad">
        <div className="row" style={{ justifyContent: 'space-between' }}>
          <h2 className="name" style={{ margin: 0 }}>{t('notifications')}</h2>
          {unread ? <Btn size="sm" variant="ghost" onClick={() => api.markNoticesRead()}>{t('markAllRead')}</Btn> : null}
        </div>
        {notices.length === 0 ? <p className="muted">{t('noNotifications')}</p> : notices.map((n) => (
          <p key={n.id} className="meta" style={{ padding: 'var(--space-2) 0', fontWeight: n.read ? 400 : 600 }}>
            {noticeLine(t, n)}
          </p>
        ))}
      </section>
    </>
  )
}

export function Viewers() {
  const { api, t } = useData()
  const items = api.myDay()
  const viewers = items.flatMap((i) => i.viewers.map((v) => ({ ...v, itemId: i.id })))
  const unique = new Map<string, { userId: string; screenshot?: boolean; at: number }>()
  for (const v of viewers) {
    const prev = unique.get(v.userId)
    unique.set(v.userId, { userId: v.userId, screenshot: prev?.screenshot || v.screenshot, at: v.at })
  }
  const list = [...unique.values()]
  const names = list.slice(0, 200)

  return (
    <>
      <Top title={t('whoSaw')} back end={<span className="muted">{list.length}</span>} />
      {items.length === 0 ? <Empty title={t('noDay')} body={t('noDayBody')} /> : null}
      {items.map((item) => (
        <div key={item.id} className="row pad" style={{ justifyContent: 'space-between' }}>
          <span className="muted">{new Date(item.postedAt).toLocaleTimeString()}</span>
          <span className="row">
            <Btn size="sm" variant="secondary" onClick={() => { void api.saveDayItemToKeeps(item.id).then((ok) => { if (ok) api.toast(t('savedToKeeps')) }) }}>{t('saveToKeeps')}</Btn>
            <Btn size="sm" variant="ghost" onClick={() => api.deleteDayItem(item.id)}>{t('delete')}</Btn>
          </span>
        </div>
      ))}
      {names.length === 0 && items.length > 0 ? <Empty title={t('noViews')} /> : names.map((v) => {
        const p = api.profile(v.userId)
        return (
          <div key={v.userId} className="thread" style={{ display: 'grid' }}>
            <Avatar initials={p?.initials ?? '?'} />
            <span>
              <span className="name">{p?.displayName}</span>
              <span className="meta">{v.screenshot ? t('screenshotTaken') : new Date(v.at).toLocaleTimeString()}</span>
            </span>
          </div>
        )
      })}
      {list.length > 200 ? <p className="muted pad">+ {list.length - 200}</p> : null}
    </>
  )
}
