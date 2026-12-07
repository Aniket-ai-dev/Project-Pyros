'use client';

import React, { useState } from 'react';
import {
  APPLICABILITY_LABELS,
  ApplicabilityClassification,
  CitationRegistryEntry,
  PhysicsModelsSpec,
} from '@/lib/oxygenEvidenceMap';
import { SIMULATOR_LABELS, SimulatorSlug } from '@/lib/evidenceSimulationBridge';

interface PhysicsModelPanelProps {
  spec: PhysicsModelsSpec;
  gravityG: number;
  citationsRegistry?: Record<string, CitationRegistryEntry>;
  onLaunchSimulator: (slug: SimulatorSlug) => void;
}

function formatNumericOut(val: number | string | null | undefined, decimals: number): string {
  if (val === null || val === undefined || val === '') return 'UNAVAILABLE';
  const num = Number(val);
  if (Number.isNaN(num)) return String(val);
  return num.toFixed(decimals);
}

const APP_TONE_CLASS: Record<ApplicabilityClassification, string> = {
  validated_in_regime: 'is-validated',
  reduced_order_scaling: 'is-reduced',
  semi_empirical_approximation: 'is-semi',
  extrapolated_beyond_training_data: 'is-extrap',
  requires_scientific_review: 'is-review',
  not_validated: 'is-blocked',
};

export function PhysicsModelPanel({
  spec,
  gravityG,
  citationsRegistry = {},
  onLaunchSimulator,
}: PhysicsModelPanelProps) {
  const [activeModelId, setActiveModelId] = useState<string>(spec.models[0]?.id || 'dalton_po2');
  const [showAllEquations, setShowAllEquations] = useState<boolean>(true);
  const [showUncertainty, setShowUncertainty] = useState<boolean>(false);

  const po2Model = spec.models.find((m) => m.id === 'dalton_po2');
  const enhModel = spec.models.find((m) => m.id === 'oxygen_enhancement');
  const roperModel = spec.models.find((m) => m.id === 'roper_flame_height');
  const selectedModel = spec.models.find((m) => m.id === activeModelId) || spec.models[0];

  const appClass = (selectedModel?.applicability_classification || 'not_validated') as ApplicabilityClassification;

  return (
    <div className="oxmap-derived-box">
      <div className="oxmap-derived-top">
        <span className="oxmap-derived-badge">
          DERIVED PHYSICS REGISTRY ({spec.models.length} MODELS) · SIMULATION ONLY ({spec.engine_version})
        </span>
        <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
          <button
            type="button"
            className="oxmap-btn-secondary"
            onClick={() => setShowUncertainty((v) => !v)}
          >
            {showUncertainty ? 'Hide 6-Axis Uncertainty' : '6-Axis Uncertainty'}
          </button>
          <button
            type="button"
            className="oxmap-btn-secondary"
            onClick={() => setShowAllEquations((v) => !v)}
          >
            {showAllEquations ? 'Compact View' : 'Inspect Equations & Limits'}
          </button>
        </div>
      </div>

      <dl className="oxmap-derived-grid">
        <div>
          <dt>O₂ Partial Pressure (P_O2)</dt>
          <dd>
            {formatNumericOut(po2Model?.output.value, 3)} {po2Model?.output.unit} ({po2Model?.output.secondary.split(' ')[0]} kPa)
          </dd>
        </div>
        <div>
          <dt>Dalton Enhancement Index</dt>
          <dd>
            {formatNumericOut(enhModel?.output.value, 2)}× vs Earth air
            {enhModel?.applicability_classification === 'requires_scientific_review' && (
              <span className="oxmap-app-pill is-review" style={{ marginLeft: 6 }}>
                REVIEW (&lt;1× hypobaric anomaly)
              </span>
            )}
          </dd>
        </div>
        <div>
          <dt>Roper Flame Height ({gravityG.toFixed(3)}g)</dt>
          <dd>{formatNumericOut(roperModel?.output.value, 1)} mm</dd>
        </div>
      </dl>

      <div className="oxmap-equation-tabs" role="tablist" aria-label="Physics Model Equation Inspector">
        {spec.models.map((m) => {
          const shortLabels: Record<string, string> = {
            dalton_po2: '1. Dalton P_O2',
            oxygen_enhancement: '2. Enhancement E',
            roper_flame_height: '3. Roper L_f',
            natural_convection: '4. V_conv Plume',
            buoyancy_grashof_ratio: '5. Grashof Ratio',
            quiescent_extinction: '6. Quiescent 0g',
          };
          return (
            <button
              key={m.id}
              type="button"
              role="tab"
              aria-selected={m.id === selectedModel?.id}
              className={m.id === selectedModel?.id ? 'is-active' : ''}
              onClick={() => {
                setActiveModelId(m.id);
                setShowAllEquations(true);
              }}
            >
              {shortLabels[m.id] || m.name}
            </button>
          );
        })}
      </div>

      {showAllEquations && selectedModel && (
        <div className="oxmap-equation-detail">
          <div className="oxmap-equation-head-row">
            <strong>{selectedModel.name}</strong>
            <span className={`oxmap-app-pill ${APP_TONE_CLASS[appClass] || 'is-blocked'}`}>
              {APPLICABILITY_LABELS[appClass] || appClass}
            </span>
          </div>
          <div className="oxmap-equation-formula">
            <code>{selectedModel.equation}</code>
          </div>
          {selectedModel.substitution_trace && (
            <div className="oxmap-substitution-trace">
              <span>Trace:</span> <code>{selectedModel.substitution_trace}</code>
            </div>
          )}
          <div className="oxmap-eq-meta-grid">
            <div>
              <strong>Inputs:</strong>{' '}
              {selectedModel.inputs
                .map((inp) => `${inp.symbol}=${inp.value ?? 'NOT_REPORTED'} ${inp.unit}${inp.alt ? ` (${inp.alt})` : ''}`)
                .join(' · ')}
            </div>
            <div>
              <strong>Output:</strong>{' '}
              {selectedModel.output.value !== null && selectedModel.output.value !== undefined
                ? `${selectedModel.output.value} ${selectedModel.output.unit}`
                : 'UNAVAILABLE (missing/blocked input)'}{' '}
              — <span className="oxmap-mono-muted">{selectedModel.output.secondary}</span>
            </div>
            <div>
              <strong>Source Basis:</strong> {selectedModel.theoretical_basis}
              {selectedModel.citation_ids && selectedModel.citation_ids.length > 0 && (
                <div className="oxmap-citations-row" style={{ marginTop: 6 }}>
                  {selectedModel.citation_ids.map((cid) => {
                    const cit = citationsRegistry[cid];
                    if (cit && cit.canonical_url && cit.canonical_url.startsWith('http')) {
                      return (
                        <a
                          key={cid}
                          href={cit.canonical_url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="oxmap-citation-pill"
                          title={`${cit.title} (${cit.verification_status})`}
                        >
                          {cit.document_identifier || cid} ↗
                        </a>
                      );
                    }
                    return (
                      <span
                        key={cid}
                        className="oxmap-citation-pill is-secondary"
                        title={cit ? `${cit.title} — ${cit.supported_claim}` : cid}
                      >
                        {cit?.document_identifier || cid}
                      </span>
                    );
                  })}
                </div>
              )}
            </div>
            <div>
              <strong>Assumptions:</strong> {selectedModel.assumptions.join('; ')}
            </div>
            <div>
              <strong>Applicability Limits:</strong> {selectedModel.applicability_limits.join(' ')}
            </div>
            {selectedModel.applicability_warnings && selectedModel.applicability_warnings.length > 0 && (
              <div className="oxmap-app-warning">
                <strong>Applicability Warning:</strong> {selectedModel.applicability_warnings.join(' ')}
              </div>
            )}
            <div>
              <strong>Sensitivity / Boundary Note:</strong> {selectedModel.sensitivity_note}
            </div>
          </div>

          {showUncertainty && selectedModel.uncertainty && (
            <div className="oxmap-uncertainty-grid">
              <div>
                <strong>Measurement Uncertainty:</strong> {selectedModel.uncertainty.measurement_uncertainty}
              </div>
              <div>
                <strong>Parameter Uncertainty:</strong> {selectedModel.uncertainty.parameter_uncertainty}
              </div>
              <div>
                <strong>Model-Form Uncertainty:</strong> {selectedModel.uncertainty.model_form_uncertainty}
              </div>
              <div>
                <strong>Regime Extrapolation:</strong> {selectedModel.uncertainty.regime_extrapolation_uncertainty}
              </div>
              <div>
                <strong>Missing-Data Uncertainty:</strong> {selectedModel.uncertainty.missing_data_uncertainty}
              </div>
              <div>
                <strong>Overall Confidence Tier:</strong>{' '}
                <code>{selectedModel.uncertainty.overall_confidence}</code>
              </div>
            </div>
          )}
        </div>
      )}

      <p className="oxmap-mono-muted">{spec.disclaimer}</p>

      <div className="oxmap-sim-quick-links">
        {(['moon', 'station', 'combustion', 'mars', 'rover'] as SimulatorSlug[]).map((slug) => (
          <button
            key={slug}
            type="button"
            className="oxmap-btn-secondary"
            onClick={() => onLaunchSimulator(slug)}
          >
            Open {SIMULATOR_LABELS[slug].route} ↗
          </button>
        ))}
      </div>
    </div>
  );
}
