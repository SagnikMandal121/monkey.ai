export async function readJson(res: Response): Promise<any> {
  const text = await res.text();
  let data: any;
  try {
    data = JSON.parse(text);
  } catch {
    data = { raw: text };
  }
  if (!res.ok) {
    const msg =
      (data && data.error && data.error.message) ||
      (data && data.message) ||
      text ||
      'unknown error';
    throw new Error(`HTTP ${res.status}: ${msg}`);
  }
  return data;
}

export function fileName(p: string): string {
  return String(p).split(/[\\/]/).pop() || 'audio.wav';
}
