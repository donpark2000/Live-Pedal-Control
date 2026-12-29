// Draws the installed app's icons, icons/*.png: four module buttons and a slider. The PNG
// code is the GP-200 & GP-50 Patch Manager's (same author). tests/offline.test.js redraws
// them, and fails if a file is out of date.
//
//   node tools/make-icons.js [folder]

import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { deflateSync } from "node:zlib";

/** Android cuts a maskable icon to its own shape: only the middle circle, 80% wide, is sure to show. */
export const ICONS = [
  { file: "icons/icon-192.png", size: 192, maskable: false },
  { file: "icons/icon-512.png", size: 512, maskable: false },
  { file: "icons/maskable-512.png", size: 512, maskable: true },
];

// The app's own colours (style.css).
const BACK = [0x17, 0x30, 0x4f];
const ON = [0x35, 0xc4, 0x6a];
const OFF = [0x6b, 0x74, 0x82];
const TRACK = [0x10, 0x14, 0x1a];
const FILL = [0x5a, 0xa9, 0xff];

/** The shapes, in units of the icon's width (0..1), drawn in order. */
function shapes(maskable) {
  const roundRect = (x0, y0, x1, y1, r) => (x, y) => {
    if (x < x0 || x > x1 || y < y0 || y > y1) return false;
    const cx = Math.min(Math.max(x, x0 + r), x1 - r);
    const cy = Math.min(Math.max(y, y0 + r), y1 - r);
    return (x - cx) ** 2 + (y - cy) ** 2 <= r * r;
  };
  const k = maskable ? 0.76 : 1;
  const box = (color, x0, y0, x1, y1, r) => {
    const at = (v) => 0.5 + (v - 0.5) * k;
    return { color, inside: roundRect(at(x0), at(y0), at(x1), at(y1), r * k) };
  };
  return [
    maskable ? { color: BACK, inside: () => true } : box(BACK, 0.04, 0.04, 0.96, 0.96, 0.18),
    box(ON, 0.16, 0.17, 0.47, 0.41, 0.05),
    box(OFF, 0.53, 0.17, 0.84, 0.41, 0.05),
    box(OFF, 0.16, 0.46, 0.47, 0.7, 0.05),
    box(ON, 0.53, 0.46, 0.84, 0.7, 0.05),
    box(TRACK, 0.16, 0.75, 0.84, 0.85, 0.04),
    box(FILL, 0.16, 0.75, 0.6, 0.85, 0.04),
  ];
}

/** RGBA pixels, row by row, for a square icon of `size` pixels. */
export function drawIcon({ size, maskable }) {
  const N = 4; // samples per pixel, each way
  const list = shapes(maskable);
  const px = Buffer.alloc(size * size * 4);
  for (let py = 0; py < size; py++) {
    for (let pxl = 0; pxl < size; pxl++) {
      let r = 0, g = 0, b = 0, a = 0;
      for (let sy = 0; sy < N; sy++) {
        for (let sx = 0; sx < N; sx++) {
          const x = (pxl + (sx + 0.5) / N) / size;
          const y = (py + (sy + 0.5) / N) / size;
          let hit = null;
          for (const s of list) if (s.inside(x, y)) hit = s.color;
          if (hit) { r += hit[0]; g += hit[1]; b += hit[2]; a++; }
        }
      }
      const o = (py * size + pxl) * 4;
      // Colour averaged over the covered samples (no dark fringe at the edge), coverage as alpha.
      if (a) { px[o] = Math.round(r / a); px[o + 1] = Math.round(g / a); px[o + 2] = Math.round(b / a); }
      px[o + 3] = Math.round((a / (N * N)) * 255);
    }
  }
  return px;
}

const CRC_TABLE = Array.from({ length: 256 }, (_, n) => {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c >>> 0;
});
function crc32(buf) {
  let c = 0xffffffff;
  for (const byte of buf) c = CRC_TABLE[(c ^ byte) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}
function chunk(type, data) {
  const head = Buffer.alloc(8);
  head.writeUInt32BE(data.length, 0);
  head.write(type, 4, "ascii");
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(Buffer.concat([head.subarray(4), data])), 0);
  return Buffer.concat([head, data, crc]);
}

/** A PNG file (8-bit RGBA, no filtering) of square RGBA pixels. */
export function encodePng(size, rgba) {
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(size, 0);
  ihdr.writeUInt32BE(size, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 6; // RGBA
  const rows = Buffer.alloc(size * (size * 4 + 1));
  for (let y = 0; y < size; y++) rgba.copy(rows, y * (size * 4 + 1) + 1, y * size * 4, (y + 1) * size * 4);
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk("IHDR", ihdr),
    chunk("IDAT", deflateSync(rows, { level: 9 })),
    chunk("IEND", Buffer.alloc(0)),
  ]);
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const out = process.argv[2] ?? join(dirname(fileURLToPath(import.meta.url)), "..");
  for (const icon of ICONS) {
    const path = join(out, icon.file);
    mkdirSync(dirname(path), { recursive: true });
    const png = encodePng(icon.size, drawIcon(icon));
    writeFileSync(path, png);
    console.log(`make-icons: wrote ${path} (${png.length} bytes)`);
  }
}
