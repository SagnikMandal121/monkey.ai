import { contextBridge, ipcRenderer } from 'electron';
import type { MonkeyBridge, RecordingOptions, RecordingState, UpdateStatus } from '../shared/ipc';

const bridge: MonkeyBridge = {
  getConfig: () => ipcRenderer.invoke('config:get'),
  saveConfig: (partial) => ipcRenderer.invoke('config:save', partial),
  login: (email) => ipcRenderer.invoke('auth:login', email),
  logout: () => ipcRenderer.invoke('auth:logout'),
  logoutAll: () => ipcRenderer.invoke('auth:logoutAll'),
  transcribe: (wav, opts: RecordingOptions) => ipcRenderer.invoke('transcribe', wav, opts),
  onRecordingStart: (cb) => {
    ipcRenderer.on('recording:start', () => cb());
  },
  onRecordingStop: (cb) => {
    ipcRenderer.on('recording:stop', () => cb());
  },
  onConfigChanged: (cb) => {
    ipcRenderer.on('config:changed', () => cb());
  },
  setState: (state: RecordingState) => ipcRenderer.send('overlay:state', state),
  getAppInfo: () => ipcRenderer.invoke('app:info'),
  checkForUpdates: () => ipcRenderer.invoke('update:check'),
  installUpdate: () => ipcRenderer.send('update:install'),
  onUpdateStatus: (cb: (status: UpdateStatus) => void) => {
    ipcRenderer.on('update:status', (_e, status: UpdateStatus) => cb(status));
  },
  getAccountUsage: () => ipcRenderer.invoke('account:usage'),
  copyText: (text: string) => ipcRenderer.invoke('clipboard:write', text),
};

contextBridge.exposeInMainWorld('monkey', bridge);
