import { writeFileSync } from 'fs';
import { deflateSync } from 'zlib';

function chunk(type, data) {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length, 0);
  const typeBuf = Buffer.from(type, 'ascii');
  const crc = Buffer.alloc(4);
  // simple CRC32 placeholder - recalculated below
  const combined = Buffer.concat([typeBuf, data]);
  // We'll compute CRC properly
  return { len, type: typeBuf, data, combined };
}

function crc32(buf) {
  // Simple CRC32 implementation
  let crc = 0xFFFFFFFF;
  for (let i = 0; i < buf.length; i++) {
    crc ^= buf[i];
    for (let j = 0; j < 8; j++) {
      crc = (crc >>> 1) ^ (0xEDB88320 & -(crc & 1));
    }
  }
  return (crc ^ 0xFFFFFFFF) >>> 0;
}

function makePng(size, color) {
  const w = size;
  const h = size;
  // Raw pixel data: each row starts with filter byte 0, then RGBA
  const rowBytes = w * 4 + 1;
  const raw = Buffer.alloc(rowBytes * h);
  for (let y = 0; y < h; y++) {
    const offset = y * rowBytes;
    raw[offset] = 0; // filter: none
    for (let x = 0; x < w; x++) {
      raw[offset + 1 + x * 4] = color[0];     // R
      raw[offset + 2 + x * 4] = color[1];     // G
      raw[offset + 3 + x * 4] = color[2];     // B
      raw[offset + 4 + x * 4] = color[3];     // A
    }
  }

  const compressed = deflateSync(raw);

  // IHDR
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(w, 0);
  ihdr.writeUInt32BE(h, 4);
  ihdr[8] = 8;  // bit depth
  ihdr[9] = 6;  // color type: RGBA
  ihdr[10] = 0; // compression
  ihdr[11] = 0; // filter
  ihdr[12] = 0; // interlace

  const makeChunk = (type, data) => {
    const len = Buffer.alloc(4);
    len.writeUInt32BE(data.length, 0);
    const typeBuf = Buffer.from(type, 'ascii');
    const crcVal = crc32(Buffer.concat([typeBuf, data]));
    const crcBuf = Buffer.alloc(4);
    crcBuf.writeUInt32BE(crcVal, 0);
    return Buffer.concat([len, typeBuf, data, crcBuf]);
  };

  const png = Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A]), // signature
    makeChunk('IHDR', ihdr),
    makeChunk('IDAT', compressed),
    makeChunk('IEND', Buffer.alloc(0)),
  ]);

  return png;
}

// RTK brand colors: dark blue background (#0f172a), blue circle (#3b82f6), white text
// For simplicity: solid background with circle
function drawIcon(size) {
  const w = size;
  const h = size;
  const rowBytes = w * 4 + 1;
  const raw = Buffer.alloc(rowBytes * h);
  const cx = w / 2;
  const cy = h / 2;
  const r = w * 0.4;

  for (let y = 0; y < h; y++) {
    const offset = y * rowBytes;
    raw[offset] = 0;
    for (let x = 0; x < w; x++) {
      const dx = x - cx;
      const dy = y - cy;
      const dist = Math.sqrt(dx * dx + dy * dy);
      const pi = offset + 1 + x * 4;
      if (dist <= r) {
        // blue circle #3b82f6
        raw[pi] = 0x3b;
        raw[pi + 1] = 0x82;
        raw[pi + 2] = 0xf6;
        raw[pi + 3] = 0xff;
      } else {
        // dark bg #0f172a
        raw[pi] = 0x0f;
        raw[pi + 1] = 0x17;
        raw[pi + 2] = 0x2a;
        raw[pi + 3] = 0xff;
      }
    }
  }

  const compressed = deflateSync(raw);

  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(w, 0);
  ihdr.writeUInt32BE(h, 4);
  ihdr[8] = 8;
  ihdr[9] = 6;
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = 0;

  const makeChunk = (type, data) => {
    const len = Buffer.alloc(4);
    len.writeUInt32BE(data.length, 0);
    const typeBuf = Buffer.from(type, 'ascii');
    const crcVal = crc32(Buffer.concat([typeBuf, data]));
    const crcBuf = Buffer.alloc(4);
    crcBuf.writeUInt32BE(crcVal, 0);
    return Buffer.concat([len, typeBuf, data, crcBuf]);
  };

  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A]),
    makeChunk('IHDR', ihdr),
    makeChunk('IDAT', compressed),
    makeChunk('IEND', Buffer.alloc(0)),
  ]);
}

writeFileSync('C:/Users/PC/rtk-pos/packages/client/public/icon-192.png', drawIcon(192));
writeFileSync('C:/Users/PC/rtk-pos/packages/client/public/icon-512.png', drawIcon(512));

console.log('Icônes PNG générées : icon-192.png, icon-512.png');
