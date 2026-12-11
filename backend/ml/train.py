"""Train the rent estimator on every listing in the database.   Usage:  python -m ml.train

Model: gradient-boosted trees on log(rent).
  - area is target-encoded (learns each area's price level; unseen areas fall back
    to the overall mean), so new cities need no code changes
  - city, property type and furnishing are one-hot encoded
  - bhk and size are numeric; missing values are allowed
The saved bundle includes test-set metrics and a typical error band for ranges.
"""
from __future__ import annotations

import sqlite3
import sys
import time

import joblib
import numpy as np
import pandas as pd
from sklearn.compose import ColumnTransformer
from sklearn.ensemble import HistGradientBoostingRegressor
from sklearn.metrics import mean_absolute_error, mean_absolute_percentage_error, r2_score
from sklearn.model_selection import KFold, train_test_split
from sklearn.pipeline import Pipeline
from sklearn.preprocessing import OneHotEncoder, TargetEncoder

from etl.common import DATA_DIR

DB_PATH = DATA_DIR / "roomfinder.db"
MODEL_PATH = DATA_DIR / "models" / "rent_model.joblib"

CATEGORICAL = ["city_slug", "property_type", "furnishing"]
NUMERIC = ["bhk", "size_sqft"]
FEATURES = ["area_key", *CATEGORICAL, *NUMERIC]


def features(df: pd.DataFrame) -> pd.DataFrame:
    out = pd.DataFrame({
        "area_key": df["city_slug"] + "/" + df["area_slug"],
        "city_slug": df["city_slug"],
        "property_type": df["property_type"].fillna("Other"),
        "furnishing": df["furnishing"].fillna("Unknown"),
        "bhk": pd.to_numeric(df["bhk"], errors="coerce"),
        "size_sqft": pd.to_numeric(df["size_sqft"], errors="coerce"),
    })
    return out[FEATURES]


def make_pipeline() -> Pipeline:
    pre = ColumnTransformer([
        ("area", TargetEncoder(target_type="continuous", cv=KFold(5, shuffle=True, random_state=0)), ["area_key"]),
        ("cat", OneHotEncoder(handle_unknown="ignore", min_frequency=5), CATEGORICAL),
        ("num", "passthrough", NUMERIC),
    ])
    model = HistGradientBoostingRegressor(max_iter=500, learning_rate=0.05, max_leaf_nodes=31,
                                          l2_regularization=1.0, random_state=0)
    return Pipeline([("pre", pre), ("model", model)])


def main():
    con = sqlite3.connect(DB_PATH)
    df = pd.read_sql("SELECT city_slug, area_slug, property_type, furnishing, bhk, size_sqft, rent FROM listings", con)
    X, y = features(df), np.log(df["rent"].astype(float))

    X_tr, X_te, y_tr, y_te = train_test_split(X, y, test_size=0.2, random_state=42, stratify=X["city_slug"])
    pipe = make_pipeline().fit(X_tr, y_tr)
    pred_log = pipe.predict(X_te)
    pred, actual = np.exp(pred_log), np.exp(y_te)
    resid = y_te - pred_log

    metrics = {
        "mae": float(mean_absolute_error(actual, pred)),
        "mape": float(mean_absolute_percentage_error(actual, pred)),
        "r2_log": float(r2_score(y_te, pred_log)),
        "n_train": int(len(X_tr)),
        "n_test": int(len(X_te)),
        "per_city_mape": {c: float(mean_absolute_percentage_error(actual[m], pred[m]))
                          for c in sorted(X_te["city_slug"].unique()) for m in [(X_te["city_slug"] == c).values]},
    }
    # 80% of real rents fell inside [estimate * low, estimate * high] on the test set.
    band = {"low": float(np.exp(np.quantile(resid, 0.10))), "high": float(np.exp(np.quantile(resid, 0.90)))}

    print(f"Test MAE ₹{metrics['mae']:,.0f} | MAPE {metrics['mape']:.1%} | R² (log) {metrics['r2_log']:.3f}")
    for c, v in metrics["per_city_mape"].items():
        print(f"  {c:10} MAPE {v:.1%}")
    print(f"  80% band: x{band['low']:.2f} .. x{band['high']:.2f}")

    final = make_pipeline().fit(X, y)  # refit on all data for serving
    MODEL_PATH.parent.mkdir(parents=True, exist_ok=True)
    joblib.dump({"pipeline": final, "metrics": metrics, "band": band, "features": FEATURES,
                 "trained_at": time.strftime("%Y-%m-%dT%H:%M:%S")}, MODEL_PATH, compress=3)
    print(f"Saved {MODEL_PATH} ({MODEL_PATH.stat().st_size / 1e6:.1f} MB)")


if __name__ == "__main__":
    sys.stdout.reconfigure(encoding="utf-8")
    main()
