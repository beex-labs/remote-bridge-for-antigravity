<p align="center">
  <img src="media/logo.png" width="96" height="96" alt="Remote Bridge for Antigravity Logo" />
</p>

<h1 align="center">Remote Bridge for Antigravity（VS Code 擴充套件）</h1>

<p align="center">
  <a href="./README.md">English</a> | <a href="./README.zh-CN.md">简体中文</a> | <strong>繁體中文</strong>
</p>

<p align="center">
  一款專為 <strong>Visual Studio Code</strong> 打造的擴充套件，為本機 Google Antigravity App / VS Code 共享對話提供一鍵遠端控制、離線 QR Code 掃碼與官方直達連結複製功能。
</p>

---

> **聲明：** 本專案為 **Visual Studio Code 擴充套件**，由 [beex-labs](https://github.com/beex-labs/) 社群獨立維護，與 Google 官方無隸屬或贊助關係。

## 為什麼需要這個擴充套件？

在 VS Code 中使用 Google Antigravity 套件時，介面並未提供 **Remote Control** 開關與 QR Code 面板；若強行對 VS Code 的 `agy.exe --hub` 注入 `--remote-control` 會觸發憑證儲存衝突導致登出，而直接啟動桌面 App 又會彈出額外的 Electron 大視窗。

本套件採用更乾淨的底層方案：

- **純背景靜默元件**：僅以隱藏視窗模式在背景執行 Antigravity 核心元件 `language_server`（不彈出桌面 App 視窗，不閃主控台黑框）。
- **絕不影響 VS Code 登入**：不向 `antigravity.serverArgs` 注入衝突參數，完整保留 VS Code 原生登入狀態（若偵測到舊殘留參數，會自動提示一鍵清理）。
- **共享全部歷史對話**：直連 `~/.gemini/antigravity` 共享資料目錄（`<installation_uuid>-v2`），手機端與網頁端可完整檢視 VS Code 與 App 的所有歷史對話。
- **官方同款直達連結 + 本機離線 QR Code**：自動組合與官方 App 一致的 `accounts.google.com/AccountChooser` 直達連結，純本機產生高解析度 SVG QR Code（不經過任何第三方 QR Code 服務）。
- **多入口一鍵掌控**：支援透過 VS Code **底部狀態列**、**左側活動列（咖啡杯圖示）** 或 **命令面板** 一鍵啟停與複製連結。

## 功能特色

- **狀態列按鈕 (`AGY Remote`)**：即時顯示上線狀態與目前裝置名稱，點擊即可開啟控制與 QR Code 面板。
- **側邊欄 & 獨立控制面板**：
  - **▶ 一鍵開啟遠端控制**：自動啟用 `~/.gemini/config/config.json` 中的 `remoteControlEnabled`，並純背景靜默啟動 `language_server`（若桌面 App 已在執行則自動複用）。
  - **■ 一鍵關閉遠端控制**：將 `remoteControlEnabled` 設為 `false` 並立即終止靜默背景服務程序樹，手機端即時中斷連線。
  - **自訂裝置名稱**：直接在面板修改 `remoteControlHostname` 並自動重新套用。
  - **離線 QR Code & Copy Link**：手機掃碼直連或一鍵複製連結至瀏覽器開啟。

## 執行需求

- **Visual Studio Code** `^1.80.0`
- 本機已安裝並登入過 **Google Antigravity**（套件會自動偵測 `language_server` 路徑，例如 Windows 下的 `%LOCALAPPDATA%\Programs\antigravity\resources\bin\language_server.exe`）。

## 設定項目

| 設定項 | 預設值 | 說明 |
| --- | --- | --- |
| `antigravityRemote.languageServerPath` | `""`（自動偵測） | 自訂 Antigravity `language_server` 執行檔路徑。 |
| `antigravityRemote.accountEmail` | `""`（自動識別） | 選填：指定 `AccountChooser` 直達連結中的 Google 帳號信箱。 |
| `antigravityRemote.autoRefreshSeconds` | `10` | 狀態自動輪詢間隔（秒），設為 `0` 關閉自動輪詢。 |

## 命令清單

按 `Ctrl+Shift+P` / `Cmd+Shift+P` 開啟命令面板並搜尋 `Remote Bridge for Antigravity`：

- `Remote Bridge for Antigravity: Open Remote Bridge Panel (QR & Controls)`
- `Remote Bridge for Antigravity: Enable & Start Remote Control`
- `Remote Bridge for Antigravity: Disable Remote Control`
- `Remote Bridge for Antigravity: Stop Headless Remote Service`
- `Remote Bridge for Antigravity: Refresh Status`
- `Remote Bridge for Antigravity: Copy Remote Link`
- `Remote Bridge for Antigravity: Open Remote Link in Browser`

## 開發與打包

```bash
npm install
npm run typecheck
npm run build
npm run package
```

在 VS Code 中執行 **Extensions: Install from VSIX...** 選擇產生的 `.vsix` 檔案即可安裝，或執行：

```bash
code --install-extension remote-bridge-for-antigravity-1.0.0.vsix
```

## 組織與協作者

- **官方組織**：[beex-labs](https://github.com/beex-labs/)
- **協作者**：
  - [windzxy (Coffee)](https://github.com/windzxy/)
  - [anyiba (Anyi)](https://github.com/anyiba/)

## 開源授權

[MIT](./LICENSE) © [beex-labs](https://github.com/beex-labs/)
