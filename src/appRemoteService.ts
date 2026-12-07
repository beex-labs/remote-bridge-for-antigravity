import { execFile, spawn } from 'child_process';
import * as fs from 'fs';
import * as os from 'os';
import * as path from 'path';
import QRCode from 'qrcode';
import * as vscode from 'vscode';

export type RemoteStatus =
  | 'connected'
  | 'connecting'
  | 'disabled'
  | 'stopped'
  | 'binary_missing';

export interface AppRemoteState {
  status: RemoteStatus;
  statusDetail: string;
  running: boolean;
  runMode: 'headless_ls' | 'desktop_app' | 'none';
  pids: number[];
  binaryPath: string;
  binaryExists: boolean;
  remoteControlEnabled: boolean;
  hostname: string;
  installationUuid: string;
  accountEmail: string;
  conversationCount: number;
  directUrl: string;
  rawDirectUrl: string;
  qrSvg: string;
  hasLegacyBrokenServerArg: boolean;
  diagnostics: string;
  lastError: string | null;
  updatedAt: string;
  busy: boolean;
}

const DASHBOARD_FALLBACK = 'https://antigravity.google.com';

const LANGUAGE_SERVER_ARGS = [
  '--standalone',
  '--override_ide_name',
  'antigravity',
  '--subclient_type',
  'hub',
  '--override_ide_version',
  '2.38.0',
  '--override_user_agent_name',
  'antigravity',
  '--https_server_port',
  '0',
  '--app_data_dir',
  'antigravity',
  '--api_server_url',
  'https://generativelanguage.googleapis.com',
  '--cloud_code_endpoint',
  'https://daily-cloudcode-pa.googleapis.com',
];

export function getConfigPath(): string {
  return path.join(os.homedir(), '.gemini', 'config', 'config.json');
}

export function getAppStatePath(): string {
  return path.join(os.homedir(), '.gemini', 'antigravity', 'antigravity_state.pbtxt');
}

export function getHeadlessLogPath(): string {
  return path.join(os.homedir(), '.gemini', 'antigravity', 'log', 'remote-bridge.log');
}

export function getHeadlessPidPath(): string {
  return path.join(os.homedir(), '.gemini', 'antigravity', 'remote-bridge.pid');
}

export function getDesktopAppLogPath(): string {
  if (process.platform === 'win32') {
    const appData = process.env.APPDATA || path.join(os.homedir(), 'AppData', 'Roaming');
    return path.join(appData, 'Antigravity', 'logs', 'language_server.log');
  }
  if (process.platform === 'darwin') {
    return path.join(os.homedir(), 'Library', 'Application Support', 'Antigravity', 'logs', 'language_server.log');
  }
  return path.join(os.homedir(), '.config', 'Antigravity', 'logs', 'language_server.log');
}

export function resolveLanguageServerPath(): { path: string; exists: boolean } {
  const cfg = vscode.workspace.getConfiguration('antigravityRemote');
  const configured = (cfg.get<string>('languageServerPath') || cfg.get<string>('appPath') || '').trim();
  if (configured) {
    // If user pointed at Antigravity.exe, auto-resolve sibling resources/bin/language_server.exe
    if (/Antigravity\.exe$/i.test(configured)) {
      const sibling = path.join(path.dirname(configured), 'resources', 'bin', 'language_server.exe');
      if (fs.existsSync(sibling)) {
        return { path: sibling, exists: true };
      }
    }
    return { path: configured, exists: fs.existsSync(configured) };
  }

  const candidates: string[] = [];
  if (process.platform === 'win32') {
    const localAppData = process.env.LOCALAPPDATA || path.join(os.homedir(), 'AppData', 'Local');
    candidates.push(
      path.join(localAppData, 'Programs', 'antigravity', 'resources', 'bin', 'language_server.exe'),
      path.join(localAppData, 'Programs', 'Antigravity', 'resources', 'bin', 'language_server.exe'),
      'C:\\Program Files\\Antigravity\\resources\\bin\\language_server.exe'
    );
  } else if (process.platform === 'darwin') {
    candidates.push(
      '/Applications/Antigravity.app/Contents/Resources/bin/language_server',
      path.join(os.homedir(), 'Applications', 'Antigravity.app', 'Contents', 'Resources', 'bin', 'language_server')
    );
  } else {
    candidates.push(
      '/opt/Antigravity/resources/bin/language_server',
      '/usr/share/antigravity/resources/bin/language_server'
    );
  }

  for (const c of candidates) {
    if (fs.existsSync(c)) {
      return { path: c, exists: true };
    }
  }

  return { path: candidates[0] || '', exists: false };
}

export function readRemoteConfig(): { remoteControlEnabled: boolean; hostname: string } {
  try {
    const configPath = getConfigPath();
    if (!fs.existsSync(configPath)) {
      return { remoteControlEnabled: false, hostname: '' };
    }
    const parsed = JSON.parse(fs.readFileSync(configPath, 'utf8')) as {
      userSettings?: {
        remoteControlEnabled?: boolean;
        remoteControlHostname?: string;
      };
    };
    return {
      remoteControlEnabled: !!parsed.userSettings?.remoteControlEnabled,
      hostname: (parsed.userSettings?.remoteControlHostname || '').trim(),
    };
  } catch {
    return { remoteControlEnabled: false, hostname: '' };
  }
}

export function updateRemoteConfig(updates: {
  remoteControlEnabled?: boolean;
  hostname?: string;
}): void {
  const configPath = getConfigPath();
  const dir = path.dirname(configPath);
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }

  let data: Record<string, unknown> = {};
  if (fs.existsSync(configPath)) {
    const raw = fs.readFileSync(configPath, 'utf8').trim();
    if (raw) {
      data = JSON.parse(raw) as Record<string, unknown>;
    }
  }

  const userSettings =
    data.userSettings && typeof data.userSettings === 'object' && !Array.isArray(data.userSettings)
      ? ({ ...(data.userSettings as Record<string, unknown>) } as Record<string, unknown>)
      : {};

  if (typeof updates.remoteControlEnabled === 'boolean') {
    userSettings.remoteControlEnabled = updates.remoteControlEnabled;
  }
  if (typeof updates.hostname === 'string' && updates.hostname.trim().length > 0) {
    userSettings.remoteControlHostname = updates.hostname.trim();
  }

  data.userSettings = userSettings;
  fs.writeFileSync(configPath, JSON.stringify(data, null, 2) + '\n', 'utf8');
}

export function readInstallationUuid(): string {
  try {
    const statePath = getAppStatePath();
    if (!fs.existsSync(statePath)) {
      return '';
    }
    const content = fs.readFileSync(statePath, 'utf8');
    const match = /installation_uuid:\s*"([^"]+)"/.exec(content);
    return match ? match[1].trim() : '';
  } catch {
    return '';
  }
}

export function countSharedConversations(): number {
  try {
    const convDir = path.join(os.homedir(), '.gemini', 'antigravity', 'conversations');
    if (!fs.existsSync(convDir)) {
      return 0;
    }
    return fs.readdirSync(convDir).length;
  } catch {
    return 0;
  }
}

function readTail(filePath: string, maxBytes = 65536): string {
  try {
    if (!fs.existsSync(filePath)) {
      return '';
    }
    const stat = fs.statSync(filePath);
    if (stat.size <= 0) {
      return '';
    }
    const readBytes = Math.min(stat.size, maxBytes);
    const fd = fs.openSync(filePath, 'r');
    try {
      const buf = Buffer.alloc(readBytes);
      fs.readSync(fd, buf, 0, readBytes, stat.size - readBytes);
      return buf.toString('utf8');
    } finally {
      fs.closeSync(fd);
    }
  } catch {
    return '';
  }
}

function findLatestLogFileInDir(dirPath: string): string | null {
  try {
    if (!fs.existsSync(dirPath)) {
      return null;
    }
    const files = fs
      .readdirSync(dirPath)
      .filter((name) => name.endsWith('.log'))
      .map((name) => {
        const full = path.join(dirPath, name);
        const stat = fs.statSync(full);
        return { full, mtimeMs: stat.mtimeMs, size: stat.size };
      })
      .filter((f) => f.size > 0)
      .sort((a, b) => b.mtimeMs - a.mtimeMs);
    return files.length > 0 ? files[0].full : null;
  } catch {
    return null;
  }
}

export function resolveAccountEmail(): string {
  const configured = (
    vscode.workspace.getConfiguration('antigravityRemote').get<string>('accountEmail') || ''
  ).trim();
  if (configured) {
    return configured;
  }

  const candidateFiles = [
    getHeadlessLogPath(),
    getDesktopAppLogPath(),
    findLatestLogFileInDir(path.join(os.homedir(), '.gemini', 'antigravity', 'log')),
    findLatestLogFileInDir(path.join(os.homedir(), '.gemini', 'antigravity-cli', 'log')),
  ].filter((p): p is string => !!p);

  for (const file of candidateFiles) {
    const tail = readTail(file, 65536);
    if (!tail) {
      continue;
    }
    const matches = [...tail.matchAll(/authenticated as\s+"([^"@\s]+@[^"\s]+)"/gi)];
    if (matches.length > 0) {
      return matches[matches.length - 1][1].trim();
    }
  }

  return '';
}

export function buildOfficialLinks(
  uuid: string,
  email: string
): { directUrl: string; rawDirectUrl: string } {
  const cleanUuid = uuid.trim();
  if (!cleanUuid) {
    return { directUrl: DASHBOARD_FALLBACK, rawDirectUrl: DASHBOARD_FALLBACK };
  }
  const instanceId = cleanUuid.endsWith('-v2') ? cleanUuid : `${cleanUuid}-v2`;
  const rawDirectUrl = `https://antigravity.google.com/r/${instanceId}`;
  const cleanEmail = email.trim();
  const directUrl = cleanEmail
    ? `https://accounts.google.com/AccountChooser?Email=${encodeURIComponent(cleanEmail)}&continue=${encodeURIComponent(rawDirectUrl)}`
    : rawDirectUrl;
  return { directUrl, rawDirectUrl };
}

export function hasBrokenVscodeRemoteServerArg(): boolean {
  const agyCfg = vscode.workspace.getConfiguration('antigravity');
  const inspected = agyCfg.inspect<string[]>('serverArgs');
  const globalArgs = Array.isArray(inspected?.globalValue) ? inspected.globalValue : [];
  return globalArgs.some((arg) => arg.trim() === '--remote-control');
}

export async function removeBrokenVscodeRemoteServerArg(): Promise<void> {
  const agyCfg = vscode.workspace.getConfiguration('antigravity');
  const inspected = agyCfg.inspect<string[]>('serverArgs');
  const globalArgs = Array.isArray(inspected?.globalValue) ? inspected.globalValue : [];
  const cleaned = globalArgs.filter((arg) => arg.trim() !== '--remote-control');
  await agyCfg.update('serverArgs', cleaned, vscode.ConfigurationTarget.Global);
}

interface HostProcessProbe {
  headlessLsPids: number[];
  desktopLsPids: number[];
}

function probeRunningLanguageServers(): Promise<HostProcessProbe> {
  if (process.platform === 'win32') {
    return new Promise((resolve) => {
      const ps = [
        "$ls = @(Get-CimInstance Win32_Process -Filter \"Name='language_server.exe'\" -ErrorAction SilentlyContinue | Where-Object { $_.CommandLine -match '--app_data_dir\\s+antigravity' })",
        "$desktop = @($ls | Where-Object { $_.CommandLine -match '--host_bridge_url' } | Select-Object -ExpandProperty ProcessId)",
        "$headless = @($ls | Where-Object { $_.CommandLine -notmatch '--host_bridge_url' } | Select-Object -ExpandProperty ProcessId)",
        "@{ headless = $headless; desktop = $desktop } | ConvertTo-Json -Compress",
      ].join('; ');

      execFile(
        'powershell.exe',
        ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-Command', ps],
        { timeout: 6000, windowsHide: true },
        (err, stdout) => {
          if (err || !stdout.trim()) {
            resolve({ headlessLsPids: [], desktopLsPids: [] });
            return;
          }
          try {
            const parsed = JSON.parse(stdout.trim()) as {
              headless?: number | number[];
              desktop?: number | number[];
            };
            const toNums = (v: number | number[] | undefined): number[] => {
              if (Array.isArray(v)) {
                return v.map(Number).filter((n) => Number.isInteger(n) && n > 0);
              }
              return typeof v === 'number' && v > 0 ? [v] : [];
            };
            resolve({
              headlessLsPids: toNums(parsed.headless),
              desktopLsPids: toNums(parsed.desktop),
            });
          } catch {
            resolve({ headlessLsPids: [], desktopLsPids: [] });
          }
        }
      );
    });
  }

  return new Promise((resolve) => {
    execFile('pgrep', ['-af', 'language_server'], { timeout: 5000 }, (err, stdout) => {
      if (err || !stdout.trim()) {
        resolve({ headlessLsPids: [], desktopLsPids: [] });
        return;
      }
      const headlessLsPids: number[] = [];
      const desktopLsPids: number[] = [];
      for (const line of stdout.trim().split(/\r?\n/)) {
        if (!line.includes('--app_data_dir antigravity')) {
          continue;
        }
        const pid = Number(line.trim().split(/\s+/)[0]);
        if (!Number.isInteger(pid) || pid <= 0) {
          continue;
        }
        if (line.includes('--host_bridge_url')) {
          desktopLsPids.push(pid);
        } else {
          headlessLsPids.push(pid);
        }
      }
      resolve({ headlessLsPids, desktopLsPids });
    });
  });
}

function inspectRemoteLog(
  logPath: string,
  uuid: string
): {
  connected: boolean;
  summary: string;
  recentLines: string[];
} {
  const tail = readTail(logPath, 65536);
  if (!tail) {
    return { connected: false, summary: '暂无日志', recentLines: [] };
  }

  const lines = tail.split(/\r?\n/).filter(Boolean);
  const relevant = lines.filter((line) =>
    /RemoteControl|remote-control-|Connection status:|signaling poll|initialized server/i.test(line)
  );
  const recentLines = relevant.slice(-8);

  for (let i = relevant.length - 1; i >= 0; i--) {
    const line = relevant[i];
    if (/Connection status:\s*Connected/i.test(line)) {
      return { connected: true, summary: 'Connected', recentLines };
    }
    if (
      /Applying refreshed authorized key bundle from the signaling poll/i.test(line) &&
      (!uuid || line.includes(uuid))
    ) {
      return { connected: true, summary: 'Connected (heartbeat active)', recentLines };
    }
    if (
      /RemoteControlEnabled value:\s*false/i.test(line) ||
      /Connection status:\s*Disconnected/i.test(line)
    ) {
      return { connected: false, summary: 'Disconnected', recentLines };
    }
    if (/Starting V2 remote control connection/i.test(line)) {
      return { connected: false, summary: 'Connecting...', recentLines };
    }
  }

  return { connected: false, summary: '待连接', recentLines };
}

function buildCleanEnv(): NodeJS.ProcessEnv {
  const cleanEnv: NodeJS.ProcessEnv = { ...process.env };
  for (const key of Object.keys(cleanEnv)) {
    const upper = key.toUpperCase();
    if (
      upper === 'ELECTRON_RUN_AS_NODE' ||
      upper === 'ELECTRON_NO_ATTACH_CONSOLE' ||
      upper === 'ANTIGRAVITY_VSCODE_HOST' ||
      upper === 'NODE_OPTIONS' ||
      upper.startsWith('VSCODE_')
    ) {
      delete cleanEnv[key];
    }
  }
  return cleanEnv;
}

export async function startHeadlessLanguageServer(binaryPath: string): Promise<number | undefined> {
  const logPath = getHeadlessLogPath();
  const logDir = path.dirname(logPath);
  if (!fs.existsSync(logDir)) {
    fs.mkdirSync(logDir, { recursive: true });
  }

  // Truncate old bridge log on fresh start so status detection reads fresh session output
  const outFd = fs.openSync(logPath, 'w');
  try {
    const child = spawn(binaryPath, LANGUAGE_SERVER_ARGS, {
      cwd: path.dirname(binaryPath),
      env: buildCleanEnv(),
      detached: true,
      windowsHide: true,
      stdio: ['ignore', outFd, outFd],
    });
    child.unref();

    if (child.pid) {
      fs.writeFileSync(getHeadlessPidPath(), String(child.pid), 'utf8');
    }
    return child.pid;
  } finally {
    fs.closeSync(outFd);
  }
}

export async function stopHeadlessLanguageServers(): Promise<number> {
  const probe = await probeRunningLanguageServers();
  const pids = new Set<number>(probe.headlessLsPids);

  try {
    const pidFile = getHeadlessPidPath();
    if (fs.existsSync(pidFile)) {
      const saved = Number(fs.readFileSync(pidFile, 'utf8').trim());
      if (Number.isInteger(saved) && saved > 0) {
        pids.add(saved);
      }
      fs.unlinkSync(pidFile);
    }
  } catch {
    // ignore cleanup error
  }

  if (pids.size === 0) {
    return 0;
  }

  if (process.platform === 'win32') {
    await new Promise<void>((resolve) => {
      const cmds = [...pids].map((pid) => `taskkill /PID ${pid} /T /F 2>$null`);
      execFile(
        'powershell.exe',
        [
          '-NoProfile',
          '-NonInteractive',
          '-ExecutionPolicy',
          'Bypass',
          '-Command',
          cmds.join('; '),
        ],
        { timeout: 8000, windowsHide: true },
        () => resolve()
      );
    });
  } else {
    for (const pid of pids) {
      try {
        process.kill(pid, 'SIGTERM');
      } catch {
        // ignore
      }
    }
  }

  return pids.size;
}

export async function generateQrSvg(url: string): Promise<string> {
  return QRCode.toString(url, {
    type: 'svg',
    errorCorrectionLevel: 'M',
    margin: 2,
    width: 220,
    color: {
      dark: '#111827',
      light: '#FFFFFF',
    },
  });
}

export async function queryAppRemoteState(lastError: string | null = null): Promise<AppRemoteState> {
  const binInfo = resolveLanguageServerPath();
  const { remoteControlEnabled, hostname } = readRemoteConfig();
  const installationUuid = readInstallationUuid();
  const accountEmail = resolveAccountEmail();
  const conversationCount = countSharedConversations();
  const { directUrl, rawDirectUrl } = buildOfficialLinks(installationUuid, accountEmail);
  const hasLegacyBrokenServerArg = hasBrokenVscodeRemoteServerArg();

  const probe = await probeRunningLanguageServers();
  const runMode: 'headless_ls' | 'desktop_app' | 'none' =
    probe.headlessLsPids.length > 0
      ? 'headless_ls'
      : probe.desktopLsPids.length > 0
        ? 'desktop_app'
        : 'none';
  const pids = runMode === 'headless_ls' ? probe.headlessLsPids : probe.desktopLsPids;
  const running = runMode !== 'none';

  const activeLogPath = runMode === 'desktop_app' ? getDesktopAppLogPath() : getHeadlessLogPath();
  const logInfo = running
    ? inspectRemoteLog(activeLogPath, installationUuid)
    : { connected: false, summary: '未运行', recentLines: [] };

  let status: RemoteStatus;
  let statusDetail: string;

  if (!binInfo.exists && !running) {
    status = 'binary_missing';
    statusDetail = '未找到 Antigravity language_server.exe，请在设置中配置 antigravityRemote.languageServerPath';
  } else if (!running) {
    status = 'stopped';
    statusDetail = '未启动（点击上方「一键开启」即可纯后台静默运行，不弹任何窗口）';
  } else if (!remoteControlEnabled) {
    status = 'disabled';
    statusDetail = '后台服务运行中，但 remoteControlEnabled 开关为关闭';
  } else if (logInfo.connected) {
    const modeLabel = runMode === 'headless_ls' ? '纯后台服务' : '桌面端复用';
    status = 'connected';
    statusDetail = `已在线 (${modeLabel} · PID ${pids.join(', ')} · ${logInfo.summary})`;
  } else {
    const modeLabel = runMode === 'headless_ls' ? '纯后台服务' : '桌面端复用';
    status = 'connecting';
    statusDetail = `正在建立隧道 (${modeLabel} · PID ${pids.join(', ')} · ${logInfo.summary})`;
  }

  const qrSvg = await generateQrSvg(directUrl);

  const diagnostics = [
    `Language Server: ${binInfo.path || '(not found)'} (exists=${binInfo.exists})`,
    `Run Mode: ${runMode} (PIDs: ${pids.length > 0 ? pids.join(', ') : 'none'})`,
    `Config File: ${getConfigPath()}`,
    `remoteControlEnabled: ${remoteControlEnabled}`,
    `remoteControlHostname: ${hostname || '(unset)'}`,
    `Shared UUID: ${installationUuid || '(none)'}`,
    `Shared Conversations: ${conversationCount}`,
    `Account Email: ${accountEmail || '(auto-detect failed)'}`,
    `Active Log: ${activeLogPath}`,
    logInfo.recentLines.length > 0 ? `\n[Recent Remote Log]\n${logInfo.recentLines.join('\n')}` : '',
  ]
    .filter(Boolean)
    .join('\n');

  return {
    status,
    statusDetail,
    running,
    runMode,
    pids,
    binaryPath: binInfo.path,
    binaryExists: binInfo.exists,
    remoteControlEnabled,
    hostname,
    installationUuid,
    accountEmail,
    conversationCount,
    directUrl,
    rawDirectUrl,
    qrSvg,
    hasLegacyBrokenServerArg,
    diagnostics,
    lastError,
    updatedAt: new Date().toLocaleTimeString(),
    busy: false,
  };
}
