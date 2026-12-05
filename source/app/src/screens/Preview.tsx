import { useEffect, useRef, useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { useData } from '../data/DataProvider'
import { makeStill } from '../data/media'
import { Btn, Icon, IconBtn, glyphs } from '../components/Ui'
import type { CopyKey } from '../i18n'

const TIMES: (number | null)[] = [1, 3, 5, 7, 10, null]

// Original looks, CSS/canvas filter strings only.
const FILTERS: { id: string; key: CopyKey; css: string }[] = [
  { id: 'none', key: 'filterNone', css: 'none' },
  { id: 'warm', key: 'filterWarm', css: 'sepia(0.35) saturate(1.25) hue-rotate(-12deg)' },
  { id: 'cool', key: 'filterCool', css: 'saturate(1.1) hue-rotate(18deg) brightness(1.02)' },
  { id: 'mono', key: 'filterMono', css: 'grayscale(1) contrast(1.1)' },
  { id: 'vivid', key: 'filterVivid', css: 'saturate(1.7) contrast(1.08)' },
  { id: 'fade', key: 'filterFade', css: 'contrast(0.85) brightness(1.1) saturate(0.8)' },
]
const COLORS = ['#ffffff', '#ffd166', '#ef6b62', '#2bb8ae', '#8b9cf7', '#000000']

type Stroke = { color: string; pts: [number, number][] }

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image()
    img.onload = () => resolve(img)
    img.onerror = reject
    img.src = src
  })
}

export function Preview() {
  const { state, api, t } = useData()
  const nav = useNavigate()
  const [params] = useSearchParams()
  const [filterIdx, setFilterIdx] = useState(0)
  const [caption, setCaption] = useState('')
  const [captionOpen, setCaptionOpen] = useState(false)
  const [doodle, setDoodle] = useState(false)
  const [color, setColor] = useState(COLORS[0])
  const [strokes, setStrokes] = useState<Stroke[]>([])
  const stageRef = useRef<HTMLDivElement>(null)
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const drawing = useRef<Stroke | null>(null)
  const swipeStart = useRef<number | null>(null)

  let draft = state.draft
  if (!draft && params.get('demo') === '1') {
    api.startDraft({ kind: 'photo', mediaDataUrl: makeStill('preview-demo', t('appName')), source: 'camera', hasAudio: false })
    draft = api.getState().draft
  }
  useEffect(() => {
    if (!draft) nav('/', { replace: true })
  }, [draft, nav])

  // Repaint the doodle layer whenever strokes change or the stage resizes.
  useEffect(() => {
    const canvas = canvasRef.current
    const stage = stageRef.current
    if (!canvas || !stage) return
    const w = stage.clientWidth
    const h = stage.clientHeight
    canvas.width = w
    canvas.height = h
    const ctx = canvas.getContext('2d')
    if (!ctx) return
    ctx.clearRect(0, 0, w, h)
    ctx.lineCap = 'round'
    ctx.lineJoin = 'round'
    ctx.lineWidth = 6
    for (const s of strokes) {
      ctx.strokeStyle = s.color
      ctx.beginPath()
      s.pts.forEach(([x, y], i) => (i === 0 ? ctx.moveTo(x * w, y * h) : ctx.lineTo(x * w, y * h)))
      if (s.pts.length === 1) ctx.lineTo(s.pts[0][0] * w + 0.1, s.pts[0][1] * h)
      ctx.stroke()
    }
  }, [strokes, draft])

  if (!draft) return null
  const isVideo = draft.kind === 'video'
  const filter = FILTERS[filterIdx]

  function point(e: React.PointerEvent): [number, number] {
    const rect = stageRef.current!.getBoundingClientRect()
    return [(e.clientX - rect.left) / rect.width, (e.clientY - rect.top) / rect.height]
  }

  function onPointerDown(e: React.PointerEvent) {
    if (isVideo) return
    if (doodle) {
      drawing.current = { color, pts: [point(e)] }
      setStrokes((cur) => [...cur, drawing.current!])
    } else {
      swipeStart.current = e.clientX
    }
  }
  function onPointerMove(e: React.PointerEvent) {
    if (!doodle || !drawing.current) return
    drawing.current.pts.push(point(e))
    setStrokes((cur) => [...cur.slice(0, -1), { ...drawing.current! }])
  }
  function onPointerUp(e: React.PointerEvent) {
    if (doodle) { drawing.current = null; return }
    const start = swipeStart.current
    swipeStart.current = null
    if (start == null || isVideo) return
    const dx = e.clientX - start
    if (Math.abs(dx) < 60) return
    setFilterIdx((i) => (i + (dx < 0 ? 1 : -1) + FILTERS.length) % FILTERS.length)
  }

  async function bakeAndShare() {
    if (!draft) return
    const edited = !isVideo && (filterIdx !== 0 || strokes.length > 0 || caption.trim())
    if (edited && stageRef.current) {
      try {
        const img = await loadImage(draft.mediaDataUrl)
        const aspect = stageRef.current.clientWidth / stageRef.current.clientHeight
        const H = Math.min(1280, Math.max(img.naturalHeight, 640))
        const W = Math.round(H * aspect)
        const canvas = document.createElement('canvas')
        canvas.width = W
        canvas.height = H
        const ctx = canvas.getContext('2d')!
        // object-fit: cover
        const scale = Math.max(W / img.naturalWidth, H / img.naturalHeight)
        const dw = img.naturalWidth * scale
        const dh = img.naturalHeight * scale
        ctx.filter = filter.css
        ctx.drawImage(img, (W - dw) / 2, (H - dh) / 2, dw, dh)
        ctx.filter = 'none'
        ctx.lineCap = 'round'
        ctx.lineJoin = 'round'
        ctx.lineWidth = Math.round(W * 0.016)
        for (const s of strokes) {
          ctx.strokeStyle = s.color
          ctx.beginPath()
          s.pts.forEach(([x, y], i) => (i === 0 ? ctx.moveTo(x * W, y * H) : ctx.lineTo(x * W, y * H)))
          if (s.pts.length === 1) ctx.lineTo(s.pts[0][0] * W + 0.1, s.pts[0][1] * H)
          ctx.stroke()
        }
        const text = caption.trim()
        if (text) {
          const size = Math.round(W * 0.06)
          ctx.font = `600 ${size}px system-ui, "Noto Sans Arabic", sans-serif`
          ctx.textAlign = 'center'
          ctx.textBaseline = 'middle'
          const y = H * 0.78
          const width = Math.min(W * 0.92, ctx.measureText(text).width + size)
          ctx.fillStyle = 'rgba(0,0,0,0.55)'
          ctx.fillRect((W - width) / 2, y - size * 0.75, width, size * 1.5)
          ctx.fillStyle = color === '#000000' ? '#ffffff' : color
          ctx.fillText(text, W / 2, y, W * 0.9)
        }
        api.updateDraft({ mediaDataUrl: canvas.toDataURL('image/jpeg', 0.86) })
      } catch {
        // Fall back to the untouched capture.
      }
    }
    nav('/share')
  }

  return (
    <div className="player">
      <div ref={stageRef} className="stage" onPointerDown={onPointerDown} onPointerMove={onPointerMove} onPointerUp={onPointerUp} style={{ touchAction: doodle ? 'none' : 'pan-y' }}>
        {draft.kind === 'video' ? (
          <video className="preview-img" src={draft.mediaDataUrl} autoPlay loop muted playsInline />
        ) : (
          <img className="preview-img" src={draft.mediaDataUrl} alt="" style={{ filter: filter.css }} data-filter={filter.id} />
        )}
        <canvas ref={canvasRef} className="doodle-layer" aria-hidden="true" />
        {caption.trim() && !captionOpen ? <p className="caption-overlay" style={{ color: color === '#000000' ? '#fff' : color }}>{caption}</p> : null}
      </div>
      <div className="topbar" style={{ position: 'relative', zIndex: 1 }}>
        <IconBtn label={t('retake')} onClick={() => { api.clearDraft(); nav('/') }}>
          <Icon d={glyphs.close} />
        </IconBtn>
        <span className="row">
          {strokes.length ? <Btn size="sm" variant="secondary" onClick={() => setStrokes((cur) => cur.slice(0, -1))}>{t('undo')}</Btn> : null}
        </span>
      </div>
      <div className="preview-tools">
        {isVideo ? <p className="muted">{t('videoToolsNote')}</p> : (
          <>
            <div className="row" role="toolbar" aria-label={t('toolFilters')} style={{ marginBottom: 'var(--space-3)', overflowX: 'auto' }}>
              {FILTERS.map((f, i) => (
                <button key={f.id} type="button" className="chip" aria-pressed={i === filterIdx} data-on={i === filterIdx} onClick={() => setFilterIdx(i)}>{t(f.key)}</button>
              ))}
            </div>
            <div className="row" style={{ marginBottom: 'var(--space-3)' }}>
              <Btn size="sm" variant={captionOpen ? 'primary' : 'secondary'} aria-pressed={captionOpen} onClick={() => { setCaptionOpen((v) => !v); setDoodle(false) }}>{t('toolCaption')}</Btn>
              <Btn size="sm" variant={doodle ? 'primary' : 'secondary'} aria-pressed={doodle} onClick={() => { setDoodle((v) => !v); setCaptionOpen(false) }}>{t('toolDoodle')}</Btn>
              <span className="row" role="radiogroup" aria-label={t('colorLabel')}>
                {COLORS.map((c) => (
                  <button key={c} type="button" role="radio" aria-checked={c === color} aria-label={`${t('colorLabel')} ${c}`} className="swatch" style={{ background: c }} onClick={() => setColor(c)} />
                ))}
              </span>
            </div>
            {captionOpen ? (
              <>
                <label className="sr-only" htmlFor="caption">{t('captionPlaceholder')}</label>
                <input id="caption" className="search" maxLength={80} value={caption} placeholder={t('captionPlaceholder')} onChange={(e) => setCaption(e.target.value)} style={{ marginBottom: 'var(--space-3)' }} />
              </>
            ) : null}
          </>
        )}
        <p className="label" id="timer-label">{t('viewTime')}</p>
        <div className="row" role="radiogroup" aria-labelledby="timer-label" style={{ marginBottom: 'var(--space-4)' }}>
          {TIMES.map((n) => (
            <button
              key={String(n)}
              type="button"
              className="chip"
              role="radio"
              aria-checked={draft.viewSeconds === n}
              onClick={() => api.updateDraft({ viewSeconds: n })}
            >
              {n === null ? t('openTimer') : `${n}s`}
            </button>
          ))}
        </div>
        <div className="row" style={{ justifyContent: 'space-between' }}>
          <Btn
            variant={draft.saveKeep ? 'primary' : 'secondary'}
            aria-pressed={draft.saveKeep}
            onClick={() => api.updateDraft({ saveKeep: !draft.saveKeep })}
          >
            {t('keep')}
          </Btn>
          <button type="button" className="send-btn lg" aria-label={t('shareWith')} onClick={() => { void bakeAndShare() }}>
            <Icon d={glyphs.send} />
          </button>
        </div>
      </div>
    </div>
  )
}
