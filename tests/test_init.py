"""Tests for setup and the TV discovery endpoints."""

from pathlib import Path

from homeassistant.core import HomeAssistant
from homeassistant.setup import async_setup_component
from pytest_homeassistant_custom_component.common import MockConfigEntry
from pytest_homeassistant_custom_component.typing import ClientSessionGenerator

from custom_components.couch_panel.const import DOMAIN, MANIFEST_URL, VIEWER_PATH


async def _setup(hass: HomeAssistant) -> MockConfigEntry:
    assert await async_setup_component(hass, "http", {})
    entry = MockConfigEntry(domain=DOMAIN, title="Couch Panel")
    entry.add_to_hass(hass)
    assert await hass.config_entries.async_setup(entry.entry_id)
    await hass.async_block_till_done()
    return entry


async def test_manifest_is_public_and_versioned(
    hass: HomeAssistant, hass_client_no_auth: ClientSessionGenerator, frontend_dir: Path
) -> None:
    await _setup(hass)
    client = await hass_client_no_auth()

    response = await client.get(MANIFEST_URL)

    assert response.status == 200
    assert response.headers["Access-Control-Allow-Origin"] == "*"
    body = await response.json()
    assert body == {
        "name": "Couch Panel",
        "domain": DOMAIN,
        "version": "0.1.0",
        "api": 1,
        "ready": True,
        "viewer": VIEWER_PATH,
    }


async def test_viewer_is_served_without_long_caching(
    hass: HomeAssistant, hass_client_no_auth: ClientSessionGenerator, frontend_dir: Path
) -> None:
    await _setup(hass)
    client = await hass_client_no_auth()

    response = await client.get(VIEWER_PATH)

    assert response.status == 200
    assert await response.text() == "/* viewer.html */"
    assert "max-age" not in response.headers.get("Cache-Control", "")


async def test_manifest_reports_missing_entry(
    hass: HomeAssistant, hass_client_no_auth: ClientSessionGenerator, frontend_dir: Path
) -> None:
    entry = await _setup(hass)
    assert await hass.config_entries.async_unload(entry.entry_id)
    client = await hass_client_no_auth()

    response = await client.get(MANIFEST_URL)

    assert response.status == 404


async def test_frontend_missing_is_reported(
    hass: HomeAssistant, hass_client_no_auth: ClientSessionGenerator, frontend_dir: Path
) -> None:
    (frontend_dir / "bridge.js").unlink()
    await _setup(hass)
    client = await hass_client_no_auth()

    body = await (await client.get(MANIFEST_URL)).json()

    assert body["ready"] is False
    assert (await client.get(VIEWER_PATH)).status == 404
