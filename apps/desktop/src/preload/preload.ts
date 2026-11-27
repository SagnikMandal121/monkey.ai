import { contextBridge, ipcRenderer } from 'electron';
import type { MonkeyBridge, RecordingOptions, RecordingState } from '../shared/ipc';

const bridge: MonkeyBridge = {
  getConfig: () => ipcRenderer.invoke('config:get'),
  saveConfig: (partial) => ipcRenderer.invoke('config:save', partial),
  login: (email) => ipcRenderer.invoke('auth:login', email),
  logout: () => ipcRenderer.invoke('auth:logout'),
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
};

contextBridge.exposeInMainWorld('monkey', bridge);
