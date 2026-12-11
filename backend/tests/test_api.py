"""API tests against the real built database (run `python -m etl.build_db` and `python -m ml.train` first)."""
import pytest

from app import create_app


@pytest.fixture(scope="module")
def client():
    app = create_app({"TESTING": True})
    return app.test_client()


def test_health(client):
    assert client.get("/api/health").json == {"status": "ok"}


def test_meta(client):
    data = client.get("/api/meta").json
    assert data["totals"]["cities"] == 3
    assert data["totals"]["listings"] > 20000
    assert "Apartment" in data["property_types"]


def test_cities(client):
    slugs = {c["slug"] for c in client.get("/api/cities").json}
    assert {"delhi", "lucknow", "noida"} <= slugs


def test_city_detail_and_404(client):
    city = client.get("/api/cities/lucknow").json
    assert city["name"] == "Lucknow" and city["top_areas"]
    assert client.get("/api/cities/atlantis").status_code == 404


def test_city_areas_search_and_sort(client):
    rows = client.get("/api/cities/lucknow/areas?q=gomti&sort=rent_asc").json
    assert rows and all("gomti" in r["name"].lower() for r in rows)
    rents = [r["median_rent"] for r in rows]
    assert rents == sorted(rents)
    assert client.get("/api/cities/lucknow/areas?sort=bogus").status_code == 400


def test_area_detail(client):
    area = client.get("/api/areas/lucknow/gomti-nagar").json
    assert area["name"] == "Gomti Nagar"
    assert area["listing_count"] > 100
    assert {b["bhk"] for b in area["by_layout"]} >= {"1", "2", "3"}
    assert sum(h["count"] for h in area["rent_histogram"]) == area["listing_count"]
    assert client.get("/api/areas/lucknow/nowhere").status_code == 404


def test_delhi_area_has_coordinates_and_nearby(client):
    area = client.get("/api/areas/delhi/lajpat-nagar").json
    assert area["lat"] and area["nearby"]
    assert area["nearby"][0]["distance_km"] <= area["nearby"][-1]["distance_km"]


def test_listings_filters(client):
    data = client.get("/api/listings?city=noida&bhk=2,3&max_rent=30000&furnishing=Furnished&sort=rent_asc").json
    rows = data["results"]
    assert rows and data["pagination"]["total"] >= len(rows)
    assert all(r["city_slug"] == "noida" and r["rent"] <= 30000 and r["furnishing"] == "Furnished" for r in rows)
    assert all(2 <= r["bhk"] < 4 for r in rows)
    assert [r["rent"] for r in rows] == sorted(r["rent"] for r in rows)


def test_listings_five_plus_and_pagination(client):
    data = client.get("/api/listings?bhk=5%2B&limit=5&page=2").json
    assert len(data["results"]) == 5 and all(r["bhk"] >= 5 for r in data["results"])
    assert data["pagination"]["page"] == 2


@pytest.mark.parametrize("qs", ["bhk=7", "max_rent=abc", "limit=1000", "page=0", "sort=bogus"])
def test_listings_bad_input(client, qs):
    resp = client.get(f"/api/listings?{qs}")
    assert resp.status_code == 400 and "error" in resp.json


def test_listings_text_search_is_literal(client):
    assert client.get("/api/listings?q=%25").json["pagination"]["total"] == 0


def test_listing_detail(client):
    first = client.get("/api/listings?city=lucknow&has_photo=1&limit=1").json["results"][0]
    item = client.get(f"/api/listings/{first['id']}").json
    assert item["id"] == first["id"]
    assert isinstance(item["amenities"], list)
    assert item["area_stats"]["name"] == item["area"]
    assert all(s["id"] != item["id"] for s in item["similar"])
    assert client.get("/api/listings/nope").status_code == 404


def test_local_image_served(client):
    first = client.get("/api/listings?city=lucknow&has_photo=1&limit=1").json["results"][0]
    assert first["image_url"].startswith("/api/images/")
    resp = client.get(first["image_url"])
    assert resp.status_code == 200 and resp.mimetype == "image/jpeg"
    assert client.get("/api/images/../roomfinder.db").status_code == 404


def test_suggest(client):
    data = client.get("/api/suggest?q=sector 13").json
    assert data["areas"] and all("sector 13" in a["name"].lower() for a in data["areas"])
    assert client.get("/api/suggest?q=a").json == {"cities": [], "areas": []}


def test_map_areas(client):
    rows = client.get("/api/map/areas?city=delhi").json
    assert len(rows) > 500 and all(r["lat"] is not None for r in rows)


def test_predict(client):
    resp = client.post("/api/predict", json={"city": "noida", "area": "sector-137", "bhk": 2,
                                             "size_sqft": 1000, "property_type": "Apartment",
                                             "furnishing": "Semi-Furnished"})
    data = resp.json
    assert resp.status_code == 200
    assert data["low"] <= data["estimate"] <= data["high"]
    assert 10_000 < data["estimate"] < 60_000
    assert data["comparable"]["listings"] > 0


def test_predict_bigger_costs_more(client):
    base = {"city": "delhi", "area": "lajpat-nagar", "property_type": "Apartment"}
    small = client.post("/api/predict", json={**base, "bhk": 1, "size_sqft": 500}).json["estimate"]
    large = client.post("/api/predict", json={**base, "bhk": 4, "size_sqft": 2500}).json["estimate"]
    assert large > small


@pytest.mark.parametrize("body,msg", [
    ({}, "city"),
    ({"city": "atlantis", "bhk": 2}, "Unknown city"),
    ({"city": "delhi"}, "bhk"),
    ({"city": "delhi", "bhk": 2, "size_sqft": 5}, "size_sqft"),
    ({"city": "delhi", "bhk": 2, "area": "nowhere"}, "Unknown area"),
    ({"city": "delhi", "bhk": 2, "furnishing": "Luxury"}, "furnishing"),
])
def test_predict_validation(client, body, msg):
    resp = client.post("/api/predict", json=body)
    assert resp.status_code == 400 and msg in resp.json["error"]


def test_listings_include_area_median(client):
    row = client.get("/api/listings?city=lucknow&area=gomti-nagar&limit=1").json["results"][0]
    area = client.get("/api/areas/lucknow/gomti-nagar").json
    assert row["area_median_rent"] == area["median_rent"]
    assert row["area_listing_count"] == area["listing_count"]


def test_listings_by_ids(client):
    ids = [r["id"] for r in client.get("/api/listings?limit=3").json["results"]]
    data = client.get(f"/api/listings?ids={','.join(ids + ['missing'])}").json
    assert sorted(r["id"] for r in data["results"]) == sorted(ids)
    assert client.get("/api/listings?ids=" + ",".join(["x"] * 101)).status_code == 400
