const inr = new Intl.NumberFormat('en-IN')

/** ₹22,000 — full Indian grouping. */
export function rupees(n) {
  if (n === null || n === undefined) return '—'
  return `₹${inr.format(Math.round(n))}`
}

/** ₹22k, ₹1.2L — for tight spaces like axes and map labels. */
export function rupeesShort(n) {
  if (n === null || n === undefined) return '—'
  if (n >= 100000) return `₹${trim(n / 100000)}L`
  if (n >= 1000) return `₹${trim(n / 1000)}k`
  return `₹${Math.round(n)}`
}

function trim(x) {
  return x >= 10 ? Math.round(x).toString() : x.toFixed(1).replace(/\.0$/, '')
}

export function count(n, word, plural = `${word}s`) {
  return `${inr.format(n)} ${n === 1 ? word : plural}`
}

export function sqft(n) {
  return n ? `${inr.format(n)} sq.ft` : '—'
}

export function pct(n) {
  if (n === null || n === undefined) return ''
  const sign = n > 0 ? '+' : ''
  return `${sign}${Math.round(n)}%`
}

export function bhkLabel(bucket) {
  return bucket === '5+' ? '5+ BHK' : `${bucket} BHK`
}

/** Compact band label for chart axes: ₹5–10k, ₹50k–1L, ₹1L+. */
export function rupeeBand(from, to) {
  const unit = (n) => (n >= 100000 ? ['L', n / 100000] : n >= 1000 ? ['k', n / 1000] : ['', n])
  if (to === null || to === undefined) return `${rupeesShort(from)}+`
  if (from === 0) return `<${rupeesShort(to)}`
  const [u1, a] = unit(from)
  const [u2, b] = unit(to)
  return u1 === u2 ? `₹${trim(a)}–${trim(b)}${u2}` : `₹${trim(a)}${u1}–${trim(b)}${u2}`
}

/** % difference from the area median; only meaningful with enough listings in the area. */
export function vsArea(l) {
  if (!l.area_median_rent || (l.area_listing_count ?? 0) < 5) return null
  return Math.round((l.rent / l.area_median_rent - 1) * 100)
}
