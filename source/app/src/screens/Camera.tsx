import { useEffect, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useData } from '../data/DataProvider'
import { makeStill } from '../data/media'
import { Top } from '../components/Shell'
import { Btn, Icon, IconBtn, glyphs } from '../components/Ui'

/** Returns true when the hardware torch actually turned on; false means use the screen-flash fallback. */
async function applyTorch(stream: MediaStream, on: boolean): Promise<boolean> {
  const track = stream.getVideoTracks()[0]
  if (!track) return false
  const caps = (track.getCapabilities?.() ?? {}) as { torch?: boolean }
  if (!caps.torch) return false
  try {
    await track.applyConstraints({ advanced: [{ torch: on }] } as unknown as MediaTrackConstraints)
    return on
  } catch {
    return false
  }
}

export function Camera() {
  const { api, t } = useData()
  const nav = useNavigate()
  const videoRef = useRef<HTMLVideoElement>(null)
  const streamRef = useRef<MediaStream | null>(null)
  const [facing, setFacing] = useState<'user' | 'environment'>('user')
  const [flashOn, setFlashOn] = useState(false)
  const [permission, setPermission] = useState<'unknown' | 'granted' | 'denied'>('unknown')
  const [recording, setRecording] = useState(false)
  const recRef = useRef<MediaRecorder | null>(null)
  const chunks = useRef<Blob[]>([])
  const holdTimer = useRef<number>(0)
  const torchRef = useRef(false)
  const [screenFlash, setScreenFlash] = useState(false)

  useEffect(() => {
    let gone = false
    async function open() {
      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: facing },
          audio: true,
        })
        if (gone) { stream.getTracks().forEach((tr) => tr.stop()); return }
        streamRef.current = stream
        if (videoRef.current) videoRef.current.srcObject = stream
        setPermission('granted')
        torchRef.current = await applyTorch(stream, flashOn)
      } catch {
        setPermission('denied')
      }
    }
    void open()
    return () => {
      gone = true
      streamRef.current?.getTracks().forEach((tr) => tr.stop())
      streamRef.current = null
    }
  }, [facing])

  useEffect(() => {
    if (permission !== 'granted' || !streamRef.current) return
    void applyTorch(streamRef.current, flashOn).then((ok) => { torchRef.current = ok })
  }, [flashOn, permission])

  function flipCamera() {
    setFacing((f) => (f === 'user' ? 'environment' : 'user'))
  }

  function stillFromVideo(): string | null {
    const video = videoRef.current
    if (!video || video.videoWidth === 0) return null
    const canvas = document.createElement('canvas')
    canvas.width = video.videoWidth
    canvas.height = video.videoHeight
    const ctx = canvas.getContext('2d')
    if (!ctx) return null
    ctx.drawImage(video, 0, 0)
    return canvas.toDataURL('image/jpeg', 0.86)
  }

  function goPreview(kind: 'photo' | 'video', mediaDataUrl: string, source: 'camera' | 'camera_roll', hasAudio = false) {
    api.startDraft({ kind, mediaDataUrl, source, hasAudio })
    nav('/preview')
  }

  async function capture() {
    // Flash on without a hardware torch (front camera, desktop): light the screen briefly.
    if (flashOn && !torchRef.current) {
      setScreenFlash(true)
      await new Promise((resolve) => window.setTimeout(resolve, 380))
    }
    const data = stillFromVideo() ?? makeStill(`live_${Date.now()}`, t('camera'))
    setScreenFlash(false)
    goPreview('photo', data, 'camera')
  }

  function demoStill() {
    goPreview('photo', makeStill(`demo_${Date.now()}`, t('appName')), 'camera')
  }

  function onFile(file: File) {
    const reader = new FileReader()
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        const video = file.type.startsWith('video/')
        goPreview(video ? 'video' : 'photo', reader.result, 'camera_roll', video)
      }
    }
    reader.readAsDataURL(file)
  }

  function startRec() {
    const stream = streamRef.current
    if (!stream || !window.MediaRecorder) return
    try {
      const rec = new MediaRecorder(stream)
      chunks.current = []
      rec.ondataavailable = (e) => { if (e.data.size) chunks.current.push(e.data) }
      rec.onstop = () => {
        const blob = new Blob(chunks.current, { type: rec.mimeType || 'video/webm' })
        const reader = new FileReader()
        reader.onload = () => {
          if (typeof reader.result === 'string') goPreview('video', reader.result, 'camera', true)
        }
        reader.readAsDataURL(blob)
      }
      recRef.current = rec
      rec.start()
      setRecording(true)
    } catch {
      void capture()
    }
  }

  function stopRec() {
    recRef.current?.stop()
    recRef.current = null
    setRecording(false)
  }

  return (
    <div className="camera">
      {screenFlash ? <div className="screen-flash" data-testid="screen-flash" aria-hidden="true" /> : null}
      {permission === 'granted' ? (
        <video ref={videoRef} className="camera-video" autoPlay muted playsInline onDoubleClick={flipCamera} />
      ) : (
        <div className="camera-still" style={{ background: 'var(--color-surface)' }} />
      )}
      <div className="camera-ui">
        <Top
          title={t('camera')}
          end={
            <div className="row">
              <IconBtn label={t('flashToggle')} aria-pressed={flashOn} onClick={() => setFlashOn((v) => !v)}>
                <Icon d={glyphs.zap} />
              </IconBtn>
              <IconBtn label={t('switchCamera')} onClick={flipCamera}>
                <Icon d={glyphs.flip} />
              </IconBtn>
            </div>
          }
        />
        {permission === 'denied' || permission === 'unknown' ? (
          <div className="empty" style={{ marginTop: 'auto' }}>
            <strong>{t('cameraNeeded')}</strong>
            <p>{t('cameraNeededBody')}</p>
            <div className="row" style={{ justifyContent: 'center', marginTop: 'var(--space-4)' }}>
              <Btn onClick={demoStill}>{t('useStill')}</Btn>
              <label className="btn btn-secondary">
                {t('chooseFile')}
                <input className="sr-only" type="file" accept="image/*,video/*" onChange={(e) => { const f = e.target.files?.[0]; if (f) onFile(f) }} />
              </label>
            </div>
          </div>
        ) : null}
        <div className="shutter-well">
          <button
            type="button"
            className={recording ? 'shutter rec' : 'shutter'}
            aria-label={recording ? t('recording') : t('capturePhoto')}
            onPointerDown={() => {
              if (permission !== 'granted') return
              holdTimer.current = window.setTimeout(() => startRec(), 350)
            }}
            onPointerUp={() => {
              window.clearTimeout(holdTimer.current)
              if (recording) stopRec()
              else void capture()
            }}
            onPointerCancel={() => {
              window.clearTimeout(holdTimer.current)
              if (recording) stopRec()
            }}
          >
            <span className="shutter-inner" />
          </button>
        </div>
      </div>
    </div>
  )
}
