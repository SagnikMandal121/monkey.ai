import fs from 'node:fs';
import path from 'node:path';
import type { TranscribeResponse } from '../shared/ipc';

export interface LoginResult {
  token: string;
  user: { id: string; email: string };
  device: { id: string; name: string };
}

async function handle(res: Response): Promise<any> {
  const text = await res.text();
  let data: any;
  try {
    data = JSON.parse(text);
  } catch {
    data = { raw: text };
  }
  if (!res.ok) {
    const msg = data?.error?.message || text || `HTTP ${res.status}`;
    throw new Error(msg);
  }
  return data;
}

export class ApiClient {
  private baseUrl: string;

  constructor(baseUrl: string, private token?: string) {
    this.baseUrl = baseUrl.replace(/\/+$/, '');
  }

  private authHeaders(): Record<string, string> {
    return this.token ? { Authorization: `Bearer ${this.token}` } : {};
  }

  async login(email: string, name = 'desktop'): Promise<LoginResult> {
    const res = await fetch(`${this.baseUrl}/v1/auth/device`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ email, name }),
    });
    return handle(res);
  }

  async listDevices(): Promise<{
    devices: Array<{ id: string; name: string; current: boolean; revoked: boolean }>;
  }> {
    const res = await fetch(`${this.baseUrl}/v1/devices`, { headers: this.authHeaders() });
    return handle(res);
  }

  async revokeDevice(id: string): Promise<{ revoked: boolean; id: string }> {
    const res = await fetch(`${this.baseUrl}/v1/devices/${encodeURIComponent(id)}`, {
      method: 'DELETE',
      headers: this.authHeaders(),
    });
    return handle(res);
  }

  async me(): Promise<any> {
    const res = await fetch(`${this.baseUrl}/v1/me`, { headers: this.authHeaders() });
    return handle(res);
  }

  async transcribe(
    filePath: string,
    opts: { mode?: string; style?: string; dictionary?: string; instruction?: string }
  ): Promise<TranscribeResponse> {
    const buf = fs.readFileSync(filePath);
    const form = new FormData();
    form.append('file', new Blob([buf], { type: 'audio/wav' }), path.basename(filePath));
    for (const [k, v] of Object.entries(opts)) {
      if (v != null && v !== '') form.append(k, String(v));
    }
    const res = await fetch(`${this.baseUrl}/v1/transcribe`, {
      method: 'POST',
      headers: this.authHeaders(),
      body: form,
    });
    return handle(res);
  }
}
