#!/usr/bin/env node
import fs from 'node:fs';
import path from 'node:path';

const dir = path.resolve('apps/desktop/release');
const wanted =
  process.platform === 'win32'
    ? ['.exe']
    : process.platform === 'darwin'
      ? ['.dmg', '.zip']
      : ['.AppImage', '.deb'];

if (!fs.existsSync(dir)) {
  console.error(`release directory not found: ${dir}`);
  process.exit(1);
}

const files = fs.readdirSync(dir).filter((f) => wanted.some((ext) => f.endsWith(ext)));
if (files.length === 0) {
  console.error(`no expected artifacts (${wanted.join(', ')}) in ${dir}`);
  process.exit(1);
}

console.log(`verified ${files.length} artifact(s): ${files.join(', ')}`);
