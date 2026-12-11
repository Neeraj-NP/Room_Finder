import { useEffect, useId, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { api, qs } from '../api.js'
import { count, rupees } from '../format.js'

/** Area/city autocomplete. Enter with nothing highlighted runs a text search. */
export default function SearchBox({ city, placeholder = 'Search an area, sector or society…', autoFocus }) {
  const [q, setQ] = useState('')
  const [items, setItems] = useState([])
  const [open, setOpen] = useState(false)
  const [active, setActive] = useState(-1)
  const navigate = useNavigate()
  const listId = useId()
  const boxRef = useRef(null)

  useEffect(() => {
    const term = q.trim()
    if (term.length < 2) return
    const ctrl = new AbortController()
    const t = setTimeout(() => {
      api(`/suggest${qs({ q: term })}`, { signal: ctrl.signal })
        .then((d) => {
          const areas = city ? d.areas.filter((a) => a.city_slug === city) : d.areas
          setItems([
            ...(city ? [] : d.cities.map((c) => ({ kind: 'city', ...c }))),
            ...areas.map((a) => ({ kind: 'area', ...a })),
          ])
          setActive(-1)
        })
        .catch(() => {})
    }, 150)
    return () => {
      clearTimeout(t)
      ctrl.abort()
    }
  }, [q, city])

  useEffect(() => {
    const onClick = (e) => boxRef.current && !boxRef.current.contains(e.target) && setOpen(false)
    document.addEventListener('mousedown', onClick)
    return () => document.removeEventListener('mousedown', onClick)
  }, [])

  function go(item) {
    setOpen(false)
    setQ('')
    if (item.kind === 'city') navigate(`/city/${item.slug}`)
    else navigate(`/area/${item.city_slug}/${item.slug}`)
  }

  function submit(e) {
    e.preventDefault()
    if (active >= 0 && visible[active]) return go(visible[active])
    const term = q.trim()
    if (!term) return
    setOpen(false)
    navigate(`/search${qs({ q: term, city })}`)
  }

  function onKeyDown(e) {
    if (!open || visible.length === 0) return
    if (e.key === 'ArrowDown') {
      e.preventDefault()
      setActive((i) => (i + 1) % visible.length)
    } else if (e.key === 'ArrowUp') {
      e.preventDefault()
      setActive((i) => (i <= 0 ? visible.length - 1 : i - 1))
    } else if (e.key === 'Escape') {
      setOpen(false)
    }
  }

  const visible = q.trim().length >= 2 ? items : []
  const showList = open && visible.length > 0

  return (
    <form className="searchbox" onSubmit={submit} ref={boxRef} role="search">
      <input
        type="search"
        value={q}
        autoFocus={autoFocus}
        placeholder={placeholder}
        aria-label="Search areas"
        role="combobox"
        aria-expanded={showList}
        aria-controls={listId}
        aria-activedescendant={active >= 0 ? `${listId}-${active}` : undefined}
        onChange={(e) => {
          setQ(e.target.value)
          setOpen(true)
        }}
        onFocus={() => setOpen(true)}
        onKeyDown={onKeyDown}
      />
      <button type="submit" className="btn btn-primary">
        Search
      </button>
      {showList && (
        <ul className="suggestions" id={listId} role="listbox">
          {visible.map((item, i) => (
            <li
              key={`${item.kind}-${item.city_slug || ''}-${item.slug}`}
              id={`${listId}-${i}`}
              role="option"
              aria-selected={i === active}
              className={i === active ? 'active' : ''}
              onMouseDown={(e) => {
                e.preventDefault()
                go(item)
              }}
              onMouseEnter={() => setActive(i)}
            >
              <span>
                <strong>{item.name}</strong>
                {item.kind === 'area' ? <span className="muted">, {item.city}</span> : <span className="tag">City</span>}
              </span>
              <span className="muted small">
                {count(item.listing_count, 'listing')}
                {item.median_rent ? ` · median ${rupees(item.median_rent)}` : ''}
              </span>
            </li>
          ))}
        </ul>
      )}
    </form>
  )
}
