"""Delhi listings from OpenML dataset 43837 "New-Delhi-Rental-Listings" (CC0: public domain).

https://www.openml.org/d/43837 — downloaded to data/raw/openml_delhi/ if missing.
"""
from __future__ import annotations

import io
import urllib.request

import pandas as pd

from ..common import RAW_DIR, clean_name, normalize_type

NAME = "openml-delhi"
URL = "https://openml.org/data/v1/download/22102662/New-Delhi-Rental-Listings.arff"
PATH = RAW_DIR / "openml_delhi" / "New-Delhi-Rental-Listings.arff"

# Rough Delhi NCR bounding box; coordinates outside it are geocoding errors in the source.
LAT_RANGE, LNG_RANGE = (28.35, 28.95), (76.80, 77.45)


def _read_arff(path) -> pd.DataFrame:
    lines = path.read_text(encoding="utf-8").splitlines()
    cols = [l.split()[1] for l in lines if l.upper().startswith("@ATTRIBUTE")]
    start = next(i for i, l in enumerate(lines) if l.strip().upper() == "@DATA")
    body = "\n".join(l for l in lines[start + 1:] if l.strip() and not l.startswith("%"))
    return pd.read_csv(io.StringIO(body), names=cols, quotechar="'", skipinitialspace=True)


def load():
    if not PATH.exists():
        PATH.parent.mkdir(parents=True, exist_ok=True)
        urllib.request.urlretrieve(URL, PATH)
    df = _read_arff(PATH)

    for row in df.itertuples(index=False):
        area = clean_name(row.localityName)
        bedrooms = int(row.bedrooms) if pd.notna(row.bedrooms) else None
        ptype = normalize_type(row.propertyType)
        lat, lng = row.latitude, row.longitude
        if not (LAT_RANGE[0] <= lat <= LAT_RANGE[1] and LNG_RANGE[0] <= lng <= LNG_RANGE[1]):
            lat = lng = None
        layout = f"{bedrooms} BHK" if bedrooms else None

        def km(v):
            return round(float(v), 2) if pd.notna(v) and v < 100 else None

        yield {
            "id": f"dl-{int(getattr(row, '_0'))}",
            "source": NAME,
            "source_url": "https://www.openml.org/d/43837",
            "city": "Delhi",
            "area": area,
            "society": None,
            "title": f"{layout + ' ' if layout else ''}{ptype} for rent in {area}",
            "property_type": ptype,
            "layout": layout,
            "bhk": float(bedrooms) if bedrooms else None,
            "size_sqft": int(row.size_sq_ft) if pd.notna(row.size_sq_ft) else None,
            "rent": int(row.price) if pd.notna(row.price) else None,
            "lat": lat,
            "lng": lng,
            "agency": clean_name(row.companyName),
            "amenities": [],
            "extra": {
                "suburb": clean_name(row.suburbName),
                "nearest_metro_km": km(row.closest_mtero_station_km),
                "airport_km": km(row.AP_dist_km),
                "new_delhi_station_km": km(row.NDRLW_dist_km),
            },
        }
