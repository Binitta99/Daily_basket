import type { Dispatch, SetStateAction } from 'react'

/** At or below this many units a product is flagged "Low stock" (and the admin is alerted). Keep equal to the 10 in migration 012. */
export const LOW_STOCK_THRESHOLD = 10

export const MAX_IMAGE_MB = 5

/** Shared look for text inputs and selects in the admin area. */
export const controlClass =
  'h-11 w-full rounded-xl border border-field bg-white px-3.5 text-[15px] text-ink outline-none transition-[border-color,box-shadow] duration-150 placeholder:text-ink-soft/60 hover:border-ink-soft focus:border-leaf-600 focus:ring-4 focus:ring-leaf-600/20 disabled:bg-leaf-50 disabled:text-ink-soft'

export const btnSecondary =
  'inline-flex h-11 items-center justify-center gap-2 rounded-xl border border-line bg-white px-4 text-[15px] font-semibold text-ink shadow-sm transition-colors hover:border-field hover:bg-leaf-50 disabled:cursor-not-allowed disabled:opacity-60'

export const btnPrimary = 'btn-primary !h-11 !w-auto px-5 text-[15px]'

export interface ProductFormState {
  name: string
  category_id: string
  price: string
  unit_value: string
  unit_type: string
}

export type SetProductForm = Dispatch<SetStateAction<ProductFormState>>

/** Keeps digits and one decimal point only (max 3 decimals). */
export function cleanNumber(raw: string, allowDecimal: boolean): string {
  let s = raw.replace(/[^0-9.]/g, '')
  const dot = s.indexOf('.')

  if (dot !== -1) {
    s = s.slice(0, dot + 1) + s.slice(dot + 1).replace(/\./g, '')
  }

  if (!allowDecimal) return s.replace(/\./g, '').slice(0, 6)

  const [whole, frac] = s.split('.')
  return frac === undefined ? whole.slice(0, 6) : `${whole.slice(0, 6)}.${frac.slice(0, 3)}`
}
