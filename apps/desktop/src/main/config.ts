import { app, safeStorage } from 'electron';
import fs from 'node:fs';
import path from 'node:path';
import type { PublicConfig } from '../shared/ipc';

interface Stored {
  apiBaseUrl: string;
  tokenCipher?: string;
  email?: string;
  mode: string;
  style: string;
  dictionary: string;
  hotkey: string;
  telemetry: boolean;
  onboarded: boolean;
  micDeviceId: string;
}

const DEFAULTS: Stored = {
  apiBaseUrl: 'http://127.0.0.1:8080',
  mode: 'english',
  style: 'default',
  dictionary: '',
  hotkey: 'CommandOrControl+Shift+Space',
  telemetry: false,
  onboarded: false,
  micDeviceId: '',
};

let cache: Stored | null = null;

function filePath(): string {
  return path.join(app.getPath('userData'), 'config.json');
}

function load(): Stored {
  if (cache) return cache;
  let value: Stored;
  try {
    value = { ...DEFAULTS, ...JSON.parse(fs.readFileSync(filePath(), 'utf8')) };
  } catch {
    value = { ...DEFAULTS };
  }
  cache = value;
  return value;
}

function save(): void {
  fs.mkdirSync(path.dirname(filePath()), { recursive: true });
  fs.writeFileSync(filePath(), JSON.stringify(cache, null, 2), 'utf8');
}

export function getStored(): Stored {
  return load();
}

export function getToken(): string | undefined {
  const c = load();
  if (!c.tokenCipher) return undefined;
  try {
    const buf = Buffer.from(c.tokenCipher, 'base64');
    if (safeStorage.isEncryptionAvailable()) return safeStorage.decryptString(buf);
    return buf.toString('utf8');
  } catch {
    return undefined;
  }
}

export function setToken(token?: string): void {
  const c = load();
  if (token) {
    c.tokenCipher = safeStorage.isEncryptionAvailable()
      ? safeStorage.encryptString(token).toString('base64')
      : Buffer.from(token).toString('base64');
  } else {
    delete c.tokenCipher;
    delete c.email;
  }
  save();
}

export function getPublic(): PublicConfig {
  const c = load();
  return {
    apiBaseUrl: c.apiBaseUrl,
    hasToken: !!getToken(),
    email: c.email,
    mode: c.mode,
    style: c.style,
    dictionary: c.dictionary,
    hotkey: c.hotkey,
    telemetry: c.telemetry,
    onboarded: c.onboarded,
    micDeviceId: c.micDeviceId,
  };
}

export function update(partial: Partial<PublicConfig>): PublicConfig {
  const c = load();
  if (partial.apiBaseUrl !== undefined) c.apiBaseUrl = partial.apiBaseUrl;
  if (partial.mode !== undefined) c.mode = partial.mode;
  if (partial.style !== undefined) c.style = partial.style;
  if (partial.dictionary !== undefined) c.dictionary = partial.dictionary;
  if (partial.hotkey !== undefined) c.hotkey = partial.hotkey;
  if (partial.telemetry !== undefined) c.telemetry = partial.telemetry;
  if (partial.onboarded !== undefined) c.onboarded = partial.onboarded;
  if (partial.micDeviceId !== undefined) c.micDeviceId = partial.micDeviceId;
  save();
  return getPublic();
}

export function setEmail(email: string): void {
  const c = load();
  c.email = email;
  save();
}
