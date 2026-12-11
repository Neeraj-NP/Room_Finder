import { Circle, CircleMarker, MapContainer, TileLayer } from 'react-leaflet'

/** Small static map: an exact point (dot) or an approximate area (soft circle). */
export default function MiniMap({ lat, lng, approximate, height = 220 }) {
  return (
    <div className="map-wrap mini-map">
      <MapContainer
        style={{ height }}
        center={[lat, lng]}
        zoom={approximate ? 13 : 15}
        scrollWheelZoom={false}
        dragging={false}
        zoomControl={false}
        doubleClickZoom={false}
        attributionControl
      >
        <TileLayer
          attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
          url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
        />
        {approximate ? (
          <Circle center={[lat, lng]} radius={700} pathOptions={{ color: '#1b64be', weight: 2, fillOpacity: 0.15 }} />
        ) : (
          <CircleMarker
            center={[lat, lng]}
            radius={9}
            pathOptions={{ color: '#ffffff', weight: 3, fillColor: '#1b64be', fillOpacity: 1 }}
          />
        )}
      </MapContainer>
    </div>
  )
}
