import { useEffect, useState, type DragEvent, type FormEvent } from 'react'
import { cn } from '../../lib/cn'
import type { Category, Unit } from '../../types'
import Field from './Field'
import { AlertTriangleIcon, SpinnerIcon, UploadIcon } from './icons'
import {
  MAX_IMAGE_MB,
  btnSecondary,
  cleanNumber,
  controlClass,
  type ProductFormState,
  type SetProductForm
} from './shared'

interface Props {
  form: ProductFormState
  setForm: SetProductForm
  categories: Category[]
  units: Unit[]
  file: File | null
  onFileChange: (file: File | null) => void
  /** Photo already saved for the product being edited. */
  existingImage: string | null
  editing: boolean
  saving: boolean
  error: string
  onError: (message: string) => void
  onSubmit: (e: FormEvent<HTMLFormElement>) => void
  onCancel: () => void
}

// The add / edit product form, shown inside the slide-over panel.
export default function ProductForm({
  form,
  setForm,
  categories,
  units,
  file,
  onFileChange,
  existingImage,
  editing,
  saving,
  error,
  onError,
  onSubmit,
  onCancel
}: Props) {
  const [dragging, setDragging] = useState(false)
  const [loaded, setLoaded] = useState<{ file: File; url: string } | null>(null)

  // Preview of a freshly chosen photo
  useEffect(() => {
    if (!file) return
    let alive = true
    const reader = new FileReader()
    reader.onload = () => {
      if (alive) setLoaded({ file, url: String(reader.result) })
    }
    reader.readAsDataURL(file)
    return () => {
      alive = false
    }
  }, [file])

  const preview = file && loaded?.file === file ? loaded.url : null
  const shownImage = preview ?? (file ? null : existingImage)
  const selectedUnit = units.find(u => u.code === form.unit_type)

  function pick(next: File | null | undefined) {
    if (!next) return
    if (!next.type.startsWith('image/')) {
      onError('Please choose an image file (JPG, PNG or WebP).')
      return
    }
    if (next.size > MAX_IMAGE_MB * 1024 * 1024) {
      onError(`That image is too large. Please keep it under ${MAX_IMAGE_MB} MB.`)
      return
    }
    onError('')
    onFileChange(next)
  }

  function onDrop(e: DragEvent<HTMLLabelElement>) {
    e.preventDefault()
    setDragging(false)
    pick(e.dataTransfer.files?.[0])
  }

  return (
    <form onSubmit={onSubmit} className="flex min-h-0 flex-1 flex-col">
      <div className="flex-1 space-y-5 overflow-y-auto px-5 py-5">
        {error && (
          <div
            role="alert"
            className="flex items-start gap-2.5 rounded-xl border border-tomato-600/30 bg-tomato-600/10 px-3.5 py-3 text-sm font-medium text-tomato-700"
          >
            <AlertTriangleIcon className="mt-0.5 size-4 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        {/* Photo */}
        <div>
          <span className="mb-1.5 flex items-baseline justify-between text-sm font-semibold">
            Product photo
            <span className="text-xs font-medium text-ink-soft">Optional</span>
          </span>

          <label
            onDragOver={e => {
              e.preventDefault()
              setDragging(true)
            }}
            onDragLeave={() => setDragging(false)}
            onDrop={onDrop}
            className={cn(
              'flex cursor-pointer items-center gap-4 rounded-2xl border-2 border-dashed p-4 transition-colors focus-within:border-leaf-600 focus-within:ring-4 focus-within:ring-leaf-600/20',
              dragging
                ? 'border-leaf-600 bg-leaf-100'
                : 'border-field/60 bg-leaf-50 hover:border-leaf-600 hover:bg-leaf-100/60'
            )}
          >
            <input
              type="file"
              accept="image/*"
              aria-label="Product image"
              onChange={e => {
                pick(e.target.files?.[0])
                e.target.value = '' // lets the same file be picked again
              }}
              className="sr-only"
            />

            {shownImage ? (
              <img
                src={shownImage}
                alt="Product preview"
                className="size-20 shrink-0 rounded-xl bg-white object-cover ring-1 ring-line"
              />
            ) : (
              <span className="flex size-20 shrink-0 items-center justify-center rounded-xl bg-white text-leaf-600 ring-1 ring-line">
                <UploadIcon className="size-7" />
              </span>
            )}

            <span className="min-w-0 text-sm">
              <span className="block font-semibold text-ink">
                {shownImage ? 'Replace photo' : 'Click to upload or drag a photo here'}
              </span>
              <span className="mt-0.5 block truncate text-ink-soft">
                {file ? file.name : `JPG, PNG or WebP · up to ${MAX_IMAGE_MB} MB`}
              </span>
            </span>
          </label>

          {file && (
            <button
              type="button"
              onClick={() => onFileChange(null)}
              className="mt-2 text-sm font-semibold text-tomato-700 hover:underline"
            >
              Remove selected photo
            </button>
          )}
        </div>

        <Field label="Product name">
          <input
            required
            autoFocus={!editing}
            placeholder="e.g. Farm fresh eggs"
            value={form.name}
            onChange={e => setForm(f => ({ ...f, name: e.target.value }))}
            className={controlClass}
          />
        </Field>

        <Field label="Category">
          <select
            required
            value={form.category_id}
            onChange={e => setForm(f => ({ ...f, category_id: e.target.value }))}
            className={controlClass}
          >
            <option value="">Choose a category</option>
            {categories.map(c => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>
        </Field>

        <Field label="Price">
          <div className="relative">
            <span
              aria-hidden="true"
              className="pointer-events-none absolute inset-y-0 left-3.5 flex items-center font-semibold text-ink-soft"
            >
              ₹
            </span>
            <input
              required
              type="number"
              min="0"
              step="0.01"
              inputMode="decimal"
              placeholder="0.00"
              value={form.price}
              onChange={e => setForm(f => ({ ...f, price: e.target.value }))}
              className={cn(controlClass, 'pl-8')}
            />
          </div>
        </Field>

        <div className="grid grid-cols-2 gap-3">
          <Field label="Quantity" hint="Pack size, e.g. 500">
            <input
              required
              type="text"
              inputMode={selectedUnit?.allow_decimal === false ? 'numeric' : 'decimal'}
              pattern="[0-9]*\.?[0-9]*"
              autoComplete="off"
              placeholder="500"
              value={form.unit_value}
              onChange={e =>
                setForm(f => ({
                  ...f,
                  unit_value: cleanNumber(e.target.value, selectedUnit?.allow_decimal ?? true)
                }))
              }
              className={controlClass}
            />
          </Field>

          <Field label="Unit" hint="g, ml, pcs…">
            <select
              required
              value={form.unit_type}
              onChange={e => {
                const next = units.find(u => u.code === e.target.value)
                setForm(f => ({
                  ...f,
                  unit_type: e.target.value,
                  unit_value: cleanNumber(f.unit_value, next?.allow_decimal ?? true)
                }))
              }}
              className={controlClass}
            >
              <option value="">Select</option>
              {units.map(u => (
                <option key={u.code} value={u.code}>
                  {u.label}
                </option>
              ))}
            </select>
          </Field>
        </div>

        {!editing && (
          <p className="rounded-xl bg-leaf-50 px-3.5 py-3 text-sm text-ink-soft">
            New products start with 0 stock. Use <strong className="text-ink">Update stock</strong> after
            saving to add inventory.
          </p>
        )}
      </div>

      <footer className="grid grid-cols-2 gap-3 border-t border-line bg-white px-5 py-4">
        <button type="button" onClick={onCancel} disabled={saving} className={btnSecondary}>
          Cancel
        </button>
        <button type="submit" disabled={saving} className="btn-primary !h-11 text-[15px]">
          {saving && <SpinnerIcon className="size-4" />}
          {saving ? 'Saving…' : editing ? 'Save changes' : 'Add product'}
        </button>
      </footer>
    </form>
  )
}
