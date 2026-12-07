import * as crypto from 'crypto';
import * as vscode from 'vscode';
import { AppRemoteState } from './appRemoteService';

export function buildWebviewHtml(
  webview: vscode.Webview,
  initialState: AppRemoteState,
  logoUri: vscode.Uri
): string {
  const nonce = crypto.randomBytes(16).toString('hex');
  const serializedState = JSON.stringify(initialState).replace(/</g, '\\u003c');
  const logoSrc = webview.asWebviewUri(logoUri).toString();

  return /* html */ `<!DOCTYPE html>
<html lang="zh-CN">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src ${webview.cspSource} 'unsafe-inline'; script-src 'nonce-${nonce}'; img-src ${webview.cspSource} data:;" />
  <title>Remote Bridge for Antigravity</title>
  <style>
    :root {
      --surface-bg: var(--vscode-editorWidget-background, rgba(127, 127, 127, 0.08));
      --border: var(--vscode-panel-border, rgba(127, 127, 127, 0.25));
      --muted: var(--vscode-descriptionForeground, #888);
      --ok: #22c55e;
      --warn: #f59e0b;
      --err: #ef4444;
    }

    * { box-sizing: border-box; }

    body {
      margin: 0;
      padding: 14px;
      color: var(--vscode-foreground);
      background: var(--vscode-editor-background);
      font-family: var(--vscode-font-family);
      font-size: var(--vscode-font-size, 13px);
      line-height: 1.5;
    }

    .container {
      max-width: 540px;
      margin: 0 auto;
      display: flex;
      flex-direction: column;
      gap: 12px;
    }

    .card {
      background: var(--surface-bg);
      border: 1px solid var(--border);
      border-radius: 8px;
      padding: 12px 14px;
    }

    .header-row {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 8px;
      flex-wrap: wrap;
    }

    .title {
      font-size: 14px;
      font-weight: 600;
      display: flex;
      align-items: center;
      gap: 8px;
    }

    .title-logo {
      width: 20px;
      height: 20px;
      border-radius: 4px;
      object-fit: contain;
    }

    .badge {
      display: inline-flex;
      align-items: center;
      gap: 6px;
      font-size: 12px;
      font-weight: 500;
      padding: 2px 9px;
      border-radius: 999px;
      border: 1px solid var(--border);
      background: rgba(127, 127, 127, 0.12);
    }

    .dot {
      width: 8px;
      height: 8px;
      border-radius: 50%;
      background: var(--muted);
    }

    .badge.connected {
      border-color: rgba(34, 197, 94, 0.45);
      background: rgba(34, 197, 94, 0.14);
      color: var(--ok);
    }
    .badge.connected .dot {
      background: var(--ok);
      box-shadow: 0 0 6px rgba(34, 197, 94, 0.7);
    }

    .badge.connecting, .badge.disabled {
      border-color: rgba(245, 158, 11, 0.45);
      background: rgba(245, 158, 11, 0.14);
      color: var(--warn);
    }
    .badge.connecting .dot, .badge.disabled .dot {
      background: var(--warn);
    }

    .badge.binary_missing {
      border-color: rgba(239, 68, 68, 0.45);
      background: rgba(239, 68, 68, 0.14);
      color: var(--err);
    }
    .badge.binary_missing .dot {
      background: var(--err);
    }

    .meta-grid {
      margin-top: 10px;
      display: grid;
      grid-template-columns: auto 1fr;
      gap: 4px 10px;
      font-size: 12px;
    }

    .meta-label {
      color: var(--muted);
      white-space: nowrap;
    }

    .meta-value {
      word-break: break-all;
      font-family: var(--vscode-editor-font-family, monospace);
    }

    .input-row {
      display: flex;
      gap: 8px;
      margin-top: 10px;
    }

    input[type="text"] {
      flex: 1;
      min-width: 0;
      padding: 5px 8px;
      border-radius: 4px;
      border: 1px solid var(--vscode-input-border, var(--border));
      background: var(--vscode-input-background);
      color: var(--vscode-input-foreground);
      font-family: inherit;
      font-size: 12px;
    }

    input[type="text"]:focus {
      outline: 1px solid var(--vscode-focusBorder);
    }

    .btn-grid {
      display: grid;
      grid-template-columns: repeat(2, minmax(0, 1fr));
      gap: 8px;
    }

    .btn-row {
      display: flex;
      gap: 8px;
      flex-wrap: wrap;
    }

    button {
      cursor: pointer;
      border: none;
      border-radius: 5px;
      padding: 7px 10px;
      font-size: 12px;
      font-weight: 500;
      font-family: inherit;
      display: inline-flex;
      align-items: center;
      justify-content: center;
      gap: 6px;
      transition: opacity 0.15s ease;
    }

    button:disabled {
      opacity: 0.5;
      cursor: not-allowed;
    }

    .btn-primary {
      background: var(--vscode-button-background);
      color: var(--vscode-button-foreground);
    }
    .btn-primary:hover:not(:disabled) {
      background: var(--vscode-button-hoverBackground);
    }

    .btn-secondary {
      background: var(--vscode-button-secondaryBackground);
      color: var(--vscode-button-secondaryForeground);
    }
    .btn-secondary:hover:not(:disabled) {
      background: var(--vscode-button-secondaryHoverBackground);
    }

    .btn-danger {
      background: rgba(239, 68, 68, 0.16);
      color: var(--err);
      border: 1px solid rgba(239, 68, 68, 0.35);
    }
    .btn-danger:hover:not(:disabled) {
      background: rgba(239, 68, 68, 0.25);
    }

    .warn-banner {
      background: rgba(245, 158, 11, 0.14);
      border: 1px solid rgba(245, 158, 11, 0.45);
      color: var(--warn);
      border-radius: 6px;
      padding: 9px 10px;
      font-size: 12px;
      display: flex;
      flex-direction: column;
      gap: 8px;
    }

    .error-banner {
      background: rgba(239, 68, 68, 0.12);
      border: 1px solid rgba(239, 68, 68, 0.35);
      color: var(--err);
      border-radius: 6px;
      padding: 8px 10px;
      font-size: 12px;
      white-space: pre-wrap;
      word-break: break-word;
    }

    .qr-section {
      display: flex;
      flex-direction: column;
      align-items: center;
      text-align: center;
      gap: 10px;
    }

    .qr-box {
      background: #ffffff;
      padding: 10px;
      border-radius: 10px;
      display: inline-flex;
      align-items: center;
      justify-content: center;
      box-shadow: 0 2px 10px rgba(0, 0, 0, 0.18);
    }

    .qr-box svg {
      width: 200px;
      height: 200px;
      display: block;
    }

    .url-box {
      width: 100%;
      display: flex;
      align-items: center;
      gap: 6px;
      background: var(--vscode-input-background);
      border: 1px solid var(--vscode-input-border, var(--border));
      border-radius: 5px;
      padding: 6px 8px;
    }

    .url-text {
      flex: 1;
      min-width: 0;
      text-align: left;
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
      font-family: var(--vscode-editor-font-family, monospace);
      font-size: 11px;
      color: var(--vscode-textLink-foreground);
    }

    .hint {
      font-size: 12px;
      color: var(--muted);
      margin: 0;
    }

    details { font-size: 12px; }
    summary { cursor: pointer; color: var(--muted); user-select: none; }

    pre {
      margin: 8px 0 0;
      padding: 8px;
      border-radius: 5px;
      background: var(--vscode-editor-background);
      border: 1px solid var(--border);
      overflow-x: auto;
      white-space: pre-wrap;
      word-break: break-word;
      font-family: var(--vscode-editor-font-family, monospace);
      font-size: 11px;
      max-height: 180px;
    }

    .toast {
      position: fixed;
      bottom: 14px;
      left: 50%;
      transform: translateX(-50%);
      background: var(--vscode-notifications-background, #222);
      color: var(--vscode-notifications-foreground, #fff);
      border: 1px solid var(--border);
      padding: 5px 12px;
      border-radius: 999px;
      font-size: 12px;
      opacity: 0;
      pointer-events: none;
      transition: opacity 0.2s ease;
      z-index: 99;
    }

    .toast.show { opacity: 1; }
    .hidden { display: none !important; }
  </style>
</head>
<body>
  <div class="container">
    <div id="legacyWarn" class="warn-banner hidden">
      <div>检测到 VS Code 设置 <code>antigravity.serverArgs</code> 残留 <code>--remote-control</code>，这会导致 VS Code 掉登录。</div>
      <button id="btnFixLegacyArg" class="btn-primary">一键清理并恢复正常登录</button>
    </div>

    <div class="card">
      <div class="header-row">
        <div class="title">
          <img class="title-logo" src="${logoSrc}" alt="Logo" />
          <span>Remote Bridge for Antigravity</span>
        </div>
        <span id="statusBadge" class="badge">
          <span class="dot"></span>
          <span id="statusText">检查中...</span>
        </span>
      </div>

      <div class="meta-grid">
        <div class="meta-label">设备名</div>
        <div class="meta-value" id="hostname">-</div>
        <div class="meta-label">连接状态</div>
        <div class="meta-value" id="statusDetail">-</div>
        <div class="meta-label">共享历史会话</div>
        <div class="meta-value" id="convCount">-</div>
        <div class="meta-label">登录账号</div>
        <div class="meta-value" id="accountEmail">-</div>
        <div class="meta-label">最近更新</div>
        <div class="meta-value" id="updatedAt">-</div>
      </div>

      <div class="input-row">
        <input id="nameInput" type="text" placeholder="修改设备名（remoteControlHostname）" />
        <button id="btnSaveName" class="btn-secondary">保存名称</button>
      </div>
    </div>

    <div id="errorBanner" class="error-banner hidden"></div>

    <div class="card">
      <div class="btn-grid">
        <button id="btnStart" class="btn-primary" title="静默启动后台 language_server.exe（无弹窗、不启动桌面 App、不影响 VS Code 登录）">
          ▶ 一键开启远程控制
        </button>
        <button id="btnDisable" class="btn-danger" title="关闭 remoteControlEnabled 并立即停止静默后台服务，手机端立刻断开">
          ■ 一键关闭远程控制
        </button>
      </div>
      <div class="btn-row" style="margin-top: 8px;">
        <button id="btnRefresh" class="btn-secondary" style="flex: 1;" title="刷新连接状态">
          ↻ 刷新状态
        </button>
      </div>
      <p class="hint" style="margin-top: 8px;">
        直接纯后台静默运行 language_server.exe（不弹出 Antigravity 桌面 App），与 VS Code 共用全部历史会话且绝不掉登录。
      </p>
    </div>

    <div class="card qr-section">
      <div class="header-row" style="width: 100%;">
        <div class="title" style="font-size: 13px;">手机扫码 / 官方直达链接</div>
        <span id="uuidTag" class="hint">-</span>
      </div>

      <div id="qrContainer" class="qr-box"></div>

      <div class="url-box">
        <span id="urlText" class="url-text">https://antigravity.google.com</span>
      </div>

      <div class="btn-row" style="width: 100%;">
        <button id="btnCopyLink" class="btn-primary" style="flex: 1;">📋 Copy Link</button>
        <button id="btnOpenBrowser" class="btn-secondary" style="flex: 1;">↗ 浏览器打开</button>
      </div>

      <p id="qrHint" class="hint">
        与 Antigravity App 原版 Copy Link 格式完全一致，手机扫码直连本机全部历史会话。
      </p>
    </div>

    <div class="card">
      <details>
        <summary>诊断信息与实时日志</summary>
        <pre id="diagnostics">加载中...</pre>
      </details>
    </div>
  </div>

  <div id="toast" class="toast">已复制</div>

  <script nonce="${nonce}">
    const vscode = acquireVsCodeApi();
    let state = ${serializedState};

    const el = {
      legacyWarn: document.getElementById('legacyWarn'),
      btnFixLegacyArg: document.getElementById('btnFixLegacyArg'),
      statusBadge: document.getElementById('statusBadge'),
      statusText: document.getElementById('statusText'),
      hostname: document.getElementById('hostname'),
      statusDetail: document.getElementById('statusDetail'),
      convCount: document.getElementById('convCount'),
      accountEmail: document.getElementById('accountEmail'),
      updatedAt: document.getElementById('updatedAt'),
      nameInput: document.getElementById('nameInput'),
      btnSaveName: document.getElementById('btnSaveName'),
      errorBanner: document.getElementById('errorBanner'),
      btnStart: document.getElementById('btnStart'),
      btnDisable: document.getElementById('btnDisable'),
      btnRefresh: document.getElementById('btnRefresh'),
      uuidTag: document.getElementById('uuidTag'),
      qrContainer: document.getElementById('qrContainer'),
      urlText: document.getElementById('urlText'),
      qrHint: document.getElementById('qrHint'),
      btnCopyLink: document.getElementById('btnCopyLink'),
      btnOpenBrowser: document.getElementById('btnOpenBrowser'),
      diagnostics: document.getElementById('diagnostics'),
      toast: document.getElementById('toast'),
    };

    let toastTimer = null;
    function showToast(msg) {
      el.toast.textContent = msg;
      el.toast.classList.add('show');
      if (toastTimer) clearTimeout(toastTimer);
      toastTimer = setTimeout(() => el.toast.classList.remove('show'), 1800);
    }

    function statusLabel(status, busy) {
      if (busy) return '处理中...';
      switch (status) {
        case 'connected': return '已在线';
        case 'connecting': return '连接中';
        case 'disabled': return '开关已关闭';
        case 'stopped': return '未启动';
        case 'binary_missing': return '缺少核心程序';
        default: return '未知';
      }
    }

    function render(s) {
      state = s;
      el.legacyWarn.classList.toggle('hidden', !s.hasLegacyBrokenServerArg);

      el.statusBadge.className = 'badge ' + (s.busy ? 'connecting' : s.status);
      el.statusText.textContent = statusLabel(s.status, s.busy);
      el.hostname.textContent = s.hostname || '未设置';
      el.statusDetail.textContent = s.statusDetail || '-';
      el.convCount.textContent = s.conversationCount + ' 条（VS Code 与 App 共享）';
      el.accountEmail.textContent = s.accountEmail || '未检测到（可在设置填写 accountEmail）';
      el.updatedAt.textContent = s.updatedAt || '-';

      if (!el.nameInput.value && s.hostname) {
        el.nameInput.placeholder = '当前设备名：' + s.hostname;
      }

      if (s.lastError) {
        el.errorBanner.textContent = s.lastError;
        el.errorBanner.classList.remove('hidden');
      } else {
        el.errorBanner.classList.add('hidden');
      }

      const disabled = !!s.busy;
      el.btnStart.disabled = disabled;
      el.btnDisable.disabled = disabled || (!s.running && !s.remoteControlEnabled);
      el.btnRefresh.disabled = disabled;
      el.btnSaveName.disabled = disabled;

      el.uuidTag.textContent = s.installationUuid ? s.installationUuid.slice(0, 8) + '...-v2' : '未读取到 UUID';
      el.qrContainer.innerHTML = s.qrSvg || '';
      el.urlText.textContent = s.directUrl;
      el.urlText.title = s.directUrl;

      if (s.status === 'connected') {
        el.qrHint.textContent = '远程通道已就绪！手机扫码或点击 Copy Link 即可直接接管本机全部 App / VS Code 会话。';
      } else if (s.status === 'connecting') {
        el.qrHint.textContent = 'Antigravity 宿主已启动，正在连接云端（约 2~5 秒），请稍候自动刷新。';
      } else {
        el.qrHint.textContent = '请先点击上方「▶ 一键开启远程控制」，再扫码连接。';
      }

      el.diagnostics.textContent = s.diagnostics || '';
    }

    el.btnFixLegacyArg.addEventListener('click', () => vscode.postMessage({ type: 'fixLegacyArg' }));
    el.btnStart.addEventListener('click', () =>
      vscode.postMessage({ type: 'enableAndStart', hostname: el.nameInput.value.trim() })
    );
    el.btnDisable.addEventListener('click', () => vscode.postMessage({ type: 'disableRemote' }));
    el.btnRefresh.addEventListener('click', () => vscode.postMessage({ type: 'refresh' }));
    el.btnSaveName.addEventListener('click', () => {
      const name = el.nameInput.value.trim();
      if (!name) {
        showToast('请输入新设备名');
        return;
      }
      vscode.postMessage({ type: 'saveName', hostname: name });
    });
    el.btnCopyLink.addEventListener('click', () => {
      vscode.postMessage({ type: 'copyLink' });
      showToast('直达链接已复制');
    });
    el.btnOpenBrowser.addEventListener('click', () => vscode.postMessage({ type: 'openBrowser' }));

    window.addEventListener('message', (event) => {
      const msg = event.data;
      if (msg && msg.type === 'state') {
        render(msg.payload);
      } else if (msg && msg.type === 'toast') {
        showToast(msg.message);
      }
    });

    render(state);
  </script>
</body>
</html>`;
}
