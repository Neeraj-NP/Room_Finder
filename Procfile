release: cd backend && python -m etl.build_db && python -m ml.train
web: gunicorn --chdir backend "app:create_app()"
