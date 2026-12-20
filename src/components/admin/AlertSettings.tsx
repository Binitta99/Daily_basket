import { useEffect, useState } from 'react'
import { cn } from '../../lib/cn'
import { disableOrderAlerts, enableOrderAlerts, getAlertState } from '../../lib/push'
import type { AlertState } from '../../types/payments'

function Switch({ on, warn }: { on: boolean; warn?: boolean }) {
  return (
    <span
      aria-hidden="true"
      className={cn(
        'relative h-6 w-11 shrink-0 rounded-full transition-colors',
        warn ? 'bg-yolk-400' : on ? 'bg-leaf-600' : 'bg-field'
      )}
    >
      <span
        className={cn(
          'absolute top-0.5 size-5 rounded-full bg-white shadow transition-all',
          on ? 'left-[1.375rem]' : 'left-0.5'
        )}
      />
    </span>
  )
}

function Row({
  label,
  hint,
  on,
  warn,
  busy,
  onToggle
}: {
  label: string
  hint?: string
  on: boolean
  warn?: boolean
  busy?: boolean
  onToggle: () => void
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={on}
      disabled={busy}
      onClick={onToggle}
      className="flex min-h-12 w-full items-center justify-between gap-3 rounded-xl px-2 py-1.5 text-left hover:bg-leaf-50 disabled:opacity-60"
    >
      <span className="min-w-0">
        <span className="block text-sm font-semibold">{label}</span>
        {hint && <span className="block text-xs text-ink-soft">{hint}</span>}
      </span>
      <Switch on={on} warn={warn} />
    </button>
  )
}

interface Props {
  soundOn: boolean
  soundReady: boolean
  onSoundChange: (on: boolean) => void
}

/**
 * Admin notification switches, shown inside the profile card:
 * the chime for new orders and the system notification (push) alerts.
 * Permission for notifications is only asked when the admin taps the switch.
 */
export default function AlertSettings({ soundOn, soundReady, onSoundChange }: Props) {
  const [state, setState] = useState<AlertState>('unsupported')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  useEffect(() => {
    let alive = true
    void getAlertState().then(s => {
      if (alive) setState(s)
    })
    return () => {
      alive = false
    }
  }, [])

  async function togglePush() {
    if (busy) return
    setBusy(true)
    setError('')
    try {
      setState(state === 'on' ? await disableOrderAlerts() : await enableOrderAlerts())
    } catch (e) {
      setError((e as Error).message)
    } finally {
      setBusy(false)
    }
  }

  const soundBlocked = soundOn && !soundReady

  return (
    <div className="space-y-0.5">
      <p className="px-2 pb-1 text-xs font-bold uppercase tracking-wide text-ink-soft">
        Order alerts
      </p>

      <Row
        label="Sound"
        hint={soundBlocked ? 'Tap to allow sound in this browser' : 'Play a chime for new orders'}
        on={soundOn}
        warn={soundBlocked}
        onToggle={() => onSoundChange(soundBlocked ? true : !soundOn)}
      />

      {state === 'denied' && (
        <p className="px-2 py-1.5 text-xs text-ink-soft">
          Notifications are blocked. Allow them in your browser settings to get alerts when the app is closed.
        </p>
      )}

      {state !== 'unsupported' && state !== 'denied' && (
        <Row
          label="Notifications"
          hint="Alert me even when the app is in the background"
          on={state === 'on'}
          busy={busy}
          onToggle={() => void togglePush()}
        />
      )}

      {error && (
        <p role="alert" className="px-2 text-xs text-tomato-700">
          {error}
        </p>
      )}
    </div>
  )
}
