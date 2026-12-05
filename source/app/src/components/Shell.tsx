import { NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom'
import { useData } from '../data/DataProvider'
import type { CopyKey } from '../i18n'
import { glyphs, Icon, IconBtn } from './Ui'

const tabs: { to: string; key: CopyKey; d: string; end?: boolean }[] = [
  { to: '/threads', key: 'threads', d: glyphs.threads },
  { to: '/days', key: 'days', d: glyphs.days },
  { to: '/', key: 'camera', d: glyphs.camera, end: true },
  { to: '/keeps', key: 'keeps', d: glyphs.keeps },
  { to: '/me', key: 'profile', d: glyphs.user },
]

export function Shell() {
  const { t } = useData()
  const loc = useLocation()
  const hideNav = loc.pathname.startsWith('/threads/')
  return (
    <div className="shell">
      <div className="frame">
        <div className="frame-main"><Outlet /></div>
        {hideNav ? null : (
          <nav className="nav" aria-label={t('appName')}>
            {tabs.map((tab) => (
              <NavLink key={tab.to} to={tab.to} end={tab.end} className={({ isActive }) => (isActive ? 'active' : undefined)}>
                <Icon d={tab.d} />
                {t(tab.key)}
              </NavLink>
            ))}
          </nav>
        )}
      </div>
    </div>
  )
}

export function Immersive({ children }: { children: React.ReactNode }) {
  return (
    <div className="shell">
      <div className="frame">{children}</div>
    </div>
  )
}

export function Top({ title, back, end }: { title: string; back?: boolean; end?: React.ReactNode }) {
  const nav = useNavigate()
  const { t } = useData()
  return (
    <header className="topbar">
      {back ? (
        <IconBtn label={t('close')} plain onClick={() => nav(-1)}>
          <Icon d={glyphs.back} />
        </IconBtn>
      ) : <span style={{ width: 44 }} />}
      <h1>{title}</h1>
      <div style={{ minWidth: 44, display: 'flex', justifyContent: 'flex-end' }}>{end}</div>
    </header>
  )
}
