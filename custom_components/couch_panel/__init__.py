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
        ready = await hass.async_add_executor_job(_frontend_ready)
        if ready:
            # Cache headers stay off: the viewer page must update with the integration.
            await hass.http.async_register_static_paths(
                [StaticPathConfig(STATIC_URL, str(FRONTEND_DIR), cache_headers=False)]
            )
        hass.http.register_view(CouchPanelManifestView(str(integration.version), ready))
        hass.data[DATA_REGISTERED] = True
    return True


async def async_unload_entry(hass: HomeAssistant, entry: ConfigEntry) -> bool:
    """HTTP routes cannot be removed; the manifest view reports the entry state instead."""
    return True


def _frontend_ready() -> bool:
    return (FRONTEND_DIR / "viewer.html").is_file() and (FRONTEND_DIR / "bridge.js").is_file()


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
