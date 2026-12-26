import {test} from 'node:test';
import assert from 'node:assert/strict';
import {containsExifOrGpsMetadata, sanitizeCommentPhoto} from '../lib/photo-sanitize.ts';

function crc32(bytes: Uint8Array): number {
  let c = 0xffffffff;
  for (let i = 0; i < bytes.byteLength; i++) {
    c ^= bytes[i];
    for (let bit = 0; bit < 8; bit++) {
      c = (c & 1) !== 0 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    }
  }
  return (c ^ 0xffffffff) >>> 0;
}

function pngChunk(type: string, data: Uint8Array): Uint8Array {
  const out = new Uint8Array(12 + data.byteLength);
  const view = new DataView(out.buffer);
  view.setUint32(0, data.byteLength, false);
  for (let i = 0; i < 4; i++) out[4 + i] = type.charCodeAt(i);
  out.set(data, 8);
  view.setUint32(8 + data.byteLength, crc32(out.subarray(4, 8 + data.byteLength)), false);
  return out;
}

function concat(...arrays: Uint8Array[]): Uint8Array {
  const total = arrays.reduce((sum, a) => sum + a.byteLength, 0);
  const out = new Uint8Array(total);
  let offset = 0;
  for (const a of arrays) {
    out.set(a, offset);
    offset += a.byteLength;
  }
  return out;
}

function jpegWithExifGps(): Uint8Array {
  const exifPayload = new TextEncoder().encode('Exif\0\0MM\0*\0\0\0\x08GPSInfo45.7341,-122.7123');
  const app1 = concat(
    new Uint8Array([0xff, 0xe1, ((exifPayload.byteLength + 2) >>> 8) & 0xff, (exifPayload.byteLength + 2) & 0xff]),
    exifPayload,
  );
  const comPayload = new TextEncoder().encode('PhoneGPS:45.7341,-122.7123');
  const com = concat(
    new Uint8Array([0xff, 0xfe, ((comPayload.byteLength + 2) >>> 8) & 0xff, (comPayload.byteLength + 2) & 0xff]),
    comPayload,
  );
  const sof0 = new Uint8Array([
    0xff, 0xc0, 0x00, 0x0b, 0x08, 0x00, 0x20, 0x00, 0x40, 0x01, 0x01, 0x11, 0x00,
  ]);
  const sos = new Uint8Array([0xff, 0xda, 0x00, 0x08, 0x01, 0x01, 0x00, 0x00, 0x3f, 0x00]);
  const scanData = new Uint8Array([0x12, 0xff, 0x00, 0x34, 0xff, 0xd0, 0x56]);
  return concat(new Uint8Array([0xff, 0xd8]), app1, com, sof0, sos, scanData, new Uint8Array([0xff, 0xd9]));
}

function pngWithExifAndText(): Uint8Array {
  const sig = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
  const ihdr = new Uint8Array(13);
  const view = new DataView(ihdr.buffer);
  view.setUint32(0, 64, false);
  view.setUint32(4, 32, false);
  ihdr[8] = 8;
  ihdr[9] = 2;
  const exif = new TextEncoder().encode('GPSLatitude=45.7341');
  const itxt = new TextEncoder().encode('XML:com.adobe.xmp\0\0\0\0\0<gps>45.7341,-122.7123</gps>');
  return concat(
    sig,
    pngChunk('IHDR', ihdr),
    pngChunk('eXIf', exif),
    pngChunk('iTXt', itxt),
    pngChunk('IDAT', new Uint8Array([0x78, 0x9c, 0x63, 0x00, 0x00, 0x00, 0x01, 0x00, 0x01])),
    pngChunk('IEND', new Uint8Array(0)),
  );
}

function webpChunk(fourcc: string, data: Uint8Array): Uint8Array {
  const pad = data.byteLength & 1;
  const out = new Uint8Array(8 + data.byteLength + pad);
  for (let i = 0; i < 4; i++) out[i] = fourcc.charCodeAt(i);
  new DataView(out.buffer).setUint32(4, data.byteLength, true);
  out.set(data, 8);
  return out;
}

function webpWithExifAndXmp(): Uint8Array {
  const vp8xData = new Uint8Array(10);
  vp8xData[0] = 0x04 | 0x08 | 0x20; // XMP + EXIF + ICC flags
  vp8xData[4] = 63; // width 64 - 1
  vp8xData[7] = 31; // height 32 - 1
  const vp8lData = new Uint8Array([0x2f, 0x3f, 0x80, 0x07, 0x00]);
  const exif = new TextEncoder().encode('GPS45.7341,-122.7123');
  const xmp = new TextEncoder().encode('<xmp>GPS45.7341</xmp>');
  const body = concat(
    new TextEncoder().encode('WEBP'),
    webpChunk('VP8X', vp8xData),
    webpChunk('EXIF', exif),
    webpChunk('XMP ', xmp),
    webpChunk('VP8L', vp8lData),
  );
  const riff = new Uint8Array(8);
  riff.set(new TextEncoder().encode('RIFF'), 0);
  new DataView(riff.buffer).setUint32(4, body.byteLength, true);
  return concat(riff, body);
}

test('strips EXIF, GPS, and comment metadata from JPEG images', () => {
  const raw = jpegWithExifGps();
  assert.equal(containsExifOrGpsMetadata(raw), true);
  const clean = sanitizeCommentPhoto(raw);
  assert.equal(clean.ok, true);
  if (!clean.ok) return;
  assert.equal(clean.contentType, 'image/jpeg');
  assert.equal(clean.width, 64);
  assert.equal(clean.height, 32);
  assert.equal(containsExifOrGpsMetadata(clean.bytes), false);
  const text = new TextDecoder('latin1').decode(clean.bytes);
  assert.equal(text.includes('GPSInfo'), false);
  assert.equal(text.includes('45.7341'), false);
  assert.equal(text.includes('PhoneGPS'), false);
});

test('strips eXIf and iTXt GPS chunks from PNG images', () => {
  const raw = pngWithExifAndText();
  assert.equal(containsExifOrGpsMetadata(raw), true);
  const clean = sanitizeCommentPhoto(raw);
  assert.equal(clean.ok, true);
  if (!clean.ok) return;
  assert.equal(clean.contentType, 'image/png');
  assert.equal(clean.width, 64);
  assert.equal(clean.height, 32);
  assert.equal(containsExifOrGpsMetadata(clean.bytes), false);
  assert.equal(new TextDecoder('latin1').decode(clean.bytes).includes('45.7341'), false);
});

test('strips EXIF and XMP chunks from WebP and clears VP8X flags', () => {
  const raw = webpWithExifAndXmp();
  assert.equal(containsExifOrGpsMetadata(raw), true);
  const clean = sanitizeCommentPhoto(raw);
  assert.equal(clean.ok, true);
  if (!clean.ok) return;
  assert.equal(clean.contentType, 'image/webp');
  assert.equal(clean.width, 64);
  assert.equal(clean.height, 32);
  assert.equal(containsExifOrGpsMetadata(clean.bytes), false);
  assert.equal(new TextDecoder('latin1').decode(clean.bytes).includes('GPS45.7341'), false);
  const outerSize = new DataView(clean.bytes.buffer, clean.bytes.byteOffset, clean.bytes.byteLength).getUint32(4, true);
  assert.equal(outerSize, clean.bytes.byteLength - 8);
});

test('rejects unsupported or corrupt inputs', () => {
  assert.equal(sanitizeCommentPhoto(new Uint8Array(0)).ok, false);
  assert.equal(sanitizeCommentPhoto(new TextEncoder().encode('<svg></svg>')).ok, false);
  assert.equal(sanitizeCommentPhoto(new Uint8Array([0xff, 0xd8, 0xff, 0xe1, 0x00, 0x04])).ok, false);
  // Crafted zero-length JPEG segment must terminate inspection without hanging.
  assert.equal(containsExifOrGpsMetadata(new Uint8Array([0xff, 0xd8, 0xff, 0xc0, 0x00, 0x00])), false);
  // Non-empty PNG IEND chunk with valid CRC must be rejected.
  const sig = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
  const ihdr = new Uint8Array(13);
  new DataView(ihdr.buffer).setUint32(0, 1, false);
  new DataView(ihdr.buffer).setUint32(4, 1, false);
  ihdr[8] = 8;
  ihdr[9] = 2;
  const badPng = concat(sig, pngChunk('IHDR', ihdr), pngChunk('IDAT', new Uint8Array([0x78, 0x9c, 0x63, 0x00])), pngChunk('IEND', new Uint8Array([1])));
  assert.equal(sanitizeCommentPhoto(badPng).ok, false);
});
