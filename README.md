# Couch Panel for Home Assistant

![Couch Panel icon](custom_components/couch_panel/brand/icon.png)

Companion integration for the Couch Panel TV app. It lets a TV show a Home
Assistant dashboard and drive it with the TV remote: the arrow keys move between
buttons and tiles, a short OK press taps, and holding OK runs the hold action.

[![Open your Home Assistant instance and open this repository in the Marketplace.](https://my.home-assistant.io/badges/hacs_repository.svg)](https://my.home-assistant.io/redirect/marketplace_repository/?owner=Locoxella&repository=couch-panel-ha-integration&category=integration)
[![Open your Home Assistant instance and start setting up Couch Panel.](https://my.home-assistant.io/badges/config_flow_start.svg)](https://my.home-assistant.io/redirect/config_flow_start/?domain=couch_panel)

![A dashboard driven with the TV remote: tiles, a light's details and tab switching](docs/images/dashboard.gif)

The [user guide](docs/user-guide.md) walks through setup, sign-in, settings and
the remote buttons with screenshots.

| First launch | Settings |
| --- | --- |
| ![Choosing a Home Assistant server](docs/images/setup-server.gif) | ![Choosing the dashboard and appearance](docs/images/settings.gif) |

## How it works

The integration adds public, secret-free resources to Home Assistant's own
web server:

| Path | Purpose |
| --- | --- |
| `/couch_panel/manifest.json` | Detects the integration and version. |
| `/couch_panel/viewer` | The viewer page the TV opens, always revalidated. |
| `/couch_panel/static/` | Versioned viewer and remote-control scripts. |

The viewer is served by Home Assistant, so it can show your dashboard in the
same origin and add remote-control navigation to it. Sign-in, multi-factor
authentication and permissions are Home Assistant's own; the integration never
sees your password or tokens.

After you sign in on the TV, a settings screen lets you choose:

- **Dashboard** to show.
- **Appearance**: automatic, dark or light.
- **Navigation**: kiosk (default) keeps the remote inside the chosen dashboard
  using Home Assistant's kiosk mode; full shows the sidebar and every panel your
  user can open.
- **OK on a tile**: run the icon action (usually toggle) or the card action
  (usually more info).

Press 🔵 Blue at any time to reopen the settings, 🔴 Red to reload, CH +/−
to switch dashboard tabs, and Back to close dialogs, go back, or leave the app.
Holding OK on a tile without a hold action runs its other action, usually
opening its details.

## Installation

The Couch Panel TV app shows a QR code that opens the first link below on your
phone.

1. Open the repository in the Marketplace (or HACS) with the first button above
   and download it.
2. Restart Home Assistant.
3. Add the integration with the second button above, or from **Settings >
   Devices & services**.

The TV detects the integration within a few seconds and continues with sign-in.

### Manual installation

Download `couch_panel.zip` from the latest release, extract it into
`config/custom_components/couch_panel/`, restart Home Assistant, and add the
integration.

## Network and security

- The TV must reach Home Assistant on your local network. Plain HTTP is accepted
  only for private network addresses; use HTTPS everywhere else.
- The integration exposes only static files and a version manifest. Everything
  else still requires a signed-in Home Assistant user.
- Report vulnerabilities as described in [SECURITY.md](SECURITY.md).

## Development

```bash
npm ci
npm test
npm run typecheck
npm run build          # writes custom_components/couch_panel/frontend/
uv sync
uv run ruff check . && uv run ruff format --check .
uv run pytest
```

Releases are cut by bumping the version in
`custom_components/couch_panel/manifest.json`, `package.json` and
`pyproject.toml` in a pull request. When it merges, the release workflow tags
`vX.Y.Z` and attaches `couch_panel.zip`.

## License

Apache License 2.0; see [LICENSE](LICENSE) and [NOTICE](NOTICE).

Couch Panel is an independent project and is not affiliated with, endorsed by,
or sponsored by Home Assistant, the Open Home Foundation, or Samsung.

## Icon

The icon is in `custom_components/couch_panel/brand/`, which Home Assistant
2026.3 and later use for custom integrations. Its source is
[`assets/icon.svg`](assets/icon.svg); regenerate the PNGs with:

```bash
cd custom_components/couch_panel/brand
for size in 256:icon 512:icon@2x; do
  magick -background none -density 300 ../../../assets/icon.svg \
    -resize "${size%%:*}x${size%%:*}" -depth 8 -strip "${size#*:}.png"
done
```
