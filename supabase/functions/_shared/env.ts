// Typed, validated secret access. Read lazily so a function only needs
// the secrets it actually uses, and fails fast with a clear message.
function required(name: string): string {
  const value = Deno.env.get(name)
  if (!value) throw new Error(`Missing required environment variable: ${name}`)
  return value
}

export const env = {
  get supabaseUrl() { return required('SUPABASE_URL') },
  get supabaseAnonKey() { return required('SUPABASE_ANON_KEY') },
  get serviceRoleKey() { return required('SUPABASE_SERVICE_ROLE_KEY') },
  get razorpayKeyId() { return required('RAZORPAY_KEY_ID') },
  get razorpayKeySecret() { return required('RAZORPAY_KEY_SECRET') },
  get razorpayWebhookSecret() { return required('RAZORPAY_WEBHOOK_SECRET') },
  get vapidPublicKey() { return required('VAPID_PUBLIC_KEY') },
  get vapidPrivateKey() { return required('VAPID_PRIVATE_KEY') },
  get vapidSubject() { return required('VAPID_SUBJECT') },
}
