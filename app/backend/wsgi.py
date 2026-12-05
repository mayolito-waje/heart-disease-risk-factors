"""Production WSGI entry point for gunicorn on Render."""

from app import app, init_db

# Idempotent; creates app/data/simulations.db and the history table before
# gunicorn forks its workers.
init_db()

__all__ = ["app"]
