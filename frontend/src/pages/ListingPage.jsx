import { useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { qs, useApi } from '../api.js'
import { useTitle } from '../hooks.js'
import { pct, rupees, rupeesShort, sqft } from '../format.js'
import ListingCard, { Photo, SaveButton } from '../components/ListingCard.jsx'
import MiniMap from '../components/MiniMap.jsx'
import { ErrorBox, Loading } from '../components/Status.jsx'
import { Pin, Share } from '../components/Icons.jsx'

export default function ListingPage() {
  const { id } = useParams()
  const { data: l, error, loading } = useApi(`/listings/${id}`)
  useTitle(l ? `${l.layout || ''} ${l.property_type} in ${l.area}, ${rupees(l.rent)}` : 'Listing')

  if (loading) return <Loading />
  if (error) return <ErrorBox error={error} />

  const facts = [
    ['Layout', l.layout],
    ['Property type', l.property_type],
    ['Built-up area', l.size_sqft && sqft(l.size_sqft)],
    ['Carpet area', l.carpet_sqft && sqft(l.carpet_sqft)],
    ['Furnishing', l.furnishing],
    ['Bathrooms', l.bathrooms],
    ['Balconies', l.balconies],
    ['Floor', l.floor && (l.total_floors ? `${l.floor} of ${l.total_floors}` : l.floor)],
    ['Age of property', l.age_years !== null && l.age_years !== undefined && (l.age_years === 0 ? 'New' : `${l.age_years} year${l.age_years === 1 ? '' : 's'}`)],
    ['Available', l.available_from],
    ['Preferred tenants', l.tenants],
    ['Facing', l.facing],
    ['Gated community', yesNo(l.gated)],
    ['Gas pipeline', yesNo(l.gas_pipeline)],
    ['Nearest metro', l.extra?.nearest_metro_km && `${l.extra.nearest_metro_km} km`],
    ['Airport', l.extra?.airport_km && `${l.extra.airport_km} km`],
    ['Listed by', l.agency],
  ].filter(([, v]) => v !== null && v !== undefined && v !== '' && v !== false)

  const costs = [
    ['Maintenance', l.maintenance !== null ? `${rupees(l.maintenance)}/month` : null],
    ['Security deposit', l.deposit !== null ? rupees(l.deposit) : null],
    ['Brokerage', l.brokerage === 0 ? 'None' : l.brokerage !== null ? rupees(l.brokerage) : null],
    ['Rent per sq.ft', l.rent_per_sqft ? `₹${l.rent_per_sqft}` : null],
    ['Price negotiable', yesNo(l.negotiable)],
  ].filter(([, v]) => v)

  const moveIn = l.deposit !== null ? l.rent + (l.deposit || 0) + (l.brokerage || 0) : null
  const a = l.area_stats
  const point = l.lat !== null ? { lat: l.lat, lng: l.lng, approximate: false } : a?.lat ? { lat: a.lat, lng: a.lng, approximate: true } : null

  return (
    <>
      <nav className="breadcrumbs" aria-label="Breadcrumb">
        <Link to="/">Home</Link> / <Link to={`/city/${l.city_slug}`}>{l.city}</Link> /{' '}
        <Link to={`/area/${l.city_slug}/${l.area_slug}`}>{l.area}</Link> / Listing
      </nav>

      <div className="listing-top">
        <div className="listing-photo">
          {!l.image_url && point ? (
            <div className="hero-map">
              <MiniMap {...point} height={420} />
              <p className="muted small">
                No photo for this listing. {point.approximate ? `Shown: centre of ${l.area} (approximate).` : 'Location as given in the listing.'}
              </p>
            </div>
          ) : (
            <Photo src={l.image_url} alt={l.title} className="hero-photo" label={l.layout || l.property_type} seed={l.area_slug} />
          )}
        </div>
        <div className="listing-summary card">
          <div className="card-body">
            <div className="listing-actions">
              <SaveButton id={l.id} />
              <ShareButton title={l.title} />
            </div>
            <h1>{l.title}</h1>
            <p className="card-loc">
              <Pin width={15} height={15} />
              {l.society ? `${l.society}, ` : ''}
              {l.area}, {l.city}
            </p>
            <div className="big-price">
              {rupees(l.rent)} <span className="muted small">/month</span>
            </div>

            {a?.median_rent && a.listing_count >= 3 && <RentPosition rent={l.rent} area={a} />}

            <dl className="facts compact-facts">
              {costs.map(([k, v]) => (
                <div key={k}>
                  <dt>{k}</dt>
                  <dd>{v}</dd>
                </div>
              ))}
              {moveIn && (
                <div className="total-row">
                  <dt>To move in (rent + deposit + brokerage)</dt>
                  <dd>{rupees(moveIn)}</dd>
                </div>
              )}
            </dl>
            <div className="row-actions">
              <Link
                className="btn btn-primary"
                to={`/estimate${qs({ city: l.city_slug, area: l.area_slug, bhk: l.bhk && Math.max(1, Math.floor(l.bhk)), size: l.size_sqft, type: l.property_type, furnishing: l.furnishing })}`}
              >
                Is this rent fair?
              </Link>
              {l.source === 'housing-scrape' && (
                <a className="btn" href={l.source_url} target="_blank" rel="noreferrer">
                  Original listing ↗
                </a>
              )}
            </div>
          </div>
        </div>
      </div>

      <div className="listing-body">
        <div>
          <h2>Details</h2>
          <dl className="facts">
            {facts.map(([k, v]) => (
              <div key={k}>
                <dt>{k}</dt>
                <dd>{v}</dd>
              </div>
            ))}
          </dl>

          {l.amenities?.length > 0 && (
            <>
              <h2>Highlights</h2>
              <ul className="tag-list">
                {l.amenities.map((x) => (
                  <li key={x} className="chip">
                    {x}
                  </li>
                ))}
              </ul>
            </>
          )}
        </div>
        {point && l.image_url && (
          <aside>
            <h2>Location</h2>
            <MiniMap {...point} />
            <p className="muted small">
              {point.approximate ? `Approximate: centre of ${l.area}.` : 'Location as given in the listing.'}{' '}
              <Link to={`/area/${l.city_slug}/${l.area_slug}`}>Rent guide for {l.area} →</Link>
            </p>
          </aside>
        )}
      </div>

      {l.similar.length > 0 && (
        <>
          <div className="section-head">
            <h2>Similar rooms in {l.area}</h2>
            <Link className="more-link" to={`/search${qs({ city: l.city_slug, area: l.area_slug })}`}>
              All {a?.listing_count} in {l.area} →
            </Link>
          </div>
          <div className="grid grid-cards">
            {l.similar.map((s) => (
              <ListingCard key={s.id} listing={s} />
            ))}
          </div>
        </>
      )}
      <p className="muted small source-note">
        Source: {l.source === 'openml-delhi' ? 'OpenML New Delhi Rental Listings (CC0)' : 'housing.com listing'} · ID {l.id}
      </p>
    </>
  )
}

/** Where this rent sits between the area's cheapest and priciest listing, with the median marked. */
function RentPosition({ rent, area }) {
  const lo = Math.min(area.min_rent, rent)
  const hi = Math.max(area.max_rent, rent)
  // Log scale: rents are skewed, and a linear bar would squash most listings into one corner.
  const x = (v) => `${((Math.log(v) - Math.log(lo)) / (Math.log(hi) - Math.log(lo) || 1)) * 100}%`
  const vs = area.vs_area_pct
  const tone = vs <= -10 ? 'below' : vs >= 10 ? 'above' : ''
  return (
    <div className="rent-position">
      <p className={`compare ${tone}`}>
        {Math.abs(vs) < 10
          ? `About the ${area.name} median of ${rupees(area.median_rent)}.`
          : `${pct(vs)} vs the ${area.name} median of ${rupees(area.median_rent)}.`}
      </p>
      <div className="rp-track" role="img" aria-label={`Rent ${rupees(rent)}; ${area.name} ranges from ${rupees(area.min_rent)} to ${rupees(area.max_rent)}, median ${rupees(area.median_rent)}`}>
        <span className="rp-median" style={{ left: x(area.median_rent) }} />
        <span className="rp-dot" style={{ left: x(rent) }} />
      </div>
      <div className="rp-scale muted small">
        <span>{rupeesShort(lo)}</span>
        <span>median {rupeesShort(area.median_rent)}</span>
        <span>{rupeesShort(hi)}</span>
      </div>
    </div>
  )
}

function ShareButton({ title }) {
  const [done, setDone] = useState(false)
  async function share() {
    const url = window.location.href
    try {
      if (navigator.share) await navigator.share({ title, url })
      else {
        await navigator.clipboard.writeText(url)
        setDone(true)
        setTimeout(() => setDone(false), 2000)
      }
    } catch {
      /* user cancelled */
    }
  }
  return (
    <button className="save-btn" onClick={share} aria-label="Share listing" title={done ? 'Link copied' : 'Share'}>
      {done ? <span className="small">Copied</span> : <Share />}
    </button>
  )
}

function yesNo(v) {
  return v === true ? 'Yes' : v === false ? 'No' : null
}
