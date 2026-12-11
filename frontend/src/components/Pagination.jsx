export default function Pagination({ page, totalPages, onChange }) {
  if (!totalPages || totalPages <= 1) return null
  const pages = new Set([1, totalPages, page - 1, page, page + 1].filter((p) => p >= 1 && p <= totalPages))
  const sorted = [...pages].sort((a, b) => a - b)
  return (
    <nav className="pagination" aria-label="Pages">
      <button className="btn" disabled={page <= 1} onClick={() => onChange(page - 1)}>
        ← Prev
      </button>
      {sorted.map((p, i) => (
        <span key={p}>
          {i > 0 && p - sorted[i - 1] > 1 && <span className="muted">…</span>}
          <button
            className={`btn ${p === page ? 'btn-current' : ''}`}
            aria-current={p === page ? 'page' : undefined}
            onClick={() => onChange(p)}
          >
            {p}
          </button>
        </span>
      ))}
      <button className="btn" disabled={page >= totalPages} onClick={() => onChange(page + 1)}>
        Next →
      </button>
    </nav>
  )
}
