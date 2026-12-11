"""Build data/roomfinder.db from every source.   Usage:  python -m etl.build_db

Adding a city = add a module in etl/sources/ with NAME and load() yielding listing
dicts (see common.LISTING_FIELDS), then add it to SOURCES below.
"""
from __future__ import annotations

import json
import math
import sqlite3
import statistics
import sys
import time
from collections import Counter, defaultdict

from .common import DATA_DIR, LISTING_FIELDS, clean_name, is_valid, slugify
from .sources import housing_scrape, openml_delhi

SOURCES = [housing_scrape, openml_delhi]

DB_PATH = DATA_DIR / "roomfinder.db"
GEOCODE_CACHE = DATA_DIR / "geocode" / "areas.json"
SCHEMA = (__import__("pathlib").Path(__file__).parent / "schema.sql")

CITY_INFO = {
    "lucknow": {"state": "Uttar Pradesh", "lat": 26.8467, "lng": 80.9462},
    "noida": {"state": "Uttar Pradesh", "lat": 28.5355, "lng": 77.3910},
    "delhi": {"state": "Delhi", "lat": 28.6139, "lng": 77.2090},
}

RENT_BINS = [0, 5_000, 10_000, 15_000, 20_000, 30_000, 50_000, 100_000, math.inf]


def median(values):
    values = [v for v in values if v is not None]
    return statistics.median(values) if values else None


def as_int(v):
    return int(round(v)) if v is not None else None


def group_stats(rows, key, label):
    groups = defaultdict(list)
    for r in rows:
        k = key(r)
        if k is not None:
            groups[k].append(r["rent"])
    out = [{label: k, "count": len(v), "median_rent": as_int(median(v))} for k, v in groups.items()]
    return sorted(out, key=lambda x: (-x["count"], str(x[label])))


def layout_bucket(r):
    if r["bhk"] is None:
        return None
    n = int(r["bhk"])
    return "5+" if n >= 5 else str(max(n, 1))


def histogram(rents):
    out = []
    for lo, hi in zip(RENT_BINS, RENT_BINS[1:]):
        count = sum(lo <= r < hi for r in rents)
        out.append({"from": lo, "to": None if hi == math.inf else hi, "count": count})
    return out


def collect():
    listings, report = {}, {}
    for source in SOURCES:
        kept = dropped = dupes = 0
        for raw in source.load():
            row = {f: raw.get(f) for f in LISTING_FIELDS}
            row["city"] = clean_name(row["city"])
            row["area"] = clean_name(row["area"])
            if not is_valid(row):
                dropped += 1
                continue
            if row["id"] in listings:
                dupes += 1
                continue
            row["city_slug"] = slugify(row["city"])
            row["area_slug"] = slugify(row["area"])
            row["rent_per_sqft"] = round(row["rent"] / row["size_sqft"], 2) if row["size_sqft"] else None
            listings[row["id"]] = row
            kept += 1
        report[source.NAME] = {"kept": kept, "dropped_invalid": dropped, "duplicates": dupes}
        print(f"  {source.NAME:16} kept {kept:6}  dropped {dropped:5}  duplicates {dupes}")
    return list(listings.values()), report


def unify_area_names(listings):
    """Same slug, different spellings ('Gomti nagar' / 'Gomti Nagar') -> most common spelling."""
    names = defaultdict(Counter)
    for r in listings:
        names[(r["city_slug"], r["area_slug"])][r["area"]] += 1
    for r in listings:
        r["area"] = names[(r["city_slug"], r["area_slug"])].most_common(1)[0][0]


def build_areas(listings, geocache):
    by_area = defaultdict(list)
    for r in listings:
        by_area[(r["city_slug"], r["area_slug"])].append(r)

    areas = []
    for (city_slug, slug), rows in by_area.items():
        rents = [r["rent"] for r in rows]
        coords = [(r["lat"], r["lng"]) for r in rows if r["lat"] is not None]
        lat = lng = geo_source = None
        if coords:
            lat = round(statistics.median(c[0] for c in coords), 6)
            lng = round(statistics.median(c[1] for c in coords), 6)
            geo_source = "listings"
        elif (g := geocache.get(f"{city_slug}/{slug}")) and g.get("lat") is not None:
            lat, lng, geo_source = g["lat"], g["lng"], "geocoded"
        areas.append({
            "city_slug": city_slug,
            "slug": slug,
            "name": rows[0]["area"],
            "listing_count": len(rows),
            "median_rent": as_int(median(rents)),
            "avg_rent": as_int(statistics.mean(rents)),
            "min_rent": min(rents),
            "max_rent": max(rents),
            "median_size": as_int(median(r["size_sqft"] for r in rows)),
            "median_rent_per_sqft": round(median(r["rent_per_sqft"] for r in rows) or 0, 2) or None,
            "lat": lat,
            "lng": lng,
            "geo_source": geo_source,
            "by_layout": json.dumps(sorted(group_stats(rows, layout_bucket, "bhk"), key=lambda x: x["bhk"])),
            "by_type": json.dumps(group_stats(rows, lambda r: r["property_type"], "type")),
            "by_furnishing": json.dumps(group_stats(rows, lambda r: r["furnishing"], "furnishing")),
            "rent_histogram": json.dumps(histogram(rents)),
        })
    return areas


def build_cities(listings, areas):
    out = []
    for slug in sorted({r["city_slug"] for r in listings}):
        rows = [r for r in listings if r["city_slug"] == slug]
        info = CITY_INFO.get(slug, {})
        out.append({
            "slug": slug,
            "name": rows[0]["city"],
            "state": info.get("state"),
            "listing_count": len(rows),
            "area_count": sum(a["city_slug"] == slug for a in areas),
            "median_rent": as_int(median(r["rent"] for r in rows)),
            "median_rent_per_sqft": round(median(r["rent_per_sqft"] for r in rows), 2),
            "lat": info.get("lat"),
            "lng": info.get("lng"),
            "sources": json.dumps(sorted({r["source"] for r in rows})),
        })
    return out


def insert(con, table, rows):
    if not rows:
        return
    cols = list(rows[0].keys())
    con.executemany(
        f"INSERT INTO {table} ({', '.join(cols)}) VALUES ({', '.join('?' * len(cols))})",
        [[r[c] for c in cols] for r in rows],
    )


def main(db_path=DB_PATH):
    print("Loading sources...")
    listings, report = collect()
    unify_area_names(listings)
    geocache = json.loads(GEOCODE_CACHE.read_text(encoding="utf-8")) if GEOCODE_CACHE.exists() else {}
    areas = build_areas(listings, geocache)
    cities = build_cities(listings, areas)

    for r in listings:
        r["amenities"] = json.dumps(r["amenities"] or [])
        r["extra"] = json.dumps({k: v for k, v in (r["extra"] or {}).items() if v is not None})

    tmp = db_path.with_suffix(".tmp")
    tmp.parent.mkdir(parents=True, exist_ok=True)
    tmp.unlink(missing_ok=True)
    con = sqlite3.connect(tmp)
    con.executescript(SCHEMA.read_text(encoding="utf-8"))
    insert(con, "cities", cities)
    insert(con, "areas", areas)
    insert(con, "listings", listings)
    insert(con, "meta", [
        {"key": "built_at", "value": time.strftime("%Y-%m-%dT%H:%M:%S")},
        {"key": "sources", "value": json.dumps(report)},
    ])
    con.commit()
    con.close()
    tmp.replace(db_path)

    missing_geo = sum(a["lat"] is None for a in areas)
    print(f"\nWrote {db_path}")
    for c in cities:
        print(f"  {c['name']:10} {c['listing_count']:6} listings  {c['area_count']:4} areas  median rent ₹{c['median_rent']:,}")
    print(f"  areas without coordinates: {missing_geo} (run `python -m etl.geocode_areas` to fill)")


if __name__ == "__main__":
    sys.stdout.reconfigure(encoding="utf-8")
    main()
