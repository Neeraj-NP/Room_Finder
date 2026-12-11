import { useEffect } from 'react'
import { Link, NavLink, Route, Routes, useLocation } from 'react-router-dom'
import { useSaved, useTheme } from './hooks.js'
import { Heart, Moon, Sun } from './components/Icons.jsx'
import Home from './pages/Home.jsx'
import CityPage from './pages/CityPage.jsx'
import AreaPage from './pages/AreaPage.jsx'
import SearchPage from './pages/SearchPage.jsx'
import ListingPage from './pages/ListingPage.jsx'
import EstimatePage from './pages/EstimatePage.jsx'
import MapPage from './pages/MapPage.jsx'
import SavedPage from './pages/SavedPage.jsx'
import NotFound from './pages/NotFound.jsx'

function ScrollToTop() {
  const { pathname } = useLocation()
  useEffect(() => window.scrollTo(0, 0), [pathname])
  return null
}

export default function App() {
  const { theme, toggle } = useTheme()
  const { saved } = useSaved()

  return (
    <>
      <ScrollToTop />
      <a href="#main" className="skip-link">
        Skip to content
      </a>
      <header className="site-header">
        <div className="container header-inner">
          <Link to="/" className="brand">
            <img src="/favicon.svg" alt="" width="28" height="28" />
            <span className="brand-text">
              Room<span className="brand-accent">Finder</span>
            </span>
          </Link>
          <nav className="main-nav" aria-label="Main">
            <NavLink to="/search">Browse</NavLink>
            <NavLink to="/map">Map</NavLink>
            <NavLink to="/estimate">
              <span className="hide-sm">Rent estimate</span>
              <span className="show-sm">Estimate</span>
            </NavLink>
            <NavLink to="/saved" className="nav-saved" aria-label={`Saved listings (${saved.length})`}>
              <Heart filled={saved.length > 0} />
              {saved.length > 0 && <span className="badge-count">{saved.length}</span>}
            </NavLink>
            <button
              className="icon-btn"
              onClick={toggle}
              aria-label={theme === 'dark' ? 'Switch to light theme' : 'Switch to dark theme'}
              title={theme === 'dark' ? 'Light theme' : 'Dark theme'}
            >
              {theme === 'dark' ? <Sun /> : <Moon />}
            </button>
          </nav>
        </div>
      </header>
      <main className="container page" id="main">
        <Routes>
          <Route path="/" element={<Home />} />
          <Route path="/search" element={<SearchPage />} />
          <Route path="/city/:city" element={<CityPage />} />
          <Route path="/area/:city/:area" element={<AreaPage />} />
          <Route path="/listing/:id" element={<ListingPage />} />
          <Route path="/estimate" element={<EstimatePage />} />
          <Route path="/map" element={<MapPage />} />
          <Route path="/saved" element={<SavedPage />} />
          <Route path="*" element={<NotFound />} />
        </Routes>
      </main>
      <footer className="site-footer">
        <div className="container footer-inner">
          <div>
            <Link to="/" className="brand small-brand">
              <span>
                Room<span className="brand-accent">Finder</span>
              </span>
            </Link>
            <p className="muted small">Rents and rooms, area by area.</p>
          </div>
          <p className="muted small footer-note">
            Data: housing.com listings (Lucknow, Noida) and the{' '}
            <a href="https://www.openml.org/d/43837" target="_blank" rel="noreferrer">
              OpenML New Delhi Rental Listings
            </a>{' '}
            dataset (CC0). Rents are asking rents at the time of collection. Map tiles ©{' '}
            <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer">
              OpenStreetMap
            </a>{' '}
            contributors.
          </p>
        </div>
      </footer>
    </>
  )
}
