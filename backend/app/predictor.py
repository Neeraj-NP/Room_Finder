"""Loads the trained rent model (data/models/rent_model.joblib) once and serves estimates."""
from __future__ import annotations

import threading
from pathlib import Path

import pandas as pd
from flask import current_app

_lock = threading.Lock()
_cache: dict[str, dict] = {}


class ModelUnavailable(RuntimeError):
    pass


def get_bundle() -> dict:
    path = current_app.config["MODEL_PATH"]
    if path not in _cache:
        with _lock:
            if path not in _cache:
                if not Path(path).exists():
                    raise ModelUnavailable("Rent model not trained. Run:  cd backend && python -m ml.train")
                import joblib
                _cache[path] = joblib.load(path)
    return _cache[path]


def estimate(city_slug: str, area_slug: str | None, bhk: float, size_sqft: float | None,
             property_type: str, furnishing: str | None) -> dict:
    bundle = get_bundle()
    X = pd.DataFrame([{
        "area_key": f"{city_slug}/{area_slug or ''}",
        "city_slug": city_slug,
        "property_type": property_type or "Other",
        "furnishing": furnishing or "Unknown",
        "bhk": float(bhk),
        "size_sqft": float(size_sqft) if size_sqft else float("nan"),
    }])[bundle["features"]]
    import numpy as np
    value = float(np.exp(bundle["pipeline"].predict(X)[0]))

    def round_to(v, step=500):
        return int(round(v / step) * step)

    return {
        "estimate": round_to(value),
        "low": round_to(value * bundle["band"]["low"]),
        "high": round_to(value * bundle["band"]["high"]),
        "model": {"trained_at": bundle["trained_at"],
                  "typical_error_pct": round(bundle["metrics"]["mape"] * 100, 1),
                  "trained_on": bundle["metrics"]["n_train"] + bundle["metrics"]["n_test"]},
    }
