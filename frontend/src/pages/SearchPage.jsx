import { useEffect, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { qs, useApi } from '../api.js'
import { useTitle } from '../hooks.js'
import { count, rupees, rupeesShort } from '../format.js'
import ListingCard, { ListingSkeletons } from '../components/ListingCard.jsx'
import Pagination from '../components/Pagination.jsx'
import { ErrorBox } from '../components/Status.jsx'
import { Close, Filter } from '../components/Icons.jsx'

const SORTS = {
  recommended: 'Recommended',
  rent_asc: 'Rent: low to high',
  rent_desc: 'Rent: high to low',
  value: 'Lowest rent per sq.ft',
  size_desc: 'Largest first',
}
const BHKS = ['1', '2', '3', '4', '5+']
const BUDGETS = [5000, 10000, 15000, 20000, 30000, 50000, 100000]
const FILTER_KEYS = ['city', 'area', 'q', 'min_rent', 'max_rent', 'bhk', 'type', 'furnishing', 'has_photo', 'sort']

export default function SearchPage() {
  const [params, setParams] = useSearchParams()
  const [drawer, setDrawer] = useState(false)
  const get = (k) => params.get(k) || ''
  const getList = (k) => (params.get(k) ? params.get(k).split(',') : [])
  const page = Number(params.get('page') || 1)

  const cities = useApi('/cities')
  const meta = useApi('/meta')
  const city = get('city')
  const areaList = useApi(city ? `/cities/${city}/areas?sort=name` : null)

  const query = Object.fromEntries(FILTER_KEYS.map((k) => [k, get(k)]))
  const results = useApi(`/listings${qs({ ...query, page, limit: 24 })}`)

  const cityName = cities.data?.find((c) => c.slug === city)?.name
  const areaName = areaList.data?.find((a) => a.slug === get('area'))?.name
  const heading = areaName ? `Rooms in ${areaName}` : cityName ? `Rooms in ${cityName}` : 'All rooms'
  useTitle(heading)

  useEffect(() => {
    document.body.classList.toggle('no-scroll', drawer)
    const onKey = (e) => e.key === 'Escape' && setDrawer(false)
    window.addEventListener('keydown', onKey)
    return () => {
      document.body.classList.remove('no-scroll')
      window.removeEventListener('keydown', onKey)
    }
  }, [drawer])

  function update(changes) {
    const next = new URLSearchParams(params)
    for (const [k, v] of Object.entries(changes)) {
      if (v === '' || v === null || v === undefined || (Array.isArray(v) && !v.length)) next.delete(k)
      else next.set(k, Array.isArray(v) ? v.join(',') : v)
    }
    if (!('page' in changes)) next.delete('page')
    setParams(next)
  }

  function toggle(key, value) {
    const list = getList(key)
    update({ [key]: list.includes(value) ? list.filter((v) => v !== value) : [...list, value] })
  }

  // Removable chips for every active filter.
  const chips = []
  if (cityName) chips.push({ label: cityName, clear: { city: '', area: '' } })
  if (areaName) chips.push({ label: areaName, clear: { area: '' } })
  if (get('q')) chips.push({ label: `“${get('q')}”`, clear: { q: '' } })
  if (get('min_rent') || get('max_rent')) {
    const lo = get('min_rent') ? rupeesShort(+get('min_rent')) : null
    const hi = get('max_rent') ? rupeesShort(+get('max_rent')) : null
    chips.push({ label: lo && hi ? `${lo} – ${hi}` : lo ? `From ${lo}` : `Up to ${hi}`, clear: { min_rent: '', max_rent: '' } })
  }
  getList('bhk').forEach((b) => chips.push({ label: `${b} BHK`, clear: { bhk: getList('bhk').filter((x) => x !== b) } }))
  getList('type').forEach((t) => chips.push({ label: t, clear: { type: getList('type').filter((x) => x !== t) } }))
  getList('furnishing').forEach((f) =>
    chips.push({ label: f, clear: { furnishing: getList('furnishing').filter((x) => x !== f) } }),
  )
  if (get('has_photo')) chips.push({ label: 'With photos', clear: { has_photo: '' } })

  const total = results.data?.pagination.total

  return (
    <div className="search-layout">
      <div className={`drawer-backdrop ${drawer ? 'open' : ''}`} onClick={() => setDrawer(false)} aria-hidden="true" />
      <aside className={`filters ${drawer ? 'open' : ''}`} aria-label="Filters">
        <div className="filters-head">
          <h2>Filters</h2>
          {chips.length > 0 && (
            <button className="link-btn small" onClick={() => setParams(new URLSearchParams())}>
              Clear all
            </button>
          )}
          <button className="icon-btn drawer-close" onClick={() => setDrawer(false)} aria-label="Close filters">
            <Close />
          </button>
        </div>

        <label className="field">
          <span>City</span>
          <select value={city} onChange={(e) => update({ city: e.target.value, area: '' })}>
            <option value="">All cities</option>
            {cities.data?.map((c) => (
              <option key={c.slug} value={c.slug}>
                {c.name}
              </option>
            ))}
          </select>
        </label>

        {city && (
          <label className="field">
            <span>Area</span>
            <select value={get('area')} onChange={(e) => update({ area: e.target.value })}>
              <option value="">All areas</option>
              {areaList.data?.map((a) => (
                <option key={a.slug} value={a.slug}>
                  {a.name} ({a.listing_count})
                </option>
              ))}
            </select>
          </label>
        )}

        <label className="field">
          <span>Keyword</span>
          <input
            type="search"
            defaultValue={get('q')}
            key={get('q')}
            placeholder="Area or society name"
            onKeyDown={(e) => e.key === 'Enter' && update({ q: e.target.value.trim() })}
            onBlur={(e) => e.target.value.trim() !== get('q') && update({ q: e.target.value.trim() })}
          />
        </label>

        <fieldset className="field">
          <legend>Monthly budget</legend>
          <div className="two-col">
            <select aria-label="Minimum rent" value={get('min_rent')} onChange={(e) => update({ min_rent: e.target.value })}>
              <option value="">No min</option>
              {BUDGETS.map((b) => (
                <option key={b} value={b}>
                  {rupees(b)}
                </option>
              ))}
            </select>
            <select aria-label="Maximum rent" value={get('max_rent')} onChange={(e) => update({ max_rent: e.target.value })}>
              <option value="">No max</option>
              {BUDGETS.map((b) => (
                <option key={b} value={b}>
                  {rupees(b)}
                </option>
              ))}
            </select>
          </div>
        </fieldset>

        <fieldset className="field">
          <legend>BHK</legend>
          <div className="pill-group">
            {BHKS.map((b) => (
              <button
                key={b}
                type="button"
                className={`pill ${getList('bhk').includes(b) ? 'on' : ''}`}
                aria-pressed={getList('bhk').includes(b)}
                onClick={() => toggle('bhk', b)}
              >
                {b}
              </button>
            ))}
          </div>
        </fieldset>

        <fieldset className="field">
          <legend>Property type</legend>
          <div className="check-list">
            {meta.data?.property_types.map((t) => (
              <label key={t} className="check">
                <input type="checkbox" checked={getList('type').includes(t)} onChange={() => toggle('type', t)} /> {t}
              </label>
            ))}
          </div>
        </fieldset>

        <fieldset className="field">
          <legend>Furnishing</legend>
          <div className="check-list">
            {meta.data?.furnishings.map((f) => (
              <label key={f} className="check">
                <input type="checkbox" checked={getList('furnishing').includes(f)} onChange={() => toggle('furnishing', f)} /> {f}
              </label>
            ))}
          </div>
          <p className="muted small">Delhi listings don’t record furnishing, so this filter hides them.</p>
        </fieldset>

        <label className="check toggle-row">
          <input
            type="checkbox"
            checked={get('has_photo') === '1'}
            onChange={(e) => update({ has_photo: e.target.checked ? '1' : '' })}
          />{' '}
          Only listings with photos
        </label>

        <button className="btn btn-primary wide drawer-done" onClick={() => setDrawer(false)}>
          {total !== undefined ? `Show ${count(total, 'listing')}` : 'Done'}
        </button>
      </aside>

      <section>
        <div className="results-head">
          <div>
            <h1 className="h2">{heading}</h1>
            <p className="muted small" aria-live="polite">
              {results.data
                ? `${count(total, 'listing')}${results.data.summary.median_rent ? ` · median ${rupees(results.data.summary.median_rent)}` : ''}`
                : ' '}
              {city && get('area') && (
                <>
                  {' · '}
                  <Link to={`/area/${city}/${get('area')}`}>Area rent guide</Link>
                </>
              )}
            </p>
          </div>
          <div className="results-tools">
            <button className="btn filters-btn" onClick={() => setDrawer(true)}>
              <Filter /> Filters{chips.length ? ` (${chips.length})` : ''}
            </button>
            <label className="sort-label">
              <span className="hide-sm">Sort</span>
              <select value={get('sort') || 'recommended'} onChange={(e) => update({ sort: e.target.value })} aria-label="Sort">
                {Object.entries(SORTS).map(([k, v]) => (
                  <option key={k} value={k}>
                    {v}
                  </option>
                ))}
              </select>
            </label>
          </div>
        </div>

        {chips.length > 0 && (
          <ul className="active-chips" aria-label="Active filters">
            {chips.map((c) => (
              <li key={c.label}>
                <button className="chip chip-remove" onClick={() => update(c.clear)} aria-label={`Remove filter ${c.label}`}>
                  {c.label} <Close width={13} height={13} />
                </button>
              </li>
            ))}
          </ul>
        )}

        {results.loading && <ListingSkeletons n={6} />}
        {results.error && <ErrorBox error={results.error} />}
        {results.data?.results.length === 0 && (
          <div className="empty-state">
            <p>No listings match these filters.</p>
            <button className="btn" onClick={() => setParams(new URLSearchParams(city ? { city } : {}))}>
              Clear filters
            </button>
          </div>
        )}
        <div className="grid grid-cards">
          {results.data?.results.map((l) => (
            <ListingCard key={l.id} listing={l} showCity={!city} />
          ))}
        </div>
        {results.data && (
          <Pagination
            page={page}
            totalPages={results.data.pagination.total_pages}
            onChange={(p) => {
              update({ page: String(p) })
              window.scrollTo(0, 0)
            }}
          />
        )}
      </section>
    </div>
  )
}
