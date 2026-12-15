import type { CSSProperties } from 'react'

const INK = '#0b3d24'
const STROKE = { stroke: INK, strokeWidth: 4, strokeLinejoin: 'round' as const }

/**
 * The sun rises behind a basket, then milk, greens, eggs, bread and a tomato drop in.
 * Timing lives in index.css (.sun-rise, .drop) and is switched off for reduced motion.
 */
export function HeroScene({ className }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 440 350"
      className={className}
      role="img"
      aria-label="A basket filling with milk, bread, eggs, greens and a tomato as the sun rises behind it"
    >
      <defs>
        <clipPath id="horizon">
          <rect x="-300" y="-300" width="1040" height="630" />
        </clipPath>
        <pattern id="weave" width="26" height="26" patternUnits="userSpaceOnUse">
          <path d="M0 13h26M13 0v13M0 26V13" stroke="#a96a2a" strokeWidth="3" fill="none" opacity=".55" />
        </pattern>
      </defs>

      {/* Sun */}
      <g clipPath="url(#horizon)">
        <g className="sun-rise">
          <circle cx="220" cy="138" r="170" fill="#ffc933" opacity=".07" />
          <circle cx="220" cy="138" r="138" fill="#ffc933" opacity=".13" />
          <circle cx="220" cy="138" r="106" fill="#ffc933" />
        </g>
      </g>

      {/* Basket handle sits behind the groceries */}
      <path d="M126 212 C 126 92, 314 92, 314 212" fill="none" stroke={INK} strokeWidth="17" strokeLinecap="round" />
      <path d="M126 212 C 126 92, 314 92, 314 212" fill="none" stroke="#d9a05b" strokeWidth="9" strokeLinecap="round" />

      {/* Milk */}
      <g className="drop" style={{ '--delay': '1.05s', '--rot': '-9deg' } as CSSProperties}>
        <path
          d="M128 110 h24 v20 c0 8 16 12 16 28 v100 h-56 v-100 c0-16 16-20 16-28 z"
          fill="#f4fbff"
          {...STROKE}
        />
        <rect x="124" y="104" width="32" height="12" rx="4" fill="#15803d" {...STROKE} />
        <rect x="112" y="168" width="56" height="34" fill="#7cc0ee" stroke={INK} strokeWidth="4" />
        <path d="M140 174 c5 7 8 11 8 15 a8 8 0 0 1 -16 0 c0-4 3-8 8-15z" fill="#fff" />
      </g>

      {/* Greens */}
      <g className="drop" style={{ '--delay': '1.25s', '--rot': '8deg' } as CSSProperties}>
        <g transform="translate(196 214)">
          <path d="M0 0 C-26-26-24-72 0-100 C24-72 26-26 0 0Z" fill="#3fae5e" transform="rotate(-24)" {...STROKE} />
          <path d="M0 0 C-26-26-24-72 0-100 C24-72 26-26 0 0Z" fill="#6fd186" transform="rotate(14)" {...STROKE} />
          <path d="M0 0 C-22-24-20-64 0-88 C20-64 22-24 0 0Z" fill="#2c9a4d" transform="rotate(-4)" {...STROKE} />
          <path d="M0 -6 V-70" stroke={INK} strokeWidth="3" strokeLinecap="round" transform="rotate(-4)" />
        </g>
      </g>

      {/* Bread */}
      <g className="drop" style={{ '--delay': '1.45s', '--rot': '10deg' } as CSSProperties}>
        <g transform="rotate(-5 282 210)">
          <path
            d="M240 226 V176 C240 146 258 128 282 128 C306 128 324 146 324 176 V226 Z"
            fill="#eaa94f"
            {...STROKE}
          />
          <path
            d="M262 156 l10 16 M280 150 l10 16 M298 156 l10 16"
            stroke="#a8601f"
            strokeWidth="5"
            strokeLinecap="round"
            fill="none"
          />
        </g>
      </g>

      {/* Eggs */}
      <g className="drop" style={{ '--delay': '1.7s', '--rot': '-14deg' } as CSSProperties}>
        <g transform="translate(196 188) rotate(-12)">
          <path d="M0-24 C16-24 24-2 24 12 C24 26 13 33 0 33 C-13 33-24 26-24 12 C-24-2-16-24 0-24Z" fill="#fff4da" {...STROKE} />
          <path d="M-12 6 c0-8 4-15 9-18" stroke="#fff" strokeWidth="4" strokeLinecap="round" fill="none" />
        </g>
      </g>
      <g className="drop" style={{ '--delay': '1.85s', '--rot': '12deg' } as CSSProperties}>
        <g transform="translate(232 196) rotate(9)">
          <path d="M0-24 C16-24 24-2 24 12 C24 26 13 33 0 33 C-13 33-24 26-24 12 C-24-2-16-24 0-24Z" fill="#ffe9bd" {...STROKE} />
          <path d="M-12 6 c0-8 4-15 9-18" stroke="#fff" strokeWidth="4" strokeLinecap="round" fill="none" />
        </g>
      </g>

      {/* Tomato */}
      <g className="drop" style={{ '--delay': '2.05s', '--rot': '-16deg' } as CSSProperties}>
        <circle cx="332" cy="196" r="24" fill="#e4572e" {...STROKE} />
        <path d="M332 174 l-10 -4 l7 -2 l-4 -7 l9 3 l2 -7 l3 7 l9 -3 l-4 7 l7 2 l-10 4 z" fill="#3fae5e" {...STROKE} strokeWidth={3} />
        <path d="M319 190 c2-5 5-8 9-9" stroke="#fff" strokeWidth="4" strokeLinecap="round" fill="none" opacity=".55" />
      </g>

      {/* Basket front */}
      <path
        d="M104 214 H336 L308 318 C306 326 300 330 292 330 H148 C140 330 134 326 132 318 Z"
        fill="#d9a05b"
        {...STROKE}
      />
      <path
        d="M104 214 H336 L308 318 C306 326 300 330 292 330 H148 C140 330 134 326 132 318 Z"
        fill="url(#weave)"
      />
      <rect x="92" y="200" width="256" height="28" rx="14" fill="#efbd7a" {...STROKE} />
      <ellipse cx="220" cy="342" rx="118" ry="6" fill="#000" opacity=".22" />
    </svg>
  )
}
