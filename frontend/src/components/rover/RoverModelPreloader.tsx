'use client';

import { useEffect } from 'react';
import { usePathname } from 'next/navigation';

const LIGHT_ROUTES = new Set(['/', '/oxygen-map']);

export default function RoverModelPreloader() {
  const pathname = usePathname();

  useEffect(() => {
    if (typeof window === 'undefined') {
      return;
    }

    const conn = (navigator as Navigator & { connection?: { saveData?: boolean } }).connection;
    if (conn?.saveData) {
      return;
    }

    const shouldPreloadRover = pathname !== '/rover';
    const shouldPreloadHabitat = pathname !== '/moon' && pathname !== '/mars';

    const cachedState = (globalThis as { __pyrosRoverModelCache?: { status?: string } })
      .__pyrosRoverModelCache;
    const roverNeedsPreload =
      shouldPreloadRover && cachedState?.status !== 'ready' && cachedState?.status !== 'loading';

    const p1State = (globalThis as { __pyrosHabitatPart1Cache?: { status?: string } })
      .__pyrosHabitatPart1Cache;
    const p2State = (globalThis as { __pyrosHabitatPart2Cache?: { status?: string } })
      .__pyrosHabitatPart2Cache;
    const habitatNeedsPreload =
      shouldPreloadHabitat &&
      (p1State?.status !== 'ready' || p2State?.status !== 'ready') &&
      p1State?.status !== 'loading' &&
      p2State?.status !== 'loading';

    if (!roverNeedsPreload && !habitatNeedsPreload) {
      return;
    }

    let cancelled = false;
    let delayTimer: number | null = null;
    let idleHandle: number | null = null;
    let fallbackTimer: number | null = null;

    const triggerPreload = async () => {
      if (cancelled) return;
      try {
        if (roverNeedsPreload) {
          const { preloadCuriosityModel } = await import('../../rover/roverModelCache.js');
          if (!cancelled) {
            await preloadCuriosityModel();
          }
        }
        if (habitatNeedsPreload && !cancelled) {
          const { preloadHabitatUnitModel } = await import('../../lib/habitatModelCache.js');
          if (!cancelled) {
            await preloadHabitatUnitModel();
          }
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
