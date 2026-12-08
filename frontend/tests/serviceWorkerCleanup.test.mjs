import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';
import nextConfig from '../next.config.mjs';
import {
  SW_RELOAD_GUARD_KEY,
  cleanupLegacyServiceWorkers,
} from '../src/lib/serviceWorkerCleanup.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const SW_PATH = path.resolve(__dirname, '..', 'public', 'sw.js');

function createMemoryStorage() {
  const store = new Map();
  return {
    getItem: (k) => (store.has(k) ? store.get(k) : null),
    setItem: (k, v) => {
      store.set(k, String(v));
    },
    removeItem: (k) => {
      store.delete(k);
    },
  };
}

test('public/sw.js kill-switch skips waiting, clears CacheStorage, and unregisters itself', async () => {
  const source = fs.readFileSync(SW_PATH, 'utf8');
  const listeners = new Map();
  let skipWaitingCalled = false;
  let unregisteredCalled = false;
  const deletedCaches = [];

  const sandbox = {
    self: null,
    caches: {
      async keys() {
        return ['next-static-v1', 'workbox-precache-v2'];
      },
      async delete(key) {
        deletedCaches.push(key);
        return true;
      },
    },
  };
  sandbox.self = {
    addEventListener(type, fn) {
      listeners.set(type, fn);
    },
    skipWaiting() {
      skipWaitingCalled = true;
    },
    registration: {
      async unregister() {
        unregisteredCalled = true;
        return true;
      },
    },
  };

  vm.runInNewContext(source, sandbox, { filename: SW_PATH });

  assert.equal(typeof listeners.get('install'), 'function');
  assert.equal(typeof listeners.get('activate'), 'function');

  listeners.get('install')({});
  assert.equal(skipWaitingCalled, true);

  let waitPromise = null;
  listeners.get('activate')({
    waitUntil(p) {
      waitPromise = p;
    },
  });
  assert.ok(waitPromise);
  await waitPromise;

  assert.deepEqual(deletedCaches, ['next-static-v1', 'workbox-precache-v2']);
  assert.equal(unregisteredCalled, true);
});

test('next.config.mjs configures no-store headers for /sw.js', async () => {
  const headerEntries = await nextConfig.headers();
  const swRule = headerEntries.find((entry) => entry.source === '/sw.js');
  assert.ok(swRule, 'Expected /sw.js header rule in next.config.mjs');
  const cacheControl = swRule.headers.find((h) => h.key.toLowerCase() === 'cache-control');
  assert.ok(cacheControl?.value.includes('no-store'));
});

test('cleanupLegacyServiceWorkers is a no-op when no registrations exist and clears reload guard', async () => {
  const storage = createMemoryStorage();
  storage.setItem(SW_RELOAD_GUARD_KEY, '1');
  let reloadCount = 0;

  const result = await cleanupLegacyServiceWorkers({
    navigator: {
      serviceWorker: {
        controller: null,
        async getRegistrations() {
          return [];
        },
      },
    },
    sessionStorage: storage,
    reload: () => {
      reloadCount += 1;
    },
  });

  assert.deepEqual(result, { unregisteredCount: 0, clearedCaches: 0, reloaded: false });
  assert.equal(storage.getItem(SW_RELOAD_GUARD_KEY), null);
  assert.equal(reloadCount, 0);
});

test('cleanupLegacyServiceWorkers unregisters and clears caches without reloading when not controlling', async () => {
  let unregistered = 0;
  const deletedKeys = [];
  let reloadCount = 0;

  const result = await cleanupLegacyServiceWorkers({
    navigator: {
      serviceWorker: {
        controller: null,
        async getRegistrations() {
          return [
            {
              async unregister() {
                unregistered += 1;
                return true;
              },
            },
          ];
        },
      },
    },
    caches: {
      async keys() {
        return ['legacy-cache'];
      },
      async delete(key) {
        deletedKeys.push(key);
        return true;
      },
    },
    sessionStorage: createMemoryStorage(),
    reload: () => {
      reloadCount += 1;
    },
  });

  assert.deepEqual(result, { unregisteredCount: 1, clearedCaches: 1, reloaded: false });
  assert.equal(unregistered, 1);
  assert.deepEqual(deletedKeys, ['legacy-cache']);
  assert.equal(reloadCount, 0);
});

test('cleanupLegacyServiceWorkers reloads once when an active SW controller was serving cached assets', async () => {
  const storage = createMemoryStorage();
  let reloadCount = 0;

  const mockEnv = {
    navigator: {
      serviceWorker: {
        controller: { scriptURL: 'http://localhost:3000/sw.js' },
        async getRegistrations() {
          return [
            {
              async unregister() {
                return true;
              },
            },
          ];
        },
      },
    },
    caches: {
      async keys() {
        return ['webpack-cache'];
      },
      async delete() {
        return true;
      },
    },
    sessionStorage: storage,
    reload: () => {
      reloadCount += 1;
    },
  };

  const first = await cleanupLegacyServiceWorkers(mockEnv);
  assert.deepEqual(first, { unregisteredCount: 1, clearedCaches: 1, reloaded: true });
  assert.equal(reloadCount, 1);
  assert.equal(storage.getItem(SW_RELOAD_GUARD_KEY), '1');

  // Guard prevents reload loop if unregister state lags in browser
  const second = await cleanupLegacyServiceWorkers(mockEnv);
  assert.deepEqual(second, { unregisteredCount: 1, clearedCaches: 1, reloaded: false });
  assert.equal(reloadCount, 1);
});
