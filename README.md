# Room Finder

Room Finder shows what rooms cost in each area of a city: listings, area-by-area rent statistics, a rent map and a fair-rent estimator.

It currently covers **Lucknow, Noida and Delhi**: about 22,600 rental listings across about 985 areas. Adding a city means adding one data source module (see [Adding a city](#adding-a-city)).

## Features

- **Search and filters**: by city, area, keyword, budget, BHK, property type, furnishing and photos, with sorting and pages. Filters live in the URL, so searches can be shared.
- **Area pages**: one for every area, showing
  - median rent, rent range and rent per sq.ft
  - comparison with the city median
  - rent by BHK, the rent distribution, and breakdowns by property type and furnishing
  - amenities mentioned in listings, nearby areas and areas with similar rents
- **City pages**: a sortable, filterable table of every area, plus the rent map.
- **Listing pages**: photos, deposit, brokerage, floor, amenities and similar rooms. Each one also says how its rent compares with the area median.
- **Rent estimate**: a model trained on all listings gives an estimate and a likely range for a given area, BHK, size, type and furnishing.
- **Rent map**: every area drawn as a circle, coloured by median rent and sized by listing count.

## Tech stack

| Part | Tech |
|---|---|
| Frontend | React 19, Vite, React Router, Leaflet (OpenStreetMap tiles) |
| Backend | Flask, SQLite (read-only at runtime) |
| Data pipeline | Python and pandas, in `backend/etl/` |
| Rent model | scikit-learn gradient boosting, in `backend/ml/` |

## Project layout

```
backend/
  app/            Flask API: create_app(), routes in api.py, model loading in predictor.py
  etl/            builds data/roomfinder.db from the raw sources
    sources/      one module per data source
    build_db.py   cleans and checks listings, computes area and city stats, writes SQLite
    geocode_areas.py  looks up area coordinates once (OpenStreetMap Nominatim, cached)
  ml/train.py     trains and evaluates the rent model, then saves data/models/rent_model.joblib
  tests/          pytest suite for the API and the parsing helpers
frontend/         React app (src/pages, src/components)
data/
  raw/housing/    housing.com scrape for Lucknow and Noida (CSVs and photos)
  raw/openml_delhi/  OpenML "New Delhi Rental Listings" (CC0)
  geocode/areas.json cached coordinates for areas whose listings have none
  roomfinder.db   generated, not committed
  models/         generated, not committed
```

## Getting started

You need Python 3.11+ and Node 20+. On Windows, use `py` in place of `python3` and `.venv\Scripts\activate` in place of `source .venv/bin/activate`.

```bash
# 1. Backend: install, build the database, train the model
cd backend
python3 -m venv .venv
source .venv/bin/activate
pip install -r requirements-dev.txt
python -m etl.build_db        # about 10 s; writes data/roomfinder.db
python -m ml.train            # about 20 s; writes data/models/rent_model.joblib
flask --app app run --debug   # API on http://127.0.0.1:5000

# 2. Frontend, in a second terminal
cd frontend
npm install
npm run dev                   # http://localhost:5173 (sends /api requests to Flask)
```

Run the tests with `cd backend && pytest`. They need the database and the model built first.

### Production

Run `npm run build` in `frontend/`. Flask then serves `frontend/dist` as well as the API, so one process runs the whole site:

```bash
gunicorn --chdir backend "app:create_app()"   # Linux/macOS; on Windows, run `flask --app app run`
```

The `Procfile` builds the database and the model at release time on Heroku-style hosts.

## API

All routes are under `/api` and return JSON. A bad parameter returns `400 {"error": "..."}`.

| Route | Purpose |
|---|---|
| `GET /api/meta` | Totals, filter options, model accuracy |
| `GET /api/cities` | Cities with listing counts and median rent |
| `GET /api/cities/<city>` | City stats and its top areas |
| `GET /api/cities/<city>/areas?q=&sort=listings\|rent_asc\|rent_desc\|name&min_listings=` | Every area in a city |
| `GET /api/areas/<city>/<area>` | Area stats, breakdowns, amenities, nearby areas and areas with similar rents |
| `GET /api/listings?city=&area=&q=&min_rent=&max_rent=&bhk=1,2,5%2B&type=&furnishing=&has_photo=1&sort=&page=&limit=` | Listing search |
| `GET /api/listings/<id>` | One listing, its area comparison and similar listings |
| `GET /api/suggest?q=` | Search-box suggestions (cities and areas) |
| `GET /api/map/areas?city=` | Areas with coordinates, for the map |
| `POST /api/predict` `{city, area?, bhk, size_sqft?, property_type?, furnishing?}` | Rent estimate with a likely range |

## Data

| Source | Cities | Licence | Notes |
|---|---|---|---|
| housing.com listings scraped for the original version of this project | Lucknow, Noida | Scraped data; housing.com's terms apply | Richest data: photos, deposit, brokerage, amenities |
| [OpenML 43837: New Delhi Rental Listings](https://www.openml.org/d/43837) | Delhi | CC0 (public domain) | Has coordinates, but no furnishing or photos |

**Cleaning rules** (in `etl/common.py`): rents must be ₹1k–₹10L a month, sizes 80–20,000 sq.ft, and rent at most ₹500 per sq.ft. Names are normalised, placeholder values such as "Not Found" are dropped, and image URLs shared by several listings are treated as placeholders.

**Map coordinates:** Delhi areas use the median of their listings' coordinates. Lucknow and Noida listings have none, so `geocode_areas.py` looked up each area's centre once and cached the result in `data/geocode/areas.json`. Those points are approximate, and the map says so. 42 Lucknow areas (about 400 listings, including Vrindavan Yojana) aren't in OpenStreetMap under their listing names. They still have area pages but don't appear on the map. To place one, edit its entry in `data/geocode/areas.json` (`"lucknow/<area-slug>": {"lat": ..., "lng": ...}`) and rebuild.

**Before a public launch:** the housing.com data and photos were scraped and the photos are copyrighted. For anything beyond a demo, replace them with licensed or user-submitted listings.

## Rent model

`ml/train.py` trains a gradient-boosted model on log(rent). Its inputs are:
- the area, target-encoded, so an area the model hasn't seen falls back to the city level
- city, property type and furnishing
- BHK and size

It is scored on a held-out 20% of listings. Current results: the average error is about 21% (14% in Noida, 22% in Delhi, 27% in Lucknow), and 8 in 10 real rents fall inside the range it reports. The figures are printed on every training run.

## Adding a city

1. Put the raw file in `data/raw/<source>/`.
2. Write `backend/etl/sources/<source>.py` with a `NAME` and a `load()` that yields dicts using the fields in `etl/common.LISTING_FIELDS`. At minimum: `id`, `city`, `area`, `title`, `property_type`, `rent`; ideally `bhk`, `size_sqft`, `furnishing`, `lat`/`lng`.
3. Add the module to `SOURCES` in `etl/build_db.py`, and the city's state and centre to `CITY_INFO`.
4. Run `python -m etl.build_db`, then `python -m etl.geocode_areas` if the listings have no coordinates, then `python -m etl.build_db` again and `python -m ml.train`.

The API, the frontend and the model need no changes.
