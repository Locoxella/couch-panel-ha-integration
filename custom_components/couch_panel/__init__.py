"""Couch Panel: remote-friendly Home Assistant dashboards on TVs."""

from __future__ import annotations

from pathlib import Path

from aiohttp import web
from homeassistant.components.http import HomeAssistantView, StaticPathConfig
from homeassistant.config_entries import ConfigEntry
from homeassistant.core import HomeAssistant, callback
from homeassistant.loader import async_get_integration

from .const import API_VERSION, DATA_REGISTERED, DOMAIN, MANIFEST_URL, STATIC_URL, VIEWER_PATH

FRONTEND_DIR = Path(__file__).parent / "frontend"


async def async_setup_entry(hass: HomeAssistant, entry: ConfigEntry) -> bool:
    """Serve the TV viewer and the discovery manifest."""
    if not hass.data.get(DATA_REGISTERED):
        integration = await async_get_integration(hass, DOMAIN)
        page = await hass.async_add_executor_job(_read_viewer_page)
        ready = page is not None
        if page is not None:
            # Assets are versioned by query string; the page itself is never cached.
            await hass.http.async_register_static_paths(
                [StaticPathConfig(STATIC_URL, str(FRONTEND_DIR), cache_headers=False)]
            )
            hass.http.register_view(CouchPanelViewerView(page))
        hass.http.register_view(CouchPanelManifestView(str(integration.version), ready))
        hass.data[DATA_REGISTERED] = True
    return True


async def async_unload_entry(hass: HomeAssistant, entry: ConfigEntry) -> bool:
    """HTTP routes cannot be removed; the manifest view reports the entry state instead."""
    return True


def _read_viewer_page() -> str | None:
    if not (FRONTEND_DIR / "bridge.js").is_file():
        return None
    try:
        return (FRONTEND_DIR / "viewer.html").read_text(encoding="utf-8")
    except FileNotFoundError:
        return None


class CouchPanelViewerView(HomeAssistantView):
    """The TV viewer page. TVs cache aggressively, so it is always revalidated."""

    url = VIEWER_PATH
    name = "couch_panel:viewer"
    requires_auth = False

    def __init__(self, page: str) -> None:
        """Store the page read at setup."""
        self._page = page

    @callback
    def get(self, request: web.Request) -> web.Response:
        """Return the viewer page."""
        return web.Response(
            text=self._page, content_type="text/html", headers={"Cache-Control": "no-cache"}
        )


class CouchPanelManifestView(HomeAssistantView):
    """Public, secret-free manifest the TV app uses to detect this integration."""

    url = MANIFEST_URL
    name = "api:couch_panel:manifest"
    requires_auth = False

    def __init__(self, version: str, ready: bool) -> None:
        """Store the version reported to the TV app."""
        self._version = version
        self._ready = ready

    @callback
    def get(self, request: web.Request) -> web.Response:
        """Return the manifest, or 404 while the integration is not set up."""
        hass: HomeAssistant = request.app["hass"]
        if not hass.config_entries.async_loaded_entries(DOMAIN):
            return self.json_message("Couch Panel is not set up", status_code=404)
        response = self.json(
            {
                "name": "Couch Panel",
                "domain": DOMAIN,
                "version": self._version,
                "api": API_VERSION,
                "ready": self._ready,
                "viewer": VIEWER_PATH,
            }
        )
        response.headers["Access-Control-Allow-Origin"] = "*"
        response.headers["Cache-Control"] = "no-store"
        return response
