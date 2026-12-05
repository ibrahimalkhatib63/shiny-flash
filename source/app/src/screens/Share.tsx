import { useEffect, useMemo, useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { useData } from '../data/DataProvider'
import { makeStill } from '../data/media'
import { Icon, IconBtn, glyphs, Avatar, Btn } from '../components/Ui'

export function Share() {
  const { api, t } = useData()
  const nav = useNavigate()
  const [params] = useSearchParams()
  const demo = params.get('demo') === '1'
  const draft = api.getState().draft
  useEffect(() => {
    if (demo && !api.getState().draft) {
      api.startDraft({ kind: 'photo', mediaDataUrl: makeStill('share-demo', t('appName')), source: 'camera', hasAudio: false })
    }
  }, [demo, api, t])
  const [q, setQ] = useState('')
  const [selected, setSelected] = useState<string[]>([])
  const [postDay, setPostDay] = useState(false)
  const [error, setError] = useState('')
  const friends = api.friends('accepted')
  const circle = api.innerCircle()
  const lists = api.lists()
  const filtered = useMemo(() => {
    const query = q.trim().toLowerCase()
    return friends.filter((f) =>
      !query || f.profile.displayName.toLowerCase().includes(query) || f.profile.username.includes(query),
    )
  }, [friends, q])

  useEffect(() => {
    if (!draft && !demo) nav('/', { replace: true })
  }, [draft, demo, nav])
  if (!draft) return null

  function toggle(id: string) {
    setSelected((cur) => cur.includes(id) ? cur.filter((x) => x !== id) : [...cur, id])
  }

  function toggleList(memberIds: string[]) {
    const eligible = memberIds.filter((id) => friends.some((f) => f.profile.id === id))
    setSelected((cur) => eligible.every((id) => cur.includes(id))
      ? cur.filter((id) => !eligible.includes(id))
      : [...new Set([...cur, ...eligible])])
  }

  async function send() {
    const res = await api.sendDraft({ recipientIds: selected, postDay, clientId: `c_${Date.now()}` })
    if (!res.ok) { setError(t(res.error)); return }
    nav('/threads')
  }

  return (
    <div className="frame-main" style={{ minHeight: '100dvh', display: 'flex', flexDirection: 'column' }}>
      <header className="topbar">
        <IconBtn label={t('close')} plain onClick={() => nav('/preview')}><Icon d={glyphs.back} /></IconBtn>
        <h1>{t('shareWith')}</h1>
        <span style={{ width: 44 }} />
      </header>
      <div className="pad">
        <label className="sr-only" htmlFor="filter">{t('filterPeople')}</label>
        <input id="filter" className="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder={t('filterPeople')} />
      </div>
      <button type="button" className="share-row" onClick={() => setPostDay((v) => !v)} aria-pressed={postDay}>
        <Avatar initials="ي" />
        <span className="name">{t('myDay')}</span>
        <span className={postDay ? 'check on' : 'check'} />
      </button>
      {lists.length ? <p className="label pad" style={{ margin: 0 }}>{t('myLists')}</p> : null}
      {lists.map((l) => (
        <button key={l.id} type="button" className="share-row" data-list={l.name} onClick={() => toggleList(l.memberIds)}>
          <span aria-hidden="true">{l.emoji}</span>
          <span className="name">{l.name}</span>
          <span className="muted">{l.memberIds.length}</span>
        </button>
      ))}
      {circle.length ? <p className="label pad" style={{ margin: 0 }}>{t('innerCircle')}</p> : null}
      {circle.map(({ profile }) => (
        <button key={`c-${profile.id}`} type="button" className="share-row" onClick={() => toggle(profile.id)} aria-pressed={selected.includes(profile.id)}>
          <Avatar initials={profile.initials} src={profile.avatar} />
          <span className="name">{profile.displayName}</span>
          <span className={selected.includes(profile.id) ? 'check on' : 'check'} />
        </button>
      ))}
      <p className="label pad" style={{ margin: 0 }}>{t('friends')}</p>
      {filtered.length === 0 ? <p className="empty">{t('noPeople')}</p> : null}
      {filtered.map(({ profile }) => (
        <button key={profile.id} type="button" className="share-row" onClick={() => toggle(profile.id)} aria-pressed={selected.includes(profile.id)}>
          <Avatar initials={profile.initials} src={profile.avatar} />
          <span className="name">{profile.displayName}</span>
          <span className={selected.includes(profile.id) ? 'check on' : 'check'} />
        </button>
      ))}
      {error ? <p className="err pad">{error}</p> : null}
      <div className="pad" style={{ marginTop: 'auto', display: 'flex', justifyContent: 'flex-end' }}>
        <button type="button" className="send-btn lg" aria-label={t('send')} onClick={() => { void send() }} disabled={!postDay && selected.length === 0}>
          <Icon d={glyphs.send} />
        </button>
      </div>
      <div className="sr-only"><Btn onClick={() => { void send() }}>{t('send')}</Btn></div>
    </div>
  )
}
