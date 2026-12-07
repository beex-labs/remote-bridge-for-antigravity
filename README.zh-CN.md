<p align="center">
  <img src="media/logo.png" width="96" height="96" alt="Remote Bridge for Antigravity Logo" />
</p>

<h1 align="center">Remote Bridge for Antigravity（VS Code 插件）</h1>

<p align="center">
  <a href="./README.md">English</a> | <strong>简体中文</strong> | <a href="./README.zh-TW.md">繁體中文</a>
</p>

<p align="center">
  一款专为 <strong>Visual Studio Code</strong> 打造的扩展插件，为本地 Google Antigravity App / VS Code 共享会话提供一键远程控制、离线二维码扫码与官方直达链接复制功能。
</p>

---

> **声明：** 本项目为 **Visual Studio Code 扩展插件**，由 [beex-labs](https://github.com/beex-labs/) 社区独立维护，与 Google 官方无隶属或赞助关系。

## 为什么需要这个插件？

在 VS Code 中使用 Google Antigravity 插件时，界面并未提供 **Remote Control** 开关与二维码面板；若强行给 VS Code 的 `agy.exe --hub` 注入 `--remote-control` 会触发凭据存储冲突导致掉登录，而直接启动桌面 App 又会弹出额外的 Electron 大窗口。

本插件采用更干净的底层方案：

- **纯后台静默组件**：仅以隐藏窗口模式在后台运行 Antigravity 核心组件 `language_server`（不弹出桌面 App 窗口，不闪控制台黑框）。
- **绝不掉 VS Code 登录**：不向 `antigravity.serverArgs` 注入冲突参数，完全保留 VS Code 原生登录态（若检测到旧残留参数，会自动提示一键清理）。
- **共享全部历史会话**：直连 `~/.gemini/antigravity` 共享数据目录（`<installation_uuid>-v2`），手机端与网页端可完整看到 VS Code 与 App 的所有历史会话。
- **官方同款直达链接 + 本地离线二维码**：自动拼接与官方 App 一致的 `accounts.google.com/AccountChooser` 直达链接，纯本地生成高清 SVG 二维码（不经过任何第三方二维码服务）。
- **多入口一键掌控**：支持通过 VS Code **底部状态栏**、**左侧活动栏（咖啡杯图标）** 或 **命令面板** 一键启停与复制链接。

## 功能特性

- **状态栏按钮 (`AGY Remote`)**：实时显示在线状态与当前设备名，点击直接打开控制与二维码面板。
- **侧边栏 & 独立控制面板**：
  - **▶ 一键开启远程控制**：自动开启 `~/.gemini/config/config.json` 中的 `remoteControlEnabled`，并纯后台静默启动 `language_server`（若桌面 App 已运行则自动复用）。
  - **■ 一键关闭远程控制**：置 `remoteControlEnabled` 为 `false` 并立即终止静默后台服务进程树，手机端秒级断开。
  - **自定义设备名**：直接在面板修改 `remoteControlHostname` 并自动热生效。
  - **离线二维码 & Copy Link**：手机扫码直连或一键复制链接到浏览器打开。

## 运行前提

- **Visual Studio Code** `^1.80.0`
- 本机已安装并登录过 **Google Antigravity**（插件会自动探测 `language_server` 路径，例如 Windows 下的 `%LOCALAPPDATA%\Programs\antigravity\resources\bin\language_server.exe`）。

## 配置项

| 配置项 | 默认值 | 说明 |
| --- | --- | --- |
| `antigravityRemote.languageServerPath` | `""`（自动探测） | 自定义 Antigravity `language_server` 可执行文件路径。 |
| `antigravityRemote.accountEmail` | `""`（自动识别） | 可选：指定 `AccountChooser` 直达链接中的 Google 账号邮箱。 |
| `antigravityRemote.autoRefreshSeconds` | `10` | 状态自动轮询间隔（秒），设为 `0` 关闭自动轮询。 |

## 命令列表

按 `Ctrl+Shift+P` / `Cmd+Shift+P` 打开命令面板并搜索 `Remote Bridge for Antigravity`：

- `Remote Bridge for Antigravity: Open Remote Bridge Panel (QR & Controls)`
- `Remote Bridge for Antigravity: Enable & Start Remote Control`
- `Remote Bridge for Antigravity: Disable Remote Control`
- `Remote Bridge for Antigravity: Stop Headless Remote Service`
- `Remote Bridge for Antigravity: Refresh Status`
- `Remote Bridge for Antigravity: Copy Remote Link`
- `Remote Bridge for Antigravity: Open Remote Link in Browser`

## 开发与打包

```bash
npm install
npm run typecheck
npm run build
npm run package
```

在 VS Code 中执行 **Extensions: Install from VSIX...** 选择生成的 `.vsix` 文件即可安装，或运行：

```bash
code --install-extension remote-bridge-for-antigravity-1.0.0.vsix
```

## 组织与协作者

- **官方组织**：[beex-labs](https://github.com/beex-labs/)
- **协作者**：
  - [windzxy (Coffee)](https://github.com/windzxy/)
  - [anyiba (Anyi)](https://github.com/anyiba/)

## 开源协议

[MIT](./LICENSE) © [beex-labs](https://github.com/beex-labs/)
