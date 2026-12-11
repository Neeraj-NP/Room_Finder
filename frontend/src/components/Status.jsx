import { Link } from 'react-router-dom'

export function Loading({ label = 'Loading…' }) {
  return (
    <div className="status" role="status">
      <span className="spinner" aria-hidden="true" /> {label}
    </div>
  )
}

export function ErrorBox({ error }) {
  if (error?.status === 404) {
    return (
      <div className="status status-error">
        <h2>Not found</h2>
        <p>We couldn’t find that page. It may have been removed from the data.</p>
        <Link to="/">Back to home</Link>
      </div>
    )
  }
  return (
    <div className="status status-error" role="alert">
      <strong>Something went wrong.</strong> {error?.message || 'Please try again.'}
      {error?.status === undefined && <p className="muted">Is the API server running on port 5000?</p>}
    </div>
  )
}

export function Empty({ children }) {
  return <div className="status">{children}</div>
}
