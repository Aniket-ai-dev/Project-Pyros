'use client';

import { useEffect } from 'react';
import { usePathname } from 'next/navigation';

const LIGHT_ROUTES = new Set(['/', '/oxygen-map']);

export default function RoverModelPreloader() {
  const pathname = usePathname();

  useEffect(() => {
    if (typeof window === 'undefined' || pathname === '/rover') {
      return;
    }

    const conn = (navigator as Navigator & { connection?: { saveData?: boolean } }).connection;
    if (conn?.saveData) {
      return;
    }

    const cachedState = (globalThis as { __pyrosRoverModelCache?: { status?: string } })
      .__pyrosRoverModelCache;
    if (cachedState?.status === 'ready' || cachedState?.status === 'loading') {
      return;
    }

    let cancelled = false;
    let delayTimer: number | null = null;
    let idleHandle: number | null = null;
    let fallbackTimer: number | null = null;

    const triggerPreload = async () => {
      if (cancelled) return;
      try {
        const { preloadCuriosityModel } = await import('../../rover/roverModelCache.js');
        if (!cancelled) {
          await preloadCuriosityModel();
        }
      } catch {
        // Silent background preload never surfaces uncaught errors
      }
    };

    const isLightRoute = pathname ? LIGHT_ROUTES.has(pathname) : true;
    const settleDelayMs = isLightRoute ? 450 : 1200;
    const idleTimeoutMs = isLightRoute ? 900 : 1500;

    delayTimer = window.setTimeout(() => {
      if (cancelled) return;
      const win = window as Window & {
        requestIdleCallback?: (cb: () => void, opts?: { timeout: number }) => number;
      };
      if (typeof win.requestIdleCallback === 'function') {
        idleHandle = win.requestIdleCallback(() => {
          void triggerPreload();
        }, { timeout: idleTimeoutMs });
      } else {
        fallbackTimer = window.setTimeout(() => {
          void triggerPreload();
        }, 120);
      }
    }, settleDelayMs);

    return () => {
      cancelled = true;
      if (delayTimer !== null) {
        window.clearTimeout(delayTimer);
      }
      if (idleHandle !== null) {
        const win = window as Window & { cancelIdleCallback?: (id: number) => void };
        win.cancelIdleCallback?.(idleHandle);
      }
      if (fallbackTimer !== null) {
        window.clearTimeout(fallbackTimer);
      }
    };
  }, [pathname]);

  return null;
}
