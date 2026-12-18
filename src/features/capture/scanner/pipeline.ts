import { parseGs1 } from './gs1';
import {
  generateLookupVariants,
  normalizeBarcodeText,
  validateEanUpcCheckDigit,
} from './normalize';
import type {
  DecodeMode,
  DecoderFailureReason,
  DecodePassOptions,
  PixelFrame,
  RawDecodedItem,
  ScannerEngine,
  ScanPosition,
  ScanResult,
  ScanSymbol,
} from './types';

export interface PipelineScratch {
  gray: Uint8Array;
  rgbaA: Uint8ClampedArray;
  rgbaB: Uint8ClampedArray;
}

export function createPipelineScratch(): PipelineScratch {
  return {
    gray: new Uint8Array(0),
    rgbaA: new Uint8ClampedArray(0),
    rgbaB: new Uint8ClampedArray(0),
  };
}

function ensureGray(scratch: PipelineScratch, length: number): Uint8Array {
  if (scratch.gray.length < length) {
    scratch.gray = new Uint8Array(length);
  }
  return scratch.gray.subarray(0, length);
}

function ensureRgba(
  scratch: PipelineScratch,
  slot: 'rgbaA' | 'rgbaB',
  length: number,
): Uint8ClampedArray {
  if (scratch[slot].length < length) {
    scratch[slot] = new Uint8ClampedArray(length);
  }
  return scratch[slot].subarray(0, length);
}

/**
 * Convert RGBA frame to grayscale and apply cheap min-max histogram stretch (p1..p99 approximation).
 * Writes stretched RGBA directly into `scratch.rgbaA` to avoid hot-loop allocations.
 */
export function buildStretchedGrayRgba(
  src: PixelFrame,
  scratch: PipelineScratch,
): { frame: PixelFrame; minLum: number; maxLum: number } {
  const count = src.width * src.height;
  const gray = ensureGray(scratch, count);
  const srcData = src.data;

  // Coarse 256-bin histogram for fast percentile stretch
  const hist = new Uint32Array(256);
  for (let i = 0; i < count; i++) {
    const o = i * 4;
    const lum = (srcData[o]! * 77 + srcData[o + 1]! * 150 + srcData[o + 2]! * 29) >> 8;
    gray[i] = lum;
    hist[lum] = (hist[lum] ?? 0) + 1;
  }

  const lowTarget = Math.max(1, Math.floor(count * 0.01));
  const highTarget = Math.max(1, Math.floor(count * 0.99));
  let acc = 0;
  let minLum = 0;
  for (let v = 0; v < 256; v++) {
    acc += hist[v] ?? 0;
    if (acc >= lowTarget) {
      minLum = v;
      break;
    }
  }
  acc = 0;
  let maxLum = 255;
  for (let v = 0; v < 256; v++) {
    acc += hist[v] ?? 0;
    if (acc >= highTarget) {
      maxLum = v;
      break;
    }
  }

  const out = ensureRgba(scratch, 'rgbaA', count * 4);
  const span = maxLum - minLum;
  const scale = span >= 16 ? 255 / span : 1;

  for (let i = 0; i < count; i++) {
    const g = gray[i]!;
    const v = span >= 16 ? Math.max(0, Math.min(255, Math.round((g - minLum) * scale))) : g;
    const o = i * 4;
    out[o] = v;
    out[o + 1] = v;
    out[o + 2] = v;
    out[o + 3] = 255;
  }

  return {
    frame: { width: src.width, height: src.height, data: out },
    minLum,
    maxLum,
  };
}

/**
 * Bilinear upscale with white quiet-zone padding into `scratch.rgbaB`.
 * Smooth bilinear interpolation preserves anti-aliased subpixel bar transitions
 * needed by zxing-cpp to decode tiny 1D Code 128 barcodes (unlike nearest-neighbor).
 */
export function upscaleWithQuietZone(
  src: PixelFrame,
  factor: number,
  padPx: number,
  scratch: PipelineScratch,
): PixelFrame {
  const sw = src.width;
  const sh = src.height;
  const innerW = Math.round(sw * factor);
  const innerH = Math.round(sh * factor);
  const dw = innerW + padPx * 2;
  const dh = innerH + padPx * 2;
  const out = ensureRgba(scratch, 'rgbaB', dw * dh * 4);
  out.fill(255);

  const srcData = src.data;
  const scaleX = sw > 1 ? (sw - 1) / Math.max(1, innerW - 1) : 0;
  const scaleY = sh > 1 ? (sh - 1) / Math.max(1, innerH - 1) : 0;

  for (let y = 0; y < innerH; y++) {
    const gy = y * scaleY;
    const y0 = Math.floor(gy);
    const y1 = Math.min(sh - 1, y0 + 1);
    const fy = gy - y0;
    const wy0 = 1 - fy;
    const row0 = y0 * sw * 4;
    const row1 = y1 * sw * 4;
    const dstRow = (y + padPx) * dw * 4 + padPx * 4;

    for (let x = 0; x < innerW; x++) {
      const gx = x * scaleX;
      const x0 = Math.floor(gx);
      const x1 = Math.min(sw - 1, x0 + 1);
      const fx = gx - x0;
      const wx0 = 1 - fx;

      const i00 = row0 + x0 * 4;
      const i10 = row0 + x1 * 4;
      const i01 = row1 + x0 * 4;
      const i11 = row1 + x1 * 4;

      const w00 = wx0 * wy0;
      const w10 = fx * wy0;
      const w01 = wx0 * fy;
      const w11 = fx * fy;

      const di = dstRow + x * 4;
      out[di] = Math.round(
        srcData[i00]! * w00 + srcData[i10]! * w10 + srcData[i01]! * w01 + srcData[i11]! * w11,
      );
      out[di + 1] = Math.round(
        srcData[i00 + 1]! * w00 +
          srcData[i10 + 1]! * w10 +
          srcData[i01 + 1]! * w01 +
          srcData[i11 + 1]! * w11,
      );
      out[di + 2] = Math.round(
        srcData[i00 + 2]! * w00 +
          srcData[i10 + 2]! * w10 +
          srcData[i01 + 2]! * w01 +
          srcData[i11 + 2]! * w11,
      );
      out[di + 3] = 255;
    }
  }
  return { width: dw, height: dh, data: out };
}

function cropTile(
  src: PixelFrame,
  ox: number,
  oy: number,
  tw: number,
  th: number,
  scratch: PipelineScratch,
): PixelFrame {
  const out = ensureRgba(scratch, 'rgbaA', tw * th * 4);
  const sw = src.width;
  const srcData = src.data;
  for (let y = 0; y < th; y++) {
    const si = ((oy + y) * sw + ox) * 4;
    const di = y * tw * 4;
    out.set(srcData.subarray(si, si + tw * 4), di);
  }
  return { width: tw, height: th, data: out };
}

function rotateRgba(src: PixelFrame, angleDeg: number): PixelFrame {
  const rad = (angleDeg * Math.PI) / 180;
  const cos = Math.cos(rad);
  const sin = Math.sin(rad);
  const sw = src.width;
  const sh = src.height;
  const dw = Math.ceil(Math.abs(sw * cos) + Math.abs(sh * sin)) + 16;
  const dh = Math.ceil(Math.abs(sh * cos) + Math.abs(sw * sin)) + 16;
  const out = new Uint8ClampedArray(dw * dh * 4);
  out.fill(255);

  const cx = sw / 2;
  const cy = sh / 2;
  const dcx = dw / 2;
  const dcy = dh / 2;
  const srcData = src.data;

  for (let dy = 0; dy < dh; dy++) {
    const ry = dy - dcy;
    for (let dx = 0; dx < dw; dx++) {
      const rx = dx - dcx;
      const sx = Math.round(rx * cos + ry * sin + cx);
      const sy = Math.round(-rx * sin + ry * cos + cy);
      if (sx >= 0 && sx < sw && sy >= 0 && sy < sh) {
        const si = (sy * sw + sx) * 4;
        const di = (dy * dw + dx) * 4;
        out[di] = srcData[si]!;
        out[di + 1] = srcData[si + 1]!;
        out[di + 2] = srcData[si + 2]!;
        out[di + 3] = 255;
      }
    }
  }
  return { width: dw, height: dh, data: out };
}

function remapPosition(
  pos: ScanPosition | null,
  scale: number,
  padPx: number,
  offsetX: number,
  offsetY: number,
): ScanPosition | null {
  if (!pos) {
    return null;
  }
  const mapPt = (pt: { x: number; y: number }) => ({
    x: Math.round((pt.x - padPx) / scale + offsetX),
    y: Math.round((pt.y - padPx) / scale + offsetY),
  });
  return {
    topLeft: mapPt(pos.topLeft),
    topRight: mapPt(pos.topRight),
    bottomRight: mapPt(pos.bottomRight),
    bottomLeft: mapPt(pos.bottomLeft),
  };
}

function diagnoseFrame(src: PixelFrame): DecoderFailureReason {
  const { width, height, data } = src;
  if (Math.min(width, height) < 80) {
    return 'too_small';
  }
  // Subsampled luminance mean & simple gradient sharpness proxy
  let sum = 0;
  let lapSum = 0;
  let lapCount = 0;
  const stepX = Math.max(1, Math.floor(width / 80));
  const stepY = Math.max(1, Math.floor(height / 80));
  let samples = 0;
  for (let y = stepY; y < height - stepY; y += stepY) {
    for (let x = stepX; x < width - stepX; x += stepX) {
      const i = (y * width + x) * 4;
      const lum = (data[i]! * 77 + data[i + 1]! * 150 + data[i + 2]! * 29) >> 8;
      sum += lum;
      samples += 1;
      const ri = (y * width + (x + stepX)) * 4;
      const di = ((y + stepY) * width + x) * 4;
      const rLum = (data[ri]! * 77 + data[ri + 1]! * 150 + data[ri + 2]! * 29) >> 8;
      const dLum = (data[di]! * 77 + data[di + 1]! * 150 + data[di + 2]! * 29) >> 8;
      lapSum += Math.abs(lum - rLum) + Math.abs(lum - dLum);
      lapCount += 1;
    }
  }
  const meanLum = samples > 0 ? sum / samples : 128;
  const meanGrad = lapCount > 0 ? lapSum / lapCount : 10;
  if (meanLum < 40) {
    return 'too_dark';
  }
  if (meanGrad < 1.5 && meanLum < 250) {
    return 'too_blurry';
  }
  return 'no_barcode_found';
}

function nowMs(): number {
  return typeof performance !== 'undefined' && typeof performance.now === 'function'
    ? performance.now()
    : Date.now();
}

const LIVE_BASE_OPTS: DecodePassOptions = {
  binarizer: 'LocalAverage',
  tryHarder: true,
  tryRotate: true,
  tryInvert: true,
  tryDownscale: true,
  tryDenoise: false,
  maxNumberOfSymbols: 6,
};

const PHOTO_GLOBAL_OPTS: DecodePassOptions = {
  binarizer: 'GlobalHistogram',
  tryHarder: true,
  tryRotate: true,
  tryInvert: true,
  tryDownscale: true,
  tryDenoise: true,
  maxNumberOfSymbols: 8,
};

const PHOTO_FIXED_OPTS: DecodePassOptions = {
  binarizer: 'FixedThreshold',
  tryHarder: true,
  tryRotate: true,
  tryInvert: true,
  tryDownscale: true,
  tryDenoise: false,
  maxNumberOfSymbols: 8,
};

function mergeDecoded(
  found: Map<string, ScanSymbol>,
  rawItems: RawDecodedItem[],
  engineId: ScannerEngine['id'],
  stage: string,
  elapsedMs: number,
  remap?: { scale: number; padPx: number; offsetX: number; offsetY: number },
): void {
  for (const item of rawItems) {
    const text = normalizeBarcodeText(item.text);
    if (!item.isValid || !text) {
      continue;
    }
    const key = `${item.format}:${text}`;
    if (found.has(key)) {
      continue;
    }
    const gs1 = parseGs1(text, {
      contentType: item.contentType,
      symbologyIdentifier: item.symbologyIdentifier,
    });
    const variants = generateLookupVariants(text, item.format);
    if (gs1?.gtin) {
      for (const v of generateLookupVariants(gs1.gtin, 'GTIN14')) {
        if (!variants.includes(v)) {
          variants.push(v);
        }
      }
    }
    found.set(key, {
      format: item.format,
      text,
      position: remap
        ? remapPosition(item.position, remap.scale, remap.padPx, remap.offsetX, remap.offsetY)
        : item.position,
      engine: engineId,
      stage,
      ms: Math.round(elapsedMs * 10) / 10,
      checkDigitValid: validateEanUpcCheckDigit(text, item.format),
      lookupVariants: variants,
      gs1,
    });
  }
}

/**
 * Pure, DOM-free multi-pass on-device decoding pipeline.
 * - `live`: cheapest first, stops immediately on hit for large camera frames.
 *   For small crops (`maxDim <= 450`), also tries cheap grayscale stretch + x3 upscale
 *   so tiny 1D Code 128 bars in multi-symbol frames are recovered too.
 * - `photo`: deeper sweep (upscales x2/x3/x4, GlobalHistogram/FixedThreshold, 2x2 tiles,
 *   and +/-15 deg skew recovery when empty) — never run on every live video frame.
 */
export async function runDecodePipeline(
  engine: ScannerEngine,
  src: PixelFrame,
  mode: DecodeMode,
  scratch: PipelineScratch = createPipelineScratch(),
): Promise<ScanResult> {
  const t0 = nowMs();
  const found = new Map<string, ScanSymbol>();
  const maxDim = Math.max(src.width, src.height);
  let lastStage = 'pass0_raw';

  // Pass 0: raw frame as-is (cheapest)
  const rawHits = await engine.decodeFrame(src, LIVE_BASE_OPTS);
  mergeDecoded(found, rawHits, engine.id, 'pass0_raw', nowMs() - t0);

  const shouldCheckSmallMulti = maxDim <= 450;
  if (mode === 'live' && found.size > 0 && !shouldCheckSmallMulti) {
    return {
      engine: engine.id,
      symbols: Array.from(found.values()),
      ms: Math.round((nowMs() - t0) * 10) / 10,
      stage: lastStage,
      failureReason: null,
    };
  }

  // Pass 1: cheap grayscale histogram stretch + upscaling for small/low-contrast 1D codes
  const stretched = buildStretchedGrayRgba(src, scratch);
  if (found.size === 0) {
    lastStage = 'pass1_stretch';
    const stretchHits = await engine.decodeFrame(stretched.frame, LIVE_BASE_OPTS);
    mergeDecoded(found, stretchHits, engine.id, lastStage, nowMs() - t0);
  }

  if (mode === 'live') {
    if (found.size === 0 && maxDim <= 900) {
      lastStage = 'pass1_stretch_2x';
      const up2 = upscaleWithQuietZone(stretched.frame, 2, 12, scratch);
      const hits2 = await engine.decodeFrame(up2, LIVE_BASE_OPTS);
      mergeDecoded(found, hits2, engine.id, lastStage, nowMs() - t0, {
        scale: 2,
        padPx: 12,
        offsetX: 0,
        offsetY: 0,
      });
    }
    if ((found.size === 0 && maxDim <= 900) || shouldCheckSmallMulti) {
      lastStage = 'pass1_stretch_3x';
      const up3 = upscaleWithQuietZone(stretched.frame, 3, 16, scratch);
      const hits3 = await engine.decodeFrame(up3, LIVE_BASE_OPTS);
      mergeDecoded(found, hits3, engine.id, lastStage, nowMs() - t0, {
        scale: 3,
        padPx: 16,
        offsetX: 0,
        offsetY: 0,
      });
    }
  } else {
    // Still-photo deep sweep: never run on live video frames
    if (maxDim <= 1000) {
      for (const factor of [2, 3, ...(maxDim <= 420 ? [4] : [])]) {
        const stageName = `pass1_stretch_${factor}x`;
        lastStage = stageName;
        const up = upscaleWithQuietZone(stretched.frame, factor, 16, scratch);
        const hits = await engine.decodeFrame(up, LIVE_BASE_OPTS);
        mergeDecoded(found, hits, engine.id, stageName, nowMs() - t0, {
          scale: factor,
          padPx: 16,
          offsetX: 0,
          offsetY: 0,
        });
      }
    }

    if (found.size === 0) {
      lastStage = 'pass2_global_hist';
      const globalHits = await engine.decodeFrame(stretched.frame, PHOTO_GLOBAL_OPTS);
      mergeDecoded(found, globalHits, engine.id, lastStage, nowMs() - t0);
    }

    if (found.size === 0) {
      lastStage = 'pass2_fixed_thresh';
      const fixedHits = await engine.decodeFrame(stretched.frame, PHOTO_FIXED_OPTS);
      mergeDecoded(found, fixedHits, engine.id, lastStage, nowMs() - t0);
    }

    // 2x2 overlapping tiles for small/cluttered still photos (e.g. phone 12 MP shot)
    if (found.size === 0 || maxDim < 1200) {
      const tw = Math.floor(src.width * 0.6);
      const th = Math.floor(src.height * 0.6);
      if (tw >= 64 && th >= 64) {
        const xs = [0, Math.max(0, src.width - tw)];
        const ys = [0, Math.max(0, src.height - th)];
        let tileIdx = 0;
        for (const oy of ys) {
          for (const ox of xs) {
            const tile = cropTile(src, ox, oy, tw, th, scratch);
            const tScale = Math.max(tw, th) < 700 ? 2 : 1;
            const tileInput = tScale > 1 ? upscaleWithQuietZone(tile, tScale, 12, scratch) : tile;
            const tileStage = `pass3_tile_${tileIdx}`;
            lastStage = tileStage;
            const tHits = await engine.decodeFrame(tileInput, PHOTO_GLOBAL_OPTS);
            mergeDecoded(found, tHits, engine.id, tileStage, nowMs() - t0, {
              scale: tScale,
              padPx: tScale > 1 ? 12 : 0,
              offsetX: ox,
              offsetY: oy,
            });
            tileIdx += 1;
          }
        }
      }
    }

    // +/-15 deg deskew recovery only when still empty (helps stacked PDF417 at 15 deg)
    if (found.size === 0 && maxDim <= 1800) {
      for (const angle of [15, -15]) {
        const stageName = angle > 0 ? 'pass3_rot_p15' : 'pass3_rot_m15';
        lastStage = stageName;
        const rotated = rotateRgba(src, angle);
        const rHits = await engine.decodeFrame(rotated, LIVE_BASE_OPTS);
        mergeDecoded(found, rHits, engine.id, stageName, nowMs() - t0);
        if (found.size > 0) {
          break;
        }
      }
    }
  }

  const symbols = Array.from(found.values());
  const totalMs = Math.round((nowMs() - t0) * 10) / 10;
  return {
    engine: engine.id,
    symbols,
    ms: totalMs,
    stage: symbols[0]?.stage ?? lastStage,
    failureReason: symbols.length === 0 ? diagnoseFrame(src) : null,
  };
}
