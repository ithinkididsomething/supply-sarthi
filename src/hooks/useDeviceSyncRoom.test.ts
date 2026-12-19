import { describe, expect, it } from 'vitest';
import { generateSyncCode, normalizeSyncCode } from '@/hooks/useDeviceSyncRoom';

describe('useDeviceSyncRoom helpers', () => {
  it('generates 8-char CSPRNG room codes with SS- prefix', () => {
    const code1 = generateSyncCode();
    const code2 = generateSyncCode();
    expect(code1).toMatch(/^SS-[A-Z2-9]{8}$/);
    expect(code2).toMatch(/^SS-[A-Z2-9]{8}$/);
    expect(code1).not.toBe(code2);
  });

  it('normalizes user-entered codes up to 16 chars and strips unsafe characters', () => {
    expect(normalizeSyncCode(' ss-ab12 cd34!@# ')).toBe('SS-AB12CD34');
  });
});
