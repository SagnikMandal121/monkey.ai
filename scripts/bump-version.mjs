#!/usr/bin/env node
import fs from 'node:fs';
import path from 'node:path';

const files = [
  'package.json',
  'packages/core/package.json',
  'services/api/package.json',
  'apps/desktop/package.json',
];
const kinds = new Set(['patch', 'minor', 'major']);

function bump(version, kind) {
  const [maj, min, pat] = version.split('.').map(Number);
  if (kind === 'major') return `${maj + 1}.0.0`;
  if (kind === 'minor') return `${maj}.${min + 1}.0`;
  return `${maj}.${min}.${pat + 1}`;
}

const args = process.argv.slice(2);
const dryRun = args.includes('--dry-run');
const arg = args.find((a) => !a.startsWith('--'));

if (!arg || arg === '--help' || arg === '-h') {
  console.log('Usage: node scripts/bump-version.mjs <patch|minor|major|x.y.z> [--dry-run]');
  process.exit(arg ? 0 : 1);
}

const rootPkgPath = path.resolve('package.json');
const rootPkg = JSON.parse(fs.readFileSync(rootPkgPath, 'utf8'));
const next = kinds.has(arg) ? bump(rootPkg.version, arg) : arg;
if (!/^\d+\.\d+\.\d+$/.test(next)) {
  console.error(`Invalid version: ${arg}`);
  process.exit(1);
}

for (const rel of files) {
  const p = path.resolve(rel);
  if (!fs.existsSync(p)) continue;
  const pkg = JSON.parse(fs.readFileSync(p, 'utf8'));
  const from = pkg.version;
  pkg.version = next;
  if (!dryRun) fs.writeFileSync(p, JSON.stringify(pkg, null, 2) + '\n', 'utf8');
  console.log(`${dryRun ? '[dry-run] ' : ''}${rel}: ${from} -> ${next}`);
}
