import { useState } from 'react'
import { useData } from '../data/DataProvider'
import { Top } from '../components/Shell'
import { Btn, Empty } from '../components/Ui'

/** Emoji / named friend lists used on Send To. */
export function Lists() {
  const { api, t } = useData()
  const lists = api.lists()
  const friends = api.friends('accepted')
  const [editing, setEditing] = useState<string | 'new' | null>(null)
  const [name, setName] = useState('')
  const [emoji, setEmoji] = useState('⭐')
  const [members, setMembers] = useState<string[]>([])

  function open(id: string | 'new') {
    const list = lists.find((l) => l.id === id)
    setEditing(id)
    setName(list?.name ?? '')
    setEmoji(list?.emoji || '⭐')
    setMembers(list?.memberIds ?? [])
  }

  async function save() {
    const ok = await api.saveList({ id: editing && editing !== 'new' ? editing : undefined, name, emoji, memberIds: members })
    if (ok) setEditing(null)
  }

  return (
    <>
      <Top title={t('myLists')} back end={<Btn size="sm" onClick={() => open('new')}>{t('newList')}</Btn>} />
      {editing ? (
        <form className="pad stack" onSubmit={(e) => { e.preventDefault(); void save() }}>
          <label className="label" htmlFor="list-name">{t('listName')}</label>
          <input id="list-name" className="search" value={name} maxLength={30} onChange={(e) => setName(e.target.value)} />
          <label className="label" htmlFor="list-emoji">{t('listEmoji')}</label>
          <input id="list-emoji" className="search" value={emoji} maxLength={4} onChange={(e) => setEmoji(e.target.value)} />
          <p className="label">{t('listMembers')}</p>
          {friends.map(({ profile }) => (
            <label key={profile.id} className="row" style={{ justifyContent: 'space-between' }}>
              <span>{profile.displayName}</span>
              <input
                type="checkbox"
                aria-label={profile.displayName}
                checked={members.includes(profile.id)}
                onChange={() => setMembers((cur) => cur.includes(profile.id) ? cur.filter((x) => x !== profile.id) : [...cur, profile.id])}
              />
            </label>
          ))}
          <div className="row">
            <Btn type="submit" disabled={!name.trim()}>{t('saveList')}</Btn>
            {editing !== 'new' ? <Btn type="button" variant="danger" onClick={() => { void api.deleteList(editing).then(() => setEditing(null)) }}>{t('deleteList')}</Btn> : null}
          </div>
        </form>
      ) : lists.length === 0 ? <Empty title={t('myLists')} body={t('newList')} /> : (
        lists.map((l) => (
          <button key={l.id} type="button" className="share-row" onClick={() => open(l.id)}>
            <span aria-hidden="true">{l.emoji}</span>
            <span className="name">{l.name}</span>
            <span className="muted">{l.memberIds.length}</span>
          </button>
        ))
      )}
    </>
  )
}
