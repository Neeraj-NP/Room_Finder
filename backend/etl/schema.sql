-- Room Finder database. Built from scratch by `python -m etl.build_db`.

CREATE TABLE cities (
    slug           TEXT PRIMARY KEY,
    name           TEXT NOT NULL,
    state          TEXT,
    listing_count  INTEGER NOT NULL,
    area_count     INTEGER NOT NULL,
    median_rent    INTEGER,
    median_rent_per_sqft REAL,
    lat            REAL,
    lng            REAL,
    sources        TEXT            -- JSON list of source names
);

CREATE TABLE areas (
    city_slug      TEXT NOT NULL REFERENCES cities(slug),
    slug           TEXT NOT NULL,
    name           TEXT NOT NULL,
    listing_count  INTEGER NOT NULL,
    median_rent    INTEGER,
    avg_rent       INTEGER,
    min_rent       INTEGER,
    max_rent       INTEGER,
    median_size    INTEGER,
    median_rent_per_sqft REAL,
    lat            REAL,
    lng            REAL,
    geo_source     TEXT,           -- 'listings' (mean of listing coords) or 'geocoded'
    by_layout      TEXT,           -- JSON [{bhk, count, median_rent}]
    by_type        TEXT,           -- JSON [{type, count, median_rent}]
    by_furnishing  TEXT,           -- JSON [{furnishing, count, median_rent}]
    rent_histogram TEXT,           -- JSON [{from, to, count}]
    PRIMARY KEY (city_slug, slug)
);

CREATE TABLE listings (
    id             TEXT PRIMARY KEY,
    source         TEXT NOT NULL,
    source_url     TEXT,
    city           TEXT NOT NULL,
    city_slug      TEXT NOT NULL,
    area           TEXT NOT NULL,
    area_slug      TEXT NOT NULL,
    society        TEXT,
    title          TEXT NOT NULL,
    property_type  TEXT NOT NULL,
    layout         TEXT,
    bhk            REAL,
    size_sqft      INTEGER,
    carpet_sqft    INTEGER,
    rent           INTEGER NOT NULL,
    rent_per_sqft  REAL,
    deposit        INTEGER,
    maintenance    INTEGER,
    brokerage      INTEGER,
    furnishing     TEXT,
    bathrooms      INTEGER,
    balconies      INTEGER,
    floor          TEXT,
    total_floors   INTEGER,
    age_years      INTEGER,
    available_from TEXT,
    tenants        TEXT,
    facing         TEXT,
    gated          INTEGER,
    gas_pipeline   INTEGER,
    negotiable     INTEGER,
    amenities      TEXT,           -- JSON list
    lat            REAL,
    lng            REAL,
    image_url      TEXT,
    agency         TEXT,
    extra          TEXT            -- JSON object of source-specific facts
);

CREATE INDEX idx_listings_area ON listings(city_slug, area_slug);
CREATE INDEX idx_listings_rent ON listings(rent);

CREATE TABLE meta (key TEXT PRIMARY KEY, value TEXT);
