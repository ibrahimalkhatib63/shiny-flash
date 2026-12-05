import { useState } from 'react'
import { Link } from 'react-router-dom'
import { useData } from '../data/DataProvider'
import { Top } from '../components/Shell'
import { Avatar, Empty } from '../components/Ui'

export function Search() {
  const { api, t } = useData()
  const [q, setQ] = useState('')
  const people = q.trim() ? api.searchPeople(q) : []
  const keeps = q.trim()
    ? api.keeps().filter((k) => (k.flash?.id ?? '').includes(q.toLowerCase()))
    : []
  const chats = q.trim() ? api.searchMessages(q) : []
  const empty = q.trim() && people.length === 0 && keeps.length === 0 && chats.length === 0

  return (
    <>
      <Top title={t('search')} back />
      <div className="pad">
        <label className="sr-only" htmlFor="q">{t('searchKeeps')}</label>
        <input id="q" className="search" autoFocus value={q} placeholder={t('searchKeeps')} onChange={(e) => setQ(e.target.value)} />
      </div>
      {empty ? <Empty title={t('noResults')} /> : null}
      {chats.length ? <p className="label pad">{t('searchChats')}</p> : null}
      {chats.map(({ message, other }) => (
        <Link key={message.id} className="thread" to={`/threads/${message.conversationId}`}>
          <Avatar initials={other?.initials ?? '?'} src={other?.avatar} />
          <span>
            <span className="name">{other?.displayName}</span>
            <span className="meta">{message.body}</span>
          </span>
        </Link>
      ))}
      {people.map(({ profile }) => (
        <Link key={profile.id} className="thread" to={`/people/${profile.id}`}>
          <Avatar initials={profile.initials} src={profile.avatar} />
          <span>
            <span className="name">{profile.displayName}</span>
            <span className="meta">@{profile.username}</span>
          </span>
        </Link>
      ))}
    </>
  )
}
