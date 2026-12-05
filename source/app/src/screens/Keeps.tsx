import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useData } from '../data/DataProvider'
import { Top } from '../components/Shell'
import { Btn, Empty } from '../components/Ui'

export function Keeps() {
  const { api, t } = useData()
  const nav = useNavigate()
  const items = api.keeps()
  const [selected, setSelected] = useState<string | null>(null)
  const [tab, setTab] = useState<'keeps' | 'roll'>('keeps')

  function resend() {
    if (!selected) return
    if (api.resendKeep(selected)) nav('/preview')
  }

  function remove() {
    if (!selected) return
    if (window.confirm(`${t('confirmDelete')}\n${t('cannotUndo')}`)) {
      api.deleteKeep(selected)
      setSelected(null)
    }
  }

  return (
    <>
      <Top title={t('keeps')} />
      <div className="row pad" role="tablist" aria-label={t('keeps')}>
        <button type="button" className={tab === 'keeps' ? 'chip' : 'btn btn-ghost btn-sm'} role="tab" aria-selected={tab === 'keeps'} onClick={() => setTab('keeps')}>{t('keeps')}</button>
        <button type="button" className={tab === 'roll' ? 'chip' : 'btn btn-ghost btn-sm'} role="tab" aria-selected={tab === 'roll'} onClick={() => setTab('roll')}>{t('chooseFile')}</button>
      </div>
      {tab === 'roll' ? (
        <div className="pad">
          <label className="btn">
            {t('chooseFile')}
            <input
              className="sr-only"
              type="file"
              accept="image/*,video/*"
              onChange={(e) => {
                const file = e.target.files?.[0]
                if (!file) return
                const reader = new FileReader()
                reader.onload = () => {
                  if (typeof reader.result === 'string') {
                    api.startDraft({
                      kind: file.type.startsWith('video/') ? 'video' : 'photo',
                      mediaDataUrl: reader.result,
                      hasAudio: file.type.startsWith('video/'),
                      source: 'camera_roll',
                    })
                    nav('/preview')
                  }
                }
                reader.readAsDataURL(file)
              }}
            />
          </label>
        </div>
      ) : items.length === 0 ? (
        <Empty title={t('nothingSaved')} body={t('nothingSavedBody')} action={<Btn onClick={() => nav('/')}>{t('capturePhoto')}</Btn>} />
      ) : (
        <>
          <div className="keeps-grid">
            {items.map(({ keep, flash }) => (
              <button
                key={keep.id}
                type="button"
                className="keep-tile"
                aria-pressed={selected === keep.id}
                aria-label={t('keep')}
                onClick={() => setSelected((s) => s === keep.id ? null : keep.id)}
              >
                {flash?.mediaDataUrl ? <img src={flash.mediaDataUrl} alt="" /> : null}
              </button>
            ))}
          </div>
          {selected ? (
            <div className="row pad">
              <Btn onClick={resend}>{t('shareWith')}</Btn>
              <Btn variant="danger" onClick={remove}>{t('delete')}</Btn>
            </div>
          ) : null}
        </>
      )}
    </>
  )
}
