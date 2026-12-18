"""The test settings on a real PostgreSQL database, for what SQLite can't show: row locks
(select_for_update) and requests racing each other. CI runs the whole suite with these.

    DATABASE_URL=postgres://user:pass@localhost:5432/ils pytest --ds=config.settings.ci_postgres
"""

from .base import env
from .test import *  # noqa: F403

DATABASES = {"default": env.db("DATABASE_URL")}
