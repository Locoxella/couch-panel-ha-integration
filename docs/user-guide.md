# Couch Panel user guide

Couch Panel shows a Home Assistant dashboard on a Samsung TV and lets you use it
with the TV remote. It has two parts:

- **Couch Panel for Home Assistant**, the TV app.
- **The Couch Panel integration**, a free companion you add to Home Assistant
  once. It serves the viewer page and the remote-control layer.

The screenshots and animations in this guide were recorded on a demo Home
Assistant using only the remote keys.

## Before you start

- A Samsung TV with Tizen 6.0 (2021 models) or newer.
- Home Assistant on the same local network as the TV.
- A phone signed in to your Home Assistant, to add the companion integration.
- A Home Assistant user for the TV. A dedicated non-administrator user is a good
  idea for a shared screen.

## 1. Choose your Home Assistant

When the app starts for the first time it searches your network for Home
Assistant and lists what it finds. Press OK on your server.

If your server is not listed, select **Search again**, or type its address in
**Or enter its address**, for example `homeassistant.local:8123` or
`192.168.1.10:8123`, and select **Connect**. Plain `http://` addresses are
accepted only on private networks; any other server needs `https://`.

![Choosing a Home Assistant server with the remote](images/setup-server.gif)

## 2. Add the companion integration

If the integration is not installed yet, the TV shows two QR codes. Scan them
in order with your phone:

1. **Download it, then restart Home Assistant.** Opens the integration in the
   Home Assistant Marketplace (HACS). Download it, then restart Home Assistant.
2. **Add the Couch Panel integration.** Opens **Settings > Devices & services**
   with Couch Panel ready to add. Confirm it.

The TV keeps waiting and continues on its own a few seconds after the
integration is added. Select **Choose another server** to go back.

![The TV waiting for the companion integration, with two QR codes](images/02-companion-qr.png)

## 3. Sign in

Home Assistant's own sign-in page opens. Couch Panel never sees your password or
tokens.

1. With the **Username** field selected, press OK to open the on-screen
   keyboard and type your user name.
2. Press the keyboard's **Done** key. The ring moves to **Password**.
3. Press OK, type the password and press **Done**.
4. Move down to **Log in** and press OK.

If your user has multi-factor authentication, the code field opens the numeric
keypad. Keep **Keep me logged in** checked so the TV stays signed in.

![Signing in to Home Assistant with the TV remote](images/sign-in.gif)

## 4. Choose your settings

After the first sign-in the settings screen opens. Use ▲ ▼ to choose a setting,
◀ ▶ to change it, and OK to confirm.

- **Dashboard:** any dashboard your user can open.
- **Appearance:** automatic (follows Home Assistant), dark or light.
- **Navigation:** **kiosk** (default) keeps the remote inside the chosen
  dashboard and hides the sidebar. **Full** shows the sidebar and every panel
  your user can open.
- **OK on a tile:** **icon action** (usually toggle) or **card action** (usually
  more information). Holding OK does the other one.

Select **Open dashboard** to start. The settings are stored on the TV, so each
TV can show a different dashboard.

![Choosing the dashboard, appearance and navigation mode](images/settings.gif)

## 5. Use the dashboard

A yellow ring marks the selected button or card. Move it with the arrows and
press OK to use it.

![Moving between tiles, opening a light's details and switching dashboard tabs](images/dashboard.gif)

| Remote button | What it does |
| --- | --- |
| ▲ ▼ ◀ ▶ | Move the ring to the nearest button or card. |
| OK, short press | Tap (see **OK on a tile**). |
| OK, hold | Hold action; on a tile, its other action. |
| Back | Close the window, go back, or leave. |
| CH + / CH − | Previous or next dashboard tab. |
| 🔵 Blue | Open the Couch Panel settings. |
| 🔴 Red | Reload the dashboard. |

A short OK on a tile card runs its icon action (usually toggle), or the card
action if you changed **OK on a tile**. Holding OK runs the card's hold action;
a tile without one runs the other action instead, usually opening its details.
The ring fills while you hold.

Windows that open over the dashboard, such as a light's details, get their own
ring. Press Back to close them; the ring returns to the card you came from.

![The details window of a light, with the ring on its controls](images/07-more-info.png)

### Changing the settings later

Press 🔵 Blue at any time. Press Back to close the settings without changes.

![Reopening the settings with the blue button](images/blue-settings.gif)

### Leaving the dashboard

Press Back on the dashboard to return to the app's menu: **Open dashboard**,
**Change server** or **Exit**.

## Troubleshooting

- **The server is not found.** Check that the TV and Home Assistant are on the
  same network. Discovery only looks for port 8123; type the address if you use
  another port.
- **The TV keeps waiting for the integration.** Restart Home Assistant after
  downloading the integration, and make sure it is added under **Settings >
  Devices & services**.
- **The address is rejected.** Plain `http://` works only for private addresses
  such as `192.168.x.x` or `10.x.x.x`. Use `https://` for anything else.
- **The ring is missing or a recent fix does not show.** Update the integration
  in the Marketplace, restart Home Assistant, then press 🔴 Red on the TV.
- **A card does not react to OK.** Some custom cards do not use Home
  Assistant's standard actions. Report the card in the
  [issue tracker](https://github.com/Locoxella/couch-panel-ha-integration/issues).

## Privacy and security

- The TV talks only to your Home Assistant. Sign-in, permissions and
  multi-factor authentication are Home Assistant's own.
- The integration publishes only the viewer's static files and a version
  number. Everything else needs a signed-in user.
- Report security problems as described in [SECURITY.md](../SECURITY.md).
