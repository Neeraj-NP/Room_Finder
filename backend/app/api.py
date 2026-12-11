"""HTTP API. Every route is under /api and returns JSON."""
from __future__ import annotations

import math
from pathlib import Path

from flask import Blueprint, abort, current_app, jsonify, request, send_from_directory

from .db import query, query_one
from . import predictor

bp = Blueprint("api", __name__, url_prefix="/api")

LISTING_SUMMARY = """id, city, city_slug, area, area_slug, society, title, property_type, layout, bhk,
    size_sqft, rent, rent_per_sqft, furnishing, image_url, lat, lng, available_from, source,
    (SELECT median_rent FROM areas a WHERE a.city_slug = listings.city_slug AND a.slug = listings.area_slug)
        AS area_median_rent,
    (SELECT listing_count FROM areas a WHERE a.city_slug = listings.city_slug AND a.slug = listings.area_slug)
        AS area_listing_count"""
MAX_IDS = 100

LISTING_SORTS = {
    # Photos first, then a stable pseudo-random mix so one big society does not fill page 1.
    "recommended": "(image_url IS NULL), (CAST(substr(id, 4) AS INTEGER) * 2654435761) % 1000003, id",
    "rent_asc": "rent ASC, id",
    "rent_desc": "rent DESC, id",
    "size_desc": "size_sqft IS NULL, size_sqft DESC, id",
    "value": "rent_per_sqft IS NULL, rent_per_sqft ASC, id",
}
AREA_SORTS = {
    "listings": "listing_count DESC, name",
    "rent_asc": "median_rent ASC, name",
    "rent_desc": "median_rent DESC, name",
    "name": "name COLLATE NOCASE",
}
BHK_BUCKETS = {"1", "2", "3", "4", "5+"}
FURNISHINGS = ["Furnished", "Semi-Furnished", "Unfurnished"]
MAX_PAGE_SIZE = 60


class BadRequest(Exception):
    pass


@bp.errorhandler(BadRequest)
def bad_request(e):
    return jsonify(error=str(e)), 400


# ---------- helpers ----------

def arg_int(name, default=None, lo=None, hi=None):
    raw = request.args.get(name, "").strip()
    if raw == "":
        return default
    try:
        value = int(float(raw))
    except ValueError:
        raise BadRequest(f"'{name}' must be a number")
    if (lo is not None and value < lo) or (hi is not None and value > hi):
        raise BadRequest(f"'{name}' must be between {lo} and {hi}")
    return value


def arg_list(name) -> list[str]:
    return [v.strip() for v in request.args.get(name, "").split(",") if v.strip()]


def like(text: str) -> str:
    return "%" + text.replace("\\", "\\\\").replace("%", "\\%").replace("_", "\\_") + "%"


def page_params():
    page = arg_int("page", 1, lo=1)
    limit = arg_int("limit", 24, lo=1, hi=MAX_PAGE_SIZE)
    return page, limit


def paginate(total, page, limit):
    return {"total": total, "page": page, "page_size": limit, "total_pages": math.ceil(total / limit) if total else 0}


def km(a_lat, a_lng, b_lat, b_lng):
    p = math.pi / 180
    h = (math.sin((b_lat - a_lat) * p / 2) ** 2
         + math.cos(a_lat * p) * math.cos(b_lat * p) * math.sin((b_lng - a_lng) * p / 2) ** 2)
    return 12742 * math.asin(math.sqrt(h))


def get_city_or_404(city_slug):
    city = query_one("SELECT * FROM cities WHERE slug = ?", (city_slug,))
    if not city:
        abort(404)
    return city


# ---------- meta ----------

@bp.get("/health")
def health():
    return jsonify(status="ok")


@bp.get("/meta")
def meta():
    totals = query_one("SELECT COUNT(*) AS listings, COUNT(DISTINCT city_slug) AS cities FROM listings")
    totals["areas"] = query_one("SELECT COUNT(*) AS n FROM areas")["n"]
    info = {r["key"]: r["value"] for r in query("SELECT key, value FROM meta")}
    types = [r["property_type"] for r in query(
        "SELECT property_type FROM listings GROUP BY 1 ORDER BY COUNT(*) DESC")]
    model = None
    try:
        b = predictor.get_bundle()
        model = {"trained_at": b["trained_at"], "typical_error_pct": round(b["metrics"]["mape"] * 100, 1)}
    except predictor.ModelUnavailable:
        pass
    return jsonify(totals=totals, built_at=info.get("built_at"), property_types=types,
                   furnishings=FURNISHINGS, bhk_buckets=sorted(BHK_BUCKETS), model=model)


# ---------- cities & areas ----------

@bp.get("/cities")
def cities():
    return jsonify(query("SELECT * FROM cities ORDER BY listing_count DESC"))


@bp.get("/cities/<city_slug>")
def city_detail(city_slug):
    city = get_city_or_404(city_slug)
    city["top_areas"] = query(
        "SELECT slug, name, listing_count, median_rent FROM areas WHERE city_slug = ? "
        "ORDER BY listing_count DESC LIMIT 12", (city_slug,))
    city["by_layout"] = query(
        """SELECT CASE WHEN bhk >= 5 THEN '5+' ELSE CAST(MAX(CAST(bhk AS INT), 1) AS TEXT) END AS bhk,
                  COUNT(*) AS count FROM listings WHERE city_slug = ? AND bhk IS NOT NULL GROUP BY 1 ORDER BY 1""",
        (city_slug,))
    return jsonify(city)


@bp.get("/cities/<city_slug>/areas")
def city_areas(city_slug):
    get_city_or_404(city_slug)
    sort = request.args.get("sort", "listings")
    if sort not in AREA_SORTS:
        raise BadRequest(f"'sort' must be one of {', '.join(AREA_SORTS)}")
    where, params = ["city_slug = ?"], [city_slug]
    if q := request.args.get("q", "").strip():
        where.append("name LIKE ? ESCAPE '\\'")
        params.append(like(q))
    if (min_listings := arg_int("min_listings", 1, lo=1)) > 1:
        where.append("listing_count >= ?")
        params.append(min_listings)
    rows = query(
        f"""SELECT city_slug, slug, name, listing_count, median_rent, min_rent, max_rent,
                   median_rent_per_sqft, median_size, lat, lng
            FROM areas WHERE {' AND '.join(where)} ORDER BY {AREA_SORTS[sort]}""", params)
    return jsonify(rows)


@bp.get("/areas/<city_slug>/<area_slug>")
def area_detail(city_slug, area_slug):
    city = get_city_or_404(city_slug)
    area = query_one("SELECT * FROM areas WHERE city_slug = ? AND slug = ?", (city_slug, area_slug))
    if not area:
        abort(404)
    area["city"] = {k: city[k] for k in ("slug", "name", "state", "median_rent", "median_rent_per_sqft")}
    if area["median_rent"] and city["median_rent"]:
        area["vs_city_pct"] = round((area["median_rent"] / city["median_rent"] - 1) * 100, 1)

    others = query("SELECT slug, name, listing_count, median_rent, lat, lng FROM areas "
                   "WHERE city_slug = ? AND slug != ?", (city_slug, area_slug))
    if area["lat"] is not None:
        located = [o for o in others if o["lat"] is not None]
        for o in located:
            o["distance_km"] = round(km(area["lat"], area["lng"], o["lat"], o["lng"]), 1)
        area["nearby"] = sorted(located, key=lambda o: o["distance_km"])[:8]
    else:
        area["nearby"] = []
    area["similar_price"] = sorted(
        (o for o in others if o["listing_count"] >= 3),
        key=lambda o: abs((o["median_rent"] or 0) - (area["median_rent"] or 0)))[:8]
    area["amenities"] = top_amenities(city_slug, area_slug)
    return jsonify(area)


def top_amenities(city_slug, area_slug, limit=10):
    rows = query("""SELECT j.value AS name, COUNT(*) AS count
                    FROM listings, json_each(listings.amenities) AS j
                    WHERE city_slug = ? AND area_slug = ? GROUP BY 1 ORDER BY 2 DESC, 1 LIMIT ?""",
                 (city_slug, area_slug, limit))
    return rows


@bp.get("/suggest")
def suggest():
    q = request.args.get("q", "").strip()
    if len(q) < 2:
        return jsonify(cities=[], areas=[])
    cities_ = query("SELECT slug, name, listing_count FROM cities WHERE name LIKE ? ESCAPE '\\' "
                    "ORDER BY listing_count DESC", (like(q),))
    areas_ = query(
        """SELECT a.city_slug, c.name AS city, a.slug, a.name, a.listing_count, a.median_rent
           FROM areas a JOIN cities c ON c.slug = a.city_slug
           WHERE a.name LIKE ? ESCAPE '\\'
           ORDER BY (a.name LIKE ? ESCAPE '\\') DESC, a.listing_count DESC LIMIT 10""",
        (like(q), like(q)[1:]))
    return jsonify(cities=cities_, areas=areas_)


@bp.get("/map/areas")
def map_areas():
    where, params = ["lat IS NOT NULL"], []
    if city := request.args.get("city"):
        get_city_or_404(city)
        where.append("city_slug = ?")
        params.append(city)
    rows = query(f"""SELECT city_slug, slug, name, listing_count, median_rent, median_rent_per_sqft,
                            lat, lng, geo_source FROM areas WHERE {' AND '.join(where)}""", params)
    return jsonify(rows)


# ---------- listings ----------

def listing_filters():
    where, params = [], []
    if ids := arg_list("ids"):
        if len(ids) > MAX_IDS:
            raise BadRequest(f"At most {MAX_IDS} ids")
        where.append(f"id IN ({','.join('?' * len(ids))})")
        params += ids
    if city := request.args.get("city"):
        where.append("city_slug = ?")
        params.append(city)
    if areas := arg_list("area"):
        where.append(f"area_slug IN ({','.join('?' * len(areas))})")
        params += areas
    if q := request.args.get("q", "").strip():
        where.append("(area LIKE ? ESCAPE '\\' OR society LIKE ? ESCAPE '\\' OR title LIKE ? ESCAPE '\\')")
        params += [like(q)] * 3
    if (v := arg_int("min_rent", lo=0)) is not None:
        where.append("rent >= ?")
        params.append(v)
    if (v := arg_int("max_rent", lo=0)) is not None:
        where.append("rent <= ?")
        params.append(v)
    if (v := arg_int("min_size", lo=0)) is not None:
        where.append("size_sqft >= ?")
        params.append(v)
    if (v := arg_int("max_size", lo=0)) is not None:
        where.append("size_sqft <= ?")
        params.append(v)
    if bhks := arg_list("bhk"):
        bad = set(bhks) - BHK_BUCKETS
        if bad:
            raise BadRequest(f"'bhk' values must be among {', '.join(sorted(BHK_BUCKETS))}")
        parts = []
        exact = [int(b) for b in bhks if b != "5+"]
        if exact:
            parts.append(f"MAX(CAST(bhk AS INT), 1) IN ({','.join('?' * len(exact))})")
            params += exact
        if "5+" in bhks:
            parts.append("bhk >= 5")
        where.append("(" + " OR ".join(parts) + ")")
    if types := arg_list("type"):
        where.append(f"property_type IN ({','.join('?' * len(types))})")
        params += types
    if furn := arg_list("furnishing"):
        where.append(f"furnishing IN ({','.join('?' * len(furn))})")
        params += furn
    if request.args.get("has_photo") in {"1", "true"}:
        where.append("image_url IS NOT NULL")
    return (" WHERE " + " AND ".join(where)) if where else "", params


@bp.get("/listings")
def listings():
    sort = request.args.get("sort", "recommended")
    if sort not in LISTING_SORTS:
        raise BadRequest(f"'sort' must be one of {', '.join(LISTING_SORTS)}")
    page, limit = page_params()
    where, params = listing_filters()
    stats = query_one(f"SELECT COUNT(*) AS total, MIN(rent) AS min_rent, MAX(rent) AS max_rent "
                      f"FROM listings{where}", params)
    rows = query(f"SELECT {LISTING_SUMMARY} FROM listings{where} ORDER BY {LISTING_SORTS[sort]} "
                 f"LIMIT ? OFFSET ?", params + [limit, (page - 1) * limit])
    median = None
    if stats["total"]:
        median = query_one(f"SELECT rent FROM listings{where} ORDER BY rent LIMIT 1 OFFSET ?",
                           params + [(stats["total"] - 1) // 2])["rent"]
    return jsonify(results=rows, pagination=paginate(stats["total"], page, limit),
                   summary={"min_rent": stats["min_rent"], "max_rent": stats["max_rent"], "median_rent": median})


@bp.get("/listings/<listing_id>")
def listing_detail(listing_id):
    item = query_one("SELECT * FROM listings WHERE id = ?", (listing_id,))
    if not item:
        abort(404)
    area = query_one("SELECT slug, name, listing_count, median_rent, min_rent, max_rent, median_rent_per_sqft, "
                     "lat, lng, geo_source FROM areas WHERE city_slug = ? AND slug = ?",
                     (item["city_slug"], item["area_slug"]))
    if area and area["median_rent"]:
        area["vs_area_pct"] = round((item["rent"] / area["median_rent"] - 1) * 100, 1)
    item["area_stats"] = area
    bhk = item["bhk"] or 0
    item["similar"] = query(
        f"""SELECT {LISTING_SUMMARY} FROM listings
            WHERE city_slug = ? AND area_slug = ? AND id != ? AND ABS(COALESCE(bhk, 0) - ?) < 1
            ORDER BY ABS(rent - ?) LIMIT 6""",
        (item["city_slug"], item["area_slug"], listing_id, bhk, item["rent"]))
    return jsonify(item)


# ---------- rent estimate ----------

@bp.post("/predict")
def predict():
    body = request.get_json(silent=True) or request.form.to_dict()
    city_slug = str(body.get("city", "")).strip().lower()
    if not city_slug:
        raise BadRequest("'city' is required")
    if not query_one("SELECT slug FROM cities WHERE slug = ?", (city_slug,)):
        raise BadRequest(f"Unknown city '{city_slug}'")
    try:
        bhk = float(body.get("bhk"))
    except (TypeError, ValueError):
        raise BadRequest("'bhk' is required and must be a number")
    if not 1 <= bhk <= 10:
        raise BadRequest("'bhk' must be between 1 and 10")
    size = body.get("size_sqft")
    if size in (None, ""):
        size = None
    else:
        try:
            size = float(size)
        except (TypeError, ValueError):
            raise BadRequest("'size_sqft' must be a number")
        if not 100 <= size <= 20000:
            raise BadRequest("'size_sqft' must be between 100 and 20000")
    ptype = body.get("property_type") or "Apartment"
    furnishing = body.get("furnishing") or None
    if furnishing and furnishing not in FURNISHINGS:
        raise BadRequest(f"'furnishing' must be one of {', '.join(FURNISHINGS)}")

    area_slug = (body.get("area") or "").strip() or None
    area = None
    if area_slug:
        area = query_one("SELECT slug, name, listing_count, median_rent, by_layout FROM areas "
                         "WHERE city_slug = ? AND slug = ?", (city_slug, area_slug))
        if not area:
            raise BadRequest(f"Unknown area '{area_slug}' in {city_slug}")

    try:
        result = predictor.estimate(city_slug, area_slug, bhk, size, ptype, furnishing)
    except predictor.ModelUnavailable as e:
        return jsonify(error=str(e)), 503

    bucket = "5+" if bhk >= 5 else str(int(bhk))
    comparable = None
    if area:
        match = next((b for b in area["by_layout"] if b["bhk"] == bucket), None)
        comparable = {"area": area["name"], "bhk": bucket,
                      "listings": match["count"] if match else 0,
                      "median_rent": match["median_rent"] if match else None}
    result["input"] = {"city": city_slug, "area": area_slug, "bhk": bhk, "size_sqft": size,
                       "property_type": ptype, "furnishing": furnishing}
    result["comparable"] = comparable
    return jsonify(result)


# ---------- photos ----------

@bp.get("/images/<path:filename>")
def image(filename):
    folder = Path(current_app.config["IMAGE_DIR"])
    response = send_from_directory(folder, filename, max_age=7 * 24 * 3600)
    return response
