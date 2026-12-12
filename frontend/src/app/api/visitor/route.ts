import { createHash } from 'crypto';
import { NextRequest, NextResponse } from 'next/server';

export const dynamic = 'force-dynamic';

const IP_COOKIE_NAME = 'pyros_ip_state_v2';
const MAX_CACHED_IPS = 10_000;
const MAX_KEYS_PER_IP = 20;
const VISITOR_SALT = process.env.PYROS_VISITOR_SALT || 'project-pyros-guide-visitor-v2';

interface VisitorIpState {
  seenKeys: string[];
  skipAll: boolean;
  updatedAt: number;
}

type VisitorStore = Map<string, VisitorIpState>;

const globalForVisitor = globalThis as typeof globalThis & {
  __pyrosVisitorStateMapV2?: VisitorStore;
};

function getVisitorStore(): VisitorStore {
  if (!globalForVisitor.__pyrosVisitorStateMapV2) {
    globalForVisitor.__pyrosVisitorStateMapV2 = new Map<string, VisitorIpState>();
  }
  return globalForVisitor.__pyrosVisitorStateMapV2;
}

function normalizeClientIp(rawIp: string | null | undefined): string {
  if (!rawIp) return 'unknown';
  const trimmed = rawIp.trim().toLowerCase();
  if (!trimmed) return 'unknown';
  const stripped = trimmed.startsWith('::ffff:') ? trimmed.slice(7) : trimmed;
  if (stripped === '::1' || stripped === '127.0.0.1' || stripped === 'localhost') {
    return 'loopback';
  }
  return stripped;
}

function extractClientIpFromHeaders(headers: Headers): string {
  const cfIp = headers.get('cf-connecting-ip');
  if (cfIp) return normalizeClientIp(cfIp);

  const forwarded = headers.get('x-forwarded-for');
  if (forwarded) {
    const firstHop = forwarded.split(',')[0];
    if (firstHop && firstHop.trim()) {
      return normalizeClientIp(firstHop);
    }
  }

  const realIp = headers.get('x-real-ip');
  if (realIp) return normalizeClientIp(realIp);

  return 'loopback';
}

function hashClientIp(ip: string): string {
  return createHash('sha256').update(`${VISITOR_SALT}:${ip}`).digest('hex');
}

function sanitizeKey(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  const clean = raw.trim().slice(0, 48);
  return /^[a-z0-9:_-]+$/i.test(clean) ? clean : null;
}

function encodeCookieState(shortHash: string, state: VisitorIpState): string {
  const payload = JSON.stringify({
    h: shortHash,
    k: state.seenKeys.slice(0, MAX_KEYS_PER_IP),
    s: state.skipAll ? 1 : 0,
  });
  return Buffer.from(payload, 'utf8').toString('base64url');
}

function decodeCookieState(raw: string | undefined, expectedHash: string): VisitorIpState | null {
  if (!raw) return null;
  try {
    const decoded = JSON.parse(Buffer.from(raw, 'base64url').toString('utf8')) as {
      h?: string;
      k?: unknown[];
      s?: number;
    };
    if (decoded?.h !== expectedHash) return null;
    const keys = Array.isArray(decoded.k)
      ? decoded.k.map(sanitizeKey).filter((k): k is string => Boolean(k))
      : [];
    return {
      seenKeys: Array.from(new Set(keys)).slice(0, MAX_KEYS_PER_IP),
      skipAll: decoded.s === 1,
      updatedAt: Date.now(),
    };
  } catch {
    return null;
  }
}

function mergeStates(a?: VisitorIpState | null, b?: VisitorIpState | null): VisitorIpState {
  const keys = new Set<string>();
  for (const k of a?.seenKeys || []) keys.add(k);
  for (const k of b?.seenKeys || []) keys.add(k);
  return {
    seenKeys: Array.from(keys).slice(0, MAX_KEYS_PER_IP),
    skipAll: Boolean(a?.skipAll || b?.skipAll),
    updatedAt: Date.now(),
  };
}

function writeStoreState(store: VisitorStore, ipHash: string, nextState: VisitorIpState): void {
  if (store.has(ipHash)) {
    store.delete(ipHash);
  } else if (store.size >= MAX_CACHED_IPS) {
    const oldestKey = store.keys().next().value;
    if (oldestKey) store.delete(oldestKey);
  }
  store.set(ipHash, nextState);
}

export async function GET(request: NextRequest) {
  const ip = extractClientIpFromHeaders(request.headers);
  const ipHash = hashClientIp(ip);
  const shortHash = ipHash.slice(0, 24);
  const store = getVisitorStore();

  const storedState = store.get(ipHash) || null;
  const cookieState = decodeCookieState(request.cookies.get(IP_COOKIE_NAME)?.value, shortHash);
  const merged = mergeStates(storedState, cookieState);

  if (cookieState && (!storedState || merged.seenKeys.length > storedState.seenKeys.length || merged.skipAll !== storedState.skipAll)) {
    writeStoreState(store, ipHash, merged);
  }

  const visited = merged.skipAll || merged.seenKeys.length > 0;
  const matchedBy = storedState ? 'ip-cache' : cookieState ? 'ip-cookie' : 'none';

  return NextResponse.json(
    {
      visited,
      seenKeys: merged.seenKeys,
      skipAll: merged.skipAll,
      visitorId: shortHash.slice(0, 12),
      matchedBy,
    },
    {
      headers: {
        'Cache-Control': 'no-store, no-cache, must-revalidate',
      },
    },
  );
}

export async function POST(request: NextRequest) {
  const ip = extractClientIpFromHeaders(request.headers);
  const ipHash = hashClientIp(ip);
  const shortHash = ipHash.slice(0, 24);
  const store = getVisitorStore();

  let body: { tourKey?: unknown; skipAll?: unknown } = {};
  try {
    const text = await request.text();
    if (text) {
      body = JSON.parse(text) as { tourKey?: unknown; skipAll?: unknown };
    }
  } catch {
    body = {};
  }

  const storedState = store.get(ipHash) || null;
  const cookieState = decodeCookieState(request.cookies.get(IP_COOKIE_NAME)?.value, shortHash);
  const base = mergeStates(storedState, cookieState);

  const key = sanitizeKey(body.tourKey);
  if (key && !base.seenKeys.includes(key)) {
    base.seenKeys = [...base.seenKeys, key].slice(0, MAX_KEYS_PER_IP);
  }
  if (body.skipAll === true) {
    base.skipAll = true;
  } else if (!key && base.seenKeys.length === 0) {
    // Legacy empty POST fallback marks global onboarding seen
    base.skipAll = true;
  }

  writeStoreState(store, ipHash, base);

  const response = NextResponse.json(
    {
      visited: true,
      recorded: true,
      seenKeys: base.seenKeys,
      skipAll: base.skipAll,
      visitorId: shortHash.slice(0, 12),
    },
    {
      headers: {
        'Cache-Control': 'no-store, no-cache, must-revalidate',
      },
    },
  );

  response.cookies.set({
    name: IP_COOKIE_NAME,
    value: encodeCookieState(shortHash, base),
    httpOnly: true,
    sameSite: 'lax',
    path: '/',
    maxAge: 60 * 60 * 24 * 365,
    secure: request.nextUrl.protocol === 'https:',
  });

  return response;
}

export async function DELETE(request: NextRequest) {
  const ip = extractClientIpFromHeaders(request.headers);
  const ipHash = hashClientIp(ip);
  const store = getVisitorStore();
  store.delete(ipHash);

  const response = NextResponse.json(
    {
      visited: false,
      seenKeys: [],
      skipAll: false,
      reset: true,
    },
    {
      headers: {
        'Cache-Control': 'no-store, no-cache, must-revalidate',
      },
    },
  );

  response.cookies.set({
    name: IP_COOKIE_NAME,
    value: '',
    httpOnly: true,
    sameSite: 'lax',
    path: '/',
    maxAge: 0,
    secure: request.nextUrl.protocol === 'https:',
  });

  return response;
}
