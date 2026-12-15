import { Logo } from './Logo'

/** Shown instead of a blank screen when the Supabase keys are missing from .env. */
export function SetupNotice() {
  return (
    <div className="grid min-h-svh place-items-center bg-leaf-50 px-5 py-10">
      <div className="w-full max-w-xl rounded-3xl border border-line bg-white p-7 shadow-[0_24px_60px_-30px_rgba(11,61,36,0.35)] sm:p-10">
        <Logo />
        <h1 className="mt-8 text-[30px] font-bold leading-tight tracking-[-0.02em]">
          Add your Supabase keys
        </h1>
        <p className="mt-3 text-ink-soft">
          DailyBasket can’t reach the database yet. Create a file named <code className="rounded bg-leaf-100 px-1.5 py-0.5 text-[15px] text-ink">.env</code> in
          the project root with these two lines, then restart <code className="rounded bg-leaf-100 px-1.5 py-0.5 text-[15px] text-ink">npm run dev</code>.
        </p>
        <pre className="mt-5 overflow-x-auto rounded-2xl bg-forest-900 p-4 text-[14px] leading-relaxed text-white">
{`VITE_SUPABASE_URL=https://YOUR-PROJECT-REF.supabase.co
VITE_SUPABASE_ANON_KEY=your-anon-or-publishable-key`}
        </pre>
        <p className="mt-5 text-[15px] text-ink-soft">
          Find both in the Supabase dashboard under Project Settings, then API. On Vercel or
          Netlify, add the same two variables in the project settings and redeploy.
        </p>
      </div>
    </div>
  )
}
