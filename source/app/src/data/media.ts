/** Original stills generated on the canvas — never loaded from another app's CDN. */
export function makeStill(seed: string, label = ''): string {
  const canvas = document.createElement('canvas')
  canvas.width = 720
  canvas.height = 1280
  const ctx = canvas.getContext('2d')
  if (!ctx) return ''
  let hash = 0
  for (const ch of seed) hash = (hash * 31 + ch.charCodeAt(0)) >>> 0
  const h1 = hash % 360
  const h2 = (hash * 7) % 360
  const g = ctx.createLinearGradient(0, 0, 720, 1280)
  g.addColorStop(0, `hsl(${h1} 35% 16%)`)
  g.addColorStop(0.55, `hsl(${h2} 40% 22%)`)
  g.addColorStop(1, `hsl(${(h1 + 40) % 360} 28% 10%)`)
  ctx.fillStyle = g
  ctx.fillRect(0, 0, 720, 1280)
  ctx.fillStyle = 'rgba(43, 184, 174, 0.35)'
  ctx.beginPath()
  ctx.arc(180 + (hash % 200), 320, 160, 0, Math.PI * 2)
  ctx.fill()
  ctx.fillStyle = 'rgba(224, 122, 95, 0.28)'
  ctx.beginPath()
  ctx.arc(520, 860, 200, 0, Math.PI * 2)
  ctx.fill()
  ctx.fillStyle = '#F2F3F7'
  ctx.font = '600 42px Geist, sans-serif'
  ctx.fillText(label || seed, 48, 1180)
  return canvas.toDataURL('image/jpeg', 0.86)
}
