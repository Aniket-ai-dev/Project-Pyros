'use client';

import React from 'react';
import FlameSolverPreview from './FlameSolverPreview';
import type { EnvironmentSpec } from './environmentData';

interface EnvironmentVisualizationProps {
  env: EnvironmentSpec;
}

export default function EnvironmentVisualization({ env }: EnvironmentVisualizationProps) {
  return (
    <div className="term-viz-shell">
      <div className="term-viz-frame">
        <svg
          className="term-viz-border-svg"
          viewBox="0 0 100 100"
          preserveAspectRatio="none"
          aria-hidden="true"
        >
          <polygon
            points="7.2,0.7 99.3,0.7 99.3,92.8 92.8,99.3 0.7,99.3 0.7,7.2"
            fill="none"
            stroke="rgba(165, 183, 108, 0.65)"
            strokeWidth="1.5"
            vectorEffect="non-scaling-stroke"
          />
        </svg>

        {env.id === 'combustion' ? (
          <FlameSolverPreview />
        ) : (
          <div className="term-viz-env-art">
            <div className="term-viz-overlay-top">
              <span className="term-viz-badge">{env.previewBadge}</span>
              <span className="term-viz-badge">{env.gravityBadge}</span>
            </div>

            {env.image && (
              <img
                src={env.image}
                alt={`${env.title} scientific preview`}
                className="term-viz-env-img"
              />
            )}

            <div className="term-viz-overlay-bottom">
              <span>{env.previewCallout}</span>
              <span>{env.telemetry.pressureValue}</span>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
