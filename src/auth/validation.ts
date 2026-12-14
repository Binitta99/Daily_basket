export const MIN_PASSWORD_LENGTH = 8

export function isValidEmail(value: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(value.trim())
}

export interface PasswordStrength {
  /** 0 = too short, 1 = weak, 2 = okay, 3 = good, 4 = strong */
  score: 0 | 1 | 2 | 3 | 4
  label: string
}

const LABELS = ['Too short', 'Weak', 'Okay', 'Good', 'Strong'] as const

/** A quick guide for the strength meter. Supabase enforces the real rules. */
export function passwordStrength(password: string): PasswordStrength {
  if (password.length < MIN_PASSWORD_LENGTH) {
    return { score: 0, label: LABELS[0] }
  }
  let score = 1
  if (/[a-z]/.test(password) && /[A-Z]/.test(password)) score++
  if (/\d/.test(password)) score++
  if (/[^A-Za-z0-9]/.test(password) || password.length >= 12) score++
  const clamped = Math.min(score, 4) as 1 | 2 | 3 | 4
  return { score: clamped, label: LABELS[clamped] }
}
