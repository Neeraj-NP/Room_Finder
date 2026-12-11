import { useMemo } from 'react'
import { CircleMarker, MapContainer, TileLayer, Tooltip, useMap } from 'react-leaflet'
import { useNavigate } from 'react-router-dom'
import { count, rupees, rupeesShort } from '../format.js'
import { useEffect } from 'react'

// Sequential blue ramp (light -> dark = cheaper -> pricier), steps 250..650.
const RAMP = ['#84b9f3', '#519ced', '#257de0', '#1b64be', '#0f4a96']

function quantileBreaks(values, n) {
  const sorted = [...values].sort((a, b) => a - b)
  return Array.from({ length: n - 1 }, (_, i) => sorted[Math.floor(((i + 1) / n) * (sorted.length - 1))])
}

function FitBounds({ points, focus }) {
  const map = useMap()
  useEffect(() => {
    if (focus) {
      map.setView(focus, 13)
    } else if (points.length) {
      map.fitBounds(points, { padding: [24, 24], maxZoom: 13 })
    }
  }, [map, points, focus])
  return null
}

/** Areas as circles: size = number of listings, colour = median rent (5 quantile bands). */
export default function AreaMap({ areas, focus, highlight, height = 460 }) {
  const navigate = useNavigate()
  const located = useMemo(() => areas.filter((a) => a.lat !== null && a.median_rent), [areas])
  const breaks = useMemo(() => quantileBreaks(located.map((a) => a.median_rent), RAMP.length), [located])
  const points = useMemo(() => located.map((a) => [a.lat, a.lng]), [located])
  const maxCount = Math.max(...located.map((a) => a.listing_count), 1)

  const colour = (rent) => RAMP[breaks.filter((b) => rent > b).length]

  if (!located.length) return <div className="status">No map coordinates for these areas yet.</div>

  return (
    <div className="map-wrap">
      <MapContainer style={{ height }} center={points[0]} zoom={11} scrollWheelZoom={false}>
        <TileLayer
          attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
          url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
        />
        <FitBounds points={points} focus={focus} />
        {located.map((a) => {
          const isHi = highlight && a.slug === highlight
          return (
            <CircleMarker
              key={`${a.city_slug}/${a.slug}`}
              center={[a.lat, a.lng]}
              radius={4 + 14 * Math.sqrt(a.listing_count / maxCount)}
              pathOptions={{
                color: isHi ? '#191919' : '#ffffff',
                weight: isHi ? 3 : 2,
                fillColor: colour(a.median_rent),
                fillOpacity: 0.9,
              }}
              eventHandlers={{ click: () => navigate(`/area/${a.city_slug}/${a.slug}`) }}
            >
              <Tooltip direction="top" offset={[0, -6]}>
                <strong>{a.name}</strong>
                <br />
                Median rent {rupees(a.median_rent)}
                <br />
                {count(a.listing_count, 'listing')}
                {a.geo_source === 'geocoded' ? <><br /><em>approximate location</em></> : null}
              </Tooltip>
            </CircleMarker>
          )
        })}
      </MapContainer>
      <div className="map-legend" aria-label="Median rent colour scale">
        <span className="muted small">Median rent</span>
        {RAMP.map((c, i) => (
          <span key={c} className="legend-step">
            <span className="swatch" style={{ background: c }} />
            <span className="small">
              {i === 0
                ? `≤ ${rupeesShort(breaks[0])}`
                : i === RAMP.length - 1
                  ? `> ${rupeesShort(breaks[i - 1])}`
                  : `${rupeesShort(breaks[i - 1])}–${rupeesShort(breaks[i])}`}
            </span>
          </span>
        ))}
        <span className="muted small">· circle size = number of listings · click an area to open it</span>
      </div>
    </div>
  )
}
