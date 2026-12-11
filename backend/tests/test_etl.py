import pytest

from etl.common import clean_name, is_valid, normalize_furnishing, normalize_type, parse_layout, parse_money, slugify
from etl.sources.housing_scrape import _floor


@pytest.mark.parametrize("text,expected", [
    ("22,000", 22000), ("₹22,000", 22000), ("1.5 Lacs", 150000),
    ("11,000Access Zero Brokerage Properties", 11000), ("1.5 LacsAccess Zero", 150000),
    ("2 Lac(Negotiable)Access", 200000), ("No ChargeAccess Zero", 0),
    ("None", None), ("undefined", None), ("", None), (None, None),
])
def test_parse_money(text, expected):
    assert parse_money(text) == expected


@pytest.mark.parametrize("text,expected", [
    ("3 BHK Flat for rent", ("3 BHK", 3.0)), ("2.5 BHK Flat", ("2.5 BHK", 2.5)),
    ("1 RK Independent House", ("1 RK", 1.0)), ("2 BH Independent House", ("2 BHK", 2.0)),
    ("Studio for rent", (None, None)),
])
def test_parse_layout(text, expected):
    assert parse_layout(text) == expected


@pytest.mark.parametrize("text,expected", [
    ("10 of 15 floors", ("10", 15)), ("Ground Floor of 4 floors", ("Ground", 4)),
    ("null of 3 floors", (None, 3)), ("undefined", (None, None)), ("7", ("7", None)),
])
def test_floor(text, expected):
    assert _floor(text) == expected


def test_names_and_types():
    assert clean_name("  mayur   vihar phase 1 ") == "Mayur Vihar Phase 1"
    assert clean_name("DLF Phase 2") == "DLF Phase 2"
    assert clean_name("undefined") is None
    assert slugify("Kalyanpur (West)") == "kalyanpur-west"
    assert normalize_type("Independent Builder Floor") == "Independent Floor"
    assert normalize_type("Spaceship") == "Other"
    assert normalize_furnishing("Un-furnished") == "Unfurnished"


def test_is_valid():
    ok = {"city": "Delhi", "area": "Saket", "rent": 20000, "size_sqft": 900}
    assert is_valid(ok)
    assert not is_valid({**ok, "rent": 500})
    assert not is_valid({**ok, "rent": 5_000_000})
    assert not is_valid({**ok, "size_sqft": 10})          # absurd size
    assert not is_valid({**ok, "rent": 900_000, "size_sqft": 900})  # ₹1000/sqft
    assert not is_valid({**ok, "area": None})
