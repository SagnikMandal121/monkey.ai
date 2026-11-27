export interface PasteCommand {
  cmd: string;
  args: string[];
}

/** Platform-specific keystroke to paste the clipboard contents. */
export function buildPasteCommand(platform: NodeJS.Platform): PasteCommand {
  if (platform === 'win32') {
    return {
      cmd: 'powershell',
      args: [
        '-NoProfile',
        '-NonInteractive',
        '-Command',
        "Add-Type -AssemblyName System.Windows.Forms; [System.Windows.Forms.SendKeys]::SendWait('^v')",
      ],
    };
  }
  if (platform === 'darwin') {
    return {
      cmd: 'osascript',
      args: ['-e', 'tell application "System Events" to keystroke "v" using command down'],
    };
  }
  return { cmd: 'xdotool', args: ['key', 'ctrl+v'] };
}

export interface PasteRuntime {
  platform: NodeJS.Platform;
  writeClipboard: (text: string) => Promise<void>;
  /** Optional: read the current clipboard so we can restore it after pasting. */
  readClipboard?: () => Promise<string | null>;
  run: (cmd: string, args: string[]) => Promise<void>;
  delayMs?: number;
  restoreDelayMs?: number;
}

export interface PasteResult {
  pasted: boolean;
  error?: string;
}

function delay(ms: number): Promise<void> {
  return new Promise((r) => setTimeout(r, ms));
}

/**
 * Copy text to the clipboard, send the OS paste keystroke, then restore the
 * previous clipboard. If the paste keystroke fails, the text is left on the
 * clipboard as a copy-only fallback and `pasted:false` is returned.
 */
export async function pasteText(text: string, rt: PasteRuntime): Promise<PasteResult> {
  const previous = rt.readClipboard ? await rt.readClipboard().catch(() => null) : null;

  await rt.writeClipboard(text);

  const { cmd, args } = buildPasteCommand(rt.platform);
  await delay(rt.delayMs ?? 60);

  try {
    await rt.run(cmd, args);
  } catch (err) {
    return { pasted: false, error: (err as Error).message };
  }

  if (previous != null && previous !== text) {
    await delay(rt.restoreDelayMs ?? 150);
    await rt.writeClipboard(previous).catch(() => {});
  }

  return { pasted: true };
}
