"""Read-only SQLite access, one connection per request."""
from __future__ import annotations

import json
import sqlite3
from pathlib import Path

from flask import current_app, g

JSON_COLUMNS = {"amenities", "extra", "by_layout", "by_type", "by_furnishing", "rent_histogram", "sources"}
BOOL_COLUMNS = {"gated", "gas_pipeline", "negotiable"}


def get_db() -> sqlite3.Connection:
    if "db" not in g:
        uri = Path(current_app.config["DB_PATH"]).resolve().as_uri() + "?mode=ro"
        g.db = sqlite3.connect(uri, uri=True)
        g.db.row_factory = sqlite3.Row
    return g.db


def close_db(_=None):
    db = g.pop("db", None)
    if db is not None:
        db.close()


def init_app(app):
    app.teardown_appcontext(close_db)


def to_dict(row: sqlite3.Row | None) -> dict | None:
    if row is None:
        return None
    out = {}
    for key in row.keys():
        value = row[key]
        if key in JSON_COLUMNS and isinstance(value, str):
            value = json.loads(value)
        elif key in BOOL_COLUMNS and value is not None:
            value = bool(value)
        out[key] = value
    return out


def query(sql: str, params=()) -> list[dict]:
    return [to_dict(r) for r in get_db().execute(sql, params).fetchall()]


def query_one(sql: str, params=()) -> dict | None:
    return to_dict(get_db().execute(sql, params).fetchone())
