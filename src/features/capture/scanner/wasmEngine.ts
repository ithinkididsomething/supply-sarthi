import { prepareZXingModule, readBarcodes } from 'zxing-wasm/reader';
import { normalizeBarcodeText, REQUIRED_ZXING_FORMATS } from './normalize';
import type { DecodePassOptions, PixelFrame, RawDecodedItem, ScannerEngine } from './types';

export interface WasmEngineConfig {
  /** Override `.wasm` file URL (in browser worker, Vite `?url` local bundle — zero CDN). */
  wasmUrl?: string;
}

export class ZxingWasmEngine implements ScannerEngine {
  readonly id = 'zxing-wasm' as const;
  private ready = false;
  private readonly wasmUrl?: string;

  constructor(config: WasmEngineConfig = {}) {
    this.wasmUrl = config.wasmUrl;
  }

  async init(): Promise<void> {
    if (this.ready) {
      return;
    }
    if (this.wasmUrl) {
      const localUrl = this.wasmUrl;
      await prepareZXingModule({
        overrides: {
          locateFile: (filePath: string) => (filePath.endsWith('.wasm') ? localUrl : filePath),
        },
        fireImmediately: true,
      });
    } else {
      await prepareZXingModule({ fireImmediately: true });
    }
    this.ready = true;
  }

  async decodeFrame(frame: PixelFrame, options: DecodePassOptions): Promise<RawDecodedItem[]> {
    if (!this.ready) {
      await this.init();
    }
    // Use plain object matching ImageData shape so the same code runs in Node/Vitest without DOM ImageData.
    const input = {
      width: frame.width,
      height: frame.height,
      data: frame.data,
      colorSpace: 'srgb',
    } as ImageData;

    const results = await readBarcodes(input, {
      formats: [...REQUIRED_ZXING_FORMATS],
      tryHarder: options.tryHarder,
      tryRotate: options.tryRotate,
      tryInvert: options.tryInvert,
      tryDownscale: options.tryDownscale,
      tryDenoise: options.tryDenoise,
      maxNumberOfSymbols: options.maxNumberOfSymbols,
      binarizer: options.binarizer,
    });

    const out: RawDecodedItem[] = [];
    for (const r of results) {
      const text = normalizeBarcodeText(r.text);
      if (!r.isValid || !text) {
        continue;
      }
      out.push({
        format: r.format,
        text,
        position: r.position
          ? {
              topLeft: r.position.topLeft,
              topRight: r.position.topRight,
              bottomRight: r.position.bottomRight,
              bottomLeft: r.position.bottomLeft,
            }
          : null,
        contentType: r.contentType,
        symbologyIdentifier: r.symbologyIdentifier || undefined,
        isValid: r.isValid,
      });
    }
    return out;
  }
}
