'use client';

import React from 'react';
import TechnicalFeatureLabels from './TechnicalFeatureLabels';
import SimulationActionButtons from './SimulationActionButtons';
import EnvironmentVisualization from './EnvironmentVisualization';
import TechnicalTelemetry from './TechnicalTelemetry';
import type { EnvironmentSpec } from './environmentData';

interface SelectedEnvironmentPanelProps {
  env: EnvironmentSpec;
  onOpenArchive: () => void;
}

export default function SelectedEnvironmentPanel({
  env,
  onOpenArchive,
}: SelectedEnvironmentPanelProps) {
  return (
    <div
      className="term-right-col"
      role="tabpanel"
      id={`env-panel-${env.id}`}
      aria-labelledby={`env-tab-${env.id}`}
    >
      <section className="term-dark-surface term-feature-panel">
        <span className="term-feature-notch" aria-hidden="true" />

        <div className="term-feature-copy">
          <div>
            <div className="term-env-code">{env.code}</div>
            <h2 className="term-feature-heading">
              <span>{env.headingLines[0]}</span>
              <span>{env.headingLines[1]}</span>
            </h2>
            <p className="term-feature-desc">{env.description}</p>
            <TechnicalFeatureLabels capabilities={env.capabilities} />
          </div>

          <SimulationActionButtons
            href={env.href}
            launchLabel={env.launchLabel}
            onOpenArchive={onOpenArchive}
          />
        </div>

        <EnvironmentVisualization env={env} />
      </section>

      <TechnicalTelemetry telemetry={env.telemetry} />
    </div>
  );
}
