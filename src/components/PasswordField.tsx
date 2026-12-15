import { useState } from 'react'
import { cn } from '../lib/cn'
import { passwordStrength } from '../auth/validation'
import { EyeIcon, EyeOffIcon } from './icons'
import { TextField, type TextFieldProps } from './TextField'

const BAR_COLOURS = ['bg-tomato-600', 'bg-tomato-600', 'bg-amber-500', 'bg-lime-600', 'bg-leaf-600']

function StrengthMeter({ password }: { password: string }) {
  const { score, label } = passwordStrength(password)
  const filled = password.length === 0 ? 0 : Math.max(score, 1)
  return (
    <div className="mt-2.5" aria-live="polite">
      <div className="flex gap-1.5" aria-hidden="true">
        {[1, 2, 3, 4].map((i) => (
          <span
            key={i}
            className={cn(
              'h-1.5 flex-1 rounded-full transition-colors duration-300',
              i <= filled ? BAR_COLOURS[score] : 'bg-line',
            )}
          />
        ))}
      </div>
      <p className="mt-1.5 text-sm text-ink-soft">
        {password.length === 0 ? 'Use at least 8 characters.' : `Password strength: ${label}`}
      </p>
    </div>
  )
}

interface PasswordFieldProps extends Omit<TextFieldProps, 'type' | 'trailing' | 'footer'> {
  /** Show the strength meter below the field (for signup). */
  showStrength?: boolean
}

export function PasswordField({ showStrength, value, ...props }: PasswordFieldProps) {
  const [visible, setVisible] = useState(false)
  return (
    <TextField
      {...props}
      value={value}
      type={visible ? 'text' : 'password'}
      trailing={
        <button
          type="button"
          onClick={() => setVisible((v) => !v)}
          aria-label={visible ? 'Hide password' : 'Show password'}
          aria-pressed={visible}
          className="grid size-11 place-items-center rounded-lg text-ink-soft transition-colors hover:bg-leaf-50 hover:text-ink focus-visible:outline-3 focus-visible:outline-leaf-600/50"
        >
          {visible ? <EyeOffIcon /> : <EyeIcon />}
        </button>
      }
      footer={showStrength ? <StrengthMeter password={String(value ?? '')} /> : undefined}
    />
  )
}
