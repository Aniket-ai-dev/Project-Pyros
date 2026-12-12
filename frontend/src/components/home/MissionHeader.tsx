'use client';

import React, { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { useOptionalGuide } from '../guide/GuideProvider';

export type BackendHealthStatus = 'checking' | 'online' | 'fallback';

interface MissionHeaderProps {
  backendStatus: BackendHealthStatus;
  onRecheckBackend: () => void;
  onOpenScienceMissions: () => void;
  onOpenSources: () => void;
}

export default function MissionHeader({
  backendStatus,
  onRecheckBackend,
  onOpenScienceMissions,
  onOpenSources,
}: MissionHeaderProps) {
  const guide = useOptionalGuide();
  const [statusOpen, setStatusOpen] = useState(false);
  const popoverWrapRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!statusOpen) return;
    const handleClickOutside = (e: MouseEvent) => {
      if (popoverWrapRef.current && !popoverWrapRef.current.contains(e.target as Node)) {
        setStatusOpen(false);
      }
    };
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setStatusOpen(false);
    };
    window.addEventListener('mousedown', handleClickOutside);
    window.addEventListener('keydown', handleEsc);
    return () => {
      window.removeEventListener('mousedown', handleClickOutside);
      window.removeEventListener('keydown', handleEsc);
    };
  }, [statusOpen]);

  const statusLabel =
    backendStatus === 'checking'
      ? 'Checking Physics API...'
      : backendStatus === 'online'
      ? 'Embedded Physics Active'
      : 'Embedded Physics Active';

  const apiLine =
    backendStatus === 'online'
      ? 'LIVE RENDER / LOCAL API'
      : backendStatus === 'checking'
      ? 'PROBING /health...'
      : 'OFFLINE (EMBEDDED MODE)';

  return (
    <header className="term-header">
      <div className="term-brand-left">
        <div className="term-emblem-wrap">
          <img
            src="/logo.png"
            alt="Project Pyros mission patch"
            width={48}
            height={48}
            className="term-emblem-img"
          />
        </div>
        <span className="term-brand-divider" aria-hidden="true" />
        <div className="term-brand-copy">
          <span className="term-brand-title">PROJECT PYROS</span>
          <span className="term-brand-sub">FLAMES IN FREEFALL</span>
        </div>
      </div>

      <nav className="term-header-nav" aria-label="Mission terminal controls" ref={popoverWrapRef}>
        <button
          type="button"
          className="term-nav-btn"
          aria-expanded={statusOpen}
          aria-haspopup="dialog"
          onClick={() => setStatusOpen((prev) => !prev)}
          title="Inspect physics engine & NASA API telemetry status"
        >
          <svg
            width="15"
            height="15"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.75"
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden="true"
          >
            <circle cx="12" cy="12" r="9" />
            <circle cx="12" cy="12" r="3" />
            <line x1="12" y1="3" x2="12" y2="6" />
            <line x1="12" y1="18" x2="12" y2="21" />
            <line x1="3" y1="12" x2="6" y2="12" />
            <line x1="18" y1="12" x2="21" y2="12" />
          </svg>
          <span>{statusLabel}</span>
          <span
            className={`term-status-dot ${
              backendStatus === 'checking' ? 'checking' : 'active'
            }`}
            aria-hidden="true"
          />
        </button>

        <Link
          href="/oxygen-map"
          className="term-nav-btn"
          title="Open interactive NASA Oxygen & Pressure Evidence Map"
        >
          <svg
            width="15"
            height="15"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.75"
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden="true"
          >
            <circle cx="8" cy="15" r="2.2" />
            <circle cx="15" cy="9" r="2.2" />
            <circle cx="17.5" cy="16.5" r="1.7" />
            <path d="M3 3v18h18" />
          </svg>
          <span>Oxygen Map</span>
        </Link>

        <button
          type="button"
          className="term-nav-btn"
          onClick={onOpenScienceMissions}
          title="Open 5-step NASA Space Apps Challenge Verification Tour"
        >
          <svg
            width="15"
            height="15"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.75"
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden="true"
          >
            <circle cx="12" cy="12" r="2.2" />
            <ellipse cx="12" cy="12" rx="10" ry="4.2" transform="rotate(35 12 12)" />
            <ellipse cx="12" cy="12" rx="10" ry="4.2" transform="rotate(-35 12 12)" />
          </svg>
          <span>Science Missions</span>
        </button>

        <button
          type="button"
          id="btn-nasa-sources"
          className="term-nav-btn"
          onClick={onOpenSources}
          title="View all official NASA dataset links, portals & citations"
        >
          <svg
            width="15"
            height="15"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.75"
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden="true"
          >
            <ellipse cx="12" cy="5" rx="8" ry="3" />
            <path d="M4 5v14c0 1.66 3.58 3 8 3s8-1.34 8-3V5" />
            <path d="M4 12c0 1.66 3.58 3 8 3s8-1.34 8-3" />
          </svg>
          <span>Sources</span>
        </button>

        <button
          type="button"
          id="btn-platform-guide"
          className="term-nav-btn term-nav-btn-guide"
          onClick={() => guide?.openHub('portal')}
          title="Open beginner-friendly interactive Guide & Screen Tour"
        >
          <svg
            width="15"
            height="15"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.75"
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden="true"
          >
            <circle cx="12" cy="12" r="10" />
            <path d="M9.09 9a3 3 0 0 1 5.83 1c0 2-3 3-3 3" />
            <line x1="12" y1="17" x2="12.01" y2="17" />
          </svg>
          <span>Guide</span>
        </button>

        {statusOpen && (
          <div className="term-status-popover" role="dialog" aria-label="Physics engine and API status">
            <div className="term-status-pop-head">
              <span>ENGINE DIAGNOSTICS</span>
              <span>NOMINAL</span>
            </div>
            <div className="term-status-pop-row">
              <span>Local CFD / Empirical</span>
              <strong>ACTIVE</strong>
            </div>
            <div className="term-status-pop-row">
              <span>NASA PSI API</span>
              <strong>{apiLine}</strong>
            </div>
            <div className="term-status-pop-row">
              <span>Cached Investigations</span>
              <strong>22 FLIGHT RECORDS</strong>
            </div>
            <div className="term-status-pop-row">
              <span>Verified NASA Sources</span>
              <strong>11 OFFICIAL PORTALS</strong>
            </div>
            <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
              <button
                type="button"
                className="term-status-recheck"
                onClick={onRecheckBackend}
              >
                Re-probe /health endpoint
              </button>
              <Link
                href="/oxygen-map?tab=sources#nasa-sources"
                className="term-status-recheck"
                style={{ textDecoration: 'none' }}
              >
                11 NASA Sources ↗
              </Link>
            </div>
          </div>
        )}
      </nav>
    </header>
  );
}
