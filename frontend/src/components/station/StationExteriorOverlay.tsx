'use client';

import React from 'react';

interface StationExteriorOverlayProps {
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

export default function StationExteriorOverlay({
  visible,
  isTransitioning,
  modelLoaded,
  showLoader = true,
  loadProgress,
  modelError,
  onSimulate,
  onRetryModel,
  onFallbackEnter,
}: StationExteriorOverlayProps) {
  const canSimulate = modelLoaded && !isTransitioning && !modelError;

  return (
    <div
      className={`st-exterior-overlay ${visible ? 'is-visible' : 'is-faded'}`}
      aria-hidden={!visible}
    >
      <div className="st-exterior-scrim" aria-hidden="true" />

      <section className="st-exterior-mission-block" aria-label="Environment 01 Mission Brief">
        <div className="st-ext-eyebrow-row">
          <span className="st-ext-brand">PROJECT PYROS</span>
          <span className="st-ext-sep" aria-hidden="true">/</span>
          <span className="st-ext-env">ORBITAL ENVIRONMENT</span>
        </div>

        <h1 className="st-ext-title">ORBITAL RESEARCH LABORATORY</h1>

        <div className="st-ext-rule" aria-hidden="true" />

        <div className="st-ext-specs">
          <span>MISSION: MICROGRAVITY COMBUSTION RESEARCH</span>
        </div>

        <p className="st-ext-desc">
          A controlled orbital research facility designed to investigate flame behaviour and
          combustion phenomena under microgravity conditions.
        </p>

        {showLoader && !modelLoaded && !modelError && (
          <div className="st-ext-loader" role="status" aria-live="polite">
            <div className="st-ext-loader-meta">
              <span>LOADING ISS ORBITAL STATION MODEL</span>
              <span>{loadProgress > 0 ? `${loadProgress}%` : '...'}</span>
            </div>
            <div className="st-ext-loader-track">
              <div
                className="st-ext-loader-fill"
                style={{ width: `${Math.max(8, loadProgress)}%` }}
              />
            </div>
          </div>
        )}

        {modelError && (
          <div className="st-ext-error" role="alert">
            <p className="st-ext-error-title">Failed to load iss_international_space_station.glb</p>
            <p className="st-ext-error-detail">{modelError}</p>
            <div className="st-ext-error-actions">
              <button
                type="button"
                className="st-ext-secondary-btn"
                onClick={onRetryModel}
              >
                Retry Model Load
              </button>
              <button
                type="button"
                className="st-ext-secondary-btn"
                onClick={onFallbackEnter}
              >
                Open Interior Lab →
              </button>
            </div>
          </div>
        )}

        <div className="st-ext-cta-row">
          <button
            type="button"
            id="btn-station-simulate"
            className="st-ext-simulate-btn"
            disabled={!canSimulate}
            onClick={onSimulate}
          >
            <span>{isTransitioning ? 'ENTERING LABORATORY...' : 'SIMULATE'}</span>
            <span className="st-ext-arrow" aria-hidden="true">→</span>
          </button>

          <span className="st-ext-orbit-hint">Drag to orbit · Scroll to zoom</span>
        </div>
      </section>

      <footer className="st-ext-credits">
        <span>3D Model: </span>
        <a
          href="https://sketchfab.com/3d-models/iss-international-space-station-8fccda739b464719b32fffda5b1fb328"
          target="_blank"
          rel="noopener noreferrer"
        >
          ISS- International Space Station
        </a>
        <span> by Content House Studios, LLC · CC-BY-4.0</span>
      </footer>
    </div>
  );
}
