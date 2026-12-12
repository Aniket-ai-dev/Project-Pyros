'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import {
  BEGINNER_GLOSSARY,
  GUIDE_SECTIONS,
  filterGuideSections,
  getGuideSectionById,
  type GuideLevel,
  type GuideSectionId,
} from '@/lib/guideCatalog';
import GuideAnimations from './GuideAnimations';

type HubTab = 'overview' | 'controls' | 'advanced';
type LevelFilter = 'all' | GuideLevel;

interface GuideHubModalProps {
  isOpen: boolean;
  activeSectionId: GuideSectionId;
  currentRouteSectionId: GuideSectionId;
  isFirstVisitOnboarding: boolean;
  onSelectSection: (id: GuideSectionId) => void;
  onStartTour: (sectionId: GuideSectionId, stepIndex?: number, maxLevel?: 'all' | 'essentials') => void;
  onCloseOrSkip: () => void;
  onReplayWelcome: () => void;
}

const LEVEL_BADGE_LABELS: Record<GuideLevel, string> = {
  beginner: 'BASIC',
  intermediate: 'INTERMEDIATE',
  advanced: 'ADVANCED',
};

export default function GuideHubModal({
  isOpen,
  activeSectionId,
  currentRouteSectionId,
  isFirstVisitOnboarding,
  onSelectSection,
  onStartTour,
  onCloseOrSkip,
  onReplayWelcome,
}: GuideHubModalProps) {
  const router = useRouter();
  const [searchQuery, setSearchQuery] = useState('');
  const [activeTab, setActiveTab] = useState<HubTab>('overview');
  const [levelFilter, setLevelFilter] = useState<LevelFilter>('all');
  const closeBtnRef = useRef<HTMLButtonElement | null>(null);

  const visibleSections = useMemo(() => filterGuideSections(searchQuery), [searchQuery]);
  const activeSection = useMemo(() => {
    const found = visibleSections.find((s) => s.id === activeSectionId);
    return found || visibleSections[0] || getGuideSectionById(activeSectionId);
  }, [visibleSections, activeSectionId]);

  const filteredControls = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return activeSection.controls.filter((ctrl) => {
      if (levelFilter !== 'all' && ctrl.level !== levelFilter) return false;
      if (!q) return true;
      return [ctrl.name, ctrl.uiLocation, ctrl.whatToDo, ctrl.whatItDoes, ctrl.tryThis || '']
        .join(' ')
        .toLowerCase()
        .includes(q);
    });
  }, [activeSection.controls, levelFilter, searchQuery]);

  // Reset tab only if searching matched controls directly
  useEffect(() => {
    if (searchQuery.trim() && filteredControls.length > 0 && activeTab === 'overview') {
      setActiveTab('controls');
    }
  }, [searchQuery, filteredControls.length, activeTab]);

  useEffect(() => {
    if (!isOpen) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onCloseOrSkip();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    const timer = window.setTimeout(() => {
      closeBtnRef.current?.focus({ preventScroll: true });
    }, 50);

    return () => {
      window.clearTimeout(timer);
      window.removeEventListener('keydown', onKeyDown);
      document.body.style.overflow = prevOverflow;
    };
  }, [isOpen, onCloseOrSkip]);

  if (!isOpen) return null;

  const isViewingCurrentPageSection =
    activeSection.id === currentRouteSectionId ||
    (currentRouteSectionId === 'portal' && activeSection.id === 'quickstart');

  const handleNavigateAndTour = (href: string) => {
    onCloseOrSkip();
    router.push(`${href}?tour=1`);
  };

  const handleHighlightControl = (selector?: string) => {
    const targetTourList = activeSection.tourSteps;
    if (selector && targetTourList.length > 0) {
      const idx = targetTourList.findIndex(
        (t) => t.targetSelector === selector || t.fallbackSelector === selector,
      );
      onStartTour(activeSection.id, idx >= 0 ? idx : 0, 'all');
      return;
    }
    onStartTour(activeSection.id, 0, 'all');
  };

  return (
    <div
      id="pyros-guide-hub"
      className="pyros-guide-root gd-hub-overlay"
      role="dialog"
      aria-modal="true"
      aria-labelledby="gd-hub-heading"
      onClick={(e) => {
        if (e.target === e.currentTarget) {
          onCloseOrSkip();
        }
      }}
    >
      <div className="gd-hub-dialog">
        <span className="gd-hub-notch" aria-hidden="true" />

        {/* Header */}
        <header className="gd-hub-header">
          <div className="gd-hub-brand">
            <div className="gd-hub-emblem">
              <img src="/logo.png" alt="Project Pyros mission emblem" width={34} height={34} />
            </div>
            <div>
              <div className="gd-hub-kicker">
                <span className="gd-hub-dot" aria-hidden="true" />
                <span>PROJECT PYROS // COMPLETE OPERATOR &amp; RESEARCH GUIDE</span>
              </div>
              <h2 id="gd-hub-heading" className="gd-hub-heading">
                Beginner-to-Advanced Walkthrough &amp; Control Reference
              </h2>
            </div>
          </div>

          <div className="gd-hub-header-actions">
            <div className="gd-search-wrap">
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <circle cx="11" cy="11" r="8" />
                <line x1="21" y1="21" x2="16.65" y2="16.65" />
              </svg>
              <input
                type="search"
                className="gd-search-input"
                placeholder="Search any control, lab, or formula..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                aria-label="Search guide sections and controls"
              />
              {searchQuery && (
                <button
                  type="button"
                  className="gd-search-clear"
                  onClick={() => setSearchQuery('')}
                  aria-label="Clear search"
                >
                  ×
                </button>
              )}
            </div>

            <button
              type="button"
              className="gd-btn-primary"
              onClick={() => onStartTour(currentRouteSectionId, 0, 'all')}
              title="Highlight every control step-by-step on this page"
            >
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <polygon points="5 3 19 12 5 21 5 3" />
              </svg>
              <span>Start Screen Tour</span>
            </button>

            {isFirstVisitOnboarding && (
              <button
                type="button"
                id="btn-skip-guide-onboarding"
                className="gd-btn-skip"
                onClick={onCloseOrSkip}
              >
                Skip Guide
              </button>
            )}

            <button
              ref={closeBtnRef}
              type="button"
              id="btn-close-guide-hub"
              className="gd-btn-close"
              onClick={onCloseOrSkip}
              aria-label="Close guide"
              title="Close Guide (Esc)"
            >
              <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <line x1="18" y1="6" x2="6" y2="18" />
                <line x1="6" y1="6" x2="18" y2="18" />
              </svg>
            </button>
          </div>
        </header>

        {/* First-time visitor welcome banner */}
        {isFirstVisitOnboarding && (
          <div className="gd-welcome-banner" role="region" aria-label="First-time visitor welcome">
            <div className="gd-welcome-copy">
              <strong>First Visit Detected — Welcome Aboard</strong>
              <span>
                Everything from beginner basics to advanced CFD, FLIR, and Evidence Map tools is organized below. Start a live screen tour, jump to any section on the left, or click Skip Guide—returning visits won&apos;t auto-show this popup.
              </span>
            </div>
            <div className="gd-welcome-actions">
              <button
                type="button"
                className="gd-btn-primary"
                onClick={() => onStartTour(currentRouteSectionId, 0, 'all')}
              >
                Tour This Screen
              </button>
              <button
                type="button"
                className="gd-btn-skip"
                onClick={onCloseOrSkip}
              >
                Skip Guide
              </button>
            </div>
          </div>
        )}

        {/* Body: Section Navigation + Active Section Stage */}
        <div className="gd-hub-body">
          <aside className="gd-sidebar" aria-label="Guide sections">
            <span className="gd-sidebar-label">Jump to Section ({visibleSections.length})</span>
            {visibleSections.map((sec) => {
              const isSelected = activeSection.id === sec.id;
              const isCurrentRoute = sec.id === currentRouteSectionId;
              return (
                <button
                  key={sec.id}
                  type="button"
                  className={`gd-nav-item ${isSelected ? 'is-active' : ''}`}
                  onClick={() => {
                    onSelectSection(sec.id);
                    setActiveTab('overview');
                  }}
                  aria-current={isSelected ? 'page' : undefined}
                >
                  <div className="gd-nav-item-left">
                    <span className="gd-nav-item-title">{sec.navLabel}</span>
                    <span className="gd-nav-item-meta">
                      {sec.controls.length} controls · {sec.deepDive.length} deep dives
                    </span>
                  </div>
                  {isCurrentRoute && <span className="gd-nav-current-pill">Here</span>}
                </button>
              );
            })}

            {visibleSections.length === 0 && (
              <div style={{ padding: 12, fontSize: 12, color: 'var(--gd-muted)' }}>
                No sections match &ldquo;{searchQuery}&rdquo;. Clear search to view all {GUIDE_SECTIONS.length} sections.
              </div>
            )}
          </aside>

          <main className="gd-content">
            <div key={activeSection.id} className="gd-section-stage">
              {/* Section Header Hero */}
              <section className="gd-hero-card">
                <div className="gd-hero-top">
                  <div>
                    <span className="gd-code-badge">{activeSection.code}</span>
                    <h3 className="gd-section-title">{activeSection.title}</h3>
                    <p className="gd-section-sub">{activeSection.subtitle}</p>
                  </div>

                  <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                    {isViewingCurrentPageSection && activeSection.tourSteps.length > 0 && (
                      <>
                        <button
                          type="button"
                          className="gd-btn-secondary"
                          onClick={() => onStartTour(activeSection.id, 0, 'essentials')}
                        >
                          Quick Tour
                        </button>
                        <button
                          type="button"
                          className="gd-btn-primary"
                          onClick={() => onStartTour(activeSection.id, 0, 'all')}
                        >
                          Full Tour (All Controls)
                        </button>
                      </>
                    )}

                    {!isViewingCurrentPageSection && activeSection.routeHref && (
                      <button
                        type="button"
                        className="gd-btn-primary"
                        onClick={() => handleNavigateAndTour(activeSection.routeHref!)}
                      >
                        {activeSection.routeLabel || 'Open Section'} &amp; Tour →
                      </button>
                    )}
                  </div>
                </div>

                {/* Inner Structured Sub-Tabs */}
                <div className="gd-inner-tabs" role="tablist" aria-label="Section documentation views">
                  <button
                    type="button"
                    role="tab"
                    aria-selected={activeTab === 'overview'}
                    className={`gd-inner-tab ${activeTab === 'overview' ? 'is-active' : ''}`}
                    onClick={() => setActiveTab('overview')}
                  >
                    1. Overview &amp; Workflow ({activeSection.workflowSteps.length})
                  </button>
                  <button
                    type="button"
                    role="tab"
                    aria-selected={activeTab === 'controls'}
                    className={`gd-inner-tab ${activeTab === 'controls' ? 'is-active' : ''}`}
                    onClick={() => setActiveTab('controls')}
                  >
                    2. All Controls ({activeSection.controls.length})
                  </button>
                  <button
                    type="button"
                    role="tab"
                    aria-selected={activeTab === 'advanced'}
                    className={`gd-inner-tab ${activeTab === 'advanced' ? 'is-active' : ''}`}
                    onClick={() => setActiveTab('advanced')}
                  >
                    3. Advanced &amp; Physics ({activeSection.deepDive.length + (activeSection.formulas?.length || 0)})
                  </button>
                </div>
              </section>

              {/* TAB 1: OVERVIEW, ANIMATED LAB & WORKFLOW */}
              {activeTab === 'overview' && (
                <div className="gd-tab-stack">
                  <section className="gd-hero-card">
                    <p className="gd-overview-text">{activeSection.beginnerOverview}</p>
                    <div className="gd-learn-grid">
                      {activeSection.whatYouLearn.map((point) => (
                        <div key={point} className="gd-learn-item">
                          <span className="gd-learn-check" aria-hidden="true">✓</span>
                          <span>{point}</span>
                        </div>
                      ))}
                    </div>
                  </section>

                  <GuideAnimations kind={activeSection.animationKind} />

                  <section>
                    <div className="gd-block-title">
                      <h3>Step-by-Step Guide (Beginner → Advanced)</h3>
                      <span>{activeSection.workflowSteps.length} STEPS</span>
                    </div>
                    <div className="gd-workflow-grid">
                      {activeSection.workflowSteps.map((step) => (
                        <article key={step.step} className="gd-step-card">
                          <div className="gd-step-head-row">
                            <span className="gd-step-badge">STEP 0{step.step}</span>
                            <span className={`gd-level-pill is-${step.level}`}>
                              {LEVEL_BADGE_LABELS[step.level]}
                            </span>
                          </div>
                          <h4>{step.title}</h4>
                          <p className="gd-step-action">{step.action}</p>
                          <p className="gd-step-result">
                            <strong>Result:</strong> {step.result}
                          </p>
                        </article>
                      ))}
                    </div>
                  </section>
                </div>
              )}

              {/* TAB 2: COMPLETE CONTROLS DIRECTORY */}
              {activeTab === 'controls' && (
                <div className="gd-tab-stack">
                  <div className="gd-filter-toolbar">
                    <span className="gd-block-title-inline">
                      Filter Controls by Skill Level ({filteredControls.length}/{activeSection.controls.length})
                    </span>
                    <div className="gd-anim-toggle-row" role="group" aria-label="Filter controls by complexity">
                      {([
                        ['all', 'All Controls'],
                        ['beginner', 'Basic'],
                        ['intermediate', 'Intermediate'],
                        ['advanced', 'Advanced'],
                      ] as const).map(([lvl, label]) => (
                        <button
                          key={lvl}
                          type="button"
                          className={`gd-anim-pill ${levelFilter === lvl ? 'is-active' : ''}`}
                          onClick={() => setLevelFilter(lvl)}
                        >
                          {label}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="gd-controls-list">
                    {filteredControls.map((ctrl) => (
                      <article key={ctrl.id} className="gd-control-card">
                        <div className="gd-control-head">
                          <div className="gd-control-title-wrap">
                            <span className={`gd-level-pill is-${ctrl.level}`}>
                              {LEVEL_BADGE_LABELS[ctrl.level]}
                            </span>
                            <span className="gd-control-type">{ctrl.controlType}</span>
                            <h4 className="gd-control-name">{ctrl.name}</h4>
                            <span className="gd-control-loc">· {ctrl.uiLocation}</span>
                          </div>

                          {isViewingCurrentPageSection && ctrl.spotlightSelector && (
                            <button
                              type="button"
                              className="gd-spotlight-btn"
                              onClick={() => handleHighlightControl(ctrl.spotlightSelector)}
                            >
                              Highlight on Screen
                            </button>
                          )}
                        </div>

                        <div className="gd-control-cols">
                          <div className="gd-control-col">
                            <span className="gd-control-col-lbl">What to do</span>
                            <p>{ctrl.whatToDo}</p>
                          </div>
                          <div className="gd-control-col">
                            <span className="gd-control-col-lbl">What happens</span>
                            <p>{ctrl.whatItDoes}</p>
                          </div>
                        </div>

                        {ctrl.tryThis && (
                          <div className="gd-try-box">
                            <strong>Try this experiment:</strong> {ctrl.tryThis}
                          </div>
                        )}
                      </article>
                    ))}

                    {filteredControls.length === 0 && (
                      <div className="gd-hero-card">
                        <p className="gd-section-sub">
                          No controls match this filter in {activeSection.title}. Switch back to &ldquo;All Controls&rdquo;.
                        </p>
                      </div>
                    )}
                  </div>
                </div>
              )}

              {/* TAB 3: ADVANCED ENGINEERING, FORMULAS, SHORTCUTS & GLOSSARY */}
              {activeTab === 'advanced' && (
                <div className="gd-tab-stack">
                  {activeSection.deepDive.length > 0 && (
                    <section>
                      <div className="gd-block-title">
                        <h3>Advanced Mechanics &amp; Scientific Rules</h3>
                        <span>TECHNICAL DEEP DIVE</span>
                      </div>
                      <div className="gd-deep-list">
                        {activeSection.deepDive.map((item) => (
                          <article key={item.title} className="gd-deep-card">
                            <div className="gd-deep-head">
                              <h4>{item.title}</h4>
                              <span className="gd-control-type">{item.badge}</span>
                            </div>
                            <p className="gd-deep-summary">{item.summary}</p>
                            <ul className="gd-deep-bullets">
                              {item.technicalDetails.map((det) => (
                                <li key={det}>{det}</li>
                              ))}
                            </ul>
                          </article>
                        ))}
                      </div>
                    </section>
                  )}

                  {activeSection.formulas && activeSection.formulas.length > 0 && (
                    <section>
                      <div className="gd-block-title">
                        <h3>Key Physics Equations &amp; Meaning</h3>
                        <span>NASA REFERENCE</span>
                      </div>
                      <div className="gd-formula-grid">
                        {activeSection.formulas.map((f) => (
                          <div key={f.name} className="gd-formula-card">
                            <strong>{f.name}</strong>
                            <div className="gd-formula-code">{f.formula}</div>
                            <p>{f.plainMeaning}</p>
                          </div>
                        ))}
                      </div>
                    </section>
                  )}

                  {activeSection.shortcuts && activeSection.shortcuts.length > 0 && (
                    <section>
                      <div className="gd-block-title">
                        <h3>Keyboard &amp; Mouse Shortcuts</h3>
                        <span>QUICK REFERENCE</span>
                      </div>
                      <div className="gd-shortcut-grid">
                        {activeSection.shortcuts.map((sc, idx) => (
                          <div key={idx} className="gd-shortcut-row">
                            <span>{sc.action}</span>
                            <div className="gd-kbd-group">
                              {sc.keys.map((k, ki) => (
                                <kbd key={ki}>{k}</kbd>
                              ))}
                            </div>
                          </div>
                        ))}
                      </div>
                    </section>
                  )}

                  {(activeSection.id === 'quickstart' ||
                    activeSection.id === 'shortcuts' ||
                    activeSection.id === 'archives') && (
                    <section>
                      <div className="gd-block-title">
                        <h3>Complete Aerospace &amp; Data Glossary</h3>
                        <span>{BEGINNER_GLOSSARY.length} TERMS</span>
                      </div>
                      <div className="gd-glossary-grid">
                        {BEGINNER_GLOSSARY.map((item) => (
                          <article key={item.term} className="gd-glossary-card">
                            <div className="gd-glossary-head">
                              <strong>{item.term}</strong>
                              <span className="gd-glossary-tag">{item.shortTag}</span>
                            </div>
                            <p>{item.plainExplanation}</p>
                          </article>
                        ))}
                      </div>
                    </section>
                  )}
                </div>
              )}
            </div>
          </main>
        </div>

        {/* Footer */}
        <footer className="gd-hub-footer">
          <span className="gd-footer-note">
            Covers all 10 sections from beginner quickstart to CFD slices, FLIR buses &amp; 8-check residual gates.
          </span>
          <div className="gd-footer-actions">
            {!isFirstVisitOnboarding && (
              <button
                type="button"
                className="gd-btn-secondary"
                onClick={onReplayWelcome}
                title="Reset per-page visit memory and replay automatic new-user spotlight tours from this screen"
              >
                Replay Auto-Tours
              </button>
            )}
            <button
              type="button"
              className="gd-btn-primary"
              onClick={onCloseOrSkip}
            >
              {isFirstVisitOnboarding ? 'Got It — Enter App' : 'Done'}
            </button>
          </div>
        </footer>
      </div>
    </div>
  );
}
