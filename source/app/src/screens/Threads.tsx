import { useEffect, useRef, useState, type FormEvent } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { useData } from '../data/DataProvider'
import { Top } from '../components/Shell'
import { Avatar, Btn, Empty, Icon, IconBtn, StatusMark, glyphs } from '../components/Ui'
import type { ChatRetention } from '../data/types'

export function Threads() {
  const { api, t } = useData()
  const hourglass = api.inbox().some((r) => r.spark?.hourglass)
  const rows = api.inbox()
  const days = api.daysFeed()

  return (
    <>
      <Top
        title={t('threads')}
        end={
          <div className="row">
            <Link to="/search" className="icon-btn plain" aria-label={t('search')}>
              <Icon d={glyphs.search} />
            </Link>
            <Link to="/people" aria-label={t('addPeople')} className="icon-btn plain">
              <Icon d={glyphs.plus} />
            </Link>
          </div>
        }
      />
      {hourglass ? <p className="muted pad" role="status">{t('sparkFading')}</p> : null}
      <div className="days-row">
        {days.map((d) => (
          <Link key={d.author.id} className="day-tile" to={`/days/${d.author.id}`} aria-label={`${d.author.displayName} — ${d.unwatched ? t('newDay') : t('catchUp')}`}>
            <Avatar initials={d.author.initials} ring={d.unwatched ? 'new' : 'seen'} />
            {d.author.displayName.split(' ')[0]}
          </Link>
        ))}
      </div>
      {rows.length === 0 ? (
        <Empty title={t('noThreads')} body={t('noThreadsBody')} action={<Link className="btn" to="/">{t('capturePhoto')}</Link>} />
      ) : (
        rows.map((row) => (
          <Link
            key={row.conversationId}
            className="thread"
            to={`/threads/${row.conversationId}`}
            aria-label={`${row.title}, ${previewLabel(row.preview, t)}${row.spark ? `, ${t('spark')} ${row.spark.count}` : ''}${row.hasNewDay ? `, ${t('newDay')}` : ''}`}
          >
            <Avatar
              initials={api.profile(row.otherId ?? '')?.initials ?? '?'}
              src={api.profile(row.otherId ?? '')?.avatar}
              ring={row.hasNewDay ? 'new' : 'none'}
            />
            <span>
              <span className={row.unread ? 'name' : 'name name-reg'}>{row.title}</span>
              <span className="meta">
                <StatusMark kind={row.kind} />
                {previewLabel(row.preview, t)}
              </span>
            </span>
            {row.spark ? <span className="spark">✦ {row.spark.count}{row.spark.hourglass ? ' ⏳' : ''}</span> : null}
          </Link>
        ))
      )}
    </>
  )
}

function previewLabel(preview: string, t: (k: 'newPhotoFlash' | 'newVideoFlash' | 'newMessage' | 'opened' | 'waiting') => string) {
  if (preview === 'photo') return t('newPhotoFlash')
  if (preview === 'video') return t('newVideoFlash')
  if (preview === 'opened') return t('opened')
  if (preview === 'pending') return t('waiting')
  return preview
}

export function Thread() {
  const { id } = useParams()
  const { api, t } = useData()
  const nav = useNavigate()
  const [text, setText] = useState('')
  const [menu, setMenu] = useState<string | null>(null)
  const me = api.session()
  const data = id ? api.conversation(id) : null
  const [presence, setPresence] = useState({ typing: false, here: false })
  const [showSettings, setShowSettings] = useState(false)
  const presenceRef = useRef<{ typing: (on: boolean) => void; leave: () => void } | null>(null)
  useEffect(() => {
    if (id && data && me) api.markThreadViewed(id)
  }, [id, data?.messages.length, me?.id])
  useEffect(() => {
    if (!id || !me) return
    const handle = api.watchPresence(id, setPresence)
    presenceRef.current = handle
    return () => { handle.leave(); presenceRef.current = null }
  }, [id, me?.id])
  if (!data || !me) return <Empty title={t('errorGeneric')} />

  function send(e: FormEvent) {
    e.preventDefault()
    if (!id || !text.trim()) return
    api.sendText(id, text, `msg_${Date.now()}`)
    setText('')
  }

  return (
    <>
      <Top
        title={data.other?.displayName ?? t('threads')}
        back
        end={(
          <div className="row">
            <IconBtn label={t('chatSettings')} onClick={() => setShowSettings((v) => !v)} plain><Icon d={glyphs.gear} /></IconBtn>
            {data.other ? (
              <Link to={`/people/${data.other.id}`} className="icon-btn plain" aria-label={data.other.displayName}>
                <Avatar initials={data.other.initials} src={data.other.avatar} size="sm" />
              </Link>
            ) : null}
          </div>
        )}
      />
      {presence.typing ? <p className="muted pad" role="status" data-testid="typing">{t('typingNow')}</p> : presence.here ? <p className="muted pad" role="status" data-testid="in-chat">{t('inChat')}</p> : null}
      {showSettings ? (
        <section className="pad stack" aria-label={t('chatSettings')}>
          <label className="label" htmlFor="retention">{t('retentionLabel')}</label>
          <select
            id="retention"
            className="search"
            value={data.conv.chatDeleteAfter}
            onChange={(e) => { void api.setChatSettings(data.conv.id, { chatDeleteAfter: e.target.value as ChatRetention }) }}
          >
            <option value="after_viewing">{t('retAfterViewing')}</option>
            <option value="24h_after_view">{t('ret24')}</option>
            <option value="7d_after_view">{t('ret7d')}</option>
            <option value="never">{t('retNever')}</option>
          </select>
          <label className="row" style={{ justifyContent: 'space-between' }}>
            <span>{t('keepSnapsLabel')}</span>
            <input
              type="checkbox"
              aria-label={t('keepSnapsLabel')}
              checked={data.conv.keepSnaps}
              disabled={data.conv.chatDeleteAfter === 'after_viewing'}
              onChange={(e) => { void api.setChatSettings(data.conv.id, { keepSnaps: e.target.checked }) }}
            />
          </label>
          {data.conv.chatDeleteAfter === 'after_viewing' ? <p className="muted">{t('keepSnapsNeedsRetention')}</p> : null}
        </section>
      ) : null}
      {data.spark?.hourglass ? <p className="muted pad" role="status">{t('sparkFading')}</p> : null}
      <div className="stack pad" style={{ flex: 1 }}>
        {data.messages.map((m) => {
          const mine = m.senderId === me.id
          if (m.deletedAt) {
            return <div key={m.id} className={`bubble ${mine ? 'bubble-sent' : 'bubble-recv'} tombstone`}>{t('messageRemoved')}</div>
          }
          if (m.kind === 'flash' && m.deliveryId) {
            const pack = api.delivery(m.deliveryId)
            const opened = pack?.delivery.status === 'opened'
            const gone = pack?.flash.status === 'purged' || pack?.delivery.status === 'expired'
            return (
              <button
                key={m.id}
                type="button"
                className={`bubble ${mine ? 'bubble-sent' : 'bubble-recv'}`}
                onClick={() => {
                  if (gone && !pack?.delivery.replayUsed) return
                  nav(`/watch/${m.deliveryId}`)
                }}
              >
                {gone ? t('thisFlashIsGone') : opened || mine ? t('opened') : pack?.flash.kind === 'video' ? t('newVideoFlash') : t('newPhotoFlash')}
              </button>
            )
          }
          return (
            <button
              key={m.id}
              type="button"
              className={`bubble ${mine ? 'bubble-sent' : 'bubble-recv'} ${m.saved ? 'bubble-saved' : ''}`}
              onClick={() => setMenu(menu === m.id ? null : m.id)}
            >
              {m.body}
              {m.saved ? <div className="kept">{t('kept')}</div> : null}
            </button>
          )
        })}
        {menu ? (
          <div className="menu">
            <Btn variant="ghost" onClick={() => { api.toggleSave(menu); setMenu(null) }}>
              {data.messages.find((m) => m.id === menu)?.saved ? t('unkeep') : t('keep')}
            </Btn>
            {data.messages.find((m) => m.id === menu)?.senderId === me.id ? (
              <Btn variant="ghost" onClick={() => { api.deleteOwn(menu); setMenu(null) }}>{t('delete')}</Btn>
            ) : null}
            <Btn variant="ghost" onClick={() => { api.report(menu); setMenu(null) }}>{t('report')}</Btn>
          </div>
        ) : null}
      </div>
      <form className="composer" onSubmit={send}>
        <label className="sr-only" htmlFor="composer">{t('message')}</label>
        <textarea
          id="composer"
          rows={1}
          value={text}
          placeholder={t('writeSomething')}
          onChange={(e) => { setText(e.target.value); presenceRef.current?.typing(e.target.value.length > 0) }}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && !e.shiftKey) {
              e.preventDefault()
              if (id && text.trim()) { api.sendText(id, text, `msg_${Date.now()}`); setText('') }
            }
          }}
        />
        <button className="send-btn" type="submit" aria-label={t('send')} disabled={!text.trim()}>
          <Icon d={glyphs.send} />
        </button>
      </form>
    </>
  )
}
