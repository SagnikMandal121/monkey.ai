import { app, type BrowserWindow } from 'electron';
import { autoUpdater } from 'electron-updater';
import type { UpdateStatus } from '../shared/ipc';

let windowGetter: () => BrowserWindow | null = () => null;
let last: UpdateStatus = { state: 'idle' };

function emit(status: UpdateStatus): void {
  last = status;
  const win = windowGetter();
  win?.webContents.send('update:status', status);
}

export function getUpdateStatus(): UpdateStatus {
  return last;
}

/** Wire auto-update. No-op in development (electron-updater only works packaged). */
export function initUpdater(getWindow: () => BrowserWindow | null): void {
  windowGetter = getWindow;
  if (!app.isPackaged) return;

  autoUpdater.autoDownload = true;
  autoUpdater.autoInstallOnAppQuit = true;

  autoUpdater.on('checking-for-update', () => emit({ state: 'checking' }));
  autoUpdater.on('update-available', (info) => emit({ state: 'available', info: { version: info.version } }));
  autoUpdater.on('update-not-available', () => emit({ state: 'not-available' }));
  autoUpdater.on('error', (err) => emit({ state: 'error', error: err.message }));
  autoUpdater.on('download-progress', (p) =>
    emit({ state: 'downloading', percent: Math.round(p.percent) })
  );
  autoUpdater.on('update-downloaded', (info) =>
    emit({ state: 'downloaded', info: { version: info.version } })
  );

  // Check shortly after launch so startup isn't blocked.
  setTimeout(() => {
    autoUpdater.checkForUpdates().catch((e) => emit({ state: 'error', error: (e as Error).message }));
  }, 4000);
}

export async function checkForUpdates(): Promise<void> {
  if (!app.isPackaged) {
    emit({ state: 'error', error: 'Updates are only available in a packaged build.' });
    return;
  }
  try {
    await autoUpdater.checkForUpdates();
  } catch (e) {
    emit({ state: 'error', error: (e as Error).message });
  }
}

export function installUpdate(): void {
  if (!app.isPackaged) return;
  autoUpdater.quitAndInstall();
}
