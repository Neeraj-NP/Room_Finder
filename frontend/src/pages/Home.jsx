import { useState } from 'react'
import { Link } from 'react-router-dom'
import { qs, useApi } from '../api.js'
import { useRecentAreas, useTitle } from '../hooks.js'
import { rupees, rupeesShort } from '../format.js'
import SearchBox from '../components/SearchBox.jsx'
import { ErrorBox } from '../components/Status.jsx'
import { Arrow, MapIcon, Spark } from '../components/Icons.jsx'

const BUDGETS = [
  { label: 'Under ₹10k', max: 10000 },
  { label: '₹10k – ₹20k', min: 10000, max: 20000 },
  { label: '₹20k – ₹35k', min: 20000, max: 35000 },
  { label: '₹35k – ₹60k', min: 35000, max: 60000 },
  { label: 'Above ₹60k', min: 60000 },
]

const CITY_ART = {
  delhi: ['#1b64be', '#0f4a96'],
  noida: ['#2370cd', '#17407f'],
  lucknow: ['#257de0', '#1757ac'],
}

export default function Home() {
  useTitle(null)
  const cities = useApi('/cities')
  const meta = useApi('/meta')
  const recent = useRecentAreas()
  const [tab, setTab] = useState(null)
  const activeCity = tab || cities.data?.[0]?.slug
  const cityInfo = useApi(activeCity ? `/cities/${activeCity}` : null)

  const t = meta.data?.totals

  return (
    <>
      <section className="hero">
        <div className="hero-inner">
          <p className="eyebrow">Lucknow · Noida · Delhi</p>
          <h1>
            Find a room.
            <br />
            <span className="hero-accent">Know what it should cost.</span>
          </h1>
          <p className="lead">
            Real asking rents for every area, so you can tell a fair deal from an overpriced one before you visit.
          </p>
          <SearchBox autoFocus />
          <div className="hero-try">
            <span className="muted small">Popular:</span>
            {[
              ['lucknow', 'gomti-nagar', 'Gomti Nagar'],
              ['noida', 'sector-137', 'Sector 137'],
              ['delhi', 'lajpat-nagar', 'Lajpat Nagar'],
              ['delhi', 'saket', 'Saket'],
            ].map(([c, a, n]) => (
              <Link key={a} to={`/area/${c}/${a}`} className="chip chip-link">
                {n}
              </Link>
            ))}
          </div>
        </div>
        <dl className="hero-stats">
          <div>
            <dt>Listings</dt>
            <dd>{t ? t.listings.toLocaleString('en-IN') : '—'}</dd>
          </div>
          <div>
            <dt>Areas</dt>
            <dd>{t ? t.areas.toLocaleString('en-IN') : '—'}</dd>
          </div>
          <div>
            <dt>Cities</dt>
            <dd>{t ? t.cities : '—'}</dd>
          </div>
        </dl>
      </section>

      {recent.length > 0 && (
        <section className="section">
          <h2>Pick up where you left off</h2>
          <div className="recent-row">
            {recent.map((a) => (
              <Link key={`${a.city_slug}/${a.slug}`} to={`/area/${a.city_slug}/${a.slug}`} className="recent-card">
                <strong>{a.name}</strong>
                <span className="muted small">
                  {a.city} · median {rupees(a.median_rent)}
                </span>
              </Link>
            ))}
          </div>
        </section>
      )}

      <section className="section">
        <h2>Explore a city</h2>
        {cities.error && <ErrorBox error={cities.error} />}
        <div className="grid grid-3">
          {(cities.data || [null, null, null]).map((c, i) =>
            c ? (
              <Link
                key={c.slug}
                to={`/city/${c.slug}`}
                className="city-card"
                style={{ '--c1': CITY_ART[c.slug]?.[0] || '#2370cd', '--c2': CITY_ART[c.slug]?.[1] || '#0f4a96' }}
              >
                <div className="city-card-top">
                  <h3>{c.name}</h3>
                  {c.state && c.state !== c.name && <span>{c.state}</span>}
                </div>
                <div className="city-card-price">
                  <span>Median rent</span>
                  <strong>{rupees(c.median_rent)}</strong>
                </div>
                <div className="city-card-foot">
                  <span>
                    {c.listing_count.toLocaleString('en-IN')} listings · {c.area_count} areas
                  </span>
                  <Arrow />
                </div>
              </Link>
            ) : (
              <div key={i} className="city-card skeleton" />
            ),
          )}
        </div>
      </section>

      <section className="section">
        <div className="section-head">
          <h2>Popular areas</h2>
          <div className="tabs" role="tablist" aria-label="City">
            {cities.data?.map((c) => (
              <button
                key={c.slug}
                role="tab"
                aria-selected={c.slug === activeCity}
                className={`tab ${c.slug === activeCity ? 'on' : ''}`}
                onClick={() => setTab(c.slug)}
              >
                {c.name}
              </button>
            ))}
          </div>
        </div>
        <div className="area-grid">
          {(cityInfo.data?.top_areas || Array(8).fill(null)).slice(0, 8).map((a, i) =>
            a ? (
              <Link key={a.slug} to={`/area/${activeCity}/${a.slug}`} className="area-tile">
                <span className="area-tile-name">{a.name}</span>
                <span className="area-tile-rent">{rupeesShort(a.median_rent)}</span>
                <span className="muted small">{a.listing_count} listings</span>
              </Link>
            ) : (
              <div key={i} className="area-tile skeleton" />
            ),
          )}
        </div>
        {activeCity && (
          <Link to={`/city/${activeCity}`} className="more-link">
            All areas in {cities.data?.find((c) => c.slug === activeCity)?.name} <Arrow width={16} height={16} />
          </Link>
        )}
      </section>

      <section className="section">
        <h2>Browse by budget</h2>
        <div className="budget-row">
          {BUDGETS.map((b) => (
            <Link
              key={b.label}
              className="budget-pill"
              to={`/search${qs({ city: activeCity, min_rent: b.min, max_rent: b.max, sort: 'rent_asc' })}`}
            >
              {b.label}
            </Link>
          ))}
        </div>
        <p className="muted small">In {cities.data?.find((c) => c.slug === activeCity)?.name || 'the selected city'}, per month.</p>
      </section>

      <section className="section grid grid-2">
        <Link to="/estimate" className="feature">
          <span className="feature-icon">
            <Spark />
          </span>
          <div>
            <h3>Is the rent fair?</h3>
            <p className="muted">
              Enter an area, size and BHK to get an estimated rent range
              {meta.data?.model ? `, typically within ${Math.round(meta.data.model.typical_error_pct)}% of real asking rents` : ''}.
            </p>
          </div>
          <Arrow className="feature-arrow" />
        </Link>
        <Link to="/map" className="feature">
          <span className="feature-icon">
            <MapIcon />
          </span>
          <div>
            <h3>Rent map</h3>
            <p className="muted">See every area on a map, coloured by its median rent.</p>
          </div>
          <Arrow className="feature-arrow" />
        </Link>
      </section>
    </>
  )
}
