import { useCallback, useEffect, useRef, useState } from 'react';
import { classifyCameraError, shouldAcceptReadImmediately } from './normalize';
import type {
  CameraErrorKind,
  ScannerDebugStats,
  ScannerEngineId,
  ScannerWorkerRequest,
  ScannerWorkerResponse,
  ScanResult,
  ScanSymbol,
} from './types';

interface ExtendedTrackCapabilities extends MediaTrackCapabilities {
  torch?: boolean;
  focusMode?: string[];
}

interface ExtendedTrackConstraintSet extends MediaTrackConstraintSet {
  torch?: boolean;
  focusMode?: string;
}

type VideoWithRvfc = HTMLVideoElement & {
  requestVideoFrameCallback?: (cb: () => void) => number;
  cancelVideoFrameCallback?: (handle: number) => void;
};

const IDLE_INTERVAL_MS = 200; // 5 fps while idle (low power)
const BURST_INTERVAL_MS = 80; // ~12 fps when candidate seen (fast 2-frame lock)
const INACTIVITY_TIMEOUT_MS = 60_000;
const DECODE_TIMEOUT_MS = 3_500;
const DUPLICATE_SUPPRESS_MS = 2_500;
const MAX_LIVE_CROP_WIDTH = 1280;
const MAX_PHOTO_SIDE_PX = 2000;

export interface UseScannerOptions {
  onSymbolsAccepted: (symbols: ScanSymbol[], engine: ScannerEngineId, ms: number) => void;
  debugEnabled?: boolean;
}

function playSuccessFeedback(): void {
  try {
    if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
      navigator.vibrate(60);
    }
    const AudioCtx =
      typeof window !== 'undefined'
        ? (window.AudioContext ??
          (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext)
        : undefined;
    if (!AudioCtx) {
      return;
    }
    const ctx = new AudioCtx();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.value = 880;
    gain.gain.value = 0.05;
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + 0.07);
    osc.onended = () => {
      void ctx.close();
    };
  } catch {
    // Ignore restricted autoplay / vibration errors.
  }
}

export function useScanner({ onSymbolsAccepted, debugEnabled = false }: UseScannerOptions) {
  const [active, setActive] = useState(false);
  const [starting, setStarting] = useState(false);
  const [pausedForInactivity, setPausedForInactivity] = useState(false);
  const [errorKind, setErrorKind] = useState<CameraErrorKind | null>(null);
  const [decodeTimeout, setDecodeTimeout] = useState(false);
  const [photoDecoding, setPhotoDecoding] = useState(false);
  const [engine, setEngine] = useState<ScannerEngineId | null>(null);
  const [torchSupported, setTorchSupported] = useState(false);
  const [torchOn, setTorchOn] = useState(false);
  const [debugStats, setDebugStats] = useState<ScannerDebugStats>({
    resolution: '-',
    fps: 0,
    engine: '-',
    format: '-',
    decodeMs: 0,
    stage: '-',
    inFlight: false,
    mode: 'idle',
  });

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const ctxRef = useRef<CanvasRenderingContext2D | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const trackRef = useRef<MediaStreamTrack | null>(null);
  const workerRef = useRef<Worker | null>(null);

  const rvfcHandleRef = useRef<number | null>(null);
  const loopTimerRef = useRef<number | null>(null);
  const inactivityTimerRef = useRef<number | null>(null);
  const timeoutTimerRef = useRef<number | null>(null);
  const inFlightIdRef = useRef<number | null>(null);
  const nextFrameIdRef = useRef(1);
  const activeFlagRef = useRef(false);
  const lastSampleAtRef = useRef(0);
  const candidatePresentRef = useRef(false);
  const pendingKeyRef = useRef<string | null>(null);
  const pendingCountRef = useRef(0);
  const lastAcceptedRef = useRef<{ key: string; at: number }>({ key: '', at: 0 });
  const fpsTimestampsRef = useRef<number[]>([]);
  const photoPendingRef = useRef(
    new Map<number, { resolve: (res: ScanResult) => void; reject: (err: Error) => void }>(),
  );
  const onAcceptedRef = useRef(onSymbolsAccepted);

  useEffect(() => {
    onAcceptedRef.current = onSymbolsAccepted;
  }, [onSymbolsAccepted]);

  const isSecureContext = typeof window !== 'undefined' && window.isSecureContext;
  const hasMediaDevices =
    typeof navigator !== 'undefined' && Boolean(navigator.mediaDevices?.getUserMedia);

  const clearScheduledFrame = useCallback(() => {
    if (loopTimerRef.current !== null) {
      window.clearTimeout(loopTimerRef.current);
      loopTimerRef.current = null;
    }
    const video = videoRef.current as VideoWithRvfc | null;
    if (
      rvfcHandleRef.current !== null &&
      video &&
      typeof video.cancelVideoFrameCallback === 'function'
    ) {
      video.cancelVideoFrameCallback(rvfcHandleRef.current);
    }
    rvfcHandleRef.current = null;
  }, []);

  const stopCameraAndWorker = useCallback(
    (reason: 'manual' | 'inactivity' | 'hidden' | 'unmount' = 'manual') => {
      activeFlagRef.current = false;
      clearScheduledFrame();

      if (inactivityTimerRef.current !== null) {
        window.clearTimeout(inactivityTimerRef.current);
        inactivityTimerRef.current = null;
      }
      if (timeoutTimerRef.current !== null) {
        window.clearTimeout(timeoutTimerRef.current);
        timeoutTimerRef.current = null;
      }

      if (streamRef.current) {
        for (const track of streamRef.current.getTracks()) {
          track.stop();
        }
        streamRef.current = null;
      }
      trackRef.current = null;
      if (videoRef.current) {
        videoRef.current.srcObject = null;
      }

      if (workerRef.current) {
        workerRef.current.terminate();
        workerRef.current = null;
      }
      for (const pending of photoPendingRef.current.values()) {
        pending.reject(new Error('Scanner stopped before photo decode finished.'));
      }
      photoPendingRef.current.clear();

      inFlightIdRef.current = null;
      candidatePresentRef.current = false;
      pendingKeyRef.current = null;
      pendingCountRef.current = 0;
      fpsTimestampsRef.current = [];

      setTorchSupported(false);
      setTorchOn(false);
      setDecodeTimeout(false);
      setActive(false);
      setStarting(false);
      setPhotoDecoding(false);
      if (reason === 'inactivity') {
        setPausedForInactivity(true);
      } else if (reason === 'manual') {
        setPausedForInactivity(false);
      }
    },
    [clearScheduledFrame],
  );

  const resetInactivityTimer = useCallback(() => {
    if (inactivityTimerRef.current !== null) {
      window.clearTimeout(inactivityTimerRef.current);
    }
    if (!activeFlagRef.current) {
      return;
    }
    inactivityTimerRef.current = window.setTimeout(() => {
      stopCameraAndWorker('inactivity');
    }, INACTIVITY_TIMEOUT_MS);
  }, [stopCameraAndWorker]);

  const handleWorkerMessage = useCallback(
    (msg: ScannerWorkerResponse) => {
      if (msg.type === 'ready') {
        setEngine(msg.engine);
        if (debugEnabled) {
          setDebugStats((prev) => ({ ...prev, engine: msg.engine }));
        }
        return;
      }

      if (msg.type === 'error') {
        if (msg.id !== undefined) {
          const photoWaiter = photoPendingRef.current.get(msg.id);
          if (photoWaiter) {
            photoPendingRef.current.delete(msg.id);
            photoWaiter.reject(new Error(msg.message));
            return;
          }
          if (msg.id === inFlightIdRef.current) {
            if (timeoutTimerRef.current !== null) {
              window.clearTimeout(timeoutTimerRef.current);
              timeoutTimerRef.current = null;
            }
            inFlightIdRef.current = null;
          }
        }
        return;
      }

      // Photo decode reply (separate from live in-flight slot)
      if (msg.mode === 'photo') {
        const photoWaiter = photoPendingRef.current.get(msg.id);
        if (photoWaiter) {
          photoPendingRef.current.delete(msg.id);
          setEngine(msg.engine);
          photoWaiter.resolve({
            engine: msg.engine,
            symbols: msg.symbols,
            ms: msg.ms,
            stage: msg.stage,
            failureReason: msg.failureReason,
          });
        }
        return;
      }

      if (msg.id !== inFlightIdRef.current) {
        return;
      }
      if (timeoutTimerRef.current !== null) {
        window.clearTimeout(timeoutTimerRef.current);
        timeoutTimerRef.current = null;
      }
      inFlightIdRef.current = null;
      setDecodeTimeout(false);
      setEngine(msg.engine);

      const now = performance.now();
      const ts = fpsTimestampsRef.current;
      ts.push(now);
      while (ts.length > 0 && now - ts[0]! > 1000) {
        ts.shift();
      }

      candidatePresentRef.current = msg.symbols.length > 0;
      if (debugEnabled) {
        const v = videoRef.current;
        setDebugStats({
          resolution: v && v.videoWidth > 0 ? `${v.videoWidth}x${v.videoHeight}` : '-',
          fps: ts.length,
          engine: msg.engine,
          format: msg.symbols.map((s) => s.format).join(', ') || '-',
          decodeMs: msg.ms,
          stage: msg.stage,
          inFlight: false,
          mode: candidatePresentRef.current ? 'burst' : 'idle',
        });
      }

      if (msg.symbols.length === 0) {
        pendingKeyRef.current = null;
        pendingCountRef.current = 0;
        return;
      }

      resetInactivityTimer();

      const sig = msg.symbols
        .map((s) => `${s.format}:${s.text}`)
        .sort()
        .join('|');
      const singleChecksumValid =
        msg.symbols.length === 1 &&
        shouldAcceptReadImmediately(msg.symbols[0]!.text, msg.symbols[0]!.format);

      if (singleChecksumValid) {
        pendingKeyRef.current = sig;
        pendingCountRef.current = 2;
      } else if (pendingKeyRef.current === sig) {
        pendingCountRef.current += 1;
      } else {
        pendingKeyRef.current = sig;
        pendingCountRef.current = 1;
      }

      if (pendingCountRef.current < 2) {
        return;
      }

      const wallNow = Date.now();
      if (
        lastAcceptedRef.current.key === sig &&
        wallNow - lastAcceptedRef.current.at < DUPLICATE_SUPPRESS_MS
      ) {
        return;
      }
      lastAcceptedRef.current = { key: sig, at: wallNow };
      pendingKeyRef.current = null;
      pendingCountRef.current = 0;
      playSuccessFeedback();
      onAcceptedRef.current(msg.symbols, msg.engine, msg.ms);
    },
    [debugEnabled, resetInactivityTimer],
  );

  const ensureWorker = useCallback((): Worker => {
    if (workerRef.current) {
      return workerRef.current;
    }
    const worker = new Worker(new URL('./scanner.worker.ts', import.meta.url), {
      type: 'module',
    });
    worker.onmessage = (event: MessageEvent<ScannerWorkerResponse>) => {
      handleWorkerMessage(event.data);
    };
    worker.onerror = () => {
      setErrorKind('workerError');
      stopCameraAndWorker('manual');
    };
    workerRef.current = worker;
    const initMsg: ScannerWorkerRequest = { type: 'init' };
    worker.postMessage(initMsg);
    return worker;
  }, [handleWorkerMessage, stopCameraAndWorker]);

  const sampleOnceRef = useRef<() => void>(() => {});

  const scheduleNextFrame = useCallback(() => {
    if (!activeFlagRef.current) {
      return;
    }
    const video = videoRef.current as VideoWithRvfc | null;
    if (video && typeof video.requestVideoFrameCallback === 'function') {
      rvfcHandleRef.current = video.requestVideoFrameCallback(() => {
        rvfcHandleRef.current = null;
        sampleOnceRef.current();
      });
    } else {
      const wait = candidatePresentRef.current ? BURST_INTERVAL_MS : IDLE_INTERVAL_MS;
      loopTimerRef.current = window.setTimeout(() => {
        loopTimerRef.current = null;
        sampleOnceRef.current();
      }, wait);
    }
  }, []);

  useEffect(() => {
    sampleOnceRef.current = () => {
      if (!activeFlagRef.current) {
        return;
      }
      const now = performance.now();
      const targetInterval = candidatePresentRef.current ? BURST_INTERVAL_MS : IDLE_INTERVAL_MS;
      const video = videoRef.current;
      const worker = workerRef.current;

      if (
        video &&
        worker &&
        inFlightIdRef.current === null &&
        now - lastSampleAtRef.current >= targetInterval &&
        video.readyState >= 2 &&
        video.videoWidth > 0 &&
        video.videoHeight > 0
      ) {
        lastSampleAtRef.current = now;
        // Centre crop (84% x 84%) so both square QR codes and wide 1D barcodes fit without clipping;
        // full frame if stream is already tiny (<= 450 px).
        const vw = video.videoWidth;
        const vh = video.videoHeight;
        const isTiny = Math.max(vw, vh) <= 450;
        const sx = isTiny ? 0 : Math.floor(vw * 0.08);
        const sy = isTiny ? 0 : Math.floor(vh * 0.08);
        const sw = isTiny ? vw : Math.max(64, Math.floor(vw * 0.84));
        const sh = isTiny ? vh : Math.max(64, Math.floor(vh * 0.84));
        const outScale = sw > MAX_LIVE_CROP_WIDTH ? MAX_LIVE_CROP_WIDTH / sw : 1;
        const dw = Math.max(64, Math.round(sw * outScale));
        const dh = Math.max(64, Math.round(sh * outScale));

        let canvas = canvasRef.current;
        if (!canvas) {
          canvas = document.createElement('canvas');
          canvasRef.current = canvas;
        }
        if (canvas.width !== dw || canvas.height !== dh) {
          canvas.width = dw;
          canvas.height = dh;
          ctxRef.current = canvas.getContext('2d', { willReadFrequently: true });
        }
        const ctx = ctxRef.current;
        if (ctx) {
          ctx.drawImage(video, sx, sy, sw, sh, 0, 0, dw, dh);
          const imageData = ctx.getImageData(0, 0, dw, dh);
          const frameId = nextFrameIdRef.current++;
          inFlightIdRef.current = frameId;
          timeoutTimerRef.current = window.setTimeout(() => {
            if (inFlightIdRef.current === frameId) {
              inFlightIdRef.current = null;
              setDecodeTimeout(true);
            }
          }, DECODE_TIMEOUT_MS);
          const msg: ScannerWorkerRequest = {
            type: 'decode',
            id: frameId,
            mode: 'live',
            width: dw,
            height: dh,
            buffer: imageData.data.buffer,
          };
          worker.postMessage(msg, [imageData.data.buffer]);
        }
      }
      scheduleNextFrame();
    };
  }, [scheduleNextFrame]);

  const start = useCallback(async () => {
    if (!isSecureContext || !hasMediaDevices) {
      setErrorKind('noCamera');
      return;
    }
    setStarting(true);
    setErrorKind(null);
    setDecodeTimeout(false);
    setPausedForInactivity(false);

    let stream: MediaStream;
    try {
      try {
        stream = await navigator.mediaDevices.getUserMedia({
          video: {
            facingMode: { ideal: 'environment' },
            width: { ideal: 1920 },
            height: { ideal: 1080 },
          },
          audio: false,
        });
      } catch (innerErr) {
        const name =
          innerErr && typeof innerErr === 'object' && 'name' in innerErr
            ? String((innerErr as { name: unknown }).name)
            : '';
        if (name === 'OverconstrainedError' || name === 'ConstraintNotSatisfiedError') {
          stream = await navigator.mediaDevices.getUserMedia({ video: true, audio: false });
        } else {
          throw innerErr;
        }
      }
    } catch (err) {
      setErrorKind(classifyCameraError(err));
      setStarting(false);
      return;
    }

    streamRef.current = stream;
    const track = stream.getVideoTracks()[0] ?? null;
    trackRef.current = track;

    if (track && typeof track.getCapabilities === 'function') {
      try {
        const caps = track.getCapabilities() as ExtendedTrackCapabilities;
        if (Array.isArray(caps.focusMode) && caps.focusMode.includes('continuous')) {
          void track
            .applyConstraints({
              advanced: [{ focusMode: 'continuous' } as ExtendedTrackConstraintSet],
            })
            .catch(() => {});
        }
        setTorchSupported(Boolean(caps.torch));
      } catch {
        setTorchSupported(false);
      }
    }

    ensureWorker();
    activeFlagRef.current = true;
    setActive(true);
    setStarting(false);
    resetInactivityTimer();
    scheduleNextFrame();
  }, [ensureWorker, hasMediaDevices, isSecureContext, resetInactivityTimer, scheduleNextFrame]);

  useEffect(() => {
    if (active && videoRef.current && streamRef.current) {
      videoRef.current.srcObject = streamRef.current;
      const playRes = videoRef.current.play();
      if (playRes && typeof playRes.catch === 'function') {
        void playRes.catch(() => {});
      }
    }
  }, [active]);

  // Power lifecycle: stop tracks and terminate worker on tab hidden or unmount
  useEffect(() => {
    const onVisibilityChange = () => {
      if (document.hidden && activeFlagRef.current) {
        stopCameraAndWorker('hidden');
      }
    };
    document.addEventListener('visibilitychange', onVisibilityChange);
    return () => {
      document.removeEventListener('visibilitychange', onVisibilityChange);
      stopCameraAndWorker('unmount');
    };
  }, [stopCameraAndWorker]);

  const toggleTorch = useCallback(async () => {
    const track = trackRef.current;
    if (!track || !torchSupported) {
      return;
    }
    const next = !torchOn;
    try {
      await track.applyConstraints({
        advanced: [{ torch: next } as ExtendedTrackConstraintSet],
      });
      setTorchOn(next);
    } catch {
      setTorchSupported(false);
      setTorchOn(false);
    }
  }, [torchOn, torchSupported]);

  const decodePhoto = useCallback(
    async (file: File): Promise<ScanResult> => {
      setPhotoDecoding(true);
      setErrorKind(null);
      try {
        // createImageBitmap applies EXIF orientation automatically in modern browsers
        const bitmap =
          typeof createImageBitmap === 'function'
            ? await createImageBitmap(file, { imageOrientation: 'from-image' })
            : null;
        if (!bitmap) {
          throw new Error('Browser does not support createImageBitmap photo decoding.');
        }
        const scale =
          Math.max(bitmap.width, bitmap.height) > MAX_PHOTO_SIDE_PX
            ? MAX_PHOTO_SIDE_PX / Math.max(bitmap.width, bitmap.height)
            : 1;
        const w = Math.max(1, Math.round(bitmap.width * scale));
        const h = Math.max(1, Math.round(bitmap.height * scale));
        const canvas = document.createElement('canvas');
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext('2d', { willReadFrequently: true });
        if (!ctx) {
          bitmap.close();
          throw new Error('Could not obtain 2D canvas context.');
        }
        ctx.drawImage(bitmap, 0, 0, w, h);
        bitmap.close();
        const imageData = ctx.getImageData(0, 0, w, h);

        const worker = ensureWorker();
        const id = nextFrameIdRef.current++;
        const result = await new Promise<ScanResult>((resolve, reject) => {
          photoPendingRef.current.set(id, { resolve, reject });
          const req: ScannerWorkerRequest = {
            type: 'decode',
            id,
            mode: 'photo',
            width: w,
            height: h,
            buffer: imageData.data.buffer,
          };
          worker.postMessage(req, [imageData.data.buffer]);
        });
        // If live camera is NOT active, terminate worker right after photo decode for zero idle CPU
        if (!activeFlagRef.current && workerRef.current) {
          workerRef.current.terminate();
          workerRef.current = null;
        }
        return result;
      } finally {
        setPhotoDecoding(false);
      }
    },
    [ensureWorker],
  );

  return {
    videoRef,
    isSecureContext,
    hasMediaDevices,
    active,
    starting,
    pausedForInactivity,
    errorKind,
    decodeTimeout,
    photoDecoding,
    engine,
    torchSupported,
    torchOn,
    debugStats,
    start,
    stop: () => stopCameraAndWorker('manual'),
    resume: start,
    toggleTorch,
    decodePhoto,
  };
}
