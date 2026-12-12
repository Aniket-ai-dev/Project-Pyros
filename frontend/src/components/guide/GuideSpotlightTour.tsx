'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  getGuideSectionById,
  getSpotlightStepsForSection,
  type GuidePhase,
  type GuideSectionId,
  type GuideTourStep,
} from '@/lib/guideCatalog';
import {
  computeBackdropStrips,
  solveTourCardLayout,
  type TourRect,
} from '@/lib/tourPlacement';

export interface GuideSpotlightTourProps {
  isActive: boolean;
  sectionId: GuideSectionId;
  phaseOverride?: GuidePhase;
  stepIndex: number;
  maxLevel: 'all' | 'essentials';
  onChangeLevel?: (lvl: 'all' | 'essentials') => void;
  onChangeStep: (index: number) => void;
  onOpenHub: (sectionId: GuideSectionId) => void;
  onSkipCurrent: () => void;
  onSkipAll: () => void;
}

const LEVEL_SHORT: Record<'beginner' | 'intermediate' | 'advanced', string> = {
  beginner: 'BEG',
  intermediate: 'INT',
  advanced: 'ADV',
};

export function detectSectionPhase(sectionId: GuideSectionId): GuidePhase {
  if (typeof document === 'undefined') return 'any';
  if (sectionId === 'station') {
    const el = document.querySelector('.pyros-station-terminal');
    if (el?.classList.contains('st-mode-interior')) return 'interior';
    if (el?.classList.contains('st-mode-exterior')) return 'exterior';
  }
  if (sectionId === 'rover') {
    const el = document.querySelector('.pyros-rover-terminal');
    if (el?.classList.contains('rv-mode-interior')) return 'interior';
    if (el?.classList.contains('rv-mode-exterior')) return 'exterior';
  }
  return 'any';
}

function isRectVisible(rect: DOMRect): boolean {
  return rect.width > 4 && rect.height > 4;
}

function resolveTargetElement(step: GuideTourStep | undefined): HTMLElement | null {
  if (!step || typeof document === 'undefined') return null;
  try {
    const primary = document.querySelector<HTMLElement>(step.targetSelector);
    if (primary && isRectVisible(primary.getBoundingClientRect())) {
      return primary;
    }
  } catch {
    // Ignore invalid selector edge cases and fall through to fallbackSelector.
  }
  if (step.fallbackSelector) {
    try {
      const fallback = document.querySelector<HTMLElement>(step.fallbackSelector);
      if (fallback && isRectVisible(fallback.getBoundingClientRect())) {
        return fallback;
      }
    } catch {
      return null;
    }
  }
  return null;
}

export default function GuideSpotlightTour({
  isActive,
  sectionId,
  phaseOverride,
  stepIndex,
  maxLevel,
  onChangeLevel,
  onChangeStep,
  onOpenHub,
  onSkipCurrent,
  onSkipAll,
}: GuideSpotlightTourProps) {
  const cardRef = useRef<HTMLDivElement | null>(null);
  const [detectedPhase, setDetectedPhase] = useState<GuidePhase>(() => detectSectionPhase(sectionId));
  const [rawTargetRect, setRawTargetRect] = useState<TourRect | null>(null);
  const [viewport, setViewport] = useState<{ w: number; h: number }>({ w: 1280, h: 800 });
  const [cardSize, setCardSize] = useState<{ w: number; h: number }>({ w: 336, h: 258 });

  const activePhase = phaseOverride && phaseOverride !== 'any' ? phaseOverride : detectedPhase;

  const steps = useMemo(
    () => getSpotlightStepsForSection(sectionId, activePhase, maxLevel),
    [sectionId, activePhase, maxLevel],
  );
  const safeIndex = Math.max(0, Math.min(stepIndex, Math.max(0, steps.length - 1)));
  const currentStep = steps[safeIndex];
  const section = useMemo(() => getGuideSectionById(sectionId), [sectionId]);

  const activateStepContext = useCallback((step: GuideTourStep | undefined) => {
    if (!step || typeof document === 'undefined') return;
    if (step.ensureHudOpenSelector) {
      const expandBtn = document.querySelector<HTMLElement>(step.ensureHudOpenSelector);
      expandBtn?.click();
    }
    if (step.activateSelector) {
      const tabBtn = document.querySelector<HTMLElement>(step.activateSelector);
      tabBtn?.click();
    }
  }, []);

  const measureTarget = useCallback(
    (shouldScroll = false) => {
      if (typeof window === 'undefined') return;
      const vw = window.innerWidth;
      const vh = window.innerHeight;
      setViewport({ w: vw, h: vh });

      const el = resolveTargetElement(currentStep);
      if (!el) {
        setRawTargetRect(null);
        return;
      }

      if (shouldScroll) {
        const checkRect = el.getBoundingClientRect();
        const needsVerticalScroll = checkRect.top < 84 || checkRect.bottom > vh - 24;
        const needsHorizontalScroll = checkRect.left < 12 || checkRect.right > vw - 12;
        if (needsVerticalScroll || needsHorizontalScroll) {
          el.scrollIntoView({ behavior: 'smooth', block: 'center', inline: 'nearest' });
        }
      }

      const r = el.getBoundingClientRect();
      if (!isRectVisible(r)) {
        setRawTargetRect(null);
        return;
      }

      setRawTargetRect({
        top: r.top,
        left: r.left,
        width: r.width,
        height: r.height,
      });
    },
    [currentStep],
  );

  // Sync exterior/interior phase when standalone (without phaseOverride)
  useEffect(() => {
    if (!isActive || (phaseOverride && phaseOverride !== 'any')) return;
    setDetectedPhase(detectSectionPhase(sectionId));

    const rootTarget =
      document.querySelector('.pyros-station-terminal') ||
      document.querySelector('.pyros-rover-terminal');

    if (!rootTarget) return;
    const observer = new MutationObserver(() => {
      const nextPhase = detectSectionPhase(sectionId);
      setDetectedPhase((prev) => {
        if (prev !== nextPhase) {
          onChangeStep(0);
        }
        return nextPhase;
      });
    });
    observer.observe(rootTarget, { attributes: true, attributeFilter: ['class'] });
    return () => observer.disconnect();
  }, [isActive, phaseOverride, sectionId, onChangeStep]);

  // Measure actual rendered card dimensions for zero-clipping positioning
  useEffect(() => {
    if (!isActive || !cardRef.current || typeof ResizeObserver === 'undefined') return;
    const cardEl = cardRef.current;

    const updateSize = () => {
      const rect = cardEl.getBoundingClientRect();
      if (rect.width > 0 && rect.height > 0) {
        setCardSize((prev) =>
          Math.abs(prev.w - rect.width) > 1 || Math.abs(prev.h - rect.height) > 1
            ? { w: Math.round(rect.width), h: Math.round(rect.height) }
            : prev,
        );
      }
    };

    updateSize();
    const ro = new ResizeObserver(updateSize);
    ro.observe(cardEl);
    return () => ro.disconnect();
  }, [isActive, safeIndex, steps.length]);

  // Auto-activate HUD tabs & track element rect across scroll/resize settle windows
  useEffect(() => {
    if (!isActive) return;

    activateStepContext(currentStep);
    const rafId = window.requestAnimationFrame(() => measureTarget(true));
    const settleTimers = [140, 320, 540].map((delay) =>
      window.setTimeout(() => measureTarget(false), delay),
    );

    const onUpdate = () => measureTarget(false);
    window.addEventListener('resize', onUpdate);
    window.addEventListener('scroll', onUpdate, true);

    const el = resolveTargetElement(currentStep);
    const ro = el && typeof ResizeObserver !== 'undefined' ? new ResizeObserver(onUpdate) : null;
    if (el && ro) ro.observe(el);

    return () => {
      window.cancelAnimationFrame(rafId);
      settleTimers.forEach((id) => window.clearTimeout(id));
      window.removeEventListener('resize', onUpdate);
      window.removeEventListener('scroll', onUpdate, true);
      ro?.disconnect();
    };
  }, [isActive, currentStep, activateStepContext, measureTarget]);

  // Keyboard navigation
  useEffect(() => {
    if (!isActive) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onSkipCurrent();
      } else if (e.key === 'ArrowRight') {
        e.preventDefault();
        if (safeIndex < steps.length - 1) onChangeStep(safeIndex + 1);
        else onSkipCurrent();
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault();
        if (safeIndex > 0) onChangeStep(safeIndex - 1);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isActive, safeIndex, steps.length, onChangeStep, onSkipCurrent]);

  if (!isActive || !currentStep) return null;

  const strips = computeBackdropStrips(rawTargetRect, viewport.w, viewport.h, 6);
  const solvedLayout = solveTourCardLayout({
    targetRect: rawTargetRect,
    cardWidth: cardSize.w,
    cardHeight: cardSize.h,
    viewportWidth: viewport.w,
    viewportHeight: viewport.h,
    preferredPlacement: currentStep.placement || 'right',
    safeTop: 74,
    safeEdge: 14,
    spotlightPad: 6,
    gap: 12,
  });

  const isLastStep = safeIndex >= steps.length - 1;
  const progressPct = steps.length > 0 ? Math.round(((safeIndex + 1) / steps.length) * 100) : 100;

  const caretStyle: React.CSSProperties | undefined =
    solvedLayout.arrowSide === 'left' || solvedLayout.arrowSide === 'right'
      ? { top: solvedLayout.arrowOffsetPx - 5 }
      : solvedLayout.arrowSide === 'top' || solvedLayout.arrowSide === 'bottom'
        ? { left: solvedLayout.arrowOffsetPx - 5 }
        : undefined;

  return (
    <div
      id="pyros-spotlight-tour"
      className="pyros-guide-root gd-tour-layer"
      role="dialog"
      aria-modal="false"
      aria-label={`${section.title} Guided Tour`}
    >
      {/* 4 Pass-Through Backdrop Strips — Highlighted Control Inside Hole Remains 100% Interactive */}
      <div
        className="gd-tour-strip"
        style={{ top: strips.top.top, left: strips.top.left, width: strips.top.width, height: strips.top.height }}
        aria-hidden="true"
      />
      <div
        className="gd-tour-strip"
        style={{
          top: strips.bottom.top,
          left: strips.bottom.left,
          width: strips.bottom.width,
          height: strips.bottom.height,
        }}
        aria-hidden="true"
      />
      <div
        className="gd-tour-strip"
        style={{
          top: strips.left.top,
          left: strips.left.left,
          width: strips.left.width,
          height: strips.left.height,
        }}
        aria-hidden="true"
      />
      <div
        className="gd-tour-strip"
        style={{
          top: strips.right.top,
          left: strips.right.left,
          width: strips.right.width,
          height: strips.right.height,
        }}
        aria-hidden="true"
      />

      {/* Illuminated Spotlight Frame Around Live Element */}
      {rawTargetRect && strips.hole.width > 4 && strips.hole.height > 4 && (
        <div
          className="gd-tour-reticle"
          style={{
            top: strips.hole.top,
            left: strips.hole.left,
            width: strips.hole.width,
            height: strips.hole.height,
          }}
          aria-hidden="true"
        />
      )}

      {/* Sleek Redesigned Floating Briefing Card */}
      <div
        ref={cardRef}
        className={`gd-tour-card ${solvedLayout.isDockedFallback ? 'is-docked' : ''}`}
        data-arrow={solvedLayout.arrowSide}
        style={{
          top: solvedLayout.cardTop,
          left: solvedLayout.cardLeft,
        }}
      >
        {solvedLayout.arrowSide !== 'none' && (
          <span
            className="gd-tour-caret"
            data-arrow={solvedLayout.arrowSide}
            style={caretStyle}
            aria-hidden="true"
          />
        )}

        <div className="gd-tour-progress-track" aria-hidden="true">
          <div className="gd-tour-progress-fill" style={{ width: `${progressPct}%` }} />
        </div>

        <div className="gd-tour-card-body">
          <div className="gd-tour-eyebrow-row">
            <span className="gd-tour-badge" title={currentStep.badge}>
              {currentStep.badge}
            </span>
            <div className="gd-tour-eyebrow-meta">
              <span className="gd-tour-count">
                {String(safeIndex + 1).padStart(2, '0')}/{String(steps.length).padStart(2, '0')}
              </span>
              <span className={`gd-level-pill is-${currentStep.level}`} title={currentStep.level}>
                {LEVEL_SHORT[currentStep.level]}
              </span>
            </div>
          </div>

          <h3 className="gd-tour-title">{currentStep.title}</h3>

          <div className="gd-tour-jump-row">
            <select
              className="gd-tour-step-select"
              aria-label="Jump to specific tour step"
              value={safeIndex}
              onChange={(e) => onChangeStep(Number(e.target.value))}
            >
              {steps.map((st, idx) => (
                <option key={st.id} value={idx}>
                  {String(idx + 1).padStart(2, '0')}. {st.title}
                </option>
              ))}
            </select>
            {onChangeLevel && (
              <button
                type="button"
                className="gd-tour-mode-chip"
                onClick={() => {
                  onChangeLevel(maxLevel === 'all' ? 'essentials' : 'all');
                  onChangeStep(0);
                }}
                title={
                  maxLevel === 'all'
                    ? 'Showing all controls including Advanced. Click for Quick essentials only.'
                    : 'Showing Essential controls. Click for All controls.'
                }
              >
                {maxLevel === 'all' ? 'ALL' : 'CORE'}
              </button>
            )}
          </div>

          <div className="gd-tour-rows">
            <div className="gd-tour-row is-do">
              <span className="gd-tour-row-key">DO</span>
              <p className="gd-tour-row-val">{currentStep.whatToDo}</p>
            </div>
            <div className="gd-tour-row is-effect">
              <span className="gd-tour-row-key is-cyan">EFFECT</span>
              <p className="gd-tour-row-val">{currentStep.whatItDoes}</p>
            </div>
          </div>

          <div className="gd-tour-actions">
            <div className="gd-tour-nav-btns">
              <button
                type="button"
                className="gd-tour-mini-btn is-ghost"
                onClick={onSkipCurrent}
                title="Skip this page tour (unseen pages will still offer their own tour)"
              >
                Skip
              </button>
              <button
                type="button"
                className="gd-tour-mini-btn is-muted"
                onClick={onSkipAll}
                title="Opt out of automatic guided tours on all remaining pages"
              >
                Skip All
              </button>
              <button
                type="button"
                className="gd-tour-mini-btn"
                onClick={() => onOpenHub(sectionId)}
                title="Open the complete interactive reference Guide"
              >
                Guide
              </button>
            </div>

            <div className="gd-tour-nav-btns">
              <button
                type="button"
                className="gd-tour-mini-btn"
                disabled={safeIndex === 0}
                onClick={() => onChangeStep(Math.max(0, safeIndex - 1))}
              >
                Back
              </button>
              <button
                type="button"
                className="gd-tour-mini-btn is-primary"
                onClick={() => {
                  if (isLastStep) onSkipCurrent();
                  else onChangeStep(safeIndex + 1);
                }}
              >
                {isLastStep ? 'Finish' : 'Next →'}
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
