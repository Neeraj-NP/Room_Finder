import { Link } from 'react-router-dom'
import { qs, useApi } from '../api.js'
import { useSaved, useTitle } from '../hooks.js'
import { count, rupees } from '../format.js'
import ListingCard, { ListingSkeletons } from '../components/ListingCard.jsx'
import { ErrorBox } from '../components/Status.jsx'
import { Heart } from '../components/Icons.jsx'

export default function SavedPage() {
  useTitle('Saved listings')
  const { saved, clear } = useSaved()
  const result = useApi(saved.length ? `/listings${qs({ ids: saved, limit: 60, sort: 'rent_asc' })}` : null)
  // Keep the order in which they were saved (newest first).
  const rows = result.data
    ? [...result.data.results].sort((a, b) => saved.indexOf(a.id) - saved.indexOf(b.id)).filter((r) => saved.includes(r.id))
    : []

  return (
    <>
      <div className="section-head page-head">
        <div>
          <h1>Saved listings</h1>
          <p className="muted">
            {saved.length
              ? `${count(saved.length, 'listing')} saved on this device.`
              : 'Listings you save appear here. They stay on this device; no account needed.'}
          </p>
        </div>
        {saved.length > 0 && (
          <button className="btn" onClick={() => window.confirm('Remove all saved listings?') && clear()}>
            Clear all
          </button>
        )}
      </div>

      {saved.length === 0 && (
        <div className="empty-state">
          <span className="empty-icon">
            <Heart width={28} height={28} />
          </span>
          <p>
            Tap the heart on any listing to save it, then compare them here.
          </p>
          <Link className="btn btn-primary" to="/search">
            Browse listings
          </Link>
        </div>
      )}

      {result.error && <ErrorBox error={result.error} />}
      {result.loading && <ListingSkeletons n={Math.min(saved.length, 6)} />}

      {rows.length > 1 && (
        <div className="saved-summary card">
          <div className="card-body">
            Cheapest <strong>{rupees(Math.min(...rows.map((r) => r.rent)))}</strong> · Priciest{' '}
            <strong>{rupees(Math.max(...rows.map((r) => r.rent)))}</strong> · Across{' '}
            {count(new Set(rows.map((r) => `${r.city_slug}/${r.area_slug}`)).size, 'area')}
          </div>
        </div>
      )}
      <div className="grid grid-cards">
        {rows.map((l) => (
          <ListingCard key={l.id} listing={l} showCity />
        ))}
      </div>
    </>
  )
}
