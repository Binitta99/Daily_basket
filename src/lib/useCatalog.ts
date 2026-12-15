import { useEffect, useState } from 'react'
import type { Category, Product } from '../types'
import { supabase } from './supabase'

/** Loads categories and active products once per page. */
export function useCatalog() {
  const [categories, setCategories] = useState<Category[]>([])
  const [products, setProducts] = useState<Product[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    async function load() {
      const [c, p] = await Promise.all([
        supabase.from('categories').select('*').order('sort_order'),
        supabase.from('products').select('*').eq('is_active', true).order('name'),
      ])
      if (c.error || p.error) setError('Could not load products. Check your connection.')
      setCategories((c.data ?? []) as Category[])
      setProducts((p.data ?? []) as Product[])
      setLoading(false)
    }
    void load()
  }, [])

  return { categories, products, loading, error }
}
