export const GUIDE_SEEN_STORAGE_KEY = 'pyros_guide_seen_v2';
export const TOUR_KEYS_STORAGE_KEY = 'pyros_toured_pages_v2';
export const SKIP_ALL_STORAGE_KEY = 'pyros_skip_all_tours_v2';
export const TOUR_KEYS_COOKIE_NAME = 'pyros_toured_pages_v2';
export const SKIP_ALL_COOKIE_NAME = 'pyros_skip_all_tours_v2';

const ONE_YEAR_SECONDS = 60 * 60 * 24 * 365;

export interface StorageLike {
  getItem: (key: string) => string | null;
  setItem: (key: string, value: string) => void;
  removeItem: (key: string) => void;
}

export interface CookieDocLike {
  cookie: string;
}

export interface GuideQueryFlags {
  forceOpenHub: boolean;
  forceStartTour: boolean;
  resetOnboarding: boolean;
}

export interface PageTourEligibility {
  shouldAutoTour: boolean;
  isReturningUser: boolean;
  seenKeys: string[];
  skipAll: boolean;
  source: 'local' | 'ip' | 'server' | 'fallback' | 'reset';
}

export interface VisitorCheckDeps {
  storage?: StorageLike | null;
  cookieDoc?: CookieDocLike | null;
  fetchFn?: typeof fetch | null;
  locationSearch?: string;
  timeoutMs?: number;
}

export function parseGuideQueryParams(search: string = ''): GuideQueryFlags {
  if (!search) {
    return { forceOpenHub: false, forceStartTour: false, resetOnboarding: false };
  }
  const params = new URLSearchParams(search.startsWith('?') ? search.slice(1) : search);
  return {
    forceOpenHub: params.get('guide') === '1',
    forceStartTour: params.get('tour') === '1',
    resetOnboarding: params.get('reset_guide') === '1',
  };
}

function getDefaultStorage(): StorageLike | null {
  if (typeof window === 'undefined') return null;
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}

function getDefaultCookieDoc(): CookieDocLike | null {
  if (typeof document === 'undefined') return null;
  return document;
}

function readCookieValue(cookieDoc: CookieDocLike | null, name: string): string | null {
  try {
    const raw = cookieDoc?.cookie || '';
    const prefix = `${name}=`;
    for (const part of raw.split(';')) {
      const trimmed = part.trim();
      if (trimmed.startsWith(prefix)) {
        return decodeURIComponent(trimmed.slice(prefix.length));
      }
    }
  } catch {
    // Ignore cookie parse errors
  }
  return null;
}

export function getLocalTourState(
  storage: StorageLike | null = getDefaultStorage(),
  cookieDoc: CookieDocLike | null = getDefaultCookieDoc(),
): { seenKeys: string[]; skipAll: boolean } {
  const keys = new Set<string>();
  let skipAll = false;

  try {
    if (storage?.getItem(SKIP_ALL_STORAGE_KEY) === '1') skipAll = true;
    const rawList = storage?.getItem(TOUR_KEYS_STORAGE_KEY);
    if (rawList) {
      const parsed = JSON.parse(rawList);
      if (Array.isArray(parsed)) {
        parsed.forEach((k) => {
          if (typeof k === 'string' && k.trim()) keys.add(k.trim());
        });
      }
    }
  } catch {
    // Ignore storage errors
  }

  try {
    if (readCookieValue(cookieDoc, SKIP_ALL_COOKIE_NAME) === '1') skipAll = true;
    const rawCookieList = readCookieValue(cookieDoc, TOUR_KEYS_COOKIE_NAME);
    if (rawCookieList) {
      rawCookieList.split(',').forEach((k) => {
        if (k.trim()) keys.add(k.trim());
      });
    }
  } catch {
    // Ignore cookie errors
  }

  return { seenKeys: Array.from(keys), skipAll };
}

export function setLocalTourState(
  state: { addKeys?: string[]; skipAll?: boolean },
  storage: StorageLike | null = getDefaultStorage(),
  cookieDoc: CookieDocLike | null = getDefaultCookieDoc(),
): { seenKeys: string[]; skipAll: boolean } {
  const current = getLocalTourState(storage, cookieDoc);
  const mergedKeys = new Set<string>(current.seenKeys);
  for (const k of state.addKeys || []) {
    if (k && k.trim()) mergedKeys.add(k.trim());
  }
  const nextSkipAll = Boolean(current.skipAll || state.skipAll);
  const nextArr = Array.from(mergedKeys).slice(0, 24);

  try {
    storage?.setItem(TOUR_KEYS_STORAGE_KEY, JSON.stringify(nextArr));
    if (nextSkipAll) {
      storage?.setItem(SKIP_ALL_STORAGE_KEY, '1');
      storage?.setItem(GUIDE_SEEN_STORAGE_KEY, '1');
    } else if (nextArr.length > 0) {
      storage?.setItem(GUIDE_SEEN_STORAGE_KEY, '1');
    }
  } catch {
    // Ignore storage restrictions
  }

  try {
    if (cookieDoc) {
      cookieDoc.cookie = `${TOUR_KEYS_COOKIE_NAME}=${encodeURIComponent(nextArr.join(','))}; Max-Age=${ONE_YEAR_SECONDS}; Path=/; SameSite=Lax`;
      if (nextSkipAll) {
        cookieDoc.cookie = `${SKIP_ALL_COOKIE_NAME}=1; Max-Age=${ONE_YEAR_SECONDS}; Path=/; SameSite=Lax`;
      }
    }
  } catch {
    // Ignore cookie restrictions
  }

  return { seenKeys: nextArr, skipAll: nextSkipAll };
}

export function clearLocalTourState(
  storage: StorageLike | null = getDefaultStorage(),
  cookieDoc: CookieDocLike | null = getDefaultCookieDoc(),
): void {
  try {
    storage?.removeItem(GUIDE_SEEN_STORAGE_KEY);
    storage?.removeItem(TOUR_KEYS_STORAGE_KEY);
    storage?.removeItem(SKIP_ALL_STORAGE_KEY);
  } catch {
    // Ignore storage restrictions
  }

  try {
    if (cookieDoc) {
      cookieDoc.cookie = `${TOUR_KEYS_COOKIE_NAME}=; Max-Age=0; Path=/; SameSite=Lax`;
      cookieDoc.cookie = `${SKIP_ALL_COOKIE_NAME}=; Max-Age=0; Path=/; SameSite=Lax`;
    }
  } catch {
    // Ignore cookie restrictions
  }
}

export async function checkPageTourEligibility(
  tourKey: string,
  deps: VisitorCheckDeps = {},
): Promise<PageTourEligibility> {
  const storage = deps.storage !== undefined ? deps.storage : getDefaultStorage();
  const cookieDoc = deps.cookieDoc !== undefined ? deps.cookieDoc : getDefaultCookieDoc();
  const fetchFn =
    deps.fetchFn !== undefined ? deps.fetchFn : typeof fetch === 'function' ? fetch.bind(globalThis) : null;
  const search =
    deps.locationSearch !== undefined
      ? deps.locationSearch
      : typeof window !== 'undefined'
        ? window.location.search
        : '';
  const timeoutMs = deps.timeoutMs ?? 1600;

  const flags = parseGuideQueryParams(search);
  if (flags.resetOnboarding) {
    clearLocalTourState(storage, cookieDoc);
    if (fetchFn) {
      try {
        await fetchFn('/api/visitor', { method: 'DELETE', cache: 'no-store' });
      } catch {
        // Ignore network errors during reset
      }
    }
    return {
      shouldAutoTour: true,
      isReturningUser: false,
      seenKeys: [],
      skipAll: false,
      source: 'reset',
    };
  }

  const localState = getLocalTourState(storage, cookieDoc);
  if (localState.skipAll || localState.seenKeys.includes(tourKey)) {
    return {
      shouldAutoTour: false,
      isReturningUser: true,
      seenKeys: localState.seenKeys,
      skipAll: localState.skipAll,
      source: 'local',
    };
  }

  if (!fetchFn) {
    return {
      shouldAutoTour: true,
      isReturningUser: localState.seenKeys.length > 0,
      seenKeys: localState.seenKeys,
      skipAll: false,
      source: 'fallback',
    };
  }

  const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
  const timer =
    controller && timeoutMs > 0
      ? setTimeout(() => {
          controller.abort();
        }, timeoutMs)
      : null;

  try {
    const res = await fetchFn('/api/visitor', {
      method: 'GET',
      cache: 'no-store',
      signal: controller?.signal,
    });
    if (timer) clearTimeout(timer);

    if (res.ok) {
      const payload = (await res.json()) as {
        visited?: boolean;
        seenKeys?: string[];
        skipAll?: boolean;
      };
      const serverKeys = Array.isArray(payload?.seenKeys) ? payload.seenKeys : [];
      const serverSkipAll = Boolean(payload?.skipAll);
      const merged = setLocalTourState(
        { addKeys: serverKeys, skipAll: serverSkipAll },
        storage,
        cookieDoc,
      );

      if (merged.skipAll || merged.seenKeys.includes(tourKey)) {
        return {
          shouldAutoTour: false,
          isReturningUser: true,
          seenKeys: merged.seenKeys,
          skipAll: merged.skipAll,
          source: 'ip',
        };
      }

      return {
        shouldAutoTour: true,
        isReturningUser: merged.seenKeys.length > 0,
        seenKeys: merged.seenKeys,
        skipAll: false,
        source: 'server',
      };
    }
  } catch {
    if (timer) clearTimeout(timer);
  }

  return {
    shouldAutoTour: true,
    isReturningUser: localState.seenKeys.length > 0,
    seenKeys: localState.seenKeys,
    skipAll: false,
    source: 'fallback',
  };
}

export async function markPageTourSeen(
  tourKey: string,
  options: { skipAll?: boolean } = {},
  deps: VisitorCheckDeps = {},
): Promise<void> {
  const storage = deps.storage !== undefined ? deps.storage : getDefaultStorage();
  const cookieDoc = deps.cookieDoc !== undefined ? deps.cookieDoc : getDefaultCookieDoc();
  const fetchFn =
    deps.fetchFn !== undefined ? deps.fetchFn : typeof fetch === 'function' ? fetch.bind(globalThis) : null;

  setLocalTourState({ addKeys: tourKey ? [tourKey] : [], skipAll: Boolean(options.skipAll) }, storage, cookieDoc);

  if (!fetchFn) return;
  try {
    await fetchFn('/api/visitor', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ tourKey, skipAll: Boolean(options.skipAll) }),
      keepalive: true,
      cache: 'no-store',
    });
  } catch {
    // Ignore network failures; local state already saved
  }
}

export async function resetVisitorSeen(deps: VisitorCheckDeps = {}): Promise<void> {
  const storage = deps.storage !== undefined ? deps.storage : getDefaultStorage();
  const cookieDoc = deps.cookieDoc !== undefined ? deps.cookieDoc : getDefaultCookieDoc();
  const fetchFn =
    deps.fetchFn !== undefined ? deps.fetchFn : typeof fetch === 'function' ? fetch.bind(globalThis) : null;

  clearLocalTourState(storage, cookieDoc);

  if (!fetchFn) return;
  try {
    await fetchFn('/api/visitor', {
      method: 'DELETE',
      cache: 'no-store',
    });
  } catch {
    // Ignore network failures
  }
}
