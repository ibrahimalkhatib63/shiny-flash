import { useEffect, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { useData } from '../data/DataProvider'
import { Top } from '../components/Shell'
import { Avatar, Btn, Empty, Icon, IconBtn, glyphs } from '../components/Ui'

export function Days() {
  const { api, t } = useData()
  const me = api.session()
  const feed = api.daysFeed()
  const mine = api.myDay()
  return (
    <>
      <Top title={t('days')} />
      <div className="days-row">
        <Link className="day-tile" to="/me/day" aria-label={t('myDay')}>
          <Avatar initials={me?.initials ?? 'ي'} ring={mine.length ? 'new' : 'none'} />
          {t('myDay')}
        </Link>
        {feed.filter((d) => d.author.id !== me?.id).map((d) => (
          <Link key={d.author.id} className="day-tile" to={`/days/${d.author.id}`} aria-label={`${d.author.displayName} — ${d.unwatched ? t('newDay') : t('catchUp')}`}>
            <Avatar initials={d.author.initials} ring={d.unwatched ? 'new' : 'seen'} />
            {d.author.displayName.split(' ')[0]}
          </Link>
        ))}
      </div>
      {feed.length === 0 && mine.length === 0 ? (
        <Empty title={t('noDay')} body={t('noDayBody')} action={<Link className="btn" to="/">{t('capturePhoto')}</Link>} />
      ) : (
        feed.map((d) => (
          <Link key={d.author.id} className="thread" to={`/days/${d.author.id}`}>
            <Avatar initials={d.author.initials} ring={d.unwatched ? 'new' : 'seen'} />
            <span>
              <span className="name">{d.author.displayName}</span>
              <span className="meta">{d.unwatched ? t('newDay') : t('catchUp')}</span>
            </span>
          </Link>
        ))
      )}
    </>
  )
}

export function DayPlayer() {
  const { userId } = useParams()
  const { api, t } = useData()
  const nav = useNavigate()
  const feed = api.daysFeed().find((d) => d.author.id === userId)
  const [index, setIndex] = useState(0)
  const item = feed?.items[index]

  useEffect(() => {
    if (item) api.viewDayItem(item.id)
  }, [item?.id])

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') nav(-1)
      if (e.key === 'ArrowRight' || e.key === ' ') { e.preventDefault(); next() }
      if (e.key === 'ArrowLeft') prev()
      if (e.key === 's' || e.key === 'S' || e.key === 'PrintScreen') {
        if (item) { api.viewDayItem(item.id, true); api.toast('screenshotTaken') }
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  })

  if (!feed || !item) {
    return <div className="player"><Empty title={t('noDay')} action={<Btn onClick={() => nav(-1)}>{t('close')}</Btn>} /></div>
  }

  const flash = api.getState().flashes.find((f) => f.id === item.flashId)

  function next() {
    if (!feed) return
    if (index + 1 >= feed.items.length) nav(-1)
    else setIndex((i) => i + 1)
  }
  function prev() {
    setIndex((i) => Math.max(0, i - 1))
  }

  return (
    <div className="player" onClick={next}>
      {flash?.mediaDataUrl ? <img className="preview-img" src={flash.mediaDataUrl} alt="" /> : null}
      <div className="day-progress" aria-hidden="true">
        {feed.items.map((it, i) => <i key={it.id} className={i < index ? 'done' : i === index ? 'on' : ''} />)}
      </div>
      <div className="topbar" style={{ position: 'relative', zIndex: 1 }}>
        <IconBtn label={t('close')} onClick={() => nav(-1)}><Icon d={glyphs.close} /></IconBtn>
        <span className="name">{feed.author.displayName}</span>
        <IconBtn label={t('screenshotTaken')} onClick={() => { api.viewDayItem(item.id, true); api.toast('screenshotTaken') }}><span>S</span></IconBtn>
        <IconBtn label={t('report')} onClick={() => api.report(item.id)}><span>!</span></IconBtn>
      </div>
    </div>
  )
}
