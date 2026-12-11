import { useEffect } from 'react'
import { Link, useParams } from 'react-router-dom'
import { rememberArea, useTitle } from '../hooks.js'
import { qs, useApi } from '../api.js'
import { bhkLabel, count, pct, rupeeBand, rupees, rupeesShort } from '../format.js'
import AreaMap from '../components/AreaMap.jsx'
import ColumnChart from '../components/ColumnChart.jsx'
import ListingCard, { ListingSkeletons } from '../components/ListingCard.jsx'
import Stat from '../components/Stat.jsx'
import { ErrorBox, Loading } from '../components/Status.jsx'

export default function AreaPage() {
  const { city, area } = useParams()
  const info = useApi(`/areas/${city}/${area}`)
  const listings = useApi(`/listings${qs({ city, area, limit: 6 })}`)
  const a0 = info.data
  useTitle(a0 ? `Rent in ${a0.name}, ${a0.city.name}` : 'Area')
  useEffect(() => {
    if (a0) rememberArea({ ...a0, city_slug: city, city: a0.city.name })
  }, [a0, city])

  if (info.loading) return <Loading />
  if (info.error) return <ErrorBox error={info.error} />
  const a = info.data
  const thin = a.listing_count < 5

  const histogram = a.rent_histogram
    .filter((h, i, arr) => h.count > 0 || (i > firstNonZero(arr) && i < lastNonZero(arr)))
    .map((h) => ({
      label: rupeeBand(h.from, h.to),
      value: h.count,
      tooltip: count(h.count, 'listing'),
    }))

  const mapAreas = [a, ...a.nearby].map((x) => ({ ...x, city_slug: city }))

  return (
    <>
      <nav className="breadcrumbs">
        <Link to="/">Home</Link> / <Link to={`/city/${city}`}>{a.city.name}</Link> / {a.name}
      </nav>
      <h1>
        Rent in {a.name}, {a.city.name}
      </h1>
      <div className="quick-links">
        <span className="muted small">Browse:</span>
        {a.by_layout.map((b) => (
          <Link key={b.bhk} className="chip chip-link" to={`/search${qs({ city, area, bhk: b.bhk })}`}>
            {bhkLabel(b.bhk)} <span className="muted">({b.count})</span>
          </Link>
        ))}
      </div>
      {thin && (
        <p className="notice">
          Only {count(a.listing_count, 'listing')} here, so these figures are a rough guide, not a reliable average.
        </p>
      )}

      <div className="stat-row">
        <Stat
          label="Median rent"
          value={rupees(a.median_rent)}
          note={a.vs_city_pct !== undefined ? `${pct(a.vs_city_pct)} vs ${a.city.name} median` : null}
        />
        <Stat label="Rent range" value={`${rupeesShort(a.min_rent)} – ${rupeesShort(a.max_rent)}`} note="lowest to highest listing" />
        <Stat label="Median rent per sq.ft" value={a.median_rent_per_sqft ? `₹${a.median_rent_per_sqft}` : '—'} />
        <Stat label="Listings" value={a.listing_count.toLocaleString('en-IN')} note={a.median_size ? `median size ${a.median_size} sq.ft` : null} />
      </div>

      <div className="grid grid-2">
        <div className="card">
          <div className="card-body">
            <ColumnChart
              title={`Median rent by BHK in ${a.name}`}
              valueLabel="Median rent"
              formatValue={rupeesShort}
              rows={a.by_layout.filter((b) => b.count >= 3).map((b) => ({
                label: bhkLabel(b.bhk),
                value: b.median_rent,
                tooltip: `${rupees(b.median_rent)} median · ${count(b.count, 'listing')}`,
              }))}
            />
            {a.by_layout.some((b) => b.count < 3) && (
              <p className="muted small chart-note">
                Not shown (fewer than 3 listings):{' '}
                {a.by_layout.filter((b) => b.count < 3).map((b) => `${bhkLabel(b.bhk)} (${count(b.count, 'listing')})`).join(', ')}.
              </p>
            )}
          </div>
        </div>
        <div className="card">
          <div className="card-body">
            <ColumnChart
              title={`Number of listings by monthly rent in ${a.name}`}
              valueLabel="Listings"
              formatValue={(v) => v.toLocaleString('en-IN')}
              rows={histogram}
            />
          </div>
        </div>
      </div>

      <div className="grid grid-3">
        <Breakdown title="By property type" rows={a.by_type} labelKey="type" />
        <Breakdown title="By furnishing" rows={a.by_furnishing} labelKey="furnishing" empty="Not recorded for this area." />
        <div className="card">
          <div className="card-body">
            <h3>What listings mention</h3>
            {a.amenities.length ? (
              <ul className="tag-list">
                {a.amenities.map((m) => (
                  <li key={m.name} className="chip">
                    {m.name} <span className="muted">({m.count})</span>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="muted small">No amenity details for this area.</p>
            )}
          </div>
        </div>
      </div>

      <div className="section-head">
        <h2>Listings in {a.name}</h2>
        <Link to={`/search${qs({ city, area })}`} className="btn">
          See all {a.listing_count} →
        </Link>
      </div>
      {listings.loading && <ListingSkeletons n={3} />}
      <div className="grid grid-cards">
        {listings.data?.results.map((l) => (
          <ListingCard key={l.id} listing={l} />
        ))}
      </div>

      <div className="cta card">
        <div className="card-body">
          <strong>Found a place in {a.name}?</strong> Check whether its rent is fair.{' '}
          <Link to={`/estimate${qs({ city, area })}`}>Estimate rent →</Link>
        </div>
      </div>

      {a.lat !== null ? (
        <>
          <h2>{a.name} and nearby areas</h2>
          <AreaMap areas={mapAreas} highlight={a.slug} height={360} />
          <AreaList title="Nearest areas" areas={a.nearby} city={city} showDistance />
        </>
      ) : null}
      <AreaList title={`Areas in ${a.city.name} with similar rents`} areas={a.similar_price} city={city} />
    </>
  )
}

function firstNonZero(arr) {
  return arr.findIndex((h) => h.count > 0)
}
function lastNonZero(arr) {
  return arr.length - 1 - [...arr].reverse().findIndex((h) => h.count > 0)
}

function Breakdown({ title, rows, labelKey, empty = 'No data.' }) {
  return (
    <div className="card">
      <div className="card-body">
        <h3>{title}</h3>
        {rows.length ? (
          <table className="data-table compact">
            <thead>
              <tr>
                <th scope="col">{labelKey === 'type' ? 'Type' : 'Furnishing'}</th>
                <th scope="col" className="num">Listings</th>
                <th scope="col" className="num">Median</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r[labelKey]}>
                  <td>{r[labelKey]}</td>
                  <td className="num">{r.count}</td>
                  <td className="num">{rupees(r.median_rent)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        ) : (
          <p className="muted small">{empty}</p>
        )}
      </div>
    </div>
  )
}

function AreaList({ title, areas, city, showDistance }) {
  if (!areas?.length) return null
  return (
    <>
      <h3>{title}</h3>
      <ul className="area-links">
        {areas.map((o) => (
          <li key={o.slug}>
            <Link to={`/area/${city}/${o.slug}`}>{o.name}</Link>
            <span className="muted small">
              {' '}
              {rupees(o.median_rent)} median · {count(o.listing_count, 'listing')}
              {showDistance ? ` · ${o.distance_km} km` : ''}
            </span>
          </li>
        ))}
      </ul>
    </>
  )
}
