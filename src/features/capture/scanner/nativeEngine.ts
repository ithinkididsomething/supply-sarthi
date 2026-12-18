import {
  hasFullNativeBarcodeSupport,
  normalizeBarcodeText,
  normalizeNativeFormatName,
  REQUIRED_NATIVE_FORMATS,
} from './normalize';
import type { PixelFrame, RawDecodedItem, ScannerEngine } from './types';

interface NativeCornerPoint {
  x: number;
  y: number;
}

interface NativeDetectedBarcode {
  rawValue?: string;
  format?: string;
  cornerPoints?: NativeCornerPoint[];
}

interface NativeBarcodeDetector {
  detect(source: ImageData): Promise<NativeDetectedBarcode[]>;
}

interface NativeBarcodeDetectorConstructor {
  new (options?: { formats?: string[] }): NativeBarcodeDetector;
  getSupportedFormats?: () => Promise<string[]>;
}

function getNativeDetectorCtor(): NativeBarcodeDetectorConstructor | null {
  const scope = globalThis as unknown as {
    BarcodeDetector?: NativeBarcodeDetectorConstructor;
  };
  return typeof scope.BarcodeDetector === 'function' ? scope.BarcodeDetector : null;
}

export async function probeNativeBarcodeSupport(): Promise<{
  supported: boolean;
  count: number;
}> {
  const DetectorCtor = getNativeDetectorCtor();
  if (!DetectorCtor || typeof DetectorCtor.getSupportedFormats !== 'function') {
    return { supported: false, count: 0 };
  }
  try {
    const formats = await DetectorCtor.getSupportedFormats();
    return {
      supported: hasFullNativeBarcodeSupport(formats),
      count: formats.length,
    };
  } catch {
    return { supported: false, count: 0 };
  }
}

export class NativeBarcodeEngine implements ScannerEngine {
  readonly id = 'native' as const;
  private detector: NativeBarcodeDetector | null = null;

  async init(): Promise<void> {
    if (this.detector) {
      return;
    }
    const DetectorCtor = getNativeDetectorCtor();
    if (!DetectorCtor) {
      throw new Error('Native BarcodeDetector is unavailable.');
    }
    const probe = await probeNativeBarcodeSupport();
    if (!probe.supported) {
      throw new Error('Native BarcodeDetector does not cover all 12 required formats.');
    }
    this.detector = new DetectorCtor({ formats: [...REQUIRED_NATIVE_FORMATS] });
  }

  async decodeFrame(frame: PixelFrame): Promise<RawDecodedItem[]> {
    if (!this.detector) {
      await this.init();
    }
    const detector = this.detector;
    if (!detector) {
      return [];
    }
    const copy = new Uint8ClampedArray(frame.data.length);
    copy.set(frame.data);
    const imageData = new ImageData(copy, frame.width, frame.height);
    const detected = await detector.detect(imageData);
    const items: RawDecodedItem[] = [];
    for (const entry of detected) {
      const text = normalizeBarcodeText(entry.rawValue ?? '');
      if (!text) {
        continue;
      }
      const corners = entry.cornerPoints;
      const position =
        corners && corners.length >= 4
          ? {
              topLeft: corners[0]!,
              topRight: corners[1]!,
              bottomRight: corners[2]!,
              bottomLeft: corners[3]!,
            }
          : null;
      items.push({
        format: normalizeNativeFormatName(entry.format ?? 'unknown'),
        text,
        position,
        isValid: true,
      });
    }
    return items;
  }
}
