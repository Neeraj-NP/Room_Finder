"""Shared helpers for turning raw source rows into the common listing format."""
from __future__ import annotations

import math
import re
import unicodedata
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
DATA_DIR = ROOT / "data"
RAW_DIR = DATA_DIR / "raw"

# Every source module yields dicts with (a subset of) these keys.
LISTING_FIELDS = [
    "id", "source", "source_url", "city", "area", "society", "title",
    "property_type", "layout", "bhk", "size_sqft", "carpet_sqft", "rent",
    "deposit", "maintenance", "brokerage", "furnishing", "bathrooms",
    "balconies", "floor", "total_floors", "age_years", "available_from",
    "tenants", "facing", "gated", "gas_pipeline", "negotiable", "amenities",
    "lat", "lng", "image_url", "agency", "extra",
]

# Sanity limits applied to every source: listings outside these are dropped.
MIN_RENT, MAX_RENT = 1_000, 1_000_000
MAX_RENT_PER_SQFT = 500
MIN_SIZE, MAX_SIZE = 80, 20_000

PROPERTY_TYPES = {
    "flat": "Apartment",
    "apartment": "Apartment",
    "independent builder floor": "Independent Floor",
    "independent floor": "Independent Floor",
    "independent house": "Independent House",
    "villa": "Villa",
    "studio": "Studio",
    "studio apartment": "Studio",
    "duplex": "Duplex",
    "penthouse": "Penthouse",
    "farm house": "Farm House",
}

FURNISHING = {
    "fully furnished": "Furnished",
    "furnished": "Furnished",
    "semi furnished": "Semi-Furnished",
    "semi-furnished": "Semi-Furnished",
    "un-furnished": "Unfurnished",
    "unfurnished": "Unfurnished",
}


def slugify(text: str) -> str:
    text = unicodedata.normalize("NFKD", str(text)).encode("ascii", "ignore").decode()
    return re.sub(r"[^a-z0-9]+", "-", text.lower()).strip("-")


def clean_name(text) -> str | None:
    """Collapse whitespace and title-case all-lowercase names ('mayur vihar' -> 'Mayur Vihar')."""
    if text is None or (isinstance(text, float) and math.isnan(text)):
        return None
    text = re.sub(r"\s+", " ", str(text)).strip()
    if not text or text.lower() in {"nan", "none", "null", "undefined", "-", "not found", "n/a", "na"}:
        return None
    if text == text.lower():
        text = " ".join(w[:1].upper() + w[1:] for w in text.split(" "))
    return text


def parse_money(text) -> int | None:
    """'22,000' -> 22000, '1.5 Lacs' -> 150000, 'No Charge...' -> 0, junk -> None."""
    if text is None:
        return None
    s = str(text).strip()
    if not s or s.lower() in {"none", "undefined", "null", "-", "nan"}:
        return None
    if s.lower().startswith("no charge"):
        return 0
    m = re.match(r"₹?\s*([\d,]+(?:\.\d+)?)(?:\s*(lacs|lakhs|lakh|lac|crore|cr))?", s, re.I)
    if not m:
        return None
    value = float(m.group(1).replace(",", ""))
    unit = (m.group(2) or "").lower()
    if unit in {"lacs", "lac", "lakhs", "lakh"}:
        value *= 100_000
    elif unit in {"cr", "crore"}:
        value *= 10_000_000
    return int(round(value))


def parse_int(text) -> int | None:
    m = re.search(r"\d+", str(text or ""))
    return int(m.group()) if m else None


def parse_layout(text: str):
    """'2.5 BHK Flat ...' -> ('2.5 BHK', 2.5); '1 RK ...' -> ('1 RK', 1.0)."""
    m = re.match(r"\s*(\d+(?:\.\d+)?)\s*(BHK|BH|RK|R)\b", text or "", re.I)
    if not m:
        return None, None
    n = float(m.group(1))
    kind = "RK" if m.group(2).upper() in {"RK", "R"} else "BHK"
    label = f"{m.group(1)} {kind}"
    return label, n


def normalize_type(text) -> str:
    key = re.sub(r"\s+", " ", str(text or "")).strip().lower()
    return PROPERTY_TYPES.get(key, "Other")


def normalize_furnishing(text) -> str | None:
    return FURNISHING.get(re.sub(r"\s+", " ", str(text or "")).strip().lower())


def yes_no(text) -> int | None:
    s = str(text or "").strip().lower()
    return 1 if s == "yes" else 0 if s == "no" else None


def is_valid(listing: dict) -> bool:
    rent, size = listing.get("rent"), listing.get("size_sqft")
    if not listing.get("city") or not listing.get("area") or rent is None:
        return False
    if not (MIN_RENT <= rent <= MAX_RENT):
        return False
    if size is not None:
        if not (MIN_SIZE <= size <= MAX_SIZE):
            return False
        if rent / size > MAX_RENT_PER_SQFT:
            return False
    return True
