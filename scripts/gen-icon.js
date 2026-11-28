'use strict';
// Generates a placeholder 512x512 app icon at apps/desktop/build/icon.png.
// Replace that file with the real brand icon later (electron-builder converts
// a 512x512 PNG into .ico / .icns automatically).

const fs = require('node:fs');
const path = require('node:path');
const zlib = require('node:zlib');

const SIZE = 512;

const CRC = (() => {
  const t = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    t[n] = c >>> 0;
  }
  return t;
})();

function crc32(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) c = CRC[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

function chunk(type, data) {
  const typeBuf = Buffer.from(type, 'ascii');
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length, 0);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(Buffer.concat([typeBuf, data])), 0);
  return Buffer.concat([len, typeBuf, data, crc]);
}

function makeIcon() {
  const w = SIZE;
  const h = SIZE;
  const raw = Buffer.alloc(h * (1 + w * 4));
  const cx = 256;
  const cy = 256;
  const R = 205;
  const eyeY = 225;
  const eyeDX = 62;
  const eyeR = 30;
  const noseY = 300;
  const noseR = 20;

  for (let y = 0; y < h; y++) {
    const rowStart = y * (1 + w * 4);
    raw[rowStart] = 0; // filter: none
    for (let x = 0; x < w; x++) {
      const o = rowStart + 1 + x * 4;
      const dx = x - cx;
      const dy = y - cy;
      let r = 0;
      let g = 0;
      let b = 0;
      let a = 0;
      if (dx * dx + dy * dy <= R * R) {
        r = 244;
        g = 63;
        b = 94;
        a = 255; // rose face
      }
      const e1 = (x - (cx - eyeDX)) ** 2 + (y - eyeY) ** 2;
      const e2 = (x - (cx + eyeDX)) ** 2 + (y - eyeY) ** 2;
      if (e1 <= eyeR * eyeR || e2 <= eyeR * eyeR) {
        r = 26;
        g = 26;
        b = 30;
        a = 255; // eyes
      }
      if ((x - cx) ** 2 + (y - noseY) ** 2 <= noseR * noseR) {
        r = 26;
        g = 26;
        b = 30;
        a = 255; // nose
      }
      raw[o] = r;
      raw[o + 1] = g;
      raw[o + 2] = b;
      raw[o + 3] = a;
    }
  }

  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(w, 0);
  ihdr.writeUInt32BE(h, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 6; // colour type RGBA
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = 0;

  const sig = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
  const idat = zlib.deflateSync(raw, { level: 9 });
  return Buffer.concat([sig, chunk('IHDR', ihdr), chunk('IDAT', idat), chunk('IEND', Buffer.alloc(0))]);
}

const outDir = path.join(__dirname, '..', 'apps', 'desktop', 'build');
fs.mkdirSync(outDir, { recursive: true });
const outFile = path.join(outDir, 'icon.png');
fs.writeFileSync(outFile, makeIcon());
console.log('wrote', outFile, `(${fs.statSync(outFile).size} bytes)`);
