export interface PublicConfig {
  apiBaseUrl: string;
  hasToken: boolean;
  email?: string;
  mode: string;
  style: string;
  dictionary: string;
  hotkey: string;
  hotkeyActive?: boolean;
  telemetry?: boolean;
  onboarded?: boolean;
  micDeviceId?: string;
}

export interface AccountUsage {
  plan: string;
  status: string;
  minutesIncluded: number;
  minutesUsed: number;
  minutesRemaining: number;
}

export type RecordingState = 'idle' | 'listening' | 'processing' | 'error';

export interface RecordingOptions {
  mode?: string;
  style?: string;
  dictionary?: string;
  instruction?: string;
}

export interface TranscribeResponse {
  raw: string;
  cleaned: string;
  usage?: { seconds?: number; provider?: string };
  pasted?: boolean;
}

export interface AppInfo {
  version: string;
  platform: string;
  packaged: boolean;
}

export type UpdateState =
  | 'idle'
  | 'checking'
  | 'available'
  | 'not-available'
  | 'downloading'
  | 'downloaded'
  | 'error';

export interface UpdateStatus {
  state: UpdateState;
  info?: { version?: string };
  percent?: number;
  error?: string;
}

export interface MonkeyBridge {
  getConfig(): Promise<PublicConfig>;
  saveConfig(partial: Partial<PublicConfig>): Promise<PublicConfig>;
  login(email: string): Promise<PublicConfig>;
  logout(): Promise<PublicConfig>;
  logoutAll(): Promise<PublicConfig>;
  transcribe(wav: ArrayBuffer, opts: RecordingOptions): Promise<TranscribeResponse>;
  onRecordingStart(cb: () => void): void;
  onRecordingStop(cb: () => void): void;
  onConfigChanged(cb: () => void): void;
  setState(state: RecordingState): void;
  getAppInfo(): Promise<AppInfo>;
  checkForUpdates(): Promise<void>;
  installUpdate(): void;
  onUpdateStatus(cb: (status: UpdateStatus) => void): void;
  getAccountUsage(): Promise<AccountUsage | null>;
  copyText(text: string): Promise<void>;
}
