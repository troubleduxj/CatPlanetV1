/**
 * Generates PWA icons (PNG) from a procedural mini planet drawing.
 * Zero dependencies: RGBA raster + zlib deflate + PNG chunks.
 * Run: node scripts/make-icons.mjs
 */
import { deflateSync } from 'node:zlib';
import { writeFileSync, mkdirSync } from 'node:fs';

function crc32(buf) {
  let table = crc32.table;
  if (!table) {
    table = crc32.table = new Int32Array(256);
    for (let n = 0; n < 256; n++) {
      let c = n;
      for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
      table[n] = c;
    }
  }
  let crc = 0xffffffff;
  for (const b of buf) crc = table[(crc ^ b) & 0xff] ^ (crc >>> 8);
  return (crc ^ 0xffffffff) >>> 0;
}

function chunk(type, data) {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length);
  const typeBuf = Buffer.from(type, 'ascii');
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(Buffer.concat([typeBuf, data])));
  return Buffer.concat([len, typeBuf, data, crc]);
}

function png(width, height, rgba) {
  const sig = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 6; // RGBA
  // rows with filter byte 0
  const stride = width * 4;
  const raw = Buffer.alloc((stride + 1) * height);
  for (let y = 0; y < height; y++) {
    raw[y * (stride + 1)] = 0;
    rgba.copy(raw, y * (stride + 1) + 1, y * stride, (y + 1) * stride);
  }
  const idat = deflateSync(raw, { level: 9 });
  return Buffer.concat([sig, chunk('IHDR', ihdr), chunk('IDAT', idat), chunk('IEND', Buffer.alloc(0))]);
}

/** Draws the mini planet: space bg (opaque), green sphere, highlight, paw crater dots. */
function drawPlanet(size) {
  const rgba = Buffer.alloc(size * size * 4);
  const cx = size / 2;
  const cy = size * 0.54;
  const R = size * 0.36;
  const put = (x, y, r, g, b, a) => {
    const i = (y * size + x) * 4;
    rgba[i] = r;
    rgba[i + 1] = g;
    rgba[i + 2] = b;
    rgba[i + 3] = a;
  };
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const dx = x - cx;
      const dy = y - cy;
      const d = Math.sqrt(dx * dx + dy * dy);
      if (d <= R) {
        // sphere shading: light from top-left
        const light = Math.max(0, (-dx - dy) / (R * 1.6));
        const base = [0x5d, 0x8a, 0x55];
        const shade = base.map((c) =>
          Math.round(c * (0.55 + 0.45 * light) + 40 * light * light),
        );
        put(x, y, shade[0], shade[1], shade[2], 255);
        // land blobs (deterministic pattern)
        const blob =
          Math.sin(x * 0.09 + y * 0.13) * Math.cos(y * 0.07 - x * 0.05) > 0.45 && d < R * 0.9;
        if (blob) put(x, y, 0x77, 0xa3, 0x5e, 255);
        // paw craters
        const paws = [
          [cx - R * 0.3, cy - R * 0.15, R * 0.1],
          [cx + R * 0.25, cy + R * 0.2, R * 0.12],
          [cx + R * 0.05, cy + R * 0.45, R * 0.09],
        ];
        for (const [px, py, pr] of paws) {
          const pd = Math.sqrt((x - px) ** 2 + (y - py) ** 2);
          if (pd < pr) put(x, y, 0x4a, 0x6f, 0x45, 255);
        }
      } else if (d <= R * 1.12) {
        // atmosphere rim
        const t = 1 - (d - R) / (R * 0.12);
        put(x, y, 0x8f, 0xd0, 0xe8, Math.round(90 * t));
      } else {
        // deep space
        put(x, y, 0x0a, 0x0d, 0x16, 255);
        // sparse stars
        const star = (x * 7 + y * 13) % 97 === 0;
        if (star) put(x, y, 0xec, 0xe7, 0xd6, 255);
      }
    }
  }
  return png(size, size, rgba);
}

mkdirSync('public', { recursive: true });
for (const size of [192, 512]) {
  writeFileSync(`public/pwa-${size}.png`, drawPlanet(size));
  console.log(`✓ public/pwa-${size}.png`);
}
