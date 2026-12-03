'use client';

import React from 'react';

interface RoverExteriorOverlayProps {
  visible: boolean;
  isTransitioning: boolean;
  modelLoaded: boolean;
  showLoader?: boolean;
  loadProgress: number;
  modelError: string | null;
  onSimulate: () => void;
  onRetryModel: () => void;
  onFallbackEnter: () => void;
}

export default function RoverExteriorOverlay({
  visible,
  isTransitioning,
  modelLoaded,
  showLoader = true,
  loadProgress,
  modelError,
  onSimulate,
  onRetryModel,
  onFallbackEnter,
}: RoverExteriorOverlayProps) {
  const canSimulate = modelLoaded && !isTransitioning && !modelError;

  return (
    <div
      className={`rv-exterior-overlay ${visible ? 'is-visible' : 'is-faded'}`}
      aria-hidden={!visible}
    >
      <div className="rv-exterior-scrim" aria-hidden="true" />

      <section className="rv-exterior-mission-block" aria-label="Environment 03 Mission Brief">
        <div className="rv-ext-eyebrow-row">
          <span className="rv-ext-brand">PROJECT PYROS</span>
          <span className="rv-ext-sep" aria-hidden="true">/</span>
          <span className="rv-ext-env">ENVIRONMENT 03 / MARS SURFACE</span>
        </div>

        <h1 className="rv-ext-title">ROVER ELECTRICAL FAULT LAB</h1>

        <div className="rv-ext-rule" aria-hidden="true" />

        <div className="rv-ext-specs">
          <span>MARS EXPLORATION UNIT</span>
          <span className="rv-ext-dot" aria-hidden="true" />
          <span>0.38 G — MARS GRAVITY</span>
        </div>

        <p className="rv-ext-desc">
          Investigate electrical anomalies within the rover&apos;s Warm Electronics Box.
        </p>

        {showLoader && !modelLoaded && !modelError && (
          <div className="rv-ext-loader" role="status" aria-live="polite">
            <div className="rv-ext-loader-meta">
              <span>LOADING CURIOSITY ROVER MODEL</span>
              <span>{loadProgress > 0 ? `${loadProgress}%` : '...'}</span>
            </div>
            <div className="rv-ext-loader-track">
              <div
                className="rv-ext-loader-fill"
                style={{ width: `${Math.max(8, loadProgress)}%` }}
              />
            </div>
          </div>
        )}

        {modelError && (
          <div className="rv-ext-error" role="alert">
            <p className="rv-ext-error-title">Failed to load nasa_curiosity_clean.glb</p>
            <p className="rv-ext-error-detail">{modelError}</p>
            <div className="rv-ext-error-actions">
              <button
                type="button"
                className="rv-ext-secondary-btn"
                onClick={onRetryModel}
              >
                Retry Model Load
              </button>
              <button
                type="button"
                className="rv-ext-secondary-btn"
                onClick={onFallbackEnter}
              >
                Open Interior Lab →
              </button>
            </div>
          </div>
        )}

        <div className="rv-ext-cta-row">
          <button
            type="button"
            id="btn-rover-simulate"
            className="rv-ext-simulate-btn"
            disabled={!canSimulate}
            onClick={onSimulate}
          >
            <span>{isTransitioning ? 'ENTERING ROVER...' : 'SIMULATE'}</span>
            <span className="rv-ext-arrow" aria-hidden="true">→</span>
          </button>

          <span className="rv-ext-orbit-hint">Drag to orbit · Scroll to zoom</span>
        </div>
      </section>

      <footer className="rv-ext-credits">
        <span>3D Model: </span>
        <a
          href="https://sketchfab.com/3d-models/nasa-curiosity-clean-0696a383f3e841d2b5c7636ee8a58aba"
          target="_blank"
          rel="noopener noreferrer"
        >
          NASA Curiosity (Clean)
        </a>
        <span> by Thomas Flynn · CC-BY-4.0</span>
      </footer>
    </div>
  );
}
