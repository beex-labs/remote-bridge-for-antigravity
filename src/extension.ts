import * as vscode from 'vscode';
import {
  AppRemoteState,
  generateQrSvg,
  queryAppRemoteState,
  removeBrokenVscodeRemoteServerArg,
  resolveLanguageServerPath,
  startHeadlessLanguageServer,
  stopHeadlessLanguageServers,
  updateRemoteConfig,
} from './appRemoteService';
import { buildWebviewHtml } from './webviewHtml';

interface WebviewMessage {
  type:
    | 'enableAndStart'
    | 'disableRemote'
    | 'stopService'
    | 'refresh'
    | 'saveName'
    | 'copyLink'
    | 'openBrowser'
    | 'fixLegacyArg';
  hostname?: string;
}

class AppRemoteController implements vscode.Disposable {
  private state: AppRemoteState;
  private statusBarItem: vscode.StatusBarItem;
  private sidebarView: vscode.WebviewView | undefined;
  private panel: vscode.WebviewPanel | undefined;
  private pollTimer: NodeJS.Timeout | undefined;
  private disposables: vscode.Disposable[] = [];

  constructor(private readonly context: vscode.ExtensionContext) {
    const binInfo = resolveLanguageServerPath();
    this.state = {
      status: 'stopped',
      statusDetail: '正在检查...',
      running: false,
      runMode: 'none',
      pids: [],
      binaryPath: binInfo.path,
      binaryExists: binInfo.exists,
      remoteControlEnabled: false,
      hostname: '',
      installationUuid: '',
      accountEmail: '',
      conversationCount: 0,
      directUrl: 'https://antigravity.google.com',
      rawDirectUrl: 'https://antigravity.google.com',
      qrSvg: '',
      hasLegacyBrokenServerArg: false,
      diagnostics: '',
      lastError: null,
      updatedAt: '-',
      busy: false,
    };

    this.statusBarItem = vscode.window.createStatusBarItem(vscode.StatusBarAlignment.Left, 100);
    this.statusBarItem.command = 'antigravityRemote.openPanel';
    this.statusBarItem.show();
    this.disposables.push(this.statusBarItem);

    this.disposables.push(
      vscode.workspace.onDidChangeConfiguration((e) => {
        if (e.affectsConfiguration('antigravityRemote') || e.affectsConfiguration('antigravity.serverArgs')) {
          this.restartPolling();
          void this.refreshStatus();
        }
      })
    );

    this.updateStatusBar();
    this.restartPolling();
  }

  public attachSidebarView(view: vscode.WebviewView): void {
    this.sidebarView = view;
    const mediaDir = vscode.Uri.joinPath(this.context.extensionUri, 'media');
    const logoUri = vscode.Uri.joinPath(mediaDir, 'logo.png');
    view.webview.options = {
      enableScripts: true,
      localResourceRoots: [mediaDir],
    };
    view.webview.html = buildWebviewHtml(view.webview, this.state, logoUri);

    view.webview.onDidReceiveMessage((msg: WebviewMessage) => {
      void this.handleMessage(msg);
    });

    view.onDidDispose(() => {
      if (this.sidebarView === view) {
        this.sidebarView = undefined;
      }
    });

    void this.refreshStatus();
  }

  public openPanel(): void {
    if (this.panel) {
      this.panel.reveal(vscode.ViewColumn.Beside);
      void this.refreshStatus();
      return;
    }

    const mediaDir = vscode.Uri.joinPath(this.context.extensionUri, 'media');
    const logoUri = vscode.Uri.joinPath(mediaDir, 'logo.png');

    const panel = vscode.window.createWebviewPanel(
      'antigravityRemotePanel',
      'Remote Bridge for Antigravity',
      vscode.ViewColumn.Beside,
      {
        enableScripts: true,
        retainContextWhenHidden: true,
        localResourceRoots: [mediaDir],
      }
    );

    this.panel = panel;
    panel.iconPath = logoUri;
    panel.webview.html = buildWebviewHtml(panel.webview, this.state, logoUri);

    panel.webview.onDidReceiveMessage((msg: WebviewMessage) => {
      void this.handleMessage(msg);
    });

    panel.onDidDispose(() => {
      if (this.panel === panel) {
        this.panel = undefined;
      }
    });

    void this.refreshStatus();
  }

  public async refreshStatus(lastError: string | null = null): Promise<void> {
    this.state = await queryAppRemoteState(lastError);
    if (!this.state.qrSvg) {
      this.state.qrSvg = await generateQrSvg(this.state.directUrl);
    }
    this.broadcastState();
  }

  public async enableAndStart(customHostname?: string): Promise<void> {
    if (this.state.busy) {
      return;
    }
    this.setBusy(true);

    try {
      updateRemoteConfig({
        remoteControlEnabled: true,
        hostname: customHostname,
      });

      const current = await queryAppRemoteState();
      if (!current.binaryExists && !current.running) {
        await this.refreshStatus(
          `未找到 language_server.exe (${current.binaryPath})，请在设置 antigravityRemote.languageServerPath 指定路径。`
        );
        return;
      }

      if (!current.running) {
        await startHeadlessLanguageServer(current.binaryPath);
      }

      // Poll up to ~8 seconds for Connected
      for (let i = 0; i < 6; i++) {
        await sleep(1200);
        await this.refreshStatus();
        if (this.state.status === 'connected') {
          break;
        }
      }

      const action = await vscode.window.showInformationMessage(
        this.state.status === 'connected'
          ? `Antigravity 静默远程服务已在线（${this.state.hostname || '本机'}），共 ${this.state.conversationCount} 条共享会话。`
          : '已启动静默后台远程服务，正在建立连接...',
        'Copy Link',
        '打开二维码面板'
      );
      if (action === 'Copy Link') {
        await this.copyLink();
      } else if (action === '打开二维码面板') {
        this.openPanel();
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      await this.refreshStatus(`启动失败：${msg}`);
      void vscode.window.showErrorMessage(`启动静默远程服务失败：${msg}`);
    }
  }

  public async disableRemote(): Promise<void> {
    if (this.state.busy) {
      return;
    }
    this.setBusy(true);
    try {
      updateRemoteConfig({ remoteControlEnabled: false });
      const stoppedCount = await stopHeadlessLanguageServers();
      await sleep(600);
      await this.refreshStatus();
      if (stoppedCount > 0) {
        void vscode.window.showInformationMessage('已关闭远程控制并停止后台服务，手机端已断开连接。');
      } else if (this.state.runMode === 'desktop_app') {
        void vscode.window.showInformationMessage(
          '已关闭 remoteControlEnabled 开关；检测到 Antigravity 桌面 App 仍在运行，如需彻底断开请关闭桌面 App。'
        );
      } else {
        void vscode.window.showInformationMessage('已关闭远程控制。');
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      await this.refreshStatus(`关闭失败：${msg}`);
    }
  }

  public async stopService(): Promise<void> {
    if (this.state.busy) {
      return;
    }
    this.setBusy(true);
    try {
      const stoppedCount = await stopHeadlessLanguageServers();
      await sleep(600);
      await this.refreshStatus();
      if (stoppedCount > 0) {
        void vscode.window.showInformationMessage('已停止静默后台远程服务（当前 VS Code 插件不受影响）。');
      } else if (this.state.runMode === 'desktop_app') {
        void vscode.window.showInformationMessage(
          '当前由已打开的 Antigravity 桌面端提供连接，未关闭桌面端；如需断开请点击「断开远程开关」。'
        );
      } else {
        void vscode.window.showInformationMessage('当前没有运行中的静默远程服务。');
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      await this.refreshStatus(`停止失败：${msg}`);
    }
  }

  public async saveHostname(hostname: string): Promise<void> {
    if (!hostname.trim()) {
      return;
    }
    this.setBusy(true);
    try {
      const wasHeadlessRunning = this.state.runMode === 'headless_ls' && this.state.remoteControlEnabled;
      updateRemoteConfig({ hostname: hostname.trim() });
      if (wasHeadlessRunning) {
        await stopHeadlessLanguageServers();
        const bin = resolveLanguageServerPath();
        if (bin.exists) {
          await startHeadlessLanguageServer(bin.path);
          for (let i = 0; i < 5; i++) {
            await sleep(1000);
            await this.refreshStatus();
            if (this.state.status === 'connected') {
              break;
            }
          }
        }
      } else {
        await this.refreshStatus();
      }
      this.postToast('设备名已保存并生效');
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      await this.refreshStatus(`保存设备名失败：${msg}`);
    }
  }

  public async fixLegacyServerArg(): Promise<void> {
    await removeBrokenVscodeRemoteServerArg();
    await this.refreshStatus();
    const choice = await vscode.window.showInformationMessage(
      '已从 antigravity.serverArgs 移除 --remote-control，重载窗口即可恢复 VS Code 登录。',
      '立即重载窗口',
      '稍后'
    );
    if (choice === '立即重载窗口') {
      await vscode.commands.executeCommand('workbench.action.reloadWindow');
    }
  }

  public async copyLink(): Promise<void> {
    await vscode.env.clipboard.writeText(this.state.directUrl);
    void vscode.window.showInformationMessage(`已复制直达链接：${this.state.directUrl}`);
    this.postToast('直达链接已复制');
  }

  public async openDashboard(): Promise<void> {
    await vscode.env.openExternal(vscode.Uri.parse(this.state.directUrl));
  }

  private async handleMessage(msg: WebviewMessage): Promise<void> {
    switch (msg.type) {
      case 'enableAndStart':
        await this.enableAndStart(msg.hostname);
        break;
      case 'disableRemote':
        await this.disableRemote();
        break;
      case 'stopService':
        await this.stopService();
        break;
      case 'refresh':
        this.setBusy(true);
        await this.refreshStatus();
        break;
      case 'saveName':
        if (msg.hostname) {
          await this.saveHostname(msg.hostname);
        }
        break;
      case 'copyLink':
        await this.copyLink();
        break;
      case 'openBrowser':
        await this.openDashboard();
        break;
      case 'fixLegacyArg':
        await this.fixLegacyServerArg();
        break;
    }
  }

  private setBusy(busy: boolean): void {
    this.state = {
      ...this.state,
      busy,
      lastError: busy ? null : this.state.lastError,
    };
    this.broadcastState();
  }

  private broadcastState(): void {
    this.updateStatusBar();
    const payload = { type: 'state', payload: this.state };
    void this.sidebarView?.webview.postMessage(payload);
    void this.panel?.webview.postMessage(payload);
  }

  private postToast(message: string): void {
    const payload = { type: 'toast', message };
    void this.sidebarView?.webview.postMessage(payload);
    void this.panel?.webview.postMessage(payload);
  }

  private updateStatusBar(): void {
    if (this.state.busy) {
      this.statusBarItem.text = '$(sync~spin) AGY Remote';
      this.statusBarItem.backgroundColor = undefined;
      this.statusBarItem.tooltip = '正在更新 Antigravity Remote Control 状态...';
      return;
    }

    switch (this.state.status) {
      case 'connected':
        this.statusBarItem.text = `$(broadcast) AGY Remote: ${this.state.hostname || 'Online'}`;
        this.statusBarItem.backgroundColor = new vscode.ThemeColor('statusBarItem.prominentBackground');
        this.statusBarItem.tooltip = `Antigravity Remote Control 已在线\n设备名：${this.state.hostname}\n共享会话：${this.state.conversationCount} 条\n点击打开二维码与控制面板`;
        break;
      case 'connecting':
        this.statusBarItem.text = '$(sync~spin) AGY Remote: Connecting';
        this.statusBarItem.backgroundColor = undefined;
        this.statusBarItem.tooltip = this.state.statusDetail;
        break;
      case 'disabled':
        this.statusBarItem.text = '$(radio-tower) AGY Remote: Paused';
        this.statusBarItem.backgroundColor = undefined;
        this.statusBarItem.tooltip = this.state.statusDetail;
        break;
      case 'binary_missing':
        this.statusBarItem.text = '$(warning) AGY Remote: Missing';
        this.statusBarItem.backgroundColor = new vscode.ThemeColor('statusBarItem.warningBackground');
        this.statusBarItem.tooltip = this.state.statusDetail;
        break;
      default:
        this.statusBarItem.text = '$(radio-tower) AGY Remote: Off';
        this.statusBarItem.backgroundColor = undefined;
        this.statusBarItem.tooltip = 'Antigravity Remote Control 未运行\n点击打开控制面板一键静默开启';
        break;
    }
  }

  private restartPolling(): void {
    if (this.pollTimer) {
      clearInterval(this.pollTimer);
      this.pollTimer = undefined;
    }

    const seconds = vscode.workspace
      .getConfiguration('antigravityRemote')
      .get<number>('autoRefreshSeconds', 10);

    if (seconds > 0) {
      this.pollTimer = setInterval(() => {
        if (!this.state.busy && vscode.window.state.focused) {
          void this.refreshStatus();
        }
      }, seconds * 1000);
    }
  }

  public dispose(): void {
    if (this.pollTimer) {
      clearInterval(this.pollTimer);
      this.pollTimer = undefined;
    }
    this.panel?.dispose();
    for (const d of this.disposables) {
      d.dispose();
    }
  }
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export function activate(context: vscode.ExtensionContext): void {
  const controller = new AppRemoteController(context);
  context.subscriptions.push(controller);

  const sidebarProvider: vscode.WebviewViewProvider = {
    resolveWebviewView(webviewView: vscode.WebviewView) {
      controller.attachSidebarView(webviewView);
    },
  };

  context.subscriptions.push(
    vscode.window.registerWebviewViewProvider('antigravityRemote.sidebarView', sidebarProvider, {
      webviewOptions: { retainContextWhenHidden: true },
    })
  );

  context.subscriptions.push(
    vscode.commands.registerCommand('antigravityRemote.openPanel', () => controller.openPanel()),
    vscode.commands.registerCommand('antigravityRemote.enableAndStart', () => controller.enableAndStart()),
    vscode.commands.registerCommand('antigravityRemote.disableRemote', () => controller.disableRemote()),
    vscode.commands.registerCommand('antigravityRemote.stopService', () => controller.stopService()),
    vscode.commands.registerCommand('antigravityRemote.refreshStatus', () => controller.refreshStatus()),
    vscode.commands.registerCommand('antigravityRemote.copyLink', () => controller.copyLink()),
    vscode.commands.registerCommand('antigravityRemote.openDashboard', () => controller.openDashboard())
  );

  void controller.refreshStatus();
}

export function deactivate(): void {
  // Handled by context.subscriptions disposables
}
