import type { ReactNode } from 'react'
import { HeroScene } from './HeroScene'
import { Logo } from './Logo'
import { MoonIcon, SunriseIcon } from './icons'

/** Split layout shared by login and signup: green morning panel on the left, form on the right. */
export function AuthShell({ children }: { children: ReactNode }) {
  return (
    <div className="min-h-svh lg:grid lg:grid-cols-[5fr_6fr]">
      <aside className="panel-glow relative isolate overflow-hidden bg-forest-900 px-6 pb-14 pt-6 text-white lg:flex lg:min-h-svh lg:flex-col lg:px-14 lg:py-12">
        {/* Small screens: the sun rises from behind the form sheet */}
        <span
          aria-hidden="true"
          className="absolute -bottom-14 -right-10 -z-10 size-40 rounded-full bg-yolk-400 shadow-[0_0_0_20px_rgba(255,201,51,0.12),0_0_0_44px_rgba(255,201,51,0.06)] lg:hidden"
        />

        <Logo tone="dark" />

        <div className="mt-8 max-w-[15rem] sm:max-w-[22rem] lg:mt-12 lg:max-w-md">
          <p className="text-[27px] font-bold leading-[1.06] tracking-[-0.02em] lg:text-[46px] lg:leading-[1.02] lg:tracking-[-0.025em]">
            Milk and bread at your door before breakfast.
          </p>
          <p className="mt-4 hidden max-w-sm text-[17px] leading-relaxed text-white/80 lg:block">
            Order in under a minute, or repeat yesterday’s order in one tap.
          </p>
        </div>

        <div className="mt-auto hidden lg:block">
          <HeroScene className="mx-auto h-[44svh] max-h-[430px] min-h-[230px] w-full max-w-[540px] overflow-visible" />
          <ul className="mt-8 flex flex-wrap justify-center gap-3 text-[15px]">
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

      <main className="relative z-10 -mt-7 rounded-t-[28px] bg-white px-5 pb-12 pt-9 sm:px-10 lg:mt-0 lg:flex lg:items-center lg:justify-center lg:rounded-none lg:px-16 lg:py-14">
        <div className="mx-auto w-full max-w-[420px]">{children}</div>
      </main>
    </div>
  )
}
