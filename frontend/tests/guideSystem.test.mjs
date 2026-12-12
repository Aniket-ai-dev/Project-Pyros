import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { createRequire, Module } from 'node:module';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const frontendRoot = path.resolve(__dirname, '..');
const require = createRequire(import.meta.url);
const nextServerPath = path.join(frontendRoot, 'node_modules', 'next', 'server.js');
const origResolve = Module._resolveFilename;
Module._resolveFilename = function (request, parent, isMain, options) {
  if (request === 'next/server') return nextServerPath;
  return origResolve.call(this, request, parent, isMain, options);
};

const tmpOutDir = fs.mkdtempSync(path.join(os.tmpdir(), 'pyros-guide-test-'));
const tscBin = path.join(frontendRoot, 'node_modules', 'typescript', 'bin', 'tsc');

execFileSync(
  process.execPath,
  [
    tscBin,
    '--target',
    'ES2022',
    '--module',
    'commonjs',
    '--esModuleInterop',
    '--skipLibCheck',
    '--outDir',
    tmpOutDir,
    path.join(frontendRoot, 'src', 'lib', 'guideCatalog.ts'),
    path.join(frontendRoot, 'src', 'lib', 'tourPlacement.ts'),
    path.join(frontendRoot, 'src', 'lib', 'visitorTracking.ts'),
    path.join(frontendRoot, 'src', 'app', 'api', 'visitor', 'route.ts'),
  ],
  { cwd: frontendRoot, stdio: 'pipe' },
);

const catalog = require(path.join(tmpOutDir, 'lib', 'guideCatalog.js'));
const placement = require(path.join(tmpOutDir, 'lib', 'tourPlacement.js'));
const tracker = require(path.join(tmpOutDir, 'lib', 'visitorTracking.js'));
const visitorRoute = require(path.join(tmpOutDir, 'app', 'api', 'visitor', 'route.js'));
const { NextRequest } = require(path.join(frontendRoot, 'node_modules', 'next', 'server.js'));

test.after(() => {
  Module._resolveFilename = origResolve;
  fs.rmSync(tmpOutDir, { recursive: true, force: true });
});

function createMemoryStorage() {
  const map = new Map();
  return {
    getItem: (k) => (map.has(k) ? map.get(k) : null),
    setItem: (k, v) => map.set(k, String(v)),
    removeItem: (k) => map.delete(k),
  };
}

function rectIntersectionArea(a, b) {
  const x = Math.max(0, Math.min(a.left + a.width, b.left + b.width) - Math.max(a.left, b.left));
  const y = Math.max(0, Math.min(a.top + a.height, b.top + b.height) - Math.max(a.top, b.top));
  return x * y;
}

test('guideCatalog covers all 10 sections, compact oxygen-map targets, and phase tourKeys', () => {
  assert.equal(catalog.GUIDE_SECTIONS.length, 10);

  assert.equal(catalog.getSectionForPathname('/'), 'portal');
  assert.equal(catalog.getSectionForPathname('/station'), 'station');
  assert.equal(catalog.getSectionForPathname('/station/'), 'station');
  assert.equal(catalog.getSectionForPathname('/mars'), 'mars');
  assert.equal(catalog.getSectionForPathname('/rover'), 'rover');
  assert.equal(catalog.getSectionForPathname('/moon'), 'moon');
  assert.equal(catalog.getSectionForPathname('/combustion'), 'combustion');
  assert.equal(catalog.getSectionForPathname('/oxygen-map'), 'oxygen-map');
  assert.equal(catalog.getSectionForPathname('/unknown'), 'quickstart');

  assert.equal(catalog.computeTourKey('portal', 'any'), 'portal');
  assert.equal(catalog.computeTourKey('station', 'exterior'), 'station:exterior');
  assert.equal(catalog.computeTourKey('station', 'interior'), 'station:interior');
  assert.equal(catalog.computeTourKey('rover', 'exterior'), 'rover:exterior');
  assert.equal(catalog.computeTourKey('rover', 'interior'), 'rover:interior');
  assert.equal(catalog.computeTourKey('mars', 'any'), 'mars');
  assert.equal(catalog.computeTourKey('oxygen-map', 'any'), 'oxygen-map');

  for (const sec of catalog.GUIDE_SECTIONS) {
    assert.ok(sec.title.length > 0);
    assert.ok(sec.beginnerOverview.length > 20);
    assert.ok(sec.workflowSteps.length >= 3, `Missing workflow steps in ${sec.id}`);
    assert.ok(sec.controls.length >= 2, `Missing controls in ${sec.id}`);
    assert.ok(sec.deepDive.length >= 1, `Missing advanced deepDive in ${sec.id}`);
    if (sec.id !== 'shortcuts' && sec.id !== 'archives') {
      assert.ok(sec.tourSteps.length >= 3, `Missing spotlight tour steps in ${sec.id}`);
    }
  }

  const oxSection = catalog.getGuideSectionById('oxygen-map');
  assert.ok(oxSection.tourSteps.length >= 10);
  for (const step of oxSection.tourSteps) {
    assert.notEqual(step.targetSelector, '.oxmap-controls-panel');
    assert.notEqual(step.targetSelector, '.oxmap-plot-column');
  }

  const stationExt = catalog.getSpotlightStepsForSection('station', 'exterior');
  const stationInt = catalog.getSpotlightStepsForSection('station', 'interior');
  const stationEssentials = catalog.getSpotlightStepsForSection('station', 'interior', 'essentials');
  assert.equal(stationExt.every((s) => s.requiredPhase === 'exterior'), true);
  assert.equal(stationInt.every((s) => s.requiredPhase === 'interior'), true);
  assert.ok(stationExt.length >= 2);
  assert.ok(stationInt.length >= 7);
  assert.ok(stationEssentials.length < stationInt.length);

  const roverExt = catalog.getSpotlightStepsForSection('rover', 'exterior');
  const roverInt = catalog.getSpotlightStepsForSection('rover', 'interior');
  assert.equal(roverExt.every((s) => s.requiredPhase === 'exterior'), true);
  assert.equal(roverInt.every((s) => s.requiredPhase === 'interior'), true);
  assert.ok(roverInt.length >= 6);

  assert.equal(catalog.filterGuideSections('').length, 10);
  const flirMatches = catalog.filterGuideSections('FLIR');
  assert.ok(flirMatches.some((s) => s.id === 'rover'));
  assert.ok(flirMatches.some((s) => s.id === 'combustion'));
  const oatMatches = catalog.filterGuideSections('8-check');
  assert.ok(oatMatches.some((s) => s.id === 'oxygen-map'));
});

test('tourPlacement solver prevents target overlap and viewport clipping across desktop and mobile scenarios', () => {
  const scenarios = [
    {
      name: 'Desktop left sidebar control',
      targetRect: { top: 140, left: 24, width: 290, height: 180 },
      cardWidth: 336,
      cardHeight: 256,
      viewportWidth: 1280,
      viewportHeight: 800,
      preferredPlacement: 'right',
      expectedArrow: 'left',
    },
    {
      name: 'Desktop wide scatter canvas on right',
      targetRect: { top: 170, left: 360, width: 880, height: 480 },
      cardWidth: 332,
      cardHeight: 256,
      viewportWidth: 1280,
      viewportHeight: 800,
      preferredPlacement: 'left',
      expectedArrow: 'right',
    },
    {
      name: 'Bottom-edge control flips above',
      targetRect: { top: 650, left: 420, width: 320, height: 50 },
      cardWidth: 336,
      cardHeight: 256,
      viewportWidth: 1280,
      viewportHeight: 720,
      preferredPlacement: 'bottom',
      expectedArrow: 'bottom',
    },
    {
      name: 'Top-edge under sticky bar flips below',
      targetRect: { top: 68, left: 460, width: 380, height: 44 },
      cardWidth: 336,
      cardHeight: 256,
      viewportWidth: 1280,
      viewportHeight: 720,
      preferredPlacement: 'top',
      expectedArrow: 'top',
    },
    {
      name: 'Mobile narrow viewport flips vertically without horizontal clip',
      targetRect: { top: 110, left: 16, width: 343, height: 130 },
      cardWidth: 336,
      cardHeight: 256,
      viewportWidth: 375,
      viewportHeight: 667,
      preferredPlacement: 'right',
      expectedArrow: 'top',
    },
  ];

  for (const sc of scenarios) {
    const res = placement.solveTourCardLayout({
      targetRect: sc.targetRect,
      cardWidth: sc.cardWidth,
      cardHeight: sc.cardHeight,
      viewportWidth: sc.viewportWidth,
      viewportHeight: sc.viewportHeight,
      preferredPlacement: sc.preferredPlacement,
      safeTop: 74,
      safeEdge: 14,
      spotlightPad: 6,
      gap: 12,
    });

    const usableW = Math.min(sc.cardWidth, sc.viewportWidth - 28);
    const usableH = Math.min(sc.cardHeight, sc.viewportHeight - 74 - 14);
    assert.ok(res.cardLeft >= 14, `${sc.name}: left clipped (${res.cardLeft})`);
    assert.ok(res.cardLeft + usableW <= sc.viewportWidth - 14, `${sc.name}: right clipped`);
    assert.ok(res.cardTop >= 74, `${sc.name}: top collided with sticky topbar (${res.cardTop})`);
    assert.ok(res.cardTop + usableH <= sc.viewportHeight - 14, `${sc.name}: bottom clipped`);
    assert.equal(res.overlapArea, 0, `${sc.name}: non-zero target overlap`);
    assert.equal(
      rectIntersectionArea(
        { top: res.cardTop, left: res.cardLeft, width: usableW, height: usableH },
        sc.targetRect,
      ),
      0,
      `${sc.name}: geometric intersection must be zero`,
    );
    assert.equal(res.arrowSide, sc.expectedArrow, `${sc.name}: arrowSide mismatch`);
    assert.equal(res.isDockedFallback, false);
  }

  // Huge full-viewport target triggers bounded safe-area corner dock with arrowSide='none'
  const fallback = placement.solveTourCardLayout({
    targetRect: { top: 80, left: 16, width: 1248, height: 610 },
    cardWidth: 336,
    cardHeight: 256,
    viewportWidth: 1280,
    viewportHeight: 720,
    preferredPlacement: 'right',
    safeTop: 74,
    safeEdge: 14,
  });
  assert.equal(fallback.isDockedFallback, true);
  assert.equal(fallback.arrowSide, 'none');
  assert.ok(fallback.cardTop >= 74 && fallback.cardTop + 256 <= 720 - 14);
  assert.ok(fallback.cardLeft >= 14 && fallback.cardLeft + 336 <= 1280 - 14);

  // 4-strip backdrop creates an exact uncovered pass-through hole matching padded targetRect
  const target = { top: 150, left: 40, width: 200, height: 100 };
  const strips = placement.computeBackdropStrips(target, 1280, 800, 6);
  assert.deepEqual(strips.hole, { top: 144, left: 34, width: 212, height: 112 });
  assert.equal(strips.top.height, 144);
  assert.equal(strips.bottom.top, 256);
  assert.equal(strips.left.width, 34);
  assert.equal(strips.right.left, 246);
  const coveredArea =
    strips.top.width * strips.top.height +
    strips.bottom.width * strips.bottom.height +
    strips.left.width * strips.left.height +
    strips.right.width * strips.right.height +
    strips.hole.width * strips.hole.height;
  assert.equal(coveredArea, 1280 * 800);
});

test('visitorTracking supports per-page auto-tour eligibility, Skip vs Skip All, and IP state sync', async () => {
  const storage = createMemoryStorage();
  const cookieDoc = { cookie: '' };

  let serverState = { visited: false, seenKeys: [], skipAll: false };
  const mockFetch = async (_url, init) => {
    if (init?.method === 'POST') {
      const payload = JSON.parse(String(init.body || '{}'));
      if (payload.tourKey && !serverState.seenKeys.includes(payload.tourKey)) {
        serverState.seenKeys.push(payload.tourKey);
      }
      if (payload.skipAll === true) serverState.skipAll = true;
      serverState.visited = true;
      return { ok: true, json: async () => serverState };
    }
    if (init?.method === 'DELETE') {
      serverState = { visited: false, seenKeys: [], skipAll: false };
      return { ok: true, json: async () => ({ reset: true }) };
    }
    return { ok: true, json: async () => serverState };
  };

  // 1. Fresh user visiting '/' ('portal') -> auto-tour eligible
  const portalFirst = await tracker.checkPageTourEligibility('portal', {
    storage,
    cookieDoc,
    fetchFn: mockFetch,
    locationSearch: '',
  });
  assert.equal(portalFirst.shouldAutoTour, true);
  assert.equal(portalFirst.source, 'server');

  // 2. Skip ONLY current page ('portal') -> 'portal' skipped, unseen pages still auto-tour
  await tracker.markPageTourSeen('portal', { skipAll: false }, { storage, cookieDoc, fetchFn: mockFetch });
  const portalSecond = await tracker.checkPageTourEligibility('portal', {
    storage,
    cookieDoc,
    fetchFn: mockFetch,
    locationSearch: '',
  });
  assert.equal(portalSecond.shouldAutoTour, false);
  assert.equal(portalSecond.source, 'local');

  const stationExtFirst = await tracker.checkPageTourEligibility('station:exterior', {
    storage,
    cookieDoc,
    fetchFn: mockFetch,
    locationSearch: '',
  });
  assert.equal(stationExtFirst.shouldAutoTour, true);

  // 3. Skip All disables remaining unseen pages globally
  await tracker.markPageTourSeen('station:exterior', { skipAll: true }, { storage, cookieDoc, fetchFn: mockFetch });
  const marsAfterSkipAll = await tracker.checkPageTourEligibility('mars', {
    storage,
    cookieDoc,
    fetchFn: mockFetch,
    locationSearch: '',
  });
  assert.equal(marsAfterSkipAll.shouldAutoTour, false);
  assert.equal(marsAfterSkipAll.skipAll, true);

  // 4. Clean browser (incognito) on same IP syncs skipAll/seenKeys from server
  const incognitoStorage = createMemoryStorage();
  const incognitoCookie = { cookie: '' };
  const incognitoMars = await tracker.checkPageTourEligibility('mars', {
    storage: incognitoStorage,
    cookieDoc: incognitoCookie,
    fetchFn: mockFetch,
    locationSearch: '',
  });
  assert.equal(incognitoMars.shouldAutoTour, false);
  assert.equal(incognitoMars.source, 'ip');
  assert.equal(incognitoStorage.getItem(tracker.SKIP_ALL_STORAGE_KEY), '1');

  // 5. ?reset_guide=1 clears local & remote state and restores auto-tour
  const resetResult = await tracker.checkPageTourEligibility('portal', {
    storage,
    cookieDoc,
    fetchFn: mockFetch,
    locationSearch: '?reset_guide=1',
  });
  assert.equal(resetResult.shouldAutoTour, true);
  assert.equal(resetResult.source, 'reset');
  assert.equal(storage.getItem(tracker.SKIP_ALL_STORAGE_KEY), null);
  assert.equal(serverState.seenKeys.length, 0);

  // 6. Query flags parsing & offline fallback
  assert.deepEqual(tracker.parseGuideQueryParams('?guide=1&tour=1'), {
    forceOpenHub: true,
    forceStartTour: true,
    resetOnboarding: false,
  });

  const offlineFallback = await tracker.checkPageTourEligibility('oxygen-map', {
    storage: createMemoryStorage(),
    cookieDoc: { cookie: '' },
    fetchFn: async () => {
      throw new Error('network down');
    },
    locationSearch: '',
  });
  assert.equal(offlineFallback.shouldAutoTour, true);
  assert.equal(offlineFallback.source, 'fallback');
});

test('/api/visitor route stores per-IP seenKeys, skipAll, and rejects mismatched IP cookies', async () => {
  const makeReq = (method, ip, cookieHeader = '', body) => {
    const headers = new Headers();
    if (ip) headers.set('x-forwarded-for', ip);
    if (cookieHeader) headers.set('cookie', cookieHeader);
    const init = { method, headers };
    if (body !== undefined) {
      headers.set('content-type', 'application/json');
      init.body = JSON.stringify(body);
    }
    return new NextRequest('http://localhost:3000/api/visitor', init);
  };

  // 1. Fresh IP A -> visited: false, seenKeys: []
  const res1 = await visitorRoute.GET(makeReq('GET', '203.0.113.10'));
  const body1 = await res1.json();
  assert.equal(body1.visited, false);
  assert.deepEqual(body1.seenKeys, []);
  assert.equal(body1.skipAll, false);
  assert.equal(body1.matchedBy, 'none');
  assert.equal(JSON.stringify(body1).includes('203.0.113.10'), false);

  // 2. Mark portal seen on IP A (skipAll false) -> appends to seenKeys & sets pyros_ip_state cookie
  const postRes1 = await visitorRoute.POST(
    makeReq('POST', '203.0.113.10', '', { tourKey: 'portal', skipAll: false }),
  );
  const postBody1 = await postRes1.json();
  assert.equal(postBody1.visited, true);
  assert.deepEqual(postBody1.seenKeys, ['portal']);
  assert.equal(postBody1.skipAll, false);

  // 3. Mark station:exterior seen on IP A -> merges seenKeys
  const postRes2 = await visitorRoute.POST(
    makeReq('POST', '203.0.113.10', '', { tourKey: 'station:exterior', skipAll: false }),
  );
  const postBody2 = await postRes2.json();
  assert.deepEqual(postBody2.seenKeys, ['portal', 'station:exterior']);
  const ipStateCookie = postRes2.cookies.get('pyros_ip_state_v2');
  assert.ok(ipStateCookie && ipStateCookie.value.length > 20);
  assert.equal(ipStateCookie.value.includes('203.0.113.10'), false);

  // 4. Same IP A in incognito (no cookies) -> still receives full seenKeys via ip-cache
  const resIncognito = await visitorRoute.GET(makeReq('GET', '203.0.113.10, 10.0.0.1'));
  const bodyIncognito = await resIncognito.json();
  assert.equal(bodyIncognito.visited, true);
  assert.deepEqual(bodyIncognito.seenKeys, ['portal', 'station:exterior']);
  assert.equal(bodyIncognito.matchedBy, 'ip-cache');

  // 5. Different IP B even carrying IP A's pyros_ip_state cookie -> hash mismatch -> empty fresh state
  const resIpB = await visitorRoute.GET(
    makeReq('GET', '198.51.100.42', `pyros_ip_state_v2=${ipStateCookie.value}`),
  );
  const bodyIpB = await resIpB.json();
  assert.equal(bodyIpB.visited, false);
  assert.deepEqual(bodyIpB.seenKeys, []);
  assert.equal(bodyIpB.skipAll, false);

  // 6. Loopback IPv4 & IPv6 normalize identically & support skipAll
  await visitorRoute.POST(makeReq('POST', '127.0.0.1', '', { tourKey: 'mars', skipAll: true }));
  const resLoopbackV6 = await visitorRoute.GET(makeReq('GET', '::1'));
  const bodyLoop = await resLoopbackV6.json();
  assert.equal(bodyLoop.visited, true);
  assert.equal(bodyLoop.skipAll, true);
  assert.deepEqual(bodyLoop.seenKeys, ['mars']);

  // 7. DELETE resets only caller IP (IP A) without clearing loopback
  await visitorRoute.DELETE(makeReq('DELETE', '203.0.113.10'));
  const resAfterReset = await visitorRoute.GET(makeReq('GET', '203.0.113.10'));
  const bodyAfterReset = await resAfterReset.json();
  assert.equal(bodyAfterReset.visited, false);
  assert.deepEqual(bodyAfterReset.seenKeys, []);

  const resLoopbackStillSeen = await visitorRoute.GET(makeReq('GET', '::ffff:127.0.0.1'));
  assert.equal((await resLoopbackStillSeen.json()).skipAll, true);
});
