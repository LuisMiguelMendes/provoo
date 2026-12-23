import { useEffect, useState } from 'react'
import QRCode from 'qrcode'

export default function Qr({ value, size = 180 }: { value: string; size?: number }) {
  const [src, setSrc] = useState('')
  useEffect(() => { QRCode.toDataURL(value, { width: size * 2, margin: 1, errorCorrectionLevel: 'M' }).then(setSrc).catch(() => setSrc('')) }, [value, size])
  return src ? <img src={src} width={size} height={size} alt="QR Code" /> : <div className="muted">Gerando…</div>
}
