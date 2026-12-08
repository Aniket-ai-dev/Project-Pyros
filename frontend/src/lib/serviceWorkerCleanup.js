export const SW_RELOAD_GUARD_KEY = 'pyros_sw_cleanup_reloaded';

function getSafeSessionStorage(override) {
  if (override !== undefined) return override;
  try {
    return typeof window !== 'undefined' ? window.sessionStorage : undefined;
  } catch {
    return undefined;
  }
}

/**
 * Unregisters any leftover Service Workers and clears CacheStorage on the
 * current origin so stale SW caches never serve outdated Next.js chunks.
 * Reloads at most once per session if an active SW controller was present.
 */
export async function cleanupLegacyServiceWorkers(env = {}) {
  const nav = env.navigator ?? (typeof navigator !== 'undefined' ? navigator : undefined);
  const cacheStore = env.caches ?? (typeof caches !== 'undefined' ? caches : undefined);
  const storage = getSafeSessionStorage(env.sessionStorage);
  const reloadFn =
    env.reload ??
    (typeof window !== 'undefined' ? () => window.location.reload() : undefined);

  if (!nav || !('serviceWorker' in nav) || !nav.serviceWorker) {
    return { unregisteredCount: 0, clearedCaches: 0, reloaded: false };
  }

  const serviceWorker = nav.serviceWorker;
  if (typeof serviceWorker.getRegistrations !== 'function') {
    return { unregisteredCount: 0, clearedCaches: 0, reloaded: false };
  }

  const hadController = Boolean(serviceWorker.controller);
  const registrations = await serviceWorker.getRegistrations();

  if (!registrations || registrations.length === 0) {
    try {
      storage?.removeItem?.(SW_RELOAD_GUARD_KEY);
    } catch {
      // Ignore storage access errors
    }
    return { unregisteredCount: 0, clearedCaches: 0, reloaded: false };
  }

  const results = await Promise.all(
    registrations.map((reg) =>
      typeof reg?.unregister === 'function'
        ? reg.unregister().catch(() => false)
        : Promise.resolve(false)
    )
  );
  const unregisteredCount = results.filter(Boolean).length;

  let clearedCaches = 0;
  if (cacheStore && typeof cacheStore.keys === 'function' && typeof cacheStore.delete === 'function') {
    const keys = await cacheStore.keys().catch(() => []);
    if (Array.isArray(keys) && keys.length > 0) {
      const deleted = await Promise.all(keys.map((key) => cacheStore.delete(key).catch(() => false)));
      clearedCaches = deleted.filter(Boolean).length;
    }
  }

  let reloaded = false;
  if (hadController && unregisteredCount > 0 && typeof reloadFn === 'function') {
    let alreadyReloaded = false;
    try {
      alreadyReloaded = storage?.getItem?.(SW_RELOAD_GUARD_KEY) === '1';
      if (!alreadyReloaded) {
        storage?.setItem?.(SW_RELOAD_GUARD_KEY, '1');
      }
    } catch {
      // Avoid an unguarded reload loop if sessionStorage is restricted
      alreadyReloaded = true;
    }

    if (!alreadyReloaded) {
      reloadFn();
      reloaded = true;
    }
  }

  return { unregisteredCount, clearedCaches, reloaded };
}
