export const MAX_COMMENT_PHOTO_BYTES = 5 * 1024 * 1024;
export const MAX_COMMENT_PHOTO_DIMENSION = 12000;

export type CommentPhotoContentType = 'image/jpeg' | 'image/png' | 'image/webp';
export type SanitizedPhotoResult =
  | {ok: true; bytes: Uint8Array; contentType: CommentPhotoContentType; width: number; height: number}
  | {ok: false; reason: string};

const PNG_SIGNATURE = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
const ALLOWED_PNG_CHUNKS = new Set(['IHDR', 'PLTE', 'tRNS', 'gAMA', 'cHRM', 'sRGB', 'pHYs', 'IDAT', 'IEND']);
const ALLOWED_WEBP_CHUNKS = new Set(['VP8 ', 'VP8L', 'VP8X', 'ALPH', 'ANIM', 'ANMF']);

// Clean 16-byte JFIF APP0 marker segment emitted after SOI so viewers still decode pixel density cleanly without camera tags.
const JFIF_APP0_SEGMENT = new Uint8Array([
  0xff, 0xe0, 0x00, 0x10,
  0x4a, 0x46, 0x49, 0x46, 0x00,
  0x01, 0x01, 0x00, 0x00, 0x01, 0x00, 0x01, 0x00, 0x00,
]);

const CRC32_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let i = 0; i < 256; i++) {
    let c = i;
    for (let bit = 0; bit < 8; bit++) {
      c = (c & 1) !== 0 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    }
    table[i] = c >>> 0;
  }
  return table;
})();

function crc32(bytes: Uint8Array, start: number, end: number): number {
  let c = 0xffffffff;
  for (let i = start; i < end; i++) {
    c = CRC32_TABLE[(c ^ bytes[i]) & 0xff] ^ (c >>> 8);
  }
  return (c ^ 0xffffffff) >>> 0;
}

function readUint16BE(bytes: Uint8Array, offset: number): number {
  return (bytes[offset] << 8) | bytes[offset + 1];
}

function readUint24LE(bytes: Uint8Array, offset: number): number {
  return bytes[offset] | (bytes[offset + 1] << 8) | (bytes[offset + 2] << 16);
}

function readUint32BE(bytes: Uint8Array, offset: number): number {
  return new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength).getUint32(offset, false);
}

function readUint32LE(bytes: Uint8Array, offset: number): number {
  return new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength).getUint32(offset, true);
}

function writeUint32LE(bytes: Uint8Array, offset: number, value: number): void {
  new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength).setUint32(offset, value >>> 0, true);
}

function readAscii(bytes: Uint8Array, start: number, length: number): string {
  let out = '';
  for (let i = 0; i < length; i++) {
    out += String.fromCharCode(bytes[start + i]);
  }
  return out;
}

function concatBytes(parts: readonly Uint8Array[]): Uint8Array {
  let total = 0;
  for (const part of parts) total += part.byteLength;
  const result = new Uint8Array(total);
  let offset = 0;
  for (const part of parts) {
    result.set(part, offset);
    offset += part.byteLength;
  }
  return result;
}

function isValidDimensions(width: number, height: number): boolean {
  return Number.isInteger(width) && Number.isInteger(height) &&
    width >= 1 && height >= 1 &&
    width <= MAX_COMMENT_PHOTO_DIMENSION && height <= MAX_COMMENT_PHOTO_DIMENSION;
}

function isPng(bytes: Uint8Array): boolean {
  if (bytes.byteLength < PNG_SIGNATURE.byteLength) return false;
  for (let i = 0; i < PNG_SIGNATURE.byteLength; i++) {
    if (bytes[i] !== PNG_SIGNATURE[i]) return false;
  }
  return true;
}

function isJpeg(bytes: Uint8Array): boolean {
  return bytes.byteLength >= 4 && bytes[0] === 0xff && bytes[1] === 0xd8;
}

function isWebp(bytes: Uint8Array): boolean {
  return bytes.byteLength >= 12 &&
    readAscii(bytes, 0, 4) === 'RIFF' &&
    readAscii(bytes, 8, 4) === 'WEBP';
}

function isSofMarker(marker: number): boolean {
  return marker === 0xc0 || marker === 0xc1 || marker === 0xc2 || marker === 0xc3 ||
    marker === 0xc5 || marker === 0xc6 || marker === 0xc7 ||
    marker === 0xc9 || marker === 0xca || marker === 0xcb ||
    marker === 0xcd || marker === 0xce || marker === 0xcf;
}

function sanitizeJpeg(input: Uint8Array): SanitizedPhotoResult {
  const parts: Uint8Array[] = [new Uint8Array([0xff, 0xd8]), JFIF_APP0_SEGMENT];
  let offset = 2;
  let width = 0;
  let height = 0;
  let sawScan = false;
  let sawEoi = false;

  while (offset < input.byteLength) {
    if (input[offset] !== 0xff) {
      return {ok: false, reason: 'Invalid JPEG marker framing.'};
    }
    while (offset < input.byteLength && input[offset] === 0xff) offset++;
    if (offset >= input.byteLength) {
      return {ok: false, reason: 'Truncated JPEG marker.'};
    }
    const marker = input[offset++];
    if (marker === 0x00) {
      return {ok: false, reason: 'Unexpected byte-stuffed marker outside scan data.'};
    }
    if (marker === 0xd9) {
      parts.push(new Uint8Array([0xff, 0xd9]));
      sawEoi = true;
      break;
    }
    if (marker === 0x01 || (marker >= 0xd0 && marker <= 0xd7)) {
      parts.push(new Uint8Array([0xff, marker]));
      continue;
    }
    if (marker === 0xd8) {
      return {ok: false, reason: 'Unexpected nested JPEG start marker.'};
    }
    if (offset + 2 > input.byteLength) {
      return {ok: false, reason: 'Truncated JPEG segment length.'};
    }
    const segLength = readUint16BE(input, offset);
    if (segLength < 2 || offset + segLength > input.byteLength) {
      return {ok: false, reason: 'Invalid JPEG segment length.'};
    }
    const segStart = offset - 2;
    const segEnd = offset + segLength;

    if (marker === 0xda) {
      // SOS header is followed by entropy-coded scan data until a real marker other than 0xFF00 or restart RST0..RST7.
      sawScan = true;
      let scanPos = segEnd;
      let nextMarkerPos = -1;
      let nextMarker = -1;
      while (scanPos < input.byteLength) {
        if (input[scanPos] !== 0xff) {
          scanPos++;
          continue;
        }
        const markerStart = scanPos;
        while (scanPos < input.byteLength && input[scanPos] === 0xff) scanPos++;
        if (scanPos >= input.byteLength) {
          return {ok: false, reason: 'Truncated JPEG scan data.'};
        }
        const candidate = input[scanPos];
        if (candidate === 0x00 || (candidate >= 0xd0 && candidate <= 0xd7)) {
          scanPos++;
          continue;
        }
        nextMarkerPos = markerStart;
        nextMarker = candidate;
        break;
      }
      if (nextMarkerPos === -1) {
        return {ok: false, reason: 'Missing end marker after JPEG scan data.'};
      }
      parts.push(input.slice(segStart, nextMarkerPos));
      offset = nextMarkerPos;
      if (nextMarker === 0xd9) {
        parts.push(new Uint8Array([0xff, 0xd9]));
        sawEoi = true;
        break;
      }
      continue;
    }

    // Strip all APP0..APP15 (replaced by clean JFIF APP0 above) and COM comments so no EXIF, GPS, XMP, IPTC, ICC, or maker notes survive.
    if ((marker >= 0xe0 && marker <= 0xef) || marker === 0xfe) {
      offset = segEnd;
      continue;
    }

    if (isSofMarker(marker)) {
      if (segLength < 7) {
        return {ok: false, reason: 'Invalid JPEG frame header.'};
      }
      height = readUint16BE(input, offset + 3);
      width = readUint16BE(input, offset + 5);
    }

    parts.push(input.slice(segStart, segEnd));
    offset = segEnd;
  }

  if (!sawEoi || !sawScan || !isValidDimensions(width, height)) {
    return {ok: false, reason: 'Invalid or incomplete JPEG image.'};
  }
  const clean = concatBytes(parts);
  return {ok: true, bytes: clean, contentType: 'image/jpeg', width, height};
}

function sanitizePng(input: Uint8Array): SanitizedPhotoResult {
  const parts: Uint8Array[] = [PNG_SIGNATURE];
  let offset = PNG_SIGNATURE.byteLength;
  let width = 0;
  let height = 0;
  let sawIhdr = false;
  let sawIdat = false;
  let sawIend = false;

  while (offset + 12 <= input.byteLength) {
    const length = readUint32BE(input, offset);
    if (offset + 12 + length > input.byteLength) {
      return {ok: false, reason: 'Truncated PNG chunk.'};
    }
    const typeStart = offset + 4;
    const dataStart = offset + 8;
    const dataEnd = dataStart + length;
    const crcOffset = dataEnd;
    const chunkType = readAscii(input, typeStart, 4);
    const storedCrc = readUint32BE(input, crcOffset);
    const computedCrc = crc32(input, typeStart, dataEnd);
    if (storedCrc !== computedCrc) {
      return {ok: false, reason: 'Corrupt PNG chunk checksum.'};
    }

    if (!sawIhdr) {
      if (chunkType !== 'IHDR' || length !== 13) {
        return {ok: false, reason: 'PNG must begin with a valid IHDR chunk.'};
      }
      width = readUint32BE(input, dataStart);
      height = readUint32BE(input, dataStart + 4);
      sawIhdr = true;
    }

    if (chunkType === 'IDAT') sawIdat = true;
    if (ALLOWED_PNG_CHUNKS.has(chunkType)) {
      parts.push(input.slice(offset, crcOffset + 4));
    }

    offset = crcOffset + 4;
    if (chunkType === 'IEND') {
      if (length !== 0) {
        return {ok: false, reason: 'Invalid PNG end chunk.'};
      }
      sawIend = true;
      break;
    }
  }

  if (!sawIhdr || !sawIdat || !sawIend || !isValidDimensions(width, height)) {
    return {ok: false, reason: 'Invalid or incomplete PNG image.'};
  }
  return {ok: true, bytes: concatBytes(parts), contentType: 'image/png', width, height};
}

function sanitizeWebp(input: Uint8Array): SanitizedPhotoResult {
  const riffSize = readUint32LE(input, 4);
  if (riffSize < 4 || riffSize + 8 > input.byteLength) {
    return {ok: false, reason: 'Invalid WebP container length.'};
  }
  const containerEnd = riffSize + 8;
  const keptChunks: Uint8Array[] = [];
  let offset = 12;
  let width = 0;
  let height = 0;
  let hasImagePayload = false;

  while (offset + 8 <= containerEnd) {
    const fourcc = readAscii(input, offset, 4);
    const chunkSize = readUint32LE(input, offset + 4);
    const paddedSize = chunkSize + (chunkSize & 1);
    const dataStart = offset + 8;
    const chunkEnd = dataStart + paddedSize;
    if (chunkEnd > containerEnd) {
      return {ok: false, reason: 'Truncated WebP chunk.'};
    }

    if (ALLOWED_WEBP_CHUNKS.has(fourcc)) {
      const chunk = input.slice(offset, chunkEnd);
      if (fourcc === 'VP8X') {
        if (chunkSize !== 10) return {ok: false, reason: 'Invalid VP8X header.'};
        // Clear EXIF (0x08), XMP (0x04), and ICC (0x20) flags so decoders do not expect stripped metadata chunks.
        chunk[8] = chunk[8] & ~(0x04 | 0x08 | 0x20);
        width = readUint24LE(chunk, 12) + 1;
        height = readUint24LE(chunk, 15) + 1;
      } else if (fourcc === 'VP8 ') {
        hasImagePayload = true;
        if (width === 0 && chunkSize >= 10 &&
          chunk[11] === 0x9d && chunk[12] === 0x01 && chunk[13] === 0x2a) {
          width = (chunk[14] | (chunk[15] << 8)) & 0x3fff;
          height = (chunk[16] | (chunk[17] << 8)) & 0x3fff;
        }
      } else if (fourcc === 'VP8L') {
        hasImagePayload = true;
        if (width === 0 && chunkSize >= 5 && chunk[8] === 0x2f) {
          const bits = readUint32LE(chunk, 9);
          width = (bits & 0x3fff) + 1;
          height = ((bits >>> 14) & 0x3fff) + 1;
        }
      } else if (fourcc === 'ANMF') {
        hasImagePayload = true;
      }
      keptChunks.push(chunk);
    }

    offset = chunkEnd;
  }

  if (!hasImagePayload || !isValidDimensions(width, height)) {
    return {ok: false, reason: 'Invalid or incomplete WebP image.'};
  }
  const bodySize = keptChunks.reduce((sum, part) => sum + part.byteLength, 0);
  const header = new Uint8Array(12);
  header.set([0x52, 0x49, 0x46, 0x46], 0);
  writeUint32LE(header, 4, 4 + bodySize);
  header.set([0x57, 0x45, 0x42, 0x50], 8);
  return {ok: true, bytes: concatBytes([header, ...keptChunks]), contentType: 'image/webp', width, height};
}

/** Validate format and strip EXIF, GPS, XMP, IPTC, ICC, and comment metadata from JPEG, PNG, and WebP images. */
export function sanitizeCommentPhoto(input: Uint8Array): SanitizedPhotoResult {
  if (!(input instanceof Uint8Array) || input.byteLength === 0) {
    return {ok: false, reason: 'Choose a JPEG, PNG, or WebP photo.'};
  }
  if (input.byteLength > MAX_COMMENT_PHOTO_BYTES) {
    return {ok: false, reason: 'Photos must be 5 MB or smaller.'};
  }
  if (isJpeg(input)) return sanitizeJpeg(input);
  if (isPng(input)) return sanitizePng(input);
  if (isWebp(input)) return sanitizeWebp(input);
  return {ok: false, reason: 'Only JPEG, PNG, and WebP photos are supported.'};
}

/** Inspect JPEG, PNG, or WebP containers for EXIF, GPS, XMP, ICC, or comment metadata segments. */
export function containsExifOrGpsMetadata(bytes: Uint8Array): boolean {
  if (isJpeg(bytes)) {
    let offset = 2;
    while (offset < bytes.byteLength) {
      if (bytes[offset] !== 0xff) break;
      while (offset < bytes.byteLength && bytes[offset] === 0xff) offset++;
      if (offset >= bytes.byteLength) break;
      const marker = bytes[offset++];
      if (marker === 0xd9 || marker === 0xda) break;
      if (marker === 0x01 || (marker >= 0xd0 && marker <= 0xd7)) continue;
      if (offset + 2 > bytes.byteLength) break;
      const length = readUint16BE(bytes, offset);
      if (length < 2) break;
      if ((marker >= 0xe1 && marker <= 0xef) || marker === 0xfe) return true;
      offset += length;
    }
    return false;
  }
  if (isPng(bytes)) {
    let offset = PNG_SIGNATURE.byteLength;
    while (offset + 12 <= bytes.byteLength) {
      const length = readUint32BE(bytes, offset);
      const chunkType = readAscii(bytes, offset + 4, 4);
      if (['eXIf', 'tEXt', 'zTXt', 'iTXt', 'tIME', 'iCCP'].includes(chunkType)) return true;
      offset += 12 + length;
      if (chunkType === 'IEND') break;
    }
    return false;
  }
  if (isWebp(bytes)) {
    const end = Math.min(bytes.byteLength, readUint32LE(bytes, 4) + 8);
    let offset = 12;
    while (offset + 8 <= end) {
      const fourcc = readAscii(bytes, offset, 4);
      const chunkSize = readUint32LE(bytes, offset + 4);
      if (fourcc === 'EXIF' || fourcc === 'XMP ' || fourcc === 'ICCP') return true;
      if (fourcc === 'VP8X' && chunkSize >= 1 && (bytes[offset + 8] & (0x04 | 0x08 | 0x20)) !== 0) return true;
      offset += 8 + chunkSize + (chunkSize & 1);
    }
    return false;
  }
  return false;
}
