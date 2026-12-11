import { useEffect, useState } from 'react'

export class ApiError extends Error {
  constructor(message, status) {
    super(message)
    this.status = status
  }
}

export async function api(path, { method = 'GET', body, signal } = {}) {
  const res = await fetch(`/api${path}`, {
    method,
    signal,
    headers: body ? { 'Content-Type': 'application/json' } : undefined,
    body: body ? JSON.stringify(body) : undefined,
  })
  let data = null
  try {
    data = await res.json()
  } catch {
    /* non-JSON error page */
  }
  if (!res.ok) {
    throw new ApiError(data?.error || `Request failed (${res.status})`, res.status)
  }
  return data
}

/** GET `path` whenever it changes. Pass null to skip. Returns {data, error, loading}. */
export function useApi(path) {
  const [state, setState] = useState({ data: null, error: null, loading: Boolean(path), path })

  if (state.path !== path) {
    // Reset synchronously when the path changes so stale data never shows.
    setState({ data: null, error: null, loading: Boolean(path), path })
  }

  useEffect(() => {
    if (!path) return
    const ctrl = new AbortController()
    api(path, { signal: ctrl.signal })
      .then((data) => setState({ data, error: null, loading: false, path }))
      .catch((error) => {
        if (error.name !== 'AbortError') setState({ data: null, error, loading: false, path })
      })
    return () => ctrl.abort()
  }, [path])

  return state
}

export function qs(params) {
  const s = new URLSearchParams()
  for (const [k, v] of Object.entries(params)) {
    if (v === undefined || v === null || v === '' || (Array.isArray(v) && v.length === 0)) continue
    s.set(k, Array.isArray(v) ? v.join(',') : v)
  }
  const str = s.toString()
  return str ? `?${str}` : ''
}
