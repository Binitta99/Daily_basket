import type { AuthError } from '@supabase/supabase-js'

const OFFLINE = 'Can’t reach DailyBasket. Check your connection and try again.'

/** Turn a Supabase auth error into a sentence a customer can act on. */
export function friendlyAuthError(error: AuthError): string {
  switch (error.code) {
    case 'invalid_credentials':
      return 'That email and password don’t match. Check both and try again.'
    case 'email_not_confirmed':
      return 'Confirm your email first. We sent a link when you signed up.'
    case 'user_already_exists':
    case 'email_exists':
      return 'An account with this email already exists. Log in instead.'
    case 'weak_password':
      return 'Choose a stronger password with at least 8 characters.'
    case 'email_address_invalid':
      return 'That email address isn’t valid. Check it and try again.'
    case 'signup_disabled':
      return 'New accounts are turned off right now. Try again later.'
    case 'over_email_send_rate_limit':
    case 'over_request_rate_limit':
      return 'Too many attempts. Wait a minute, then try again.'
  }
  if (/fetch|network/i.test(error.message)) return OFFLINE
  return error.message || 'Something went wrong. Try again.'
}
