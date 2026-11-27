import { describe, it, expect } from 'vitest';
import { buildPasteCommand, pasteText } from './paste';

describe('buildPasteCommand', () => {
  it('uses PowerShell SendKeys on Windows', () => {
    const c = buildPasteCommand('win32');
    expect(c.cmd).toBe('powershell');
    expect(c.args.join(' ')).toContain('SendKeys');
  });

  it('uses osascript on macOS', () => {
    const c = buildPasteCommand('darwin');
    expect(c.cmd).toBe('osascript');
    expect(c.args.join(' ')).toContain('keystroke "v"');
  });
});

describe('pasteText', () => {
  it('writes the clipboard before invoking the paste command', async () => {
    const order: string[] = [];
    const res = await pasteText('hello', {
      platform: 'win32',
      writeClipboard: async (t) => {
        order.push(`clip:${t}`);
      },
      run: async (cmd) => {
        order.push(`run:${cmd}`);
      },
      delayMs: 0,
    });
    expect(order).toEqual(['clip:hello', 'run:powershell']);
    expect(res.pasted).toBe(true);
  });

  it('restores the previous clipboard after a successful paste', async () => {
    const order: string[] = [];
    const res = await pasteText('hello', {
      platform: 'win32',
      readClipboard: async () => 'previous',
      writeClipboard: async (t) => {
        order.push(`clip:${t}`);
      },
      run: async (cmd) => {
        order.push(`run:${cmd}`);
      },
      delayMs: 0,
      restoreDelayMs: 0,
    });
    expect(order).toEqual(['clip:hello', 'run:powershell', 'clip:previous']);
    expect(res.pasted).toBe(true);
  });

  it('leaves the text on the clipboard (copy-only fallback) when paste fails', async () => {
    const writes: string[] = [];
    const res = await pasteText('hello', {
      platform: 'win32',
      readClipboard: async () => 'previous',
      writeClipboard: async (t) => {
        writes.push(t);
      },
      run: async () => {
        throw new Error('powershell missing');
      },
      delayMs: 0,
    });
    expect(res.pasted).toBe(false);
    expect(writes).toEqual(['hello']); // no restore on failure
    expect(res.error).toMatch(/powershell/);
  });
});
