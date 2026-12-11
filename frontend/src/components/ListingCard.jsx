import { useState } from 'react'
import { Link } from 'react-router-dom'
import { useSaved } from '../hooks.js'
import { rupees, sqft, vsArea } from '../format.js'
import { Heart, Home, Pin, Ruler, Sofa } from './Icons.jsx'

// Calm two-stop gradients for listings without a photo, picked by area so one
// area's cards look alike.
const COVERS = [
  ['#dbe9fb', '#b6d5f8'],
  ['#e3f1ec', '#bfe3d6'],
  ['#efe9fb', '#d6ccf5'],
  ['#fbeee3', '#f5d6bd'],
  ['#e6eef2', '#c9d9e2'],
]

function hash(text = '') {
  let h = 0
  for (const ch of text) h = (h * 31 + ch.charCodeAt(0)) | 0
  return Math.abs(h)
}

export function Photo({ src, alt, className = '', label, seed }) {
  const [failed, setFailed] = useState(false)
  if (!src || failed) {
    const [a, b] = COVERS[hash(seed) % COVERS.length]
    return (
      <div className={`photo photo-empty ${className}`} style={{ '--c1': a, '--c2': b }} role="img" aria-label="No photo">
        <Home width={30} height={30} />
        {label && <span className="photo-empty-label">{label}</span>}
        <span className="photo-empty-note">No photo</span>
      </div>
    )
  }
  return (
    <img
      className={`photo ${className}`}
      src={src}
      alt={alt}
      loading="lazy"
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
    />
  )
}

export function SaveButton({ id, className = '' }) {
  const { isSaved, toggle } = useSaved()
  const on = isSaved(id)
  return (
    <button
      type="button"
      className={`save-btn ${on ? 'on' : ''} ${className}`}
      aria-pressed={on}
      aria-label={on ? 'Remove from saved' : 'Save listing'}
      title={on ? 'Saved' : 'Save'}
      onClick={(e) => {
        e.preventDefault()
        e.stopPropagation()
        toggle(id)
      }}
    >
      <Heart filled={on} />
    </button>
  )
}

export default function ListingCard({ listing: l, showCity = false }) {
  const diff = vsArea(l)
  return (
    <article className="card listing-card">
      <Link to={`/listing/${l.id}`} className="listing-link" aria-label={`${l.title}, ${rupees(l.rent)} a month`}>
        <div className="photo-wrap">
          <Photo src={l.image_url} alt="" label={l.layout || l.property_type} seed={l.area_slug} />
          {diff !== null && diff <= -15 && <span className="badge badge-good">{Math.abs(diff)}% below area median</span>}
        </div>
        <div className="card-body">
          <div className="price-row">
            <span className="price">{rupees(l.rent)}</span>
            <span className="muted small">/month</span>
            {l.rent_per_sqft && <span className="muted small push">₹{Math.round(l.rent_per_sqft)}/sq.ft</span>}
          </div>
          <h3 className="card-title">
            {l.layout ? `${l.layout} ` : ''}
            {l.property_type}
          </h3>
          <p className="card-loc">
            <Pin width={14} height={14} />
            <span>
              {l.society ? `${l.society}, ` : ''}
              {l.area}
              {showCity ? `, ${l.city}` : ''}
            </span>
          </p>
          <div className="chips">
            {l.size_sqft && (
              <span className="chip">
                <Ruler width={13} height={13} /> {sqft(l.size_sqft)}
              </span>
            )}
            {l.furnishing && (
              <span className="chip">
                <Sofa width={13} height={13} /> {l.furnishing}
              </span>
            )}
          </div>
        </div>
      </Link>
      <SaveButton id={l.id} className="on-photo" />
    </article>
  )
}

export function ListingSkeletons({ n = 6 }) {
  return (
    <div className="grid grid-cards" aria-hidden="true">
      {Array.from({ length: n }, (_, i) => (
        <div key={i} className="card listing-card skeleton-card">
          <div className="photo skeleton" />
          <div className="card-body">
            <div className="skeleton line w40" />
            <div className="skeleton line w70" />
            <div className="skeleton line w55" />
          </div>
        </div>
      ))}
    </div>
  )
}
