/// <reference lib="webworker" />

import zxingReaderWasmUrl from 'zxing-wasm/reader/zxing_reader.wasm?url';
import { NativeBarcodeEngine, probeNativeBarcodeSupport } from './nativeEngine';
import { createPipelineScratch, runDecodePipeline } from './pipeline';
import type { ScannerEngine, ScannerWorkerRequest, ScannerWorkerResponse } from './types';
import { ZxingWasmEngine } from './wasmEngine';

let activeEngine: ScannerEngine | null = null;
let initPromise: Promise<ScannerEngine> | null = null;
let supportedNativeCount = 0;
const scratch = createPipelineScratch();

async function ensureEngine(): Promise<ScannerEngine> {
  if (activeEngine) {
    return activeEngine;
  }
  if (initPromise) {
    return initPromise;
  }

  initPromise = (async () => {
    const probe = await probeNativeBarcodeSupport();
    supportedNativeCount = probe.count;
    if (probe.supported) {
      const native = new NativeBarcodeEngine();
      await native.init();
      activeEngine = native;
      return native;
    }
    const wasm = new ZxingWasmEngine({ wasmUrl: zxingReaderWasmUrl });
    await wasm.init();
    activeEngine = wasm;
    return wasm;
  })();

  try {
    return await initPromise;
  } catch (err) {
    initPromise = null;
    throw err;
  }
}

self.onmessage = async (event: MessageEvent<ScannerWorkerRequest>) => {
  const msg = event.data;
  if (msg.type === 'init') {
    try {
      const engine = await ensureEngine();
      const ready: ScannerWorkerResponse = {
        type: 'ready',
        engine: engine.id,
        supportedNativeCount,
      };
      self.postMessage(ready);
    } catch (err) {
      const out: ScannerWorkerResponse = {
        type: 'error',
        message: err instanceof Error ? err.message : 'Failed to initialize scanner engine.',
      };
      self.postMessage(out);
    }
    return;
  }

  if (msg.type === 'decode') {
    try {
      const engine = await ensureEngine();
      const frame = {
        width: msg.width,
        height: msg.height,
        data: new Uint8ClampedArray(msg.buffer),
      };
      const result = await runDecodePipeline(engine, frame, msg.mode, scratch);
      const out: ScannerWorkerResponse = {
        type: 'result',
        id: msg.id,
        mode: msg.mode,
        engine: result.engine,
        symbols: result.symbols,
        ms: result.ms,
        stage: result.stage,
        failureReason: result.failureReason,
      };
      self.postMessage(out);
    } catch (err) {
      const out: ScannerWorkerResponse = {
        type: 'error',
        id: msg.id,
        message: err instanceof Error ? err.message : 'Barcode decode failed.',
      };
      self.postMessage(out);
    }
  }
};
