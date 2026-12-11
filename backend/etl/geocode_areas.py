"""Fill data/geocode/areas.json with coordinates for areas that have none.

Usage:  python -m etl.geocode_areas [--retry-missing]   (then re-run python -m etl.build_db)

Uses OpenStreetMap Nominatim, respecting its policy: 1 request per second, an
identifying User-Agent, and results cached so each area is looked up only once.
Results further than MAX_KM from the city centre are rejected as wrong matches.
"""
from __future__ import annotations

import json
import math
import re
import sqlite3
import sys
import time
import urllib.parse
import urllib.request

from .build_db import CITY_INFO, DB_PATH, GEOCODE_CACHE

USER_AGENT = "RoomFinder-ETL/1.0 (open-source student project)"
MAX_KM = 40


def distance_km(a, b):
    lat1, lng1, lat2, lng2 = map(math.radians, (*a, *b))
    h = math.sin((lat2 - lat1) / 2) ** 2 + math.cos(lat1) * math.cos(lat2) * math.sin((lng2 - lng1) / 2) ** 2
    return 6371 * 2 * math.asin(math.sqrt(h))


def lookup(query):
    url = "https://nominatim.openstreetmap.org/search?" + urllib.parse.urlencode(
        {"q": query, "format": "json", "limit": 3, "countrycodes": "in"})
    req = urllib.request.Request(url, headers={"User-Agent": USER_AGENT})
    with urllib.request.urlopen(req, timeout=30) as resp:
        return json.load(resp)


# Local spellings that differ from OpenStreetMap's.
SPELLINGS = [(r"\bYojana\b", "Yojna"), (r"\bPashchim\b", "Paschim"), (r"\bUattardhona\b", "Uttardhauna"),
             (r"\bMau Mawaiya\b", "Mau"), (r"\bKala\b", "Kalan")]


def variants(name):
    """The name as given, then OSM spellings, then without '(West)' / 'Extension' / 'Sector B' qualifiers."""
    out = [name]
    alt = name
    for pattern, repl in SPELLINGS:
        alt = re.sub(pattern, repl, alt)
    out.append(alt)
    for base in (name, alt):
        stripped = re.sub(r"\s*\(.*?\)|\b(Extension|Vistar)\b|^Sector [A-Z]\b", "", base).strip(" ,")
        out.append(stripped)
    return list(dict.fromkeys(v for v in out if v))


def main(retry_missing=False):
    cache = json.loads(GEOCODE_CACHE.read_text(encoding="utf-8")) if GEOCODE_CACHE.exists() else {}
    con = sqlite3.connect(DB_PATH)
    todo = [(c, s, n, city) for c, s, n, city in con.execute(
        "SELECT a.city_slug, a.slug, a.name, c.name FROM areas a JOIN cities c ON c.slug = a.city_slug "
        "WHERE a.lat IS NULL ORDER BY a.listing_count DESC")
        if f"{c}/{s}" not in cache or (retry_missing and cache[f"{c}/{s}"].get("lat") is None)]
    print(f"{len(todo)} areas to geocode")

    for i, (city_slug, slug, name, city) in enumerate(todo, 1):
        centre = (CITY_INFO[city_slug]["lat"], CITY_INFO[city_slug]["lng"])
        result = {"lat": None, "lng": None, "query": None}
        queries = [q for v in variants(name) for q in (f"{v}, {city}, India", f"{v}, {city}")]
        for query in queries:
            try:
                hits = lookup(query)
            except Exception as e:  # network hiccup: leave uncached so a re-run retries
                print(f"  ! {name}: {e}")
                result = None
                break
            finally:
                time.sleep(1.1)
            hit = next((h for h in hits
                        if distance_km(centre, (float(h["lat"]), float(h["lon"]))) <= MAX_KM), None)
            if hit:
                result = {"lat": round(float(hit["lat"]), 6), "lng": round(float(hit["lon"]), 6), "query": query}
                break
        if result is not None:
            cache[f"{city_slug}/{slug}"] = result
        status = "ok" if result and result["lat"] else "not found"
        print(f"  [{i}/{len(todo)}] {city}: {name} -> {status}")
        if i % 10 == 0 or i == len(todo):
            GEOCODE_CACHE.parent.mkdir(parents=True, exist_ok=True)
            GEOCODE_CACHE.write_text(json.dumps(cache, indent=1, sort_keys=True), encoding="utf-8")


if __name__ == "__main__":
    sys.stdout.reconfigure(encoding="utf-8")
    main(retry_missing="--retry-missing" in sys.argv)
