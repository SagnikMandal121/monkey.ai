export interface PublicConfig {
  apiBaseUrl: string;
  hasToken: boolean;
  email?: string;
  mode: string;
  style: string;
  dictionary: string;
  hotkey: string;
  hotkeyActive?: boolean;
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

export interface MonkeyBridge {
  getConfig(): Promise<PublicConfig>;
  saveConfig(partial: Partial<PublicConfig>): Promise<PublicConfig>;
  login(email: string): Promise<PublicConfig>;
  logout(): Promise<PublicConfig>;
  transcribe(wav: ArrayBuffer, opts: RecordingOptions): Promise<TranscribeResponse>;
  onRecordingStart(cb: () => void): void;
  onRecordingStop(cb: () => void): void;
  onConfigChanged(cb: () => void): void;
  setState(state: RecordingState): void;
}
