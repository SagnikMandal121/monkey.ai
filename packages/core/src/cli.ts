import fs from 'node:fs';
import path from 'node:path';

// Minimal .env loader so the CLI needs no dependencies.
function loadEnv(): void {
  const envPath = path.join(process.cwd(), '.env');
  if (!fs.existsSync(envPath)) return;
  const lines = fs.readFileSync(envPath, 'utf8').split(/\r?\n/);
  for (const line of lines) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#')) continue;
    const eq = trimmed.indexOf('=');
    if (eq === -1) continue;
    const key = trimmed.slice(0, eq).trim();
    let val = trimmed.slice(eq + 1).trim();
    if ((val.startsWith('"') && val.endsWith('"')) || (val.startsWith("'") && val.endsWith("'"))) {
      val = val.slice(1, -1);
    }
    if (!(key in process.env)) process.env[key] = val;
  }
}

interface Args {
  file?: string;
  mode?: string;
  style?: string;
  instruction?: string;
  clean: boolean;
  help?: boolean;
}

function parseArgs(argv: string[]): Args {
  const args: Args = { clean: true };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === '--mode') args.mode = argv[++i];
    else if (a === '--style') args.style = argv[++i];
    else if (a === '--instruction') args.instruction = argv[++i];
    else if (a === '--no-clean') args.clean = false;
    else if (a === '--help' || a === '-h') args.help = true;
    else if (!a.startsWith('--')) args.file = a;
  }
  return args;
}

function usage(): void {
  console.log(`monkey.ai — transcribe + clean Hinglish audio

Usage:
  npm run cli -- <audio-file> [options]

Options:
  --mode english|roman|devanagari      Output language mode (default: env CLEANUP_MODE)
  --style default|email|message|notes  Output formatting (default: env CLEANUP_STYLE)
  --instruction "..."                  Extra instruction, e.g. "make this an email"
  --no-clean                           Print raw transcript only
`);
}

async function main(): Promise<void> {
  loadEnv();
  const args = parseArgs(process.argv.slice(2));

  if (args.help) {
    usage();
    process.exit(0);
  }
  if (!args.file) {
    usage();
    process.exit(1);
  }

  if (!fs.existsSync(args.file)) {
    console.error(`File not found: ${args.file}`);
    process.exit(1);
  }

  const { transcribeAndClean } = await import('./index');
  try {
    console.log('Transcribing...');
    const { raw, cleaned } = await transcribeAndClean(args.file, {
      clean: args.clean,
      mode: args.mode as any,
      style: args.style as any,
      instruction: args.instruction,
    });
    console.log('\n--- RAW TRANSCRIPT ---');
    console.log(raw || '(empty)');
    if (args.clean) {
      console.log('\n--- CLEANED ---');
      console.log(cleaned || '(empty)');
    }
  } catch (err) {
    console.error('Error:', (err as Error).message);
    process.exit(1);
  }
}

main();
