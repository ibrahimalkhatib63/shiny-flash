export type ThemePref = 'system' | 'dark' | 'light'
const KEY = 'shiny-flash-theme'

export function getThemePref(): ThemePref {
  const v = localStorage.getItem(KEY)
  return v === 'system' || v === 'light' ? v : 'dark'
}

export function applyTheme(pref: ThemePref = getThemePref()) {
  const resolved = pref === 'system'
    ? (window.matchMedia?.('(prefers-color-scheme: light)').matches ? 'light' : 'dark')
    : pref
  document.documentElement.setAttribute('data-theme', resolved)
}

export function setThemePref(pref: ThemePref) {
  localStorage.setItem(KEY, pref)
  applyTheme(pref)
}
