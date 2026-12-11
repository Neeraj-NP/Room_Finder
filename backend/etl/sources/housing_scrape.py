"""Lucknow + Noida listings from the original project's housing.com scrape.

Files (data/raw/housing/):
  final_lkn_in.csv     detail rows for both cities (url, highlights, table_data JSON)
  final_noida_in.csv   subset of the above
  lucknow_out.csv      Lucknow summaries keyed by link (title, price, area, furnishing)
  final_noida_out.csv  Noida summaries keyed by link
  images/              photos named '<listing number>-<slug>.jpg' (Lucknow only)
"""
from __future__ import annotations

import json
import re
from collections import Counter

import pandas as pd

from ..common import (RAW_DIR, clean_name, normalize_furnishing, normalize_type,
                      parse_int, parse_layout, parse_money, yes_no)

NAME = "housing-scrape"
DIR = RAW_DIR / "housing"
IMAGE_DIR = DIR / "images"


def _listing_number(url: str) -> str | None:
    m = re.search(r"/rent/(\d+)-", url or "")
    return m.group(1) if m else None


def _floor(text):
    """'10 of 15 floors' -> ('10', 15); 'Ground Floor of 4 floors' -> ('Ground', 4)."""
    s = str(text or "")
    m = re.match(r"\s*(Ground Floor|null|\d+)\s+of\s+(\d+)", s, re.I)
    if m:
        floor = m.group(1)
        floor = "Ground" if floor.lower().startswith("ground") else None if floor == "null" else floor
        return floor, int(m.group(2))
    return (s if s.isdigit() else None), None


def load():
    details = pd.concat([pd.read_csv(DIR / "final_lkn_in.csv", dtype=str),
                         pd.read_csv(DIR / "final_noida_in.csv", dtype=str)])
    details = details.fillna("").drop_duplicates(subset="url")

    summaries = pd.concat([pd.read_csv(DIR / "lucknow_out.csv", dtype=str).assign(city="Lucknow"),
                           pd.read_csv(DIR / "final_noida_out.csv", dtype=str).assign(city="Noida")])
    summaries = summaries.fillna("").drop_duplicates(subset="link").set_index("link")

    local_images = {}
    if IMAGE_DIR.exists():
        for f in IMAGE_DIR.iterdir():
            local_images.setdefault(f.name.split("-")[0], f.name)

    # Image URLs reused by several different listings are portal placeholders.
    image_use = Counter(details["first_image_url"])

    for d in details.itertuples(index=False):
        if d.url not in summaries.index:
            continue
        s = summaries.loc[d.url]
        number = _listing_number(d.url)
        if not number:
            continue

        title = clean_name(s["title"]) or ""
        layout, bhk = parse_layout(title)
        type_text = re.sub(r"^\s*[\d.]+\s*(BHK|BH|RK|R)\s+", "", title, flags=re.I)
        type_text = type_text.split(" for rent")[0]
        area = clean_name(title.split(" for rent in ")[-1]) if " for rent in " in title else None

        city = s["city"]

        try:
            t = json.loads(d.table_data) if d.table_data else {}
        except json.JSONDecodeError:
            t = {}
        try:
            amenities = json.loads(d.highlights) if d.highlights else []
        except json.JSONDecodeError:
            amenities = []

        floor, total_floors = _floor(t.get("Floor number"))
        image_url = None
        if number in local_images:
            image_url = f"/api/images/{local_images[number]}"
        elif d.first_image_url and "youtube" not in d.first_image_url and image_use[d.first_image_url] == 1:
            image_url = d.first_image_url

        society = clean_name(t.get("Project Name")) or clean_name(s["subtitle"])
        balcony = t.get("Balcony")
        tenants = clean_name(t.get("Lease type"))

        yield {
            "id": f"hs-{number}",
            "source": NAME,
            "source_url": d.url,
            "city": city,
            "area": area,
            "society": society if society and society != area else None,
            "title": title,
            "property_type": normalize_type(type_text),
            "layout": layout,
            "bhk": bhk,
            "size_sqft": parse_int(s["area"]) or parse_int(t.get("Built up area")),
            "carpet_sqft": parse_int(t.get("Carpet area")),
            "rent": parse_money(s["price"]),
            "deposit": parse_money(t.get("Security")),
            "maintenance": parse_money(t.get("Maintenance")),
            "brokerage": parse_money(t.get("Brokerage")),
            "furnishing": normalize_furnishing(s["property_details"]) or normalize_furnishing(t.get("Furnishing")),
            "bathrooms": parse_int(t.get("Bathrooms")),
            "balconies": 0 if balcony == "No Balcony" else parse_int(balcony),
            "floor": floor,
            "total_floors": total_floors,
            "age_years": parse_int(t.get("Age of property")),
            "available_from": clean_name(t.get("Available from")),
            "tenants": tenants.replace(" / ", ", ") if tenants else None,
            "facing": clean_name(t.get("Main entrance facing")),
            "gated": yes_no(t.get("Gate Community")),
            "gas_pipeline": yes_no(t.get("Gas Pipeline")),
            "negotiable": yes_no(t.get("Price Negotiable")),
            "amenities": amenities,
            "lat": None,
            "lng": None,
            "image_url": image_url,
            "agency": None,
            "extra": {},
        }
