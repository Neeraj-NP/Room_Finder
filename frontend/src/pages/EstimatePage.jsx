import { useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { api, useApi } from '../api.js'
import { useTitle } from '../hooks.js'
import { bhkLabel, count, rupees } from '../format.js'
import { ErrorBox } from '../components/Status.jsx'

const TYPES = ['Apartment', 'Independent Floor', 'Independent House', 'Villa', 'Studio']

export default function EstimatePage() {
  useTitle('Rent estimate')
  const [params] = useSearchParams()
  const [form, setForm] = useState({
    city: params.get('city') || 'lucknow',
    area: params.get('area') || '',
    bhk: params.get('bhk') || '2',
    size_sqft: params.get('size') || '',
    property_type: TYPES.includes(params.get('type')) ? params.get('type') : 'Apartment',
    furnishing: params.get('furnishing') || '',
  })
  const [result, setResult] = useState(null)
  const [error, setError] = useState(null)
  const [busy, setBusy] = useState(false)

  const cities = useApi('/cities')
  const areas = useApi(`/cities/${form.city}/areas?sort=name`)

  const set = (k) => (e) => {
    setForm((f) => ({ ...f, [k]: e.target.value, ...(k === 'city' ? { area: '' } : {}) }))
    setResult(null)
  }

  async function submit(e) {
    e.preventDefault()
    setBusy(true)
    setError(null)
    try {
      setResult(await api('/predict', { method: 'POST', body: { ...form, bhk: Number(form.bhk) } }))
    } catch (err) {
      setError(err)
      setResult(null)
    } finally {
      setBusy(false)
    }
  }

  const areaName = areas.data?.find((a) => a.slug === form.area)?.name

  return (
    <>
      <h1>Rent estimate</h1>
      <p className="lead">
        Tell us about the place and we’ll estimate a fair monthly rent from{' '}
        {cities.data ? cities.data.reduce((s, c) => s + c.listing_count, 0).toLocaleString('en-IN') : 'thousands of'} real
        listings.
      </p>

      <div className="grid grid-2 estimate-layout">
        <form className="card" onSubmit={submit}>
          <div className="card-body form-grid">
            <label className="field">
              <span>City</span>
              <select value={form.city} onChange={set('city')} required>
                {cities.data?.map((c) => (
                  <option key={c.slug} value={c.slug}>
                    {c.name}
                  </option>
                ))}
              </select>
            </label>
            <label className="field">
              <span>Area</span>
              <select value={form.area} onChange={set('area')}>
                <option value="">Not sure / other area</option>
                {areas.data?.map((a) => (
                  <option key={a.slug} value={a.slug}>
                    {a.name}
                  </option>
                ))}
              </select>
            </label>
            <label className="field">
              <span>BHK</span>
              <select value={form.bhk} onChange={set('bhk')}>
                {[1, 2, 3, 4, 5, 6].map((n) => (
                  <option key={n} value={n}>
                    {n} BHK
                  </option>
                ))}
              </select>
            </label>
            <label className="field">
              <span>Size (sq.ft, optional)</span>
              <input type="number" min="100" max="20000" step="10" value={form.size_sqft} onChange={set('size_sqft')} placeholder="e.g. 1000" />
            </label>
            <label className="field">
              <span>Property type</span>
              <select value={form.property_type} onChange={set('property_type')}>
                {TYPES.map((t) => (
                  <option key={t}>{t}</option>
                ))}
              </select>
            </label>
            <label className="field">
              <span>Furnishing</span>
              <select value={form.furnishing} onChange={set('furnishing')}>
                <option value="">Don’t know</option>
                <option>Furnished</option>
                <option>Semi-Furnished</option>
                <option>Unfurnished</option>
              </select>
            </label>
            <button className="btn btn-primary wide" disabled={busy}>
              {busy ? 'Estimating…' : 'Estimate rent'}
            </button>
          </div>
        </form>

        <div>
          {error && <ErrorBox error={error} />}
          {result ? (
            <div className="card result-card" aria-live="polite">
              <div className="card-body">
                <div className="muted small">Estimated monthly rent</div>
                <div className="big-price">{rupees(result.estimate)}</div>
                <p>
                  Likely range <strong>{rupees(result.low)} – {rupees(result.high)}</strong>
                </p>
                <RangeBar low={result.low} high={result.high} estimate={result.estimate} comparable={result.comparable} />
                {result.comparable && (
                  <p className="small">
                    {result.comparable.listings > 0 ? (
                      <>
                        {count(result.comparable.listings, `${bhkLabel(result.comparable.bhk)} listing`)} in {result.comparable.area}{' '}
                        have a median rent of <strong>{rupees(result.comparable.median_rent)}</strong>.{' '}
                        <Link to={`/search?city=${form.city}&area=${form.area}&bhk=${result.comparable.bhk}`}>See them →</Link>
                      </>
                    ) : (
                      <>No {bhkLabel(result.comparable.bhk)} listings in {result.comparable.area} to compare with, so treat this as a rough guide.</>
                    )}
                  </p>
                )}
                {!form.area && <p className="small muted">No area picked, so this uses the city-wide price level. Pick an area for a sharper estimate.</p>}
                <p className="muted small">
                  How sure: on listings it hadn’t seen, the model was off by {result.model.typical_error_pct}% on average, and 8 in 10
                  real rents fell inside the range shown. Asking rents only; the final rent may differ.
                </p>
              </div>
            </div>
          ) : (
            !error && (
              <div className="card muted-card">
                <div className="card-body">
                  <p className="muted">
                    Your estimate will appear here{areaName ? ` for ${areaName}` : ''}.
                  </p>
                </div>
              </div>
            )
          )}
        </div>
      </div>
    </>
  )
}

/** One horizontal scale: the estimate's range as a band, the estimate as a tick, the area median as a marker. */
function RangeBar({ low, high, estimate, comparable }) {
  const median = comparable?.median_rent
  const lo = Math.min(low, median ?? low) * 0.85
  const hi = Math.max(high, median ?? high) * 1.1
  const x = (v) => `${((v - lo) / (hi - lo)) * 100}%`
  return (
    <div className="rangebar" aria-hidden="true">
      <div className="rangebar-track" />
      <div className="rangebar-band" style={{ left: x(low), width: `calc(${x(high)} - ${x(low)})` }} />
      <div className="rangebar-tick" style={{ left: x(estimate) }} title={`Estimate ${rupees(estimate)}`} />
      {median && (
        <div className="rangebar-median" style={{ left: x(median) }}>
          <span>area median</span>
        </div>
      )}
    </div>
  )
}
