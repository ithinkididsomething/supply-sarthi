import { createContext, type ReactNode, useCallback, useContext, useEffect, useState } from 'react';

export type HackathonPresetId =
  | 'command-center'
  | 'connected-stock'
  | 'live-fleet'
  | 'scanner-demo'
  | 'insights-ops';

interface HackathonModeContextValue {
  enabled: boolean;
  setEnabled: (next: boolean) => void;
  toggle: () => void;
  activePreset: HackathonPresetId | null;
  setActivePreset: (preset: HackathonPresetId | null) => void;
}

const STORAGE_KEY = 'ss_hackathon_mode';

const HackathonModeContext = createContext<HackathonModeContextValue | null>(null);

export function HackathonModeProvider({ children }: { children: ReactNode }) {
  const [enabled, setEnabledState] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    const params = new URLSearchParams(window.location.search);
    if (params.get('hackathon') === '1' || params.get('demo') === '1') {
      return true;
    }
    return window.localStorage.getItem(STORAGE_KEY) === '1';
  });

  const [activePreset, setActivePreset] = useState<HackathonPresetId | null>(null);

  const setEnabled = useCallback((next: boolean) => {
    setEnabledState(next);
    if (typeof window !== 'undefined') {
      window.localStorage.setItem(STORAGE_KEY, next ? '1' : '0');
    }
  }, []);

  const toggle = useCallback(() => {
    setEnabled(!enabled);
  }, [enabled, setEnabled]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.shiftKey && e.key.toLowerCase() === 'h') {
        e.preventDefault();
        toggle();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [toggle]);

  return (
    <HackathonModeContext.Provider
      value={{ enabled, setEnabled, toggle, activePreset, setActivePreset }}
    >
      {children}
    </HackathonModeContext.Provider>
  );
}

export function useHackathonMode(): HackathonModeContextValue {
  const ctx = useContext(HackathonModeContext);
  if (!ctx) {
    return {
      enabled: false,
      setEnabled: () => undefined,
      toggle: () => undefined,
      activePreset: null,
      setActivePreset: () => undefined,
    };
  }
  return ctx;
}
