import { app, BrowserWindow, Tray, Menu, globalShortcut, ipcMain, clipboard, screen, systemPreferences } from 'electron';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFile } from 'node:child_process';
import { ApiClient } from './api';
import { pasteText } from './paste';
import { getStored, getPublic, update, setToken, getToken, setEmail } from './config';
import { initUpdater, checkForUpdates, installUpdate } from './updater';
import { initCrashReporting } from './crash';
import type { RecordingState, RecordingOptions } from '../shared/ipc';
import { PROTOCOL, findDeepLink } from './deeplink';

let settingsWin: BrowserWindow | null = null;
let overlayWin: BrowserWindow | null = null;
let tray: Tray | null = null;
let listening = false;
let hotkeyActive = false;
let activeHotkey = '';

const OVERLAY_HTML = `<!doctype html><html><head><meta charset="utf-8"/>
<style>
  body{margin:0;font-family:-apple-system,Segoe UI,sans-serif;background:transparent;display:flex;align-items:center;gap:10px;justify-content:center;height:100%;color:#fff}
  #pill{background:rgba(20,20,20,.92);border-radius:999px;padding:10px 16px;display:flex;align-items:center;gap:10px;font-size:13px}
  #dot{width:10px;height:10px;border-radius:50%;background:#f43f5e;animation:pulse 1s infinite}
  @keyframes pulse{0%,100%{opacity:1}50%{opacity:.35}}
</style></head>
<body><div id="pill"><span id="dot"></span><span id="label">Listening…</span></div>
<script>window.setState=function(s){var l=document.getElementById('label');var d=document.getElementById('dot');l.textContent = s==='processing'?'Transcribing…':(s==='error'?'Error':'Listening…'); d.style.background = s==='processing'?'#f59e0b':(s==='error'?'#ef4444':'#f43f5e');};</script>
</body></html>`;

function createSettingsWindow(): void {
  settingsWin = new BrowserWindow({
    width: 460,
    height: 600,
    show: true,
    title: 'monkey.ai',
    webPreferences: {
      preload: path.join(__dirname, '../preload/preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      devTools: !app.isPackaged,
    },
  });
  settingsWin.loadFile(path.join(__dirname, '../../dist/index.html'));
  settingsWin.on('close', (e) => {
    if (!(app as any).isQuitting) {
      e.preventDefault();
      settingsWin?.hide();
    }
  });
}

function createOverlayWindow(): void {
  overlayWin = new BrowserWindow({
    width: 220,
    height: 64,
    frame: false,
    transparent: true,
    alwaysOnTop: true,
    resizable: false,
    skipTaskbar: true,
    focusable: false,
    show: false,
    webPreferences: {
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      devTools: false,
    },
  });
  overlayWin.loadURL('data:text/html;charset=utf-8,' + encodeURIComponent(OVERLAY_HTML));
  const area = screen.getPrimaryDisplay().workArea;
  overlayWin.setPosition(Math.round(area.x + area.width / 2 - 110), Math.round(area.y + area.height - 96));
}

function setOverlay(state: RecordingState): void {
  if (!overlayWin) return;
  if (state === 'idle') {
    overlayWin.hide();
    return;
  }
  overlayWin.showInactive();
  overlayWin.webContents.executeJavaScript(`window.setState && window.setState(${JSON.stringify(state)})`).catch(() => {});
}

function startListening(): void {
  if (listening) return;
  listening = true;
  setOverlay('listening');
  settingsWin?.webContents.send('recording:start');
}

function stopListening(): void {
  if (!listening) return;
  listening = false;
  setOverlay('processing');
  settingsWin?.webContents.send('recording:stop');
}

function toggleRecording(): void {
  if (listening) stopListening();
  else startListening();
}

function hotkeyLog(msg: string): void {
  try {
    fs.appendFileSync(
      path.join(app.getPath('userData'), 'hotkey.log'),
      `[${new Date().toISOString()}] ${msg}\n`
    );
  } catch {
    /* ignore */
  }
  // eslint-disable-next-line no-console
  console.log('[hotkey]', msg);
}

function registerHotkey(): void {
  globalShortcut.unregisterAll();
  hotkeyActive = false;
  const preferred = getStored().hotkey;
  const candidates = Array.from(
    new Set([
      preferred,
      'CommandOrControl+Shift+Space',
      'CommandOrControl+Shift+D',
      'CommandOrControl+Alt+Space',
      'Alt+Shift+M',
      'F9',
    ])
  );

  for (const accel of candidates) {
    let ok = false;
    try {
      ok = globalShortcut.register(accel, toggleRecording);
    } catch {
      ok = false;
    }
    hotkeyLog(`try ${accel} -> ${ok}`);
    if (ok) {
      activeHotkey = accel;
      hotkeyActive = true;
      if (accel !== preferred) update({ hotkey: accel });
      if (settingsWin) settingsWin.webContents.send('config:changed');
      return;
    }
  }

  activeHotkey = preferred;
  hotkeyLog('all accelerators failed');
  if (settingsWin) settingsWin.webContents.send('config:changed');
}

function ensureAccessibility(): void {
  if (process.platform !== 'darwin') return;
  try {
    // Prompts (once) for Accessibility permission, required to paste via osascript.
    systemPreferences.isTrustedAccessibilityClient(true);
  } catch {
    /* ignore */
  }
}

const pasteRuntime = {
  platform: process.platform,
  writeClipboard: async (text: string) => clipboard.writeText(text),
  readClipboard: async () => clipboard.readText(),
  run: (cmd: string, args: string[]) =>
    new Promise<void>((resolve, reject) => {
      execFile(cmd, args, (err) => (err ? reject(err) : resolve()));
    }),
};

function isAuthError(err: unknown): boolean {
  const m = (err as Error)?.message || '';
  return /unknown device|invalid or expired token|invalid_token|not signed in|unauthorized/i.test(m);
}

/**
 * Run an authenticated call. If the token is stale (e.g. the in-memory API store
 * was reset by a restart), transparently re-login with the stored email and retry
 * once, so API restarts are invisible to the user.
 */
async function withAutoRelogin<T>(run: (client: ApiClient) => Promise<T>): Promise<T> {
  const cfg = getStored();
  const token = getToken();
  if (!token) throw new Error('Not signed in. Add your account in Settings.');
  try {
    return await run(new ApiClient(cfg.apiBaseUrl, token));
  } catch (err) {
    if (isAuthError(err) && cfg.email) {
      const fresh = await new ApiClient(cfg.apiBaseUrl).login(cfg.email);
      setToken(fresh.token);
      setEmail(fresh.user.email);
      return await run(new ApiClient(cfg.apiBaseUrl, fresh.token));
    }
    throw err;
  }
}

function registerIpc(): void {
  ipcMain.handle('config:get', () => {
    const pub = getPublic();
    return { ...pub, hotkey: activeHotkey || pub.hotkey, hotkeyActive };
  });
  ipcMain.handle('config:save', (_e, partial) => {
    const before = getStored().hotkey;
    const next = update(partial);
    if (partial && partial.hotkey && partial.hotkey !== before) registerHotkey();
    return next;
  });

  ipcMain.handle('auth:login', async (_e, email: string) => {
    const cfg = getStored();
    const client = new ApiClient(cfg.apiBaseUrl);
    const res = await client.login(email);
    setToken(res.token);
    setEmail(res.user.email);
    return getPublic();
  });

  ipcMain.handle('auth:logout', () => {
    setToken(undefined);
    return getPublic();
  });

  ipcMain.handle('auth:logoutAll', async () => {
    const cfg = getStored();
    const token = getToken();
    if (token) {
      const client = new ApiClient(cfg.apiBaseUrl, token);
      try {
        const list = await client.listDevices();
        for (const d of list.devices) {
          if (!d.revoked) {
            try {
              await client.revokeDevice(d.id);
            } catch {
              /* continue revoking the rest */
            }
          }
        }
      } catch {
        /* best-effort: still clear the local session */
      }
    }
    setToken(undefined);
    return getPublic();
  });

  ipcMain.handle('transcribe', async (_e, wav: ArrayBuffer, opts: RecordingOptions) => {
    const tmp = path.join(os.tmpdir(), `monkey-${Date.now()}.wav`);
    fs.writeFileSync(tmp, Buffer.from(wav));
    try {
      const res = await withAutoRelogin((client) => client.transcribe(tmp, opts || {}));
      const outcome = await pasteText(res.cleaned, pasteRuntime);
      if (!outcome.pasted) {
        // Keystroke failed — text stays on the clipboard as a copy-only fallback.
        setOverlay('error');
        setTimeout(() => setOverlay('idle'), 1200);
      } else {
        setOverlay('idle');
      }
      return { ...res, pasted: outcome.pasted };
    } catch (err) {
      setOverlay('error');
      setTimeout(() => setOverlay('idle'), 1200);
      throw err;
    } finally {
      try {
        fs.unlinkSync(tmp);
      } catch {
        /* ignore */
      }
    }
  });

  ipcMain.handle('account:usage', async () => {
    try {
      const res = await withAutoRelogin((client) => client.me());
      return res?.entitlement ?? null;
    } catch {
      return null;
    }
  });

  ipcMain.handle('clipboard:write', (_e, text: string) => {
    clipboard.writeText(String(text ?? ''));
  });

  ipcMain.handle('app:info', () => ({
    version: app.getVersion(),
    platform: process.platform,
    packaged: app.isPackaged,
  }));
  ipcMain.handle('update:check', async () => {
    await checkForUpdates();
  });
  ipcMain.on('update:install', () => installUpdate());

  ipcMain.on('overlay:state', (_e, state: RecordingState) => setOverlay(state));
}

function createTray(): void {
  try {
    tray = new Tray(process.platform === 'darwin' ? '' : '');
    tray.setToolTip('monkey.ai');
    tray.setContextMenu(
      Menu.buildFromTemplate([
        { label: 'Settings', click: () => settingsWin?.show() },
        { label: 'Toggle dictation', click: toggleRecording },
        { label: 'Check for updates', click: () => checkForUpdates() },
        { type: 'separator' },
        {
          label: 'Quit',
          click: () => {
            (app as any).isQuitting = true;
            app.quit();
          },
        },
      ])
    );
  } catch {
    /* tray is best-effort */
  }
}

function focusApp(): void {
  if (!settingsWin) {
    if (app.isReady()) createSettingsWindow();
    return;
  }
  if (settingsWin.isMinimized()) settingsWin.restore();
  settingsWin.show();
  settingsWin.focus();
}

function handleDeepLink(url: string): void {
  // Phase 2: deep links only open/focus the app. No token is accepted in a URL.
  try {
    new URL(url);
  } catch {
    /* ignore malformed URL */
  }
  focusApp();
}

function registerProtocol(): void {
  try {
    if ((process as any).defaultApp && process.argv.length >= 2) {
      app.setAsDefaultProtocolClient(PROTOCOL, process.execPath, [path.resolve(process.argv[1])]);
    } else {
      app.setAsDefaultProtocolClient(PROTOCOL);
    }
  } catch (err) {
    console.warn(`[protocol] failed to register ${PROTOCOL}://`, err);
  }
}

function registerWebContentsHardening(): void {
  app.on('web-contents-created', (_event, contents) => {
    contents.setWindowOpenHandler(() => ({ action: 'deny' }));
    contents.on('will-navigate', (event) => event.preventDefault());
    contents.on('will-attach-webview', (event) => event.preventDefault());
  });
}

const gotSingleInstanceLock = app.requestSingleInstanceLock();

if (!gotSingleInstanceLock) {
  app.quit();
} else {
  app.on('second-instance', (_event, argv) => {
    const url = findDeepLink(argv);
    if (url) handleDeepLink(url);
    else focusApp();
  });

  // macOS delivers protocol URLs via open-url; register before the app is ready.
  app.on('open-url', (event, url) => {
    event.preventDefault();
    handleDeepLink(url);
  });

  registerWebContentsHardening();

  app.whenReady().then(() => {
    registerProtocol();
    registerIpc();
    createSettingsWindow();
    createOverlayWindow();
    createTray();
    registerHotkey();
    initCrashReporting(getStored().telemetry);
    initUpdater(() => settingsWin);
    ensureAccessibility();

    const initialLink = findDeepLink(process.argv);
    if (initialLink) handleDeepLink(initialLink);

    app.on('activate', () => {
      if (BrowserWindow.getAllWindows().length === 0) createSettingsWindow();
      else settingsWin?.show();
    });
  });
}

app.on('window-all-closed', () => {
  // Keep running in the tray.
});

app.on('before-quit', () => {
  (app as any).isQuitting = true;
  globalShortcut.unregisterAll();
});
