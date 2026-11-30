'use client';

import React from 'react';
import type { TelemetrySpec } from './environmentData';

interface TechnicalTelemetryProps {
  telemetry: TelemetrySpec;
}

export default function TechnicalTelemetry({ telemetry }: TechnicalTelemetryProps) {
  return (
    <div className="term-dark-surface term-telemetry-bar" aria-label="Environment telemetry specifications">
      {/* Block 1: Gravity Regime */}
      <div className="term-telemetry-cell">
        <div className="term-tel-head">
          <span className="term-tel-icon" aria-hidden="true">
            <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round">
              <path d="M12 14l4-4" />
              <path d="M3.34 19a10 10 0 1 1 17.32 0" />
              <circle cx="12" cy="14" r="1.5" fill="currentColor" stroke="none" />
            </svg>
          </span>
          <span>{telemetry.gravityLabel}</span>
        </div>
        <div className="term-tel-value">{telemetry.gravityValue}</div>
        <div className="term-tel-caption">{telemetry.gravityCaption}</div>
      </div>

      {/* Block 2: Atmosphere */}
      <div className="term-telemetry-cell">
        <div className="term-tel-head">
          <span className="term-tel-icon" aria-hidden="true">
            <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round">
              <path d="M12 2.69l5.66 5.66a8 8 0 1 1-11.31 0z" />
            </svg>
          </span>
          <span>{telemetry.atmosphereLabel}</span>
        </div>
        <div className="term-tel-value">{telemetry.atmosphereValue}</div>
        <div className="term-tel-caption">{telemetry.atmosphereCaption}</div>
      </div>

      {/* Block 3: Total Pressure */}
      <div className="term-telemetry-cell">
        <div className="term-tel-head">
          <span className="term-tel-icon" aria-hidden="true">
            <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round">
              <circle cx="12" cy="12" r="9" />
              <path d="M12 12l3.5-3.5" />
              <path d="M7 15h10" />
            </svg>
          </span>
          <span>{telemetry.pressureLabel}</span>
        </div>
        <div className="term-tel-value">{telemetry.pressureValue}</div>
        <div className="term-tel-caption">{telemetry.pressureCaption}</div>
      </div>

      {/* Block 4: Solver Pipeline / Focus Metric */}
      <div className="term-telemetry-cell">
        <div className="term-tel-head">
          <span className="term-tel-icon" aria-hidden="true">
            <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round">
              <polygon points="12 2 2 7 12 12 22 7 12 2" />
              <polyline points="2 12 12 17 22 12" />
              <polyline points="2 17 12 22 22 17" />
            </svg>
          </span>
          <span>{telemetry.pipelineLabel}</span>
        </div>
        <div className="term-tel-value">{telemetry.pipelineValue}</div>
        <div className="term-tel-caption">{telemetry.pipelineCaption}</div>
      </div>
    </div>
  );
}
