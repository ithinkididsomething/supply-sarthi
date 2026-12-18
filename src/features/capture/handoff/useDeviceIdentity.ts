import { Capacitor } from '@capacitor/core';
import { useMemo } from 'react';
import type { DeviceInfo, DeviceKind } from './handoff.service';

const DEVICE_ID_STORAGE_KEY = 'supply_sarthi_device_id';

function readOrCreateDeviceId(): string {
  try {
    const existing = window.localStorage.getItem(DEVICE_ID_STORAGE_KEY);
    if (existing && existing.trim().length > 0) {
      return existing;
    }
    const created =
      typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
        ? crypto.randomUUID()
        : `dev-${Date.now()}-${Math.random().toString(16).slice(2)}`;
    window.localStorage.setItem(DEVICE_ID_STORAGE_KEY, created);
    return created;
  } catch {
    return `dev-ephemeral-${Date.now()}`;
  }
}

export function detectDeviceKind(): DeviceKind {
  try {
    const platform = Capacitor.getPlatform();
    if (platform === 'android' || platform === 'ios') {
      return 'phone';
    }
  } catch {
    // Web fallback below
  }
  if (typeof window === 'undefined') {
    return 'desktop';
  }
  const coarsePointer =
    typeof window.matchMedia === 'function' && window.matchMedia('(pointer: coarse)').matches;
  const narrowScreen = window.innerWidth < 768;
  return coarsePointer && narrowScreen ? 'phone' : 'desktop';
}

export function detectDeviceLabel(): string {
  try {
    const platform = Capacitor.getPlatform();
    if (platform === 'android') {
      return 'Android app';
    }
    if (platform === 'ios') {
      return 'iOS app';
    }
  } catch {
    // Web fallback below
  }

  if (typeof navigator === 'undefined') {
    return 'Browser';
  }
  const ua = navigator.userAgent;
  const browser = /Edg\//.test(ua)
    ? 'Edge'
    : /Chrome\//.test(ua) && !/Edg\//.test(ua)
      ? 'Chrome'
      : /Firefox\//.test(ua)
        ? 'Firefox'
        : /Safari\//.test(ua) && !/Chrome\//.test(ua)
          ? 'Safari'
          : 'Browser';

  const os = /Android/i.test(ua)
    ? 'Android'
    : /iPhone|iPad|iPod/i.test(ua)
      ? 'iOS'
      : /Windows/i.test(ua)
        ? 'Windows'
        : /Macintosh|Mac OS X/i.test(ua)
          ? 'macOS'
          : /Linux/i.test(ua)
            ? 'Linux'
            : 'Device';

  return `${browser} on ${os}`;
}

export function useDeviceIdentity(): DeviceInfo {
  return useMemo<DeviceInfo>(() => {
    const device_id = typeof window !== 'undefined' ? readOrCreateDeviceId() : 'dev-ssr';
    return {
      device_id,
      label: detectDeviceLabel(),
      type: detectDeviceKind(),
      last_seen: new Date().toISOString(),
    };
  }, []);
}
