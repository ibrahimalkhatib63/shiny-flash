import type { ButtonHTMLAttributes, InputHTMLAttributes, ReactNode } from 'react'

export function Icon({ d, size = 22, label }: { d: string; size?: number; label?: string }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden={label ? undefined : true} aria-label={label} role={label ? 'img' : 'presentation'}>
      <path d={d} />
    </svg>
  )
}

export const glyphs = {
  camera: 'M4 8h3l2-3h6l2 3h3v11H4z M12 17a3 3 0 1 0 0-6 3 3 0 0 0 0 6z',
  threads: 'M4 6h16 M4 12h16 M4 18h10',
  days: 'M5 4h14v16H5z M8 2v4 M16 2v4 M5 10h14',
  keeps: 'M5 5h14v14H5z M8 5v14',
  user: 'M12 12a4 4 0 1 0-4-4 4 4 0 0 0 4 4z M6 20a6 6 0 0 1 12 0',
  close: 'M6 6l12 12 M18 6L6 18',
  back: 'M15 6l-6 6 6 6',
  send: 'M12 19V5 M5 12l7-7 7 7',
  search: 'M11 18a7 7 0 1 0-7-7 7 7 0 0 0 7 7z M20 20l-3-3',
  gear: 'M12 15a3 3 0 1 0-3-3 3 3 0 0 0 3 3z M4 12h2 M18 12h2 M6.2 6.2l1.4 1.4 M16.4 16.4l1.4 1.4 M6.2 17.8l1.4-1.4 M16.4 7.6l1.4-1.4',
  zap: 'M13 2L3 14h9l-1 8 10-12h-9l1-8z',
  flip: 'M3 12a9 9 0 1 0 3-6.7 M3 4v5h5',
  plus: 'M12 5v14 M5 12h14',
  check: 'M5 12l5 5 9-9',
  spark: 'M12 3l1.5 6.5L20 11l-6.5 1.5L12 21l-1.5-8.5L4 11l6.5-1.5z',
}

export function Btn({
  variant = 'primary', size, children, ...rest
}: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: 'primary' | 'secondary' | 'ghost' | 'danger'; size?: 'sm' | 'lg' }) {
  const cls = ['btn', variant !== 'primary' ? `btn-${variant}` : '', size ? `btn-${size}` : ''].filter(Boolean).join(' ')
  return <button type="button" className={cls} {...rest}>{children}</button>
}

export function IconBtn({ label, children, plain, ...rest }: ButtonHTMLAttributes<HTMLButtonElement> & { label: string; plain?: boolean }) {
  return (
    <button type="button" className={plain ? 'icon-btn plain' : 'icon-btn'} aria-label={label} {...rest}>
      {children}
    </button>
  )
}

export function Field({ label, error, id, ...rest }: InputHTMLAttributes<HTMLInputElement> & { label: string; error?: string }) {
  const fid = id ?? rest.name ?? label
  const errId = `${fid}-err`
  return (
    <div>
      <label className="label" htmlFor={fid}>{label}</label>
      <input id={fid} className={error ? 'field field-error' : 'field'} aria-invalid={!!error} aria-describedby={error ? errId : undefined} {...rest} />
      {error ? <p className="err" id={errId}>{error}</p> : null}
    </div>
  )
}

export function Avatar({ initials, src, ring, size = 'md', badge }: { initials: string; src?: string; ring?: 'new' | 'seen' | 'none'; size?: 'sm' | 'md' | 'lg'; badge?: boolean }) {
  const cls = ['avatar', size === 'md' ? '' : size, ring === 'new' ? 'ring' : ring === 'seen' ? 'ring-seen' : ''].filter(Boolean).join(' ')
  return (
    <span className={cls}>
      {src ? <img src={src} alt="" className="avatar-img" /> : initials.slice(0, 2)}
      {badge ? <span className="badge" aria-hidden="true" /> : null}
    </span>
  )
}

export function Empty({ title, body, action }: { title: string; body?: string; action?: ReactNode }) {
  return (
    <div className="empty">
      <strong>{title}</strong>
      {body ? <p style={{ margin: 0 }}>{body}</p> : null}
      {action ? <div style={{ marginTop: 'var(--space-4)' }}>{action}</div> : null}
    </div>
  )
}

export function SkeletonList({ rows = 5 }: { rows?: number }) {
  return (
    <div aria-busy="true" aria-label="…">
      {Array.from({ length: rows }, (_, i) => <div className="skel-row" key={i} />)}
    </div>
  )
}

export function Switch({ checked, label, onToggle }: { checked: boolean; label: string; onToggle: () => void }) {
  return (
    <button type="button" className="switch" role="switch" aria-checked={checked} aria-label={label} onClick={onToggle}>
      <i />
    </button>
  )
}

export function StatusMark({ kind }: { kind: 'photo' | 'video' | 'chat' | 'opened' | 'pending' | 'empty' }) {
  if (kind === 'empty') return null
  return <span className={`mark mark-${kind}`} aria-hidden="true" />
}
