import { inflateSync } from 'node:zlib';
import type { PixelFrame } from './types';

function paethPredictor(a: number, b: number, c: number): number {
  const p = a + b - c;
  const pa = Math.abs(p - a);
  const pb = Math.abs(p - b);
  const pc = Math.abs(p - c);
  if (pa <= pb && pa <= pc) return a;
  if (pb <= pc) return b;
  return c;
}

/** Minimal zero-dependency PNG -> RGBA decoder for Node/Vitest tests (8-bit gray/RGB/RGBA). */
export function decodePngToPixelFrame(bytes: Uint8Array): PixelFrame {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  let pos = 8; // skip PNG signature
  let width = 0;
  let height = 0;
  let bitDepth = 0;
  let colorType = 0;
  const idatChunks: Uint8Array[] = [];

  while (pos < bytes.length) {
    const length = view.getUint32(pos, false);
    const type = String.fromCharCode(
      bytes[pos + 4]!,
      bytes[pos + 5]!,
      bytes[pos + 6]!,
      bytes[pos + 7]!,
    );
    const dataStart = pos + 8;
    const dataEnd = dataStart + length;
    if (type === 'IHDR') {
      width = view.getUint32(dataStart, false);
      height = view.getUint32(dataStart + 4, false);
      bitDepth = bytes[dataStart + 8]!;
      colorType = bytes[dataStart + 9]!;
    } else if (type === 'IDAT') {
      idatChunks.push(bytes.subarray(dataStart, dataEnd));
    } else if (type === 'IEND') {
      break;
    }
    pos = dataEnd + 4; // skip CRC
  }

  if (bitDepth !== 8) {
    throw new Error(`Unsupported PNG bitDepth=${bitDepth}`);
  }
  const channels =
    colorType === 0 ? 1 : colorType === 2 ? 3 : colorType === 4 ? 2 : colorType === 6 ? 4 : 0;
  if (channels === 0) {
    throw new Error(`Unsupported PNG colorType=${colorType}`);
  }

  const totalIdat = idatChunks.reduce((acc, c) => acc + c.length, 0);
  const compressed = new Uint8Array(totalIdat);
  let offset = 0;
  for (const chunk of idatChunks) {
    compressed.set(chunk, offset);
    offset += chunk.length;
  }

  const inflated = inflateSync(compressed);
  const stride = width * channels;
  const raw = new Uint8Array(height * stride);

  for (let y = 0; y < height; y++) {
    const filterType = inflated[y * (stride + 1)]!;
    const srcStart = y * (stride + 1) + 1;
    const rowOut = y * stride;
    const prevRow = (y - 1) * stride;
    for (let x = 0; x < stride; x++) {
      const filt = inflated[srcStart + x]!;
      const left = x >= channels ? raw[rowOut + x - channels]! : 0;
      const up = y > 0 ? raw[prevRow + x]! : 0;
      const upLeft = y > 0 && x >= channels ? raw[prevRow + x - channels]! : 0;
      let val = filt;
      if (filterType === 1) val = (filt + left) & 0xff;
      else if (filterType === 2) val = (filt + up) & 0xff;
      else if (filterType === 3) val = (filt + ((left + up) >> 1)) & 0xff;
      else if (filterType === 4) val = (filt + paethPredictor(left, up, upLeft)) & 0xff;
      raw[rowOut + x] = val;
    }
  }

  const rgba = new Uint8ClampedArray(width * height * 4);
  for (let i = 0; i < width * height; i++) {
    const di = i * 4;
    if (channels === 1) {
      const g = raw[i]!;
      rgba[di] = g;
      rgba[di + 1] = g;
      rgba[di + 2] = g;
      rgba[di + 3] = 255;
    } else if (channels === 2) {
      const g = raw[i * 2]!;
      const a = raw[i * 2 + 1]! / 255;
      const blended = Math.round(g * a + 255 * (1 - a));
      rgba[di] = blended;
      rgba[di + 1] = blended;
      rgba[di + 2] = blended;
      rgba[di + 3] = 255;
    } else if (channels === 3) {
      rgba[di] = raw[i * 3]!;
      rgba[di + 1] = raw[i * 3 + 1]!;
      rgba[di + 2] = raw[i * 3 + 2]!;
      rgba[di + 3] = 255;
    } else {
      const a = raw[i * 4 + 3]! / 255;
      rgba[di] = Math.round(raw[i * 4]! * a + 255 * (1 - a));
      rgba[di + 1] = Math.round(raw[i * 4 + 1]! * a + 255 * (1 - a));
      rgba[di + 2] = Math.round(raw[i * 4 + 2]! * a + 255 * (1 - a));
      rgba[di + 3] = 255;
    }
  }
  return { width, height, data: rgba };
}
