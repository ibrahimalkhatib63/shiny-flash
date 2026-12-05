import { useEffect, useState } from 'react'
import QRCode from 'qrcode'

/** Original QR (plain black/white modules) encoding `sf:add:<username>`. */
export function QrCode({ username, label }: { username: string; label: string }) {
  const [src, setSrc] = useState('')
  useEffect(() => {
    let live = true
    void QRCode.toDataURL(`sf:add:${username}`, { margin: 2, width: 220, color: { dark: '#14151c', light: '#ffffff' } })
      .then((url) => { if (live) setSrc(url) })
    return () => { live = false }
  }, [username])
  return src ? <img className="qr" src={src} alt={label} width={220} height={220} /> : null
}

export function parseQr(raw: string): string | null {
  const m = raw.trim().match(/^sf:add:([a-z0-9_.-]+)$/i)
  return m ? m[1] : null
}
