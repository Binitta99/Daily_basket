// A short "new order" chime made with the Web Audio API (no sound file needed).
// Browsers only allow sound after the person has tapped or pressed a key on the
// page once, so `unlockAudio()` is called from the first tap and from the toggle.

const KEY = 'dailybasket.adminOrderSound'

type AudioCtor = typeof AudioContext

let ctx: AudioContext | null = null

function getCtx(): AudioContext | null {
  if (ctx) return ctx
  const Ctor: AudioCtor | undefined =
    window.AudioContext ??
    (window as unknown as { webkitAudioContext?: AudioCtor }).webkitAudioContext
  if (!Ctor) return null
  ctx = new Ctor()
  return ctx
}

/** Sound is on unless the admin switched it off on this device. */
export function isSoundEnabled(): boolean {
  try {
    return window.localStorage.getItem(KEY) !== 'off'
  } catch {
    return true
  }
}

export function setSoundEnabled(on: boolean) {
  try {
    window.localStorage.setItem(KEY, on ? 'on' : 'off')
  } catch {
    /* storage blocked: the choice just will not be remembered */
  }
}

/** True when the browser will actually play sound right now. */
export function audioReady(): boolean {
  return ctx?.state === 'running'
}

/** Call from a tap / key press. Resolves true when sound can play. */
export async function unlockAudio(): Promise<boolean> {
  const c = getCtx()
  if (!c) return false
  if (c.state === 'suspended') {
    try {
      await c.resume()
    } catch {
      /* still blocked */
    }
  }
  return c.state === 'running'
}

function tone(c: AudioContext, freq: number, start: number, length: number) {
  const osc = c.createOscillator()
  const gain = c.createGain()
  osc.type = 'triangle'
  osc.frequency.value = freq
  gain.gain.setValueAtTime(0.0001, start)
  gain.gain.exponentialRampToValueAtTime(0.6, start + 0.02)
  gain.gain.exponentialRampToValueAtTime(0.0001, start + length)
  osc.connect(gain)
  gain.connect(c.destination)
  osc.start(start)
  osc.stop(start + length + 0.05)
}

/** Two-note "ding-dong", repeated so it is hard to miss in a busy shop. */
export function playOrderChime(rounds = 3) {
  const c = ctx
  if (!c || c.state !== 'running') return
  const t0 = c.currentTime + 0.02
  for (let i = 0; i < rounds; i++) {
    const t = t0 + i * 1.1
    tone(c, 880, t, 0.3)
    tone(c, 1318.5, t + 0.25, 0.5)
  }
}
