export type ScannerEngineId = 'native' | 'zxing-wasm';

export type DecodeMode = 'live' | 'photo';

export interface ScanPoint {
  x: number;
  y: number;
}

export interface ScanPosition {
  topLeft: ScanPoint;
  topRight: ScanPoint;
  bottomRight: ScanPoint;
  bottomLeft: ScanPoint;
}

export interface Gs1Fields {
  gtin: string | null;
  batchNumber: string | null;
  mfgDate: string | null;
  expiryDate: string | null;
  serial: string | null;
  rawAis: Record<string, string>;
}

export interface ScanSymbol {
  format: string;
  text: string;
  position: ScanPosition | null;
  engine: ScannerEngineId;
  stage: string;
  ms: number;
  checkDigitValid: boolean | null;
  lookupVariants: string[];
  gs1: Gs1Fields | null;
}

export interface PixelFrame {
  width: number;
  height: number;
  /** RGBA byte buffer (`length === width * height * 4`). */
  data: Uint8ClampedArray;
}

export interface RawDecodedItem {
  format: string;
  text: string;
  position: ScanPosition | null;
  contentType?: string;
  symbologyIdentifier?: string;
  isValid: boolean;
}

export interface DecodePassOptions {
  binarizer: 'LocalAverage' | 'GlobalHistogram' | 'FixedThreshold';
  tryHarder: boolean;
  tryRotate: boolean;
  tryInvert: boolean;
  tryDownscale: boolean;
  tryDenoise: boolean;
  maxNumberOfSymbols: number;
}

export interface ScannerEngine {
  readonly id: ScannerEngineId;
  init(): Promise<void>;
  decodeFrame(frame: PixelFrame, options: DecodePassOptions): Promise<RawDecodedItem[]>;
}

export type DecoderFailureReason = 'too_small' | 'too_blurry' | 'too_dark' | 'no_barcode_found';

export interface ScanResult {
  engine: ScannerEngineId;
  symbols: ScanSymbol[];
  ms: number;
  stage: string;
  failureReason: DecoderFailureReason | null;
}

export type CameraErrorKind = 'permissionDenied' | 'noCamera' | 'cameraError' | 'workerError';

export interface ScannerDebugStats {
  resolution: string;
  fps: number;
  engine: ScannerEngineId | '-';
  format: string;
  decodeMs: number;
  stage: string;
  inFlight: boolean;
  mode: 'idle' | 'burst';
}

export type ScannerWorkerRequest =
  | { type: 'init' }
  | {
      type: 'decode';
      id: number;
      mode: DecodeMode;
      width: number;
      height: number;
      buffer: ArrayBuffer;
    };

export type ScannerWorkerResponse =
  | { type: 'ready'; engine: ScannerEngineId; supportedNativeCount: number }
  | {
      type: 'result';
      id: number;
      mode: DecodeMode;
      engine: ScannerEngineId;
      symbols: ScanSymbol[];
      ms: number;
      stage: string;
      failureReason: DecoderFailureReason | null;
    }
  | { type: 'error'; id?: number; message: string };
