import { useEffect, useRef, useState } from 'react'
import { ADMIN_PAY_TEXT } from '../lib/Payments'
import { copyText } from '../lib/copyText'

const short = (id: string) => (id.length > 14 ? `${id.slice(0, 8)}…${id.slice(-4)}` : id)

/** A truncated ID. Tap to copy it; shows "Copied" for a moment. */
export default function CopyId({ id, label = 'payment ID' }: { id: string; label?: string }) {
  const [msg, setMsg] = useState('')
  const timer = useRef<number | undefined>(undefined)

  useEffect(() => () => window.clearTimeout(timer.current), [])

  async function copy() {
    const ok = await copyText(id)
    setMsg(ok ? ADMIN_PAY_TEXT.copied : ADMIN_PAY_TEXT.copyFailed)
    window.clearTimeout(timer.current)
    timer.current = window.setTimeout(() => setMsg(''), 1500)
  }

  return (
    <span className="inline-flex items-center gap-2">
      <button
        type="button"
        onClick={() => void copy()}
        aria-label={`Copy ${label} ${id}`}
        title={id}
        className="inline-flex min-h-8 items-center rounded-lg border border-line px-2 font-mono text-xs"
      >
        {short(id)}
      </button>
      <span role="status" className="text-xs font-semibold text-leaf-700">{msg}</span>
    </span>
  )
}
