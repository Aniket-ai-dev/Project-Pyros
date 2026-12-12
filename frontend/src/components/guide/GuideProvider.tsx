'use client';

import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { usePathname } from 'next/navigation';
import {
  computeTourKey,
  getSectionForPathname,
  type GuidePhase,
  type GuideSectionId,
} from '@/lib/guideCatalog';
import {
  checkPageTourEligibility,
  markPageTourSeen,
  parseGuideQueryParams,
  resetVisitorSeen,
} from '@/lib/visitorTracking';
import GuideHubModal from './GuideHubModal';
import GuideSpotlightTour, { detectSectionPhase } from './GuideSpotlightTour';
import './guide-system.css';

export interface GuideContextValue {
  isHubOpen: boolean;
  isTourActive: boolean;
  activeSectionId: GuideSectionId;
  currentRouteSectionId: GuideSectionId;
  isFirstVisitOnboarding: boolean;
  openHub: (sectionId?: GuideSectionId) => void;
  closeOrSkip: () => void;
  startTour: (
    sectionId?: GuideSectionId,
    stepIndex?: number,
    maxLevel?: 'all' | 'essentials',
  ) => void;
  setOnboardingBlocked: (blocked: boolean) => void;
}

const GuideContext = createContext<GuideContextValue | null>(null);

export function useGuide(): GuideContextValue {
  const ctx = useContext(GuideContext);
  if (!ctx) {
    throw new Error('useGuide must be used within a GuideProvider');
  }
  return ctx;
}

export function useOptionalGuide(): GuideContextValue | null {
  return useContext(GuideContext);
}

export default function GuideProvider({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const currentRouteSectionId = useMemo(() => getSectionForPathname(pathname), [pathname]);

  const [isHubOpen, setIsHubOpen] = useState(false);
  const [isTourActive, setIsTourActive] = useState(false);
  const [isFirstVisitOnboarding, setIsFirstVisitOnboarding] = useState(false);
  const [activeSectionId, setActiveSectionId] = useState<GuideSectionId>(currentRouteSectionId);
  const [tourSectionId, setTourSectionId] = useState<GuideSectionId>(currentRouteSectionId);
  const [tourStepIndex, setTourStepIndex] = useState(0);
  const [tourMaxLevel, setTourMaxLevel] = useState<'all' | 'essentials'>('all');
  const [onboardingBlocked, setOnboardingBlocked] = useState(false);
  const [routePhase, setRoutePhase] = useState<GuidePhase>('any');

  const checkedTourKeysRef = useRef<Set<string>>(new Set());
  const manualTourRef = useRef(false);

  // Close overlays on navigation and reset route phase detection cleanly
  useEffect(() => {
    manualTourRef.current = false;
    setIsHubOpen(false);
    setIsTourActive(false);
    setIsFirstVisitOnboarding(false);
    setActiveSectionId(currentRouteSectionId);
    setTourSectionId(currentRouteSectionId);
    setTourStepIndex(0);
    setRoutePhase(detectSectionPhase(currentRouteSectionId));
  }, [currentRouteSectionId]);

  // Continuously observe exterior/interior phase transitions on two-stage sims (/station, /rover)
  useEffect(() => {
    if (typeof document === 'undefined') return;
    if (currentRouteSectionId !== 'station' && currentRouteSectionId !== 'rover') {
      setRoutePhase('any');
      return;
    }

    const syncPhase = () => {
      const next = detectSectionPhase(currentRouteSectionId);
      setRoutePhase((prev) => {
        if (prev !== next && next !== 'any') {
          setTourStepIndex(0);
        }
        return next;
      });
    };

    syncPhase();
    const rafId = window.requestAnimationFrame(syncPhase);

    let mo: MutationObserver | null = null;
    const attachObserver = () => {
      const target =
        document.querySelector('.pyros-station-terminal') ||
        document.querySelector('.pyros-rover-terminal');
      if (!target) return false;
      mo = new MutationObserver(syncPhase);
      mo.observe(target, { attributes: true, attributeFilter: ['class'] });
      return true;
    };

    const pollTimer = !attachObserver()
      ? window.setInterval(() => {
          syncPhase();
          if (attachObserver()) {
            window.clearInterval(pollTimer);
          }
        }, 120)
      : null;

    return () => {
      window.cancelAnimationFrame(rafId);
      if (pollTimer !== null) window.clearInterval(pollTimer);
      mo?.disconnect();
    };
  }, [currentRouteSectionId]);

  // Per-page / per-phase automatic spotlight onboarding for new visitors
  useEffect(() => {
    if (typeof window === 'undefined') return;
    if (onboardingBlocked) return;

    // Wait until /station or /rover DOM reports its concrete exterior/interior phase
    if ((currentRouteSectionId === 'station' || currentRouteSectionId === 'rover') && routePhase === 'any') {
      return;
    }

    const activeTourKey = computeTourKey(currentRouteSectionId, routePhase);
    const flags = parseGuideQueryParams(window.location.search);

    if (flags.forceOpenHub && !checkedTourKeysRef.current.has(`query:hub:${activeTourKey}`)) {
      checkedTourKeysRef.current.add(`query:hub:${activeTourKey}`);
      setActiveSectionId(currentRouteSectionId);
      setIsTourActive(false);
      setIsFirstVisitOnboarding(false);
      setIsHubOpen(true);
      return;
    }

    if (flags.forceStartTour && !checkedTourKeysRef.current.has(`query:tour:${activeTourKey}`)) {
      checkedTourKeysRef.current.add(`query:tour:${activeTourKey}`);
      manualTourRef.current = true;
      setTourSectionId(currentRouteSectionId);
      setTourStepIndex(0);
      setTourMaxLevel('all');
      setIsHubOpen(false);
      setIsTourActive(true);
      return;
    }

    if (!flags.resetOnboarding && checkedTourKeysRef.current.has(activeTourKey)) {
      return;
    }

    let cancelled = false;
    const delayMs = currentRouteSectionId === 'portal' ? 320 : 280;

    const timer = window.setTimeout(async () => {
      if (cancelled) return;
      if (document.getElementById('supersonic-launch-loader')) return;

      const eligibility = await checkPageTourEligibility(activeTourKey);
      if (cancelled) return;
      if (document.getElementById('supersonic-launch-loader')) return;

      checkedTourKeysRef.current.add(activeTourKey);

      if (eligibility.shouldAutoTour) {
        manualTourRef.current = false;
        setActiveSectionId(currentRouteSectionId);
        setTourSectionId(currentRouteSectionId);
        setTourStepIndex(0);
        setTourMaxLevel('all');
        setIsFirstVisitOnboarding(false);
        setIsHubOpen(false);
        setIsTourActive(true);

        // Persist this page/phase visit immediately so closing early or navigating back
        // treats the visitor as returning for this page/phase while keeping unseen pages active.
        void markPageTourSeen(activeTourKey, { skipAll: false });
      } else if (!manualTourRef.current) {
        setIsTourActive(false);
      }
    }, delayMs);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [currentRouteSectionId, routePhase, onboardingBlocked]);

  const currentTourKey = useMemo(
    () => computeTourKey(tourSectionId, tourSectionId === currentRouteSectionId ? routePhase : 'any'),
    [tourSectionId, currentRouteSectionId, routePhase],
  );

  const openHub = useCallback(
    (sectionId?: GuideSectionId) => {
      setIsTourActive(false);
      setIsFirstVisitOnboarding(false);
      setActiveSectionId(sectionId || currentRouteSectionId);
      setIsHubOpen(true);
    },
    [currentRouteSectionId],
  );

  const closeHub = useCallback(() => {
    setIsHubOpen(false);
    setIsFirstVisitOnboarding(false);
  }, []);

  const skipCurrentTour = useCallback(() => {
    manualTourRef.current = false;
    setIsTourActive(false);
    setIsFirstVisitOnboarding(false);
    checkedTourKeysRef.current.add(currentTourKey);
    void markPageTourSeen(currentTourKey, { skipAll: false });
  }, [currentTourKey]);

  const skipAllTours = useCallback(() => {
    manualTourRef.current = false;
    setIsTourActive(false);
    setIsFirstVisitOnboarding(false);
    checkedTourKeysRef.current.add(currentTourKey);
    void markPageTourSeen(currentTourKey, { skipAll: true });
  }, [currentTourKey]);

  const startTour = useCallback(
    (
      sectionId?: GuideSectionId,
      stepIndex = 0,
      maxLevel: 'all' | 'essentials' = 'all',
    ) => {
      const targetSec = sectionId || currentRouteSectionId;
      manualTourRef.current = true;
      setIsHubOpen(false);
      setIsFirstVisitOnboarding(false);
      setTourSectionId(targetSec);
      setTourStepIndex(stepIndex);
      setTourMaxLevel(maxLevel);
      setIsTourActive(true);
    },
    [currentRouteSectionId],
  );

  const replayOnboardingTours = useCallback(async () => {
    checkedTourKeysRef.current.clear();
    await resetVisitorSeen();
    const key = computeTourKey(currentRouteSectionId, routePhase);
    checkedTourKeysRef.current.add(key);
    void markPageTourSeen(key, { skipAll: false });
    manualTourRef.current = false;
    setIsHubOpen(false);
    setIsFirstVisitOnboarding(false);
    setTourSectionId(currentRouteSectionId);
    setTourStepIndex(0);
    setTourMaxLevel('all');
    setIsTourActive(true);
  }, [currentRouteSectionId, routePhase]);

  const value = useMemo<GuideContextValue>(
    () => ({
      isHubOpen,
      isTourActive,
      activeSectionId,
      currentRouteSectionId,
      isFirstVisitOnboarding,
      openHub,
      closeOrSkip: closeHub,
      startTour,
      setOnboardingBlocked,
    }),
    [
      isHubOpen,
      isTourActive,
      activeSectionId,
      currentRouteSectionId,
      isFirstVisitOnboarding,
      openHub,
      closeHub,
      startTour,
    ],
  );

  return (
    <GuideContext.Provider value={value}>
      {children}

      <GuideHubModal
        isOpen={isHubOpen}
        activeSectionId={activeSectionId}
        currentRouteSectionId={currentRouteSectionId}
        isFirstVisitOnboarding={isFirstVisitOnboarding}
        onSelectSection={setActiveSectionId}
        onStartTour={startTour}
        onCloseOrSkip={closeHub}
        onReplayWelcome={() => {
          void replayOnboardingTours();
        }}
      />

      <GuideSpotlightTour
        isActive={isTourActive}
        sectionId={tourSectionId}
        phaseOverride={tourSectionId === currentRouteSectionId ? routePhase : 'any'}
        stepIndex={tourStepIndex}
        maxLevel={tourMaxLevel}
        onChangeLevel={setTourMaxLevel}
        onChangeStep={setTourStepIndex}
        onOpenHub={(sec) => {
          setIsTourActive(false);
          setActiveSectionId(sec);
          setIsHubOpen(true);
        }}
        onSkipCurrent={skipCurrentTour}
        onSkipAll={skipAllTours}
      />
    </GuideContext.Provider>
  );
}
