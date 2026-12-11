"""Room Finder API.   Dev:  flask --app app run --debug      Prod:  gunicorn "app:create_app()" """
from __future__ import annotations

import os
from pathlib import Path

from flask import Flask, jsonify, send_from_directory
from flask_cors import CORS

ROOT = Path(__file__).resolve().parents[2]


def create_app(config: dict | None = None) -> Flask:
    app = Flask(__name__, static_folder=None)
    app.config.update(
        DB_PATH=os.environ.get("ROOMFINDER_DB", str(ROOT / "data" / "roomfinder.db")),
        MODEL_PATH=os.environ.get("ROOMFINDER_MODEL", str(ROOT / "data" / "models" / "rent_model.joblib")),
        IMAGE_DIR=str(ROOT / "data" / "raw" / "housing" / "images"),
        FRONTEND_DIST=str(ROOT / "frontend" / "dist"),
        JSON_SORT_KEYS=False,
    )
    if config:
        app.config.update(config)

    if not Path(app.config["DB_PATH"]).exists():
        raise RuntimeError(f"Database not found at {app.config['DB_PATH']}. "
                           "Build it first:  cd backend && python -m etl.build_db")

    CORS(app, resources={r"/api/*": {"origins": "*"}})

    from . import db
    from .api import bp
    db.init_app(app)
    app.register_blueprint(bp)

    @app.errorhandler(404)
    def not_found(_):
        return jsonify(error="Not found"), 404

    @app.errorhandler(500)
    def server_error(_):
        return jsonify(error="Internal server error"), 500

    # Serve the built React app (frontend/dist) so one process can host everything.
    dist = Path(app.config["FRONTEND_DIST"])
    if dist.exists():
        @app.get("/", defaults={"path": ""})
        @app.get("/<path:path>")
        def frontend(path):
            if path.startswith("api/"):
                return jsonify(error="Not found"), 404
            if path and (dist / path).is_file():
                return send_from_directory(dist, path)
            return send_from_directory(dist, "index.html")

    return app
