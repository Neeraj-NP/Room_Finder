import { useSearchParams } from 'react-router-dom'
import { useApi } from '../api.js'
import { useTitle } from '../hooks.js'
import AreaMap from '../components/AreaMap.jsx'
import { ErrorBox, Loading } from '../components/Status.jsx'

export default function MapPage() {
  useTitle('Rent map')
  const [params, setParams] = useSearchParams()
  const cities = useApi('/cities')
  const city = params.get('city') || cities.data?.[0]?.slug
  const areas = useApi(city ? `/map/areas?city=${city}` : null)
  const cityInfo = cities.data?.find((c) => c.slug === city)

  return (
    <>
      <h1>Rent map</h1>
      <div className="tabs" role="tablist" aria-label="City">
        {cities.data?.map((c) => (
          <button
            key={c.slug}
            role="tab"
            aria-selected={c.slug === city}
            className={`tab ${c.slug === city ? 'on' : ''}`}
            onClick={() => setParams({ city: c.slug })}
          >
            {c.name}
          </button>
        ))}
      </div>
      {(cities.loading || areas.loading) && <Loading />}
      {(cities.error || areas.error) && <ErrorBox error={cities.error || areas.error} />}
      {areas.data && (
        <>
          <p className="muted small">
            {areas.data.length} of {cityInfo?.area_count} areas in {cityInfo?.name} have a location.
            {areas.data.some((a) => a.geo_source === 'geocoded') &&
              ' Lucknow and Noida points are area centres looked up from OpenStreetMap, so they are approximate.'}
          </p>
          <AreaMap key={city} areas={areas.data} height={560} />
        </>
      )}
    </>
  )
}
