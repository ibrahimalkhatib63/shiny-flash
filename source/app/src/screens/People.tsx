import { useRef, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { useData } from '../data/DataProvider'
import { Top } from '../components/Shell'
import { Avatar, Btn, Empty } from '../components/Ui'
import { parseQr } from '../components/QrCode'

export function People() {
  const { api, t } = useData()
  const [q, setQ] = useState('')
  const incoming = api.friends('pending').filter((f) => f.incoming)
  const accepted = api.friends('accepted')
  const results = q.trim() ? api.searchPeople(q) : []
  const [qrText, setQrText] = useState('')
  const [qrMsg, setQrMsg] = useState('')
  const [scanning, setScanning] = useState(false)
  const videoRef = useRef<HTMLVideoElement>(null)

  function addByHandle(raw: string) {
    const handle = parseQr(raw) ?? raw
    const res = api.addByUsername(handle)
    setQrMsg(res === 'sent' ? t('qrSent') : res === 'self' ? t('qrSelf') : res === 'already' ? t('qrAlready') : t('qrNotFound'))
  }

  async function scan() {
    const Detector = (window as unknown as { BarcodeDetector?: new (o: { formats: string[] }) => { detect(v: HTMLVideoElement): Promise<{ rawValue: string }[]> } }).BarcodeDetector
    if (!Detector || !navigator.mediaDevices?.getUserMedia) { setQrMsg(t('scanUnsupported')); return }
    setScanning(true)
    let stream: MediaStream | null = null
    try {
      stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' } })
      const video = videoRef.current!
      video.srcObject = stream
      await video.play()
      const detector = new Detector({ formats: ['qr_code'] })
      const until = Date.now() + 20_000
      while (Date.now() < until) {
        const codes = await detector.detect(video)
        const hit = codes.map((c) => parseQr(c.rawValue)).find(Boolean)
        if (hit) { addByHandle(hit); break }
        await new Promise((r) => setTimeout(r, 300))
      }
    } catch {
      setQrMsg(t('scanUnsupported'))
    } finally {
      stream?.getTracks().forEach((tr) => tr.stop())
      setScanning(false)
    }
  }

  return (
    <>
      <Top title={t('addPeople')} back />
      <div className="pad">
        <label className="sr-only" htmlFor="people-q">{t('search')}</label>
        <input id="people-q" className="search" value={q} placeholder={t('search')} onChange={(e) => setQ(e.target.value)} />
      </div>
      <div className="pad stack">
        <p className="label">{t('scanQr')}</p>
        <div className="row">
          <label className="sr-only" htmlFor="qr-manual">{t('qrManual')}</label>
          <input id="qr-manual" className="search" dir="ltr" value={qrText} placeholder={t('qrManual')} onChange={(e) => setQrText(e.target.value)} />
          <Btn size="sm" aria-label={t('qrAddBtn')} disabled={!qrText.trim()} onClick={() => { addByHandle(qrText); setQrText('') }}>{t('add')}</Btn>
        </div>
        <Btn size="sm" variant="secondary" onClick={() => { void scan() }}>{t('scanQr')}</Btn>
        {scanning ? <video ref={videoRef} muted playsInline style={{ width: '100%', maxHeight: 240, objectFit: 'cover' }} /> : <video ref={videoRef} hidden />}
        {qrMsg ? <p className="muted" role="status">{qrMsg}</p> : null}
        <Link className="btn btn-secondary btn-sm" to="/lists">{t('myLists')}</Link>
      </div>
      {q.trim() ? (
        results.length === 0 ? <Empty title={t('noResults')} /> : results.map(({ profile, relation }) => (
          <div key={profile.id} className="thread">
            <Avatar initials={profile.initials} src={profile.avatar} />
            <span>
              <Link className="name" to={`/people/${profile.id}`}>{profile.displayName}</Link>
              <span className="meta">@{profile.username}</span>
            </span>
            {relation?.status === 'accepted' ? <span className="muted">{t('alreadyFriends')}</span> : (
              <Btn size="sm" onClick={() => api.addFriend(profile.id)}>{relation?.status === 'pending' ? t('added') : t('add')}</Btn>
            )}
          </div>
        ))
      ) : (
        <>
          {incoming.length ? <p className="label pad">{t('incoming')}</p> : null}
          {incoming.map(({ profile }) => (
            <div key={profile.id} className="thread">
              <Avatar initials={profile.initials} src={profile.avatar} />
              <span className="name">{profile.displayName}</span>
              <span className="row">
                <Btn size="sm" onClick={() => api.acceptFriend(profile.id)}>{t('accept')}</Btn>
                <Btn size="sm" variant="ghost" onClick={() => api.ignoreFriend(profile.id)}>{t('ignore')}</Btn>
              </span>
            </div>
          ))}
          <p className="label pad">{t('friends')}</p>
          {accepted.length === 0 && incoming.length === 0 ? <Empty title={t('noPeople')} /> : null}
          {accepted.map(({ profile }) => (
            <Link key={profile.id} className="thread" to={`/people/${profile.id}`}>
              <Avatar initials={profile.initials} src={profile.avatar} />
              <span className="name">{profile.displayName}</span>
            </Link>
          ))}
        </>
      )}
    </>
  )
}

export function Friend() {
  const { id } = useParams()
  const { api, t } = useData()
  const nav = useNavigate()
  const profile = id ? api.profile(id) : undefined
  const rel = api.friends().find((f) => f.profile.id === id)
  const spark = rel && api.inbox().find((r) => r.otherId === id)?.spark
  if (!profile) return <Empty title={t('errorGeneric')} />
  const blocked = rel?.friendship.status === 'blocked'
  return (
    <>
      <Top title={profile.displayName} back />
      <div className="pad stack" style={{ alignItems: 'center' }}>
        <Avatar initials={profile.initials} src={profile.avatar} size="lg" />
        <p className="muted">@{profile.username}</p>
        {spark ? <p className="spark">✦ {t('spark')} {spark.count}</p> : null}
        {blocked ? <p className="muted">{t('blocked')}</p> : (
          <div className="row">
            <Btn onClick={() => nav('/')}>{t('sendFlash')}</Btn>
            <Btn variant="secondary" onClick={() => {
              const row = api.inbox().find((r) => r.otherId === profile.id)
              if (row) nav(`/threads/${row.conversationId}`)
              else nav('/threads')
            }}>{t('message')}</Btn>
          </div>
        )}
        <Btn variant="ghost" onClick={() => api.setRelation(profile.id, 'remove')}>{t('unfriend')}</Btn>
        <Btn variant="danger" onClick={() => { api.setRelation(profile.id, 'blocked'); nav('/people') }}>{t('block')}</Btn>
      </div>
    </>
  )
}
