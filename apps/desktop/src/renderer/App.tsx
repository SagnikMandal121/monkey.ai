import { useEffect, useRef, useState } from 'react';
import type { AppInfo, PublicConfig, RecordingState, UpdateStatus } from '../shared/ipc';
import { startRecording, type Recorder } from './recorder';

export function App() {
  const [config, setConfig] = useState<PublicConfig | null>(null);
  const [email, setEmail] = useState('');
  const [status, setStatus] = useState<RecordingState>('idle');
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const [last, setLast] = useState('');
  const [busy, setBusy] = useState(false);
  const [appInfo, setAppInfo] = useState<AppInfo | null>(null);
  const [update, setUpdate] = useState<UpdateStatus>({ state: 'idle' });
  const recorderRef = useRef<Recorder | null>(null);
  const configRef = useRef<PublicConfig | null>(null);

  configRef.current = config;

  const refresh = async () => {
    const c = await window.monkey.getConfig();
    setConfig(c);
  };

  useEffect(() => {
    refresh();
    window.monkey.onConfigChanged(refresh);
    window.monkey.getAppInfo().then(setAppInfo).catch(() => {});
    window.monkey.onUpdateStatus(setUpdate);
    const onFocus = () => refresh();
    window.addEventListener('focus', onFocus);
    return () => window.removeEventListener('focus', onFocus);
  }, []);

  const beginRecording = async () => {
    if (recorderRef.current) return;
    try {
      setError('');
      setMessage('Listening…');
      setStatus('listening');
      recorderRef.current = await startRecording();
    } catch (e) {
      setError(`Microphone error: ${(e as Error).message}`);
      setStatus('idle');
    }
  };

  const endRecording = async () => {
    const rec = recorderRef.current;
    if (!rec) return;
    recorderRef.current = null;
    try {
      setMessage('Transcribing…');
      setStatus('processing');
      const wav = await rec.stop();
      const c = configRef.current;
      const res = await window.monkey.transcribe(wav, {
        mode: c?.mode,
        style: c?.style,
        dictionary: c?.dictionary,
      });
      setLast(res.cleaned);
      setMessage('Done — pasted at your cursor.');
      setStatus('idle');
    } catch (e) {
      setError((e as Error).message);
      setStatus('idle');
    }
  };

  useEffect(() => {
    window.monkey.onRecordingStart(beginRecording);
    window.monkey.onRecordingStop(endRecording);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const login = async () => {
    try {
      setBusy(true);
      setError('');
      const c = await window.monkey.login(email.trim());
      setConfig(c);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const logout = async () => {
    setConfig(await window.monkey.logout());
  };

  const logoutAll = async () => {
    setConfig(await window.monkey.logoutAll());
  };

  const save = async (partial: Partial<PublicConfig>) => {
    const c = await window.monkey.saveConfig(partial);
    setConfig(c);
  };

  const toggleManual = () => {
    if (recorderRef.current) endRecording();
    else beginRecording();
  };

  const updateLabel = (u: UpdateStatus): string => {
    switch (u.state) {
      case 'checking':
        return 'Checking for updates…';
      case 'not-available':
        return 'You are up to date.';
      case 'available':
        return 'Update available — downloading…';
      case 'downloading':
        return `Downloading update… ${u.percent ?? 0}%`;
      case 'downloaded':
        return 'Update ready to install.';
      case 'error':
        return `Update error: ${u.error ?? 'unknown'}`;
      default:
        return '';
    }
  };

  if (!config) {
    return <div className="app">Loading…</div>;
  }

  return (
    <div className="app">
      <h1>monkey.ai</h1>
      <div className="sub">Hinglish dictation, pasted anywhere you type.</div>

      <div className="card">
        <div className="row">
          <span>
            Press <span className="hotkey">{config.hotkey}</span> to dictate
          </span>
          <button onClick={toggleManual} disabled={status === 'processing'}>
            {recorderRef.current ? 'Stop' : 'Record'}
          </button>
        </div>
        {config.hotkeyActive === false && (
          <div className="status error">
            Global hotkey unavailable (another app may own it). Use the Record button or tray →
            &quot;Toggle dictation&quot;, or set a different hotkey below.
          </div>
        )}
        <div className="status">
          {status === 'listening' ? 'Listening…' : status === 'processing' ? 'Transcribing…' : message}
        </div>
        {error && <div className="status error">{error}</div>}
        {last && <div className="last">{last}</div>}
      </div>

      <div className="card">
        <div className="row">
          <label>Account</label>
          {config.hasToken ? (
            <>
              <button className="secondary" onClick={logout}>
                Sign out
              </button>
              <button className="secondary" onClick={logoutAll}>
                Sign out all
              </button>
            </>
          ) : null}
        </div>
        {config.hasToken ? (
          <div className="status">Signed in as {config.email}</div>
        ) : (
          <div className="row">
            <input
              placeholder="you@email.com"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
            />
            <button onClick={login} disabled={busy || !email.includes('@')}>
              Sign in
            </button>
          </div>
        )}
      </div>

      <div className="card">
        <div className="row">
          <label>Server</label>
          <input
            defaultValue={config.apiBaseUrl}
            onBlur={(e) => save({ apiBaseUrl: e.target.value.trim() })}
          />
        </div>
        <div className="row">
          <label>Output</label>
          <select value={config.mode} onChange={(e) => save({ mode: e.target.value })}>
            <option value="english">Clean English</option>
            <option value="roman">Hinglish (roman)</option>
            <option value="devanagari">हिंदी (Devanagari)</option>
          </select>
        </div>
        <div className="row">
          <label>Style</label>
          <select value={config.style} onChange={(e) => save({ style: e.target.value })}>
            <option value="default">Plain</option>
            <option value="message">Chat message</option>
            <option value="email">Email</option>
            <option value="notes">Notes / bullets</option>
          </select>
        </div>
        <div className="row">
          <label>Hotkey</label>
          <input
            defaultValue={config.hotkey}
            onBlur={(e) => save({ hotkey: e.target.value.trim() })}
          />
        </div>
        <div className="row">
          <label>Dictionary</label>
          <input
            placeholder="Zentrix, UPI, Bengaluru"
            defaultValue={config.dictionary}
            onBlur={(e) => save({ dictionary: e.target.value })}
          />
        </div>
      </div>

      <div className="card">
        <div className="row">
          <label>About</label>
          <span className="status">
            {appInfo ? `v${appInfo.version} · ${appInfo.platform}` : ''}
          </span>
        </div>
        <div className="row">
          <label>Updates</label>
          <button className="secondary" onClick={() => window.monkey.checkForUpdates()}>
            Check for updates
          </button>
        </div>
        <div className="status">{updateLabel(update)}</div>
        {update.state === 'downloaded' && (
          <div className="row">
            <label>Restart to finish updating</label>
            <button onClick={() => window.monkey.installUpdate()}>Restart &amp; update</button>
          </div>
        )}
        <div className="row">
          <label>Share anonymous crash reports</label>
          <input
            type="checkbox"
            style={{ width: 'auto' }}
            checked={!!config.telemetry}
            onChange={(e) => save({ telemetry: e.target.checked })}
          />
        </div>
      </div>
    </div>
  );
}
