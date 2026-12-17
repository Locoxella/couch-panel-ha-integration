"""Constants for Couch Panel."""

from typing import Final

DOMAIN: Final = "couch_panel"

# Bumped only when the TV app must change how it talks to this integration.
API_VERSION: Final = 1

URL_BASE: Final = "/couch_panel"
STATIC_URL: Final = f"{URL_BASE}/static"
MANIFEST_URL: Final = f"{URL_BASE}/manifest.json"
VIEWER_PATH: Final = f"{STATIC_URL}/viewer.html"

DATA_REGISTERED: Final = f"{DOMAIN}_registered"
