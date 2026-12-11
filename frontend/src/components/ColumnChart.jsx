import { useId, useState } from 'react'

/**
 * Single-series column chart (one hue, no legend). Every column has a hover/focus
 * tooltip; only the tallest column carries a direct value label; a table view is
 * one click away.
 *
 * rows: [{ label, value, tooltip }]
 */
export default function ColumnChart({ title, rows, formatValue = String, valueLabel = 'Value', height = 180 }) {
  const [hover, setHover] = useState(null)
  const [asTable, setAsTable] = useState(false)
  const id = useId()
  const max = Math.max(...rows.map((r) => r.value || 0), 1)
  const peak = rows.findIndex((r) => r.value === max)

  return (
    <figure className="chart">
      <figcaption className="chart-head">
        <span className="chart-title" id={id}>
          {title}
        </span>
        <button className="link-btn small" onClick={() => setAsTable((v) => !v)}>
          {asTable ? 'Show chart' : 'Show table'}
        </button>
      </figcaption>

      {asTable ? (
        <table className="data-table">
          <thead>
            <tr>
              <th scope="col">Group</th>
              <th scope="col">{valueLabel}</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.label}>
                <td>{r.label}</td>
                <td>{r.value === null ? '—' : formatValue(r.value)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      ) : (
        <div className="columns" style={{ height }} role="list" aria-labelledby={id}>
          {rows.map((r, i) => (
            <div
              key={r.label}
              className="column-slot"
              role="listitem"
              tabIndex={0}
              aria-label={`${r.label}: ${r.value === null ? 'no data' : formatValue(r.value)}`}
              onMouseEnter={() => setHover(i)}
              onMouseLeave={() => setHover(null)}
              onFocus={() => setHover(i)}
              onBlur={() => setHover(null)}
            >
              <div className="column-track">
                {i === peak && hover !== i && <span className="column-value">{formatValue(r.value)}</span>}
                <div
                  className={`column-bar ${hover === i ? 'is-hover' : ''}`}
                  style={{ height: `${((r.value || 0) / max) * 100}%` }}
                />
                {hover === i && (
                  <div className="tooltip" role="tooltip">
                    <strong>{r.label}</strong>
                    <div>{r.tooltip || formatValue(r.value)}</div>
                  </div>
                )}
              </div>
              <div className="column-label">{r.label}</div>
            </div>
          ))}
        </div>
      )}
    </figure>
  )
}
