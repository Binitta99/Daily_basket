import { useEffect, useState } from 'react'
import { supabase } from './supabase'
import { db } from './db'
import type { Category, Product } from '../types'

// Loads categories and products for the shop pages.
// Products are saved in the browser (Dexie) so they still show offline.
export function useCatalog() {
  const [categories, setCategories] = useState<Category[]>([])
  const [products, setProducts] = useState<Product[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    async function load() {
      // 1. Show the saved copy first (works offline)
      const saved = await db.products.toArray()
      if (saved.length > 0) setProducts(saved)

      // 2. Then try the network and refresh the saved copy
      try {
        const [cats, prods] = await Promise.all([
          supabase.from('categories').select('*').order('sort_order'),
          supabase.from('products').select('*').eq('is_active', true),
        ])
        if (cats.error) throw cats.error
        if (prods.error) throw prods.error

        setCategories(cats.data as Category[])
        setProducts(prods.data as Product[])
        await db.products.clear()
        await db.products.bulkPut(prods.data as Product[])
      } catch (e) {
        // Offline: keep the saved products, only report an error if there are none
        if (saved.length === 0) {
          setError(e instanceof Error ? e.message : 'Could not load products')
        }
      }
      setLoading(false)
    }
    load()
  }, [])

  return { categories, products, loading, error }
}