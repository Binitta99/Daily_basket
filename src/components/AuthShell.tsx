import type { ReactNode } from 'react'
import { HeroScene } from './HeroScene'
import { LeafIcon, MoonIcon, SunriseIcon, WalletIcon } from './icons'
import { Logo } from './Logo'

const PERKS = [
  { icon: LeafIcon, title: 'Fresh daily', text: 'Picked every morning' },
  { icon: SunriseIcon, title: 'Two slots', text: '6–9 AM · 5–8 PM' },
  { icon: WalletIcon, title: 'Pay your way', text: 'Online or on delivery' },
]

/**
 * Layout shared by login and signup.
 * Phone: green morning header with the animated basket, a white sheet with the form, and
 * three small perks underneath. Desktop: green panel on the left, form on the right.
 */
export function AuthShell({ children }: { children: ReactNode }) {
  return (
    <div className="min-h-svh lg:grid lg:grid-cols-[5fr_6fr]">
      <aside className="panel-glow relative isolate overflow-hidden bg-forest-900 px-6 pb-14 pt-6 text-white lg:flex lg:min-h-svh lg:flex-col lg:px-14 lg:py-12">
        {/* Soft rings behind the scene (phone) */}
        <span
          aria-hidden="true"
          className="absolute -right-24 -top-24 -z-10 size-72 rounded-full border border-white/10 lg:hidden"
        />
        <span
          aria-hidden="true"
          className="absolute -right-36 -top-36 -z-10 size-[26rem] rounded-full border border-white/5 lg:hidden"
        />

        <Logo tone="dark" />

        <div className="mt-6 max-w-[19rem] sm:max-w-[24rem] lg:mt-12 lg:max-w-md">
          <p className="text-[28px] font-bold leading-[1.06] tracking-[-0.02em] lg:text-[46px] lg:leading-[1.02] lg:tracking-[-0.025em]">
            Your morning essentials, <span className="text-yolk-400">delivered fresh</span> to your door.
          </p>
          <p className="mt-4 hidden max-w-sm text-[17px] leading-relaxed text-white/80 lg:block">
            Order in under a minute, or repeat yesterday’s order in one tap.
          </p>
        </div>

        <div className="mt-3 lg:mt-auto">
          <HeroScene className="mx-auto h-[158px] w-full max-w-[240px] overflow-visible lg:h-[44svh] lg:max-h-[430px] lg:min-h-[230px] lg:max-w-[540px]" />
          <ul className="mt-8 hidden flex-wrap justify-center gap-3 text-[15px] lg:flex">
            <li className="flex items-center gap-2 rounded-full border border-white/20 bg-white/10 py-2 pl-3 pr-4">
              <SunriseIcon className="size-5 text-yolk-400" />
              Morning slot 6–9 AM
            </li>
            <li className="flex items-center gap-2 rounded-full border border-white/20 bg-white/10 py-2 pl-3 pr-4">
              <MoonIcon className="size-5 text-yolk-400" />
              Evening slot 5–8 PM
            </li>
          </ul>
        </div>
      </aside>

      <main className="relative z-10 -mt-7 rounded-t-[28px] bg-white px-5 pb-10 pt-9 shadow-[0_-12px_30px_-12px_rgb(0_0_0/0.35)] sm:px-10 lg:mt-0 lg:flex lg:items-center lg:justify-center lg:rounded-none lg:px-16 lg:py-14 lg:shadow-none">
        <div className="mx-auto w-full max-w-[420px]">
          {children}

          <ul className="mt-9 grid grid-cols-3 gap-2.5 lg:hidden">
            {PERKS.map(({ icon: Icon, title, text }) => (
              <li key={title} className="rounded-2xl border border-line bg-leaf-50 px-2 py-3.5 text-center">
                <span className="mx-auto grid size-9 place-items-center rounded-full bg-white text-leaf-600 shadow-sm">
                  <Icon className="size-5" />
                </span>
                <span className="mt-2 block text-[13px] font-bold leading-tight text-ink">{title}</span>
                <span className="mt-0.5 block text-[11.5px] leading-tight text-ink-soft">{text}</span>
              </li>
            ))}
          </ul>
        </div>
      </main>
    </div>
  )
}
