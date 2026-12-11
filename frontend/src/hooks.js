import { useCallback, useEffect, useSyncExternalStore } from 'react'

/* ---------- tiny localStorage store shared across components and tabs ---------- */

function createStore(key, fallback) {
  const listeners = new Set()
  let cache = null
  const read = () => {
    if (cache === null) {
      try {
        cache = JSON.parse(localStorage.getItem(key)) ?? fallback
      } catch {
        cache = fallback
      }
    }
    return cache
  }
  const write = (value) => {
    cache = value
    try {
      localStorage.setItem(key, JSON.stringify(value))
    } catch {
      /* storage full or blocked: keep in memory */
    }
    listeners.forEach((l) => l())
  }
  window.addEventListener('storage', (e) => {
    if (e.key === key) {
      cache = null
      listeners.forEach((l) => l())
    }
  })
  const subscribe = (l) => {
    listeners.add(l)
    return () => listeners.delete(l)
  }
  return { read, write, subscribe }
}

/* ---------- saved listings ---------- */

const savedStore = createStore('rf-saved', [])

export function useSaved() {
  const saved = useSyncExternalStore(savedStore.subscribe, savedStore.read)
  const toggle = useCallback((id) => {
    const cur = savedStore.read()
    savedStore.write(cur.includes(id) ? cur.filter((x) => x !== id) : [id, ...cur].slice(0, 100))
  }, [])
  const clear = useCallback(() => savedStore.write([]), [])
  return { saved, isSaved: (id) => saved.includes(id), toggle, clear }
}

/* ---------- recently viewed areas ---------- */

const recentStore = createStore('rf-recent-areas', [])

export function useRecentAreas() {
  return useSyncExternalStore(recentStore.subscribe, recentStore.read)
}

export function rememberArea(area) {
  const entry = { city_slug: area.city_slug, slug: area.slug, name: area.name, city: area.city, median_rent: area.median_rent }
  const rest = recentStore.read().filter((a) => !(a.city_slug === entry.city_slug && a.slug === entry.slug))
  recentStore.write([entry, ...rest].slice(0, 6))
}

/* ---------- theme ---------- */

const themeStore = createStore('rf-theme', null)

export function useTheme() {
  const stored = useSyncExternalStore(themeStore.subscribe, themeStore.read)
  const theme = stored || document.documentElement.dataset.theme || 'light'
  useEffect(() => {
    document.documentElement.dataset.theme = theme
  }, [theme])
  const toggle = () => themeStore.write(theme === 'dark' ? 'light' : 'dark')
  return { theme, toggle }
}

/* ---------- page title ---------- */

export function useTitle(title) {
  useEffect(() => {
    document.title = title ? `${title} · Room Finder` : 'Room Finder: rents and rooms by area'
  }, [title])
}
