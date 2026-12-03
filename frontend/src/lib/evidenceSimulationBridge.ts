/**
 * evidenceSimulationBridge.ts
 * Connects the Oxygen & Pressure Evidence Map non-destructively to all 5 Project Pyros
 * 3D simulators (/station, /combustion, /moon, /mars, /rover) using sessionStorage.
 *
 * Guarantees:
 * - Experimental Evidence values are NEVER overwitten with simulated telemetry.
 * - Simulator settings are NEVER silently overwritten on load; users inspect and
 *   explicitly apply Experimental Params or Target Habitat Params via EvidenceHandoffBanner.
 */

import {
  ATM_TO_PSI,
  EvidenceRecord,
  ScenarioComparisonRow,
  atmToPsi,
  compareRecordToScenarioLocal,
} from './oxygenEvidenceMap';

export type SimulatorSlug = 'station' | 'combustion' | 'moon' | 'mars' | 'rover';

export interface HabitatScenarioTarget {
  label: string;
  o2_pct: number;
  pressure_atm: number;
  pressure_psi: number;
  gravity_g: number;
  material: string | null;
  airflow_cm_s: number | null;
  preset_id: string | null;
}

export interface DeterministicPhysicsPreview {
  is_derived_estimate: true;
  experimental: {
    po2_psi: number | null;
    flammability_multiplier: number | null;
    estimated_flame_height_mm: number | null;
    label: string;
  } | null;
  habitat: {
    po2_psi: number;
    flammability_multiplier: number;
    estimated_flame_height_mm: number;
    label: string;
  };
  limitations_note: string;
}

export interface EvidenceSimulationHandoff {
  id: string;
  created_at_iso: string;
  target_simulator: SimulatorSlug;
  target_route: `/${SimulatorSlug}`;
  requested_load_mode: 'experimental' | 'habitat';
  source_record: EvidenceRecord | null;
  habitat_scenario: HabitatScenarioTarget;
  comparison_rows: ScenarioComparisonRow[];
  physics_preview: DeterministicPhysicsPreview;
}

export const HANDOFF_STORAGE_KEY = 'pyros_evidence_sim_handoff';

export const SIMULATOR_LABELS: Record<SimulatorSlug, { title: string; route: `/${SimulatorSlug}`; gravityDefault: number }> = {
  station: { title: 'Space Station (ISS Microgravity)', route: '/station', gravityDefault: 0.0 },
  combustion: { title: 'Combustion Lab (Free Multi-g Physics)', route: '/combustion', gravityDefault: 0.165 },
  moon: { title: 'Moon Base (Artemis 0.165g)', route: '/moon', gravityDefault: 0.165 },
  mars: { title: 'Mars Surface (CO₂ / Dust 0.38g)', route: '/mars', gravityDefault: 0.38 },
  rover: { title: 'Rover Circuit (Electrical Fault)', route: '/rover', gravityDefault: 0.38 },
};

function calcDerivedMetrics(
  o2Pct: number | null | undefined,
  atm: number | null | undefined,
  gravityG: number | null | undefined,
  label: string,
) {
  if (o2Pct === null || o2Pct === undefined || atm === null || atm === undefined) {
    return null;
  }
  const psi = atmToPsi(atm);
  const po2 = Number(((psi * o2Pct) / 100.0).toFixed(3));
  const flamMult = Number(Math.pow(Math.max(0.05, po2 / 3.087), 1.4).toFixed(2));
  const g = gravityG ?? 0.0;
  const flameMm = g <= 0.001 ? 75.0 : Number((30.0 * Math.pow(g, -0.25)).toFixed(1));
  return {
    po2_psi: po2,
    flammability_multiplier: flamMult,
    estimated_flame_height_mm: flameMm,
    label,
  };
}

export function recommendSimulatorsForEvidence(
  record: EvidenceRecord | null,
  habitat: HabitatScenarioTarget,
): SimulatorSlug[] {
  const ordered: SimulatorSlug[] = [];
  const push = (slug: SimulatorSlug) => {
    if (!ordered.includes(slug)) ordered.push(slug);
  };

  const fuelLower = (record?.fuel || '').toLowerCase();
  const acronymLower = (record?.acronym || '').toLowerCase();
  const g = record?.gravity_g ?? habitat.gravity_g;

  if (acronymLower.includes('same') || acronymLower.includes('daft') || fuelLower.includes('cable') || fuelLower.includes('wire') || fuelLower.includes('pyroly')) {
    push('rover');
  }
  if (habitat.gravity_g >= 0.12 && habitat.gravity_g <= 0.24) {
    push('moon');
    push('combustion');
  } else if (habitat.gravity_g >= 0.3 && habitat.gravity_g <= 0.45) {
    push('mars');
    push('combustion');
  }
  if (g === 0.0 || record?.gravity === 'MICROGRAVITY') {
    push('station');
  }
  push('combustion');
  push('moon');
  push('mars');
  push('station');
  push('rover');
  return ordered;
}

export function mapEvidenceFuelToCombustionLab(fuelStr: string | null | undefined): {
  fuelType: 'candleWax' | 'methane' | 'propane' | 'hydrogen';
  burnerShape: 'candle' | 'circle' | 'droplet';
  note: string;
} {
  const lower = (fuelStr || '').toLowerCase();
  if (lower.includes('hydrogen') || lower.includes('h2')) {
    return { fuelType: 'hydrogen', burnerShape: 'circle', note: `Mapped '${fuelStr}' to H2 gaseous diffusion mode` };
  }
  if (lower.includes('propane') || lower.includes('c3h8')) {
    return { fuelType: 'propane', burnerShape: 'circle', note: `Mapped '${fuelStr}' to C3H8 coflow burner` };
  }
  if (lower.includes('methane') || lower.includes('ch4') || lower.includes('ethylene') || lower.includes('c2h4') || lower.includes('co/air')) {
    return { fuelType: 'methane', burnerShape: 'circle', note: `Mapped '${fuelStr}' to gaseous CH4 proxy` };
  }
  if (lower.includes('heptane') || lower.includes('methanol') || lower.includes('dodecane') || lower.includes('hexanol') || lower.includes('droplet') || lower.includes('propanol')) {
    return { fuelType: 'candleWax', burnerShape: 'droplet', note: `Mapped '${fuelStr}' to liquid droplet proxy` };
  }
  return { fuelType: 'candleWax', burnerShape: 'candle', note: `Mapped '${fuelStr || 'Solid Polymer'}' to solid pyrolysis/wax proxy` };
}

export function createEvidenceSimulatorHandoff(params: {
  simulator: SimulatorSlug;
  record: EvidenceRecord | null;
  habitat: HabitatScenarioTarget;
  mode?: 'experimental' | 'habitat';
}): EvidenceSimulationHandoff {
  const { simulator, record, habitat, mode = 'habitat' } = params;
  const meta = SIMULATOR_LABELS[simulator];

  const comparisonRows = record
    ? compareRecordToScenarioLocal(record, {
        target_o2: habitat.o2_pct,
        target_atm: habitat.pressure_atm,
        target_gravity_g: habitat.gravity_g,
        target_material: habitat.material,
        target_airflow_cm_s: habitat.airflow_cm_s,
      })
    : [];

  const expMetrics = record
    ? calcDerivedMetrics(
        record.oxygen_pct,
        record.pressure_atm,
        record.gravity_g ?? 0.0,
        `${record.dataset_source} (${record.record_id})`,
      )
    : null;

  const habMetrics = calcDerivedMetrics(
    habitat.o2_pct,
    habitat.pressure_atm,
    habitat.gravity_g,
    `${habitat.label} (${habitat.o2_pct.toFixed(1)}% O2 / ${habitat.pressure_psi.toFixed(1)} psi / ${habitat.gravity_g.toFixed(3)}g)`,
  )!;

  const handoff: EvidenceSimulationHandoff = {
    id: `handoff-${Date.now()}`,
    created_at_iso: new Date().toISOString(),
    target_simulator: simulator,
    target_route: meta.route,
    requested_load_mode: record && mode === 'experimental' ? 'experimental' : 'habitat',
    source_record: record,
    habitat_scenario: habitat,
    comparison_rows: comparisonRows,
    physics_preview: {
      is_derived_estimate: true,
      experimental: expMetrics,
      habitat: habMetrics,
      limitations_note:
        record && record.gravity_g !== habitat.gravity_g
          ? `Experimental data reflects ${(record.gravity_g ?? 0).toFixed(3)}g ${record.gravity}; simulator scaling at ${habitat.gravity_g.toFixed(3)}g is model-extrapolated.`
          : '3D CFD/particle simulator behavior represents physics modeling and never replaces experimental flight measurements.',
    },
  };

  if (typeof window !== 'undefined') {
    try {
      window.sessionStorage.setItem(HANDOFF_STORAGE_KEY, JSON.stringify(handoff));
    } catch {
      // Ignore storage quota errors in hardened private browsing
    }
  }

  return handoff;
}

export function readEvidenceSimulatorHandoff(expectedSim?: SimulatorSlug): EvidenceSimulationHandoff | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.sessionStorage.getItem(HANDOFF_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as EvidenceSimulationHandoff;
    if (!parsed || !parsed.habitat_scenario) return null;
    if (expectedSim && parsed.target_simulator && parsed.target_simulator !== expectedSim) {
      // Still allow user to inspect handoff if they navigated manually across sims, or filter by matching sim
      return parsed;
    }
    return parsed;
  } catch {
    return null;
  }
}

export function clearEvidenceSimulatorHandoff(): void {
  if (typeof window === 'undefined') return;
  try {
    window.sessionStorage.removeItem(HANDOFF_STORAGE_KEY);
  } catch {
    // No-op
  }
}

export function getExperimentApplyPsi(record: EvidenceRecord | null, fallbackAtm: number): number {
  const atm = record?.pressure_atm ?? fallbackAtm;
  return Number((atm * ATM_TO_PSI).toFixed(2));
}
