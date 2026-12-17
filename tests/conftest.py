"""Shared fixtures."""

from pathlib import Path

import pytest

import custom_components.couch_panel as couch_panel


@pytest.fixture(autouse=True)
def auto_enable_custom_integrations(enable_custom_integrations: None) -> None:
    """Load custom_components/ in every test."""


@pytest.fixture
def frontend_dir(tmp_path: Path, monkeypatch: pytest.MonkeyPatch) -> Path:
    """A built frontend, independent of whether `npm run build` ran."""
    for name in ("viewer.html", "viewer.js", "viewer.css", "bridge.js"):
        (tmp_path / name).write_text(f"/* {name} */")
    monkeypatch.setattr(couch_panel, "FRONTEND_DIR", tmp_path)
    return tmp_path
