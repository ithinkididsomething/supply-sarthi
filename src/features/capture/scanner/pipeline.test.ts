// @vitest-environment node
import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { beforeAll, describe, expect, it } from 'vitest';
import { REQUIRED_ZXING_FORMATS } from './normalize';
import { createPipelineScratch, runDecodePipeline } from './pipeline';
import { decodePngToPixelFrame } from './testPng';
import { ZxingWasmEngine } from './wasmEngine';

const FIXTURES_DIR = path.resolve(import.meta.dirname, '__fixtures__');
const LOCAL_SAMPLE_PATH = path.resolve(
  import.meta.dirname,
  '../../../../cv_service/local_samples/sample_4symbols.png',
);

const EXPECTED_CLEAN: Record<string, string[]> = {
  EAN13: ['8901234567890'],
  EAN8: ['12345670'],
  UPCA: ['036000291452', '0036000291452'],
  UPCE: ['04252614', '042100005264', '0042100005264'],
  Code128: ['12345678'],
  Code39: ['CODE39AB'],
  ITF: ['12345678'],
  Code93: ['CODE93AB'],
  QRCode: ['12345678'],
  DataMatrix: ['12345678'],
  PDF417: ['12345678'],
  Aztec: ['12345678'],
};

describe('scanner/pipeline (real zxing-wasm on-device decoder)', () => {
  const engine = new ZxingWasmEngine();
  const scratch = createPipelineScratch();

  beforeAll(async () => {
    await engine.init();
  });

  it('decodes all 12 required clean symbologies on-device', async () => {
    let hits = 0;
    for (const fmt of REQUIRED_ZXING_FORMATS) {
      const png = readFileSync(path.join(FIXTURES_DIR, `${fmt}.png`));
      const frame = decodePngToPixelFrame(png);
      const res = await runDecodePipeline(engine, frame, 'live', scratch);
      const expected = EXPECTED_CLEAN[fmt]!;
      const matched = res.symbols.some((s) => expected.includes(s.text));
      if (matched) hits += 1;
      expect(matched, `${fmt} decoded: ${JSON.stringify(res.symbols)}`).toBe(true);
    }
    expect(hits).toBe(12);
  });

  it('decodes all 4 symbols from synthetic composite image in both live and photo modes', async () => {
    const png = readFileSync(path.join(FIXTURES_DIR, 'composite_4symbols.png'));
    const frame = decodePngToPixelFrame(png);

    const liveRes = await runDecodePipeline(engine, frame, 'live', scratch);
    const liveFormats = new Set(liveRes.symbols.map((s) => s.format));
    expect(liveFormats).toContain('Code128');
    expect(liveFormats).toContain('QRCode');
    expect(liveFormats).toContain('DataMatrix');
    expect(liveFormats).toContain('PDF417');

    const photoRes = await runDecodePipeline(engine, frame, 'photo', scratch);
    const photoFormats = new Set(photoRes.symbols.map((s) => s.format));
    expect(photoFormats).toContain('Code128');
    expect(photoFormats).toContain('QRCode');
    expect(photoFormats).toContain('DataMatrix');
    expect(photoFormats).toContain('PDF417');
  });

  it('decodes all 4 symbols from gitignored local sample_4symbols.png when present', async () => {
    if (!existsSync(LOCAL_SAMPLE_PATH)) {
      return;
    }
    const png = readFileSync(LOCAL_SAMPLE_PATH);
    const frame = decodePngToPixelFrame(png);
    const res = await runDecodePipeline(engine, frame, 'photo', scratch);
    const formats = new Set(res.symbols.map((s) => s.format));
    expect(formats).toContain('Code128');
    expect(formats).toContain('QRCode');
    expect(formats).toContain('DataMatrix');
    expect(formats).toContain('PDF417');

    const liveRes = await runDecodePipeline(engine, frame, 'live', scratch);
    const liveFormats = new Set(liveRes.symbols.map((s) => s.format));
    expect(liveFormats).toContain('Code128');
    expect(liveFormats).toContain('QRCode');
    expect(liveFormats).toContain('DataMatrix');
    expect(liveFormats).toContain('PDF417');
  });
});
