<p align="center">
  <img src="media/logo.png" width="96" height="96" alt="Remote Bridge for Antigravity Logo" />
</p>

<h1 align="center">Remote Bridge for Antigravity (VS Code Extension)</h1>

<p align="center">
  <strong>English</strong> | <a href="./README.zh-CN.md">简体中文</a> | <a href="./README.zh-TW.md">繁體中文</a>
</p>

<p align="center">
  A Visual Studio Code extension that brings one-click <strong>Remote Control</strong>, offline QR code pairing, and official direct link copying for your shared Google Antigravity App / VS Code sessions.
</p>

---

> **Note:** This is a **Visual Studio Code Extension** developed as an independent community project by [beex-labs](https://github.com/beex-labs/). It is not affiliated with, endorsed by, or sponsored by Google.

## Why This Extension?

When using the Google Antigravity VS Code extension, there is no built-in **Remote Control** toggle or QR code panel in the VS Code UI. Meanwhile, passing `--remote-control` directly to the VS Code extension's `agy.exe --hub` backend conflicts with OS keychain authentication, and launching the full desktop app pops up an extra Electron window.

This VS Code extension solves that cleanly:

- **Silent Headless Backend**: Launches Antigravity's headless `language_server` component silently in the background (`windowsHide: true`, no desktop window popup, no console flicker).
- **Zero Auth Conflicts**: Never injects `--remote-control` into `antigravity.serverArgs`, so your VS Code sign-in state stays intact. (Includes an automatic warning & one-click cleanup if a legacy flag is detected.)
- **Full Shared Conversation History**: Connects directly to your shared `~/.gemini/antigravity` instance (`<installation_uuid>-v2`), so all your VS Code & Antigravity App conversations are visible from mobile or web.
- **Official Direct Link & Offline QR Code**: Generates the exact `accounts.google.com/AccountChooser` direct URL and renders a crisp offline SVG QR code locally (never sends your link to third-party QR APIs).
- **One-Click Controls Everywhere**: Access status, start/stop controls, device renaming, and **Copy Link** from the VS Code **Status Bar**, **Activity Bar (Coffee icon)**, or **Command Palette**.

## Features

- **Status Bar Indicator (`AGY Remote`)**: Real-time online/offline status and device hostname at a glance; click to open the control panel.
- **Activity Bar Sidebar & Panel**:
  - **One-Click Start**: Enables `remoteControlEnabled` in `~/.gemini/config/config.json` and silently starts `language_server` (or reuses an already running Antigravity desktop host).
  - **One-Click Stop**: Sets `remoteControlEnabled` to `false` and terminates the silent background service immediately so remote clients disconnect right away.
  - **Custom Device Hostname**: Edit `remoteControlHostname` directly in the panel with automatic reload.
  - **Offline QR Code & Copy Link**: Scan from your phone or copy the official direct link to open in any browser.

## Prerequisites

- **Visual Studio Code** `^1.80.0`
- **Google Antigravity** installed locally (the extension auto-detects `language_server`, e.g. `%LOCALAPPDATA%\Programs\antigravity\resources\bin\language_server.exe` on Windows, and signs in using your existing OS credential store).

## Configuration

| Setting | Default | Description |
| --- | --- | --- |
| `antigravityRemote.languageServerPath` | `""` (auto-detect) | Custom path to the Antigravity `language_server` executable. |
| `antigravityRemote.accountEmail` | `""` (auto-detect) | Optional Google account email embedded in `AccountChooser` direct links. |
| `antigravityRemote.autoRefreshSeconds` | `10` | Background status polling interval in seconds (`0` disables polling). |

## Commands

Open the Command Palette (`Ctrl+Shift+P` / `Cmd+Shift+P`) and search for `Remote Bridge for Antigravity`:

- `Remote Bridge for Antigravity: Open Remote Bridge Panel (QR & Controls)`
- `Remote Bridge for Antigravity: Enable & Start Remote Control`
- `Remote Bridge for Antigravity: Disable Remote Control`
- `Remote Bridge for Antigravity: Stop Headless Remote Service`
- `Remote Bridge for Antigravity: Refresh Status`
- `Remote Bridge for Antigravity: Copy Remote Link`
- `Remote Bridge for Antigravity: Open Remote Link in Browser`

## Development & Packaging

```bash
npm install
npm run typecheck
npm run build
npm run package
```

Install the generated `.vsix` in VS Code via **Extensions: Install from VSIX...** or:

```bash
code --install-extension remote-bridge-for-antigravity-1.0.0.vsix
```

## Maintainers & Contributors

- **Organization**: [beex-labs](https://github.com/beex-labs/)
- **Collaborators**:
  - [windzxy (Coffee)](https://github.com/windzxy/)
  - [anyiba (Anyi)](https://github.com/anyiba/)

## License

[MIT](./LICENSE) © [beex-labs](https://github.com/beex-labs/)
