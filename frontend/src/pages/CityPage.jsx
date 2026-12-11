import { useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { qs, useApi } from '../api.js'
import { useTitle } from '../hooks.js'
import { rupees } from '../format.js'
import AreaMap from '../components/AreaMap.jsx'
import SearchBox from '../components/SearchBox.jsx'
import Stat from '../components/Stat.jsx'
import { ErrorBox, Loading } from '../components/Status.jsx'

const SORTS = {
  listings: 'Most listings',
  rent_asc: 'Cheapest first',
  rent_desc: 'Priciest first',
  name: 'A–Z',
}

export default function CityPage() {
  const { city } = useParams()
  const [filter, setFilter] = useState('')
  const [sort, setSort] = useState('listings')
  const [minListings, setMinListings] = useState(1)
  const info = useApi(`/cities/${city}`)
  const allAreas = useApi(`/cities/${city}/areas`)
  const areas = useApi(`/cities/${city}/areas${qs({ q: filter.trim(), sort, min_listings: minListings })}`)

  useTitle(info.data ? `Rooms for rent in ${info.data.name}` : 'City')
  if (info.loading) return <Loading />
  if (info.error) return <ErrorBox error={info.error} />
  const c = info.data

  return (
    <>
      <nav className="breadcrumbs">
        <Link to="/">Home</Link> / {c.name}
      </nav>
      <h1>Rooms for rent in {c.name}</h1>
      <div className="stat-row">
        <Stat label="Median rent" value={rupees(c.median_rent)} />
        <Stat label="Median rent per sq.ft" value={`₹${c.median_rent_per_sqft}`} />
        <Stat label="Listings" value={c.listing_count.toLocaleString('en-IN')} />
        <Stat label="Areas covered" value={c.area_count} />
      </div>
      <div className="row-actions">
        <SearchBox city={city} placeholder={`Search an area in ${c.name}…`} />
        <Link className="btn" to={`/search?city=${city}`}>
          Browse all {c.name} listings
        </Link>
      </div>

      <h2>Rent by area</h2>
      {allAreas.data && <AreaMap areas={allAreas.data} />}

      <h2>All areas in {c.name}</h2>
      <div className="toolbar">
        <input
          type="search"
          placeholder="Filter areas…"
          value={filter}
          onChange={(e) => setFilter(e.target.value)}
          aria-label="Filter areas by name"
        />
        <label>
          Sort{' '}
          <select value={sort} onChange={(e) => setSort(e.target.value)}>
            {Object.entries(SORTS).map(([k, v]) => (
              <option key={k} value={k}>
                {v}
              </option>
            ))}
          </select>
        </label>
        <label>
          <input type="checkbox" checked={minListings > 1} onChange={(e) => setMinListings(e.target.checked ? 5 : 1)} />{' '}
          Only areas with 5+ listings
        </label>
      </div>
      {areas.error && <ErrorBox error={areas.error} />}
      <div className="table-scroll">
        <table className="data-table areas-table">
          <thead>
            <tr>
              <th scope="col">Area</th>
              <th scope="col" className="num">Median rent</th>
              <th scope="col" className="num">Range</th>
              <th scope="col" className="num">₹/sq.ft</th>
              <th scope="col" className="num">Listings</th>
            </tr>
          </thead>
          <tbody>
            {(areas.data || []).map((a) => (
              <tr key={a.slug}>
                <td>
                  <Link to={`/area/${city}/${a.slug}`}>{a.name}</Link>
                </td>
                <td className="num">{rupees(a.median_rent)}</td>
                <td className="num muted">
                  {rupees(a.min_rent)} – {rupees(a.max_rent)}
                </td>
                <td className="num">{a.median_rent_per_sqft ?? '—'}</td>
                <td className="num">{a.listing_count}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {areas.data?.length === 0 && <p className="muted">No areas match “{filter}”.</p>}
      {areas.loading && <Loading />}
    </>
  )
}

