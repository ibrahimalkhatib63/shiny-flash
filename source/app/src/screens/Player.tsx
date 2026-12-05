import { useEffect, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { useData } from '../data/DataProvider'
import { Btn, Icon, IconBtn, glyphs } from '../components/Ui'

export function Player() {
  const { deliveryId } = useParams()
  const { api, t } = useData()
  const nav = useNavigate()
  const pack = deliveryId ? api.delivery(deliveryId) : null
  const [left, setLeft] = useState<number | null>(null)
  const [gone, setGone] = useState(false)
  const [replayOk, setReplayOk] = useState(false)
  const me = api.session()

  useEffect(() => {
    if (!pack || !deliveryId || !me) return
    const isRecipient = pack.delivery.recipientId === me.id
    if (isRecipient && pack.delivery.status !== 'opened') api.openDelivery(deliveryId)
    const seconds = pack.flash.viewSeconds
    if (seconds == null) { setLeft(null); return }
    setLeft(seconds)
    const started = Date.now()
    const id = window.setInterval(() => {
      const remain = Math.max(0, seconds - Math.floor((Date.now() - started) / 1000))
      setLeft(remain)
      if (remain <= 0) {
        window.clearInterval(id)
        setGone(true)
      }
    }, 200)
    return () => window.clearInterval(id)
  }, [deliveryId])

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') nav(-1)
      if (e.key === 's' || e.key === 'S' || e.key === 'PrintScreen') {
        if (deliveryId) { api.screenshotDelivery(deliveryId); api.toast('screenshotTaken') }
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [deliveryId, api, nav])

  if (!pack) {
    return (
      <div className="player">
        <div className="empty"><strong>{t('thisFlashIsGone')}</strong></div>
        <div className="pad"><Btn onClick={() => nav(-1)}>{t('close')}</Btn></div>
      </div>
    )
  }

  const mediaGone = pack.flash.status === 'purged' || pack.delivery.status === 'expired' || gone
  const canReplay = mediaGone && pack.delivery.status === 'opened' && !pack.delivery.replayUsed

  function replay() {
    if (!deliveryId) return
    if (api.replayDelivery(deliveryId)) {
      setGone(false)
      setReplayOk(true)
      setLeft(pack?.flash.viewSeconds ?? 7)
    }
  }

  return (
    <div className="player" onClick={() => { if (gone) nav(-1) }}>
      {!mediaGone && pack.flash.mediaDataUrl ? (
        pack.flash.kind === 'video' ? (
          <video className="preview-img" src={pack.flash.mediaDataUrl} autoPlay playsInline />
        ) : (
          <img className="preview-img" src={pack.flash.mediaDataUrl} alt="" />
        )
      ) : (
        <div className="empty" style={{ marginTop: 'auto' }}>
          <strong>{t('thisFlashIsGone')}</strong>
          {canReplay || replayOk ? <div style={{ marginTop: 'var(--space-4)' }}><Btn onClick={replay}>{t('replay')}</Btn></div> : null}
        </div>
      )}
      <div className="topbar" style={{ position: 'relative', zIndex: 1 }}>
        <IconBtn label={t('close')} onClick={() => nav(-1)}><Icon d={glyphs.close} /></IconBtn>
        <span className="name">{pack.author?.displayName}</span>
        <IconBtn label={t('screenshotTaken')} onClick={() => { if (deliveryId) { api.screenshotDelivery(deliveryId); api.toast('screenshotTaken') } }}><span>S</span></IconBtn>
        {left != null && !mediaGone ? <span className="countdown" aria-label={`${t('timeLeft')} ${left}`}>{left}</span> : <span />}
      </div>
      <p className="sr-only">{t('timeLeft')}</p>
    </div>
  )
}
