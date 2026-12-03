'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import {
  EvidenceSimulationHandoff,
  SimulatorSlug,
  clearEvidenceSimulatorHandoff,
  readEvidenceSimulatorHandoff,
} from '@/lib/evidenceSimulationBridge';

interface EvidenceHandoffBannerProps {
  simulator: SimulatorSlug;
  onApply: (mode: 'experimental' | 'habitat', handoff: EvidenceSimulationHandoff) => string | void;
}

export default function EvidenceHandoffBanner({
  simulator,
  onApply,
}: EvidenceHandoffBannerProps) {
  const [handoff, setHandoff] = useState<EvidenceSimulationHandoff | null>(null);
  const [collapsed, setCollapsed] = useState(false);
  const [appliedNote, setAppliedNote] = useState<string | null>(null);

  useEffect(() => {
    const loaded = readEvidenceSimulatorHandoff(simulator);
    if (loaded) {
      setHandoff(loaded);
    }
  }, [simulator]);

  if (!handoff) return null;

  const rec = handoff.source_record;
  const hab = handoff.habitat_scenario;
  const preview = handoff.physics_preview;
  const canApplyExp = Boolean(rec && rec.oxygen_pct !== null && rec.pressure_atm !== null);

  const handleApply = (mode: 'experimental' | 'habitat') => {
    const customMsg = onApply(mode, handoff);
    if (typeof customMsg === 'string' && customMsg.trim()) {
      setAppliedNote(customMsg);
    } else if (mode === 'experimental' && rec) {
      setAppliedNote(
        `Applied experimental record ${rec.record_id} (${rec.oxygen_pct ?? 'N/A'}% O2, ${rec.pressure_psi?.toFixed(1) ?? 'N/A'} psi, ${rec.gravity_g ?? 0}g).`,
      );
    } else {
      setAppliedNote(
        `Applied target habitat ${hab.label} (${hab.o2_pct.toFixed(1)}% O2, ${hab.pressure_psi.toFixed(1)} psi, ${hab.gravity_g.toFixed(3)}g).`,
      );
    }
  };

  const handleDismiss = () => {
    clearEvidenceSimulatorHandoff();
    setHandoff(null);
  };

  return (
    <aside
      aria-label="Evidence Map Handoff Inspector"
      style={{
        position: 'fixed',
        top: 72,
        right: 16,
        zIndex: 960,
        width: collapsed ? 'auto' : 'min(450px, calc(100vw - 32px))',
        maxHeight: 'calc(100vh - 96px)',
        overflowY: 'auto',
        background: 'rgba(20, 22, 17, 0.96)',
        border: '1px solid rgba(196, 209, 139, 0.52)',
        borderRadius: 6,
        padding: collapsed ? '7px 12px' : '12px 14px',
        color: '#e9dfc3',
        boxShadow: '0 14px 36px rgba(0, 0, 0, 0.55)',
        backdropFilter: 'blur(8px)',
        fontFamily: 'var(--font-terminal-sans), system-ui, sans-serif',
        fontSize: 12,
      }}
    >
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          <span
            style={{
              fontFamily: 'var(--font-terminal-mono), monospace',
              fontSize: 10,
              letterSpacing: '0.08em',
              color: '#c4d18b',
              border: '1px solid rgba(196, 209, 139, 0.4)',
              padding: '2px 6px',
              borderRadius: 3,
              background: 'rgba(196, 209, 139, 0.12)',
            }}
          >
            EVIDENCE HANDOFF
          </span>
          <Link
            href="/oxygen-map"
            style={{
              color: '#a5b76c',
              fontFamily: 'var(--font-terminal-mono), monospace',
              fontSize: 10.5,
              textDecoration: 'underline',
            }}
          >
            ← Oxygen Map
          </Link>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
          <button
            type="button"
            onClick={() => setCollapsed((c) => !c)}
            style={{
              background: 'transparent',
              border: '1px solid rgba(196,209,139,0.28)',
              color: '#cfc7ae',
              borderRadius: 3,
              padding: '2px 7px',
              fontSize: 10.5,
              cursor: 'pointer',
            }}
          >
            {collapsed ? 'Expand' : 'Minimize'}
          </button>
          <button
            type="button"
            onClick={handleDismiss}
            title="Keep current simulator settings and close banner"
            style={{
              background: 'rgba(229, 72, 77, 0.14)',
              border: '1px solid rgba(229, 72, 77, 0.4)',
              color: '#f58b8e',
              borderRadius: 3,
              padding: '2px 7px',
              fontSize: 10.5,
              cursor: 'pointer',
            }}
          >
            Dismiss
          </button>
        </div>
      </div>

      {!collapsed && (
        <div style={{ marginTop: 10, display: 'flex', flexDirection: 'column', gap: 9 }}>
          <div
            style={{
              display: 'grid',
              gridTemplateColumns: '1fr 1fr',
              gap: 8,
            }}
          >
            {/* Measured Experimental Panel (never overwritten with simulated numbers) */}
            <div
              style={{
                background: 'rgba(12, 14, 10, 0.85)',
                border: '1px solid rgba(77, 184, 130, 0.35)',
                borderRadius: 4,
                padding: '8px 9px',
              }}
            >
              <div style={{ fontSize: 10, fontFamily: 'monospace', color: '#82e0b0', marginBottom: 4 }}>
                MEASURED EXPERIMENTAL DATA
              </div>
              {rec ? (
                <>
                  <div style={{ fontWeight: 600, fontSize: 12 }}>
                    {rec.acronym} ({rec.record_id})
                  </div>
                  <div style={{ fontSize: 11, color: '#cfc7ae', marginTop: 3 }}>
                    {rec.oxygen_pct !== null ? `${rec.oxygen_pct.toFixed(1)}% O2` : 'O2 Not reported'} ·{' '}
                    {rec.pressure_psi !== null ? `${rec.pressure_psi.toFixed(1)} psi` : 'P Not reported'}
                  </div>
                  <div style={{ fontSize: 11, color: '#cfc7ae' }}>
                    {rec.gravity_g !== null ? `${rec.gravity_g.toFixed(3)}g` : rec.gravity} · Fuel: {rec.fuel}
                  </div>
                  <div style={{ fontSize: 11, color: '#c4d18b', marginTop: 3 }}>
                    Outcome: {rec.outcome || 'Not reported'}
                    {rec.burn_time_s !== null && rec.burn_time_s !== undefined ? ` (${rec.burn_time_s}s)` : ''}
                  </div>
                </>
              ) : (
                <div style={{ fontSize: 11, color: '#a7a58f' }}>No experimental run attached.</div>
              )}
            </div>

            {/* Derived Simulation Output / Target Scenario */}
            <div
              style={{
                background: 'rgba(12, 14, 10, 0.85)',
                border: '1px dashed rgba(56, 189, 248, 0.42)',
                borderRadius: 4,
                padding: '8px 9px',
              }}
            >
              <div style={{ fontSize: 10, fontFamily: 'monospace', color: '#7dd3fc', marginBottom: 4 }}>
                SIMULATION TARGET (DERIVED)
              </div>
              <div style={{ fontWeight: 600, fontSize: 12 }}>{hab.label}</div>
              <div style={{ fontSize: 11, color: '#cfc7ae', marginTop: 3 }}>
                {hab.o2_pct.toFixed(1)}% O2 · {hab.pressure_psi.toFixed(1)} psi · {hab.gravity_g.toFixed(3)}g
              </div>
              <div style={{ fontSize: 11, color: '#cfc7ae' }}>
                P_O2: {preview.habitat.po2_psi} psi · {preview.habitat.flammability_multiplier}x Flam.
              </div>
              <div style={{ fontSize: 11, color: '#7dd3fc', marginTop: 3 }}>
                Roper L_f: ~{preview.habitat.estimated_flame_height_mm} mm
              </div>
            </div>
          </div>

          <div
            style={{
              background: 'rgba(229, 160, 59, 0.1)',
              border: '1px solid rgba(229, 160, 59, 0.35)',
              borderRadius: 4,
              padding: '6px 9px',
              fontSize: 11,
              color: '#f4be6a',
              lineHeight: 1.4,
            }}
          >
            {preview.limitations_note}
          </div>

          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
            {canApplyExp && (
              <button
                type="button"
                onClick={() => handleApply('experimental')}
                style={{
                  flex: '1 1 auto',
                  padding: '6px 10px',
                  borderRadius: 4,
                  border: '1px solid rgba(77, 184, 130, 0.6)',
                  background: 'rgba(77, 184, 130, 0.16)',
                  color: '#82e0b0',
                  fontFamily: 'monospace',
                  fontSize: 11,
                  fontWeight: 600,
                  cursor: 'pointer',
                }}
              >
                Apply Experiment Params
              </button>
            )}
            <button
              type="button"
              onClick={() => handleApply('habitat')}
              style={{
                flex: '1 1 auto',
                padding: '6px 10px',
                borderRadius: 4,
                border: '1px solid #c4d18b',
                background: 'rgba(196, 209, 139, 0.2)',
                color: '#c4d18b',
                fontFamily: 'monospace',
                fontSize: 11,
                fontWeight: 600,
                cursor: 'pointer',
              }}
            >
              Apply Habitat Target
            </button>
            <button
              type="button"
              onClick={handleDismiss}
              style={{
                padding: '6px 10px',
                borderRadius: 4,
                border: '1px solid rgba(196, 209, 139, 0.28)',
                background: 'transparent',
                color: '#cfc7ae',
                fontFamily: 'monospace',
                fontSize: 11,
                cursor: 'pointer',
              }}
            >
              Keep Current Settings
            </button>
          </div>

          {appliedNote && (
            <div
              role="status"
              style={{
                fontFamily: 'monospace',
                fontSize: 11,
                color: '#82e0b0',
                padding: '5px 8px',
                borderRadius: 3,
                background: 'rgba(77, 184, 130, 0.12)',
              }}
            >
              ✓ {appliedNote}
            </div>
          )}
        </div>
      )}
    </aside>
  );
}
