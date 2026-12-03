/**
 * oxygenEvidenceMap.ts
 * Deterministic Oxygen & Pressure Evidence Map data engine, verdict calculator,
 * RFC-4180 CSV exporter, and grounded offline fallback synthesis.
 *
 * Mirrors backend/src/data/evidence_map.py using ONLY verified NASA PSI
 * investigation records (no synthetic tests or uningested datasets).
 */

export const ATM_TO_PSI = 14.696;

export type EvidenceCategory = 'PREVENTION' | 'DETECTION' | 'SUPPRESSION';
export type EvidenceVerdictLevel =
  | 'Strong Evidence'
  | 'Moderate Evidence'
  | 'Thin Evidence'
  | 'No Direct Evidence';
export type EvidenceVerdictTone = 'strong' | 'moderate' | 'thin' | 'none';
export type TolerancePresetId = 'tight' | 'standard' | 'broad';

export interface HabitatPreset {
  id: 'iss' | 'test_std' | 'moon_base' | 'spacesuit';
  label: string;
  shortLabel: string;
  o2_pct: number;
  pressure_psi: number;
  pressure_atm: number;
  gravity_g: number;
  description: string;
}

export const HABITAT_PRESETS: HabitatPreset[] = [
  {
    id: 'iss',
    label: 'ISS',
    shortLabel: 'ISS',
    o2_pct: 21.0,
    pressure_psi: 14.7,
    pressure_atm: Number((14.7 / ATM_TO_PSI).toFixed(4)),
    gravity_g: 0.0,
    description: 'International Space Station sea-level equivalent cabin (0.00g)',
  },
  {
    id: 'test_std',
    label: 'Test Standard',
    shortLabel: 'Test std',
    o2_pct: 30.0,
    pressure_psi: 10.2,
    pressure_atm: Number((10.2 / ATM_TO_PSI).toFixed(4)),
    gravity_g: 0.0,
    description: 'Exploration test atmosphere benchmark (30% O2 / 10.2 psi)',
  },
  {
    id: 'moon_base',
    label: 'Moon Base',
    shortLabel: 'Moon base',
    o2_pct: 34.0,
    pressure_psi: 8.2,
    pressure_atm: Number((8.2 / ATM_TO_PSI).toFixed(4)),
    gravity_g: 0.166,
    description: 'Artemis lunar exploration habitat target (34% O2 / 8.2 psi / 0.166g)',
  },
  {
    id: 'spacesuit',
    label: 'Spacesuit',
    shortLabel: 'Spacesuit',
    o2_pct: 100.0,
    pressure_psi: 4.3,
    pressure_atm: Number((4.3 / ATM_TO_PSI).toFixed(4)),
    gravity_g: 0.166,
    description: 'Extravehicular Activity (EVA) pure-O2 suit pressure (100% O2 / 4.3 psi)',
  },
];

export const TOLERANCE_PRESETS: Record<
  TolerancePresetId,
  { id: TolerancePresetId; label: string; tolerance_o2: number; tolerance_atm: number }
> = {
  tight: { id: 'tight', label: 'Tight (±2% O₂, ±0.05 atm)', tolerance_o2: 2.0, tolerance_atm: 0.05 },
  standard: { id: 'standard', label: 'Standard (±5% O₂, ±0.15 atm)', tolerance_o2: 5.0, tolerance_atm: 0.15 },
  broad: { id: 'broad', label: 'Broad (±10% O₂, ±0.30 atm)', tolerance_o2: 10.0, tolerance_atm: 0.30 },
};

export const DATASET_SCHEMA_LIMITATIONS: string[] = [
  'Records reflect summary test-matrix conditions across 22 NASA PSI investigations (52 total conditions), not individual granular run logs.',
  'Pressures in the verified 22-investigation dataset span 8.2 to 14.7 psi (0.56 to 1.00 atm); no experimental runs exist above 1.00 atm or with missing pressure (p n/a).',
  'Per-test-point pass/fail combustion outcomes (e.g., burned vs. flame out) are not present in the PSI summary schema; only investigation-level key_findings are recorded.',
  'Newer technical-report datasets referenced in literature (such as Saffire IV-VI and SoFIE-GEL) are not yet ingested into the 22-investigation PSI knowledge base.',
  'LUCI and FM2 are planned partial-lunar investigations with target conditions (21% O2 / 14.7 psi and 34% O2 / 8.2 psi) but zero executed experimental flight data.',
];

export interface EvidencePoint {
  point_id: string;
  investigation_id: string;
  acronym: string;
  name: string;
  dataset_source: string;
  project: string | null;
  hardware_facility: string;
  category: EvidenceCategory;
  gravity: string;
  oxygen_pct: number;
  pressure_psi: number;
  pressure_atm: number;
  po2_psi: number;
  diluent: string;
  flow_velocity_cm_s: number | null;
  fuel_materials: string[];
  fuel_phases: string[];
  has_solid_material: boolean;
  evidence_status: 'executed_flight_test' | 'planned_no_data';
  is_planned_no_data: boolean;
  is_derived_estimate: boolean;
  per_run_outcome: null;
  outcome_note: string;
  key_findings: string[];
  relevance_to_crew_habitat: number;
  psi_url: string;
}

export interface EnrichedEvidencePoint extends EvidencePoint {
  delta_o2_pct: number;
  delta_atm: number;
  abs_delta_o2: number;
  abs_delta_atm: number;
  normalized_distance: number;
}

export interface HistoricalIncidentPoint {
  id: string;
  name: string;
  date: string;
  oxygen_pct: number;
  pressure_psi: number;
  pressure_atm: number;
  gravity_g: number;
  hazard_rating: string;
  official_url: string;
}

export const EMBEDDED_HISTORICAL_INCIDENTS: HistoricalIncidentPoint[] = [
  {
    id: 'apollo1',
    name: 'Apollo 1 (AS-204) Launch Pad Fire',
    date: 'January 27, 1967',
    oxygen_pct: 100.0,
    pressure_psi: 16.7,
    pressure_atm: Number((16.7 / ATM_TO_PSI).toFixed(4)),
    gravity_g: 1.0,
    hazard_rating: 'EXTREME_HYPEROXIC (1g Pad Incident)',
    official_url: 'https://sma.nasa.gov/sma-disciplines/accllp/apollo-1',
  },
  {
    id: 'apollo13',
    name: 'Apollo 13 Oxygen Tank Rupture',
    date: 'April 13, 1970',
    oxygen_pct: 100.0,
    pressure_psi: 14.7,
    pressure_atm: Number((14.7 / ATM_TO_PSI).toFixed(4)),
    gravity_g: 0.0,
    hazard_rating: 'CRITICAL_PRESSURE_CONFINEMENT',
    official_url: 'https://sma.nasa.gov/sma-disciplines/accllp/apollo-13',
  },
  {
    id: 'mir1997',
    name: 'Space Station Mir Toxic Candle Fire',
    date: 'February 23, 1997',
    oxygen_pct: 21.0,
    pressure_psi: 14.7,
    pressure_atm: Number((14.7 / ATM_TO_PSI).toFixed(4)),
    gravity_g: 0.0,
    hazard_rating: 'MICROGRAVITY_SMOKE_STAGNATION',
    official_url: 'https://www.nasa.gov/history/25-years-ago-fire-aboard-space-station-mir/',
  },
];

export interface EvidenceAnalysisResult {
  target: {
    o2_pct: number;
    pressure_atm: number;
    pressure_psi: number;
    po2_psi: number;
    tolerance_o2: number;
    tolerance_atm: number;
    preset_id: string | null;
    preset_label: string | null;
  };
  derived_physics_estimate: {
    is_derived_estimate: boolean;
    gravity_g: number;
    po2_psi: number;
    earth_baseline_po2_psi: number;
    oxygen_enhancement_factor: number;
    estimated_flame_height_mm: number;
    roper_confidence: number;
    note: string;
  };
  verdict: {
    level: EvidenceVerdictLevel;
    tone: EvidenceVerdictTone;
    summary: string;
    executed_in_box_count: number;
    planned_in_box_count: number;
    solid_executed_in_box_count: number;
    distinct_investigations_count: number;
    has_nearby_proxy: boolean;
    limitations: string[];
  };
  matching_executed: EnrichedEvidencePoint[];
  matching_planned: EnrichedEvidencePoint[];
  nearest_executed: EnrichedEvidencePoint[];
  source_breakdown: { source: string; count: number }[];
  category_breakdown: { category: EvidenceCategory; count: number }[];
}

export function formatDatasetSource(inv: any): string {
  const acronym = inv?.acronym || String(inv?.id || 'NASA').toUpperCase();
  if (inv?.project === 'ACME') {
    return acronym === 'Flame Design' ? 'ACME/Flame Design' : `ACME ${acronym}`;
  }
  return acronym;
}

export function buildEvidencePointsFromInvestigations(investigations: any[]): EvidencePoint[] {
  const points: EvidencePoint[] = [];
  for (const inv of investigations || []) {
    if (!inv) continue;
    const fuels = Array.isArray(inv.fuels) ? inv.fuels : [];
    const hasSolid = fuels.some((f: any) => String(f?.fuel_type || '').toLowerCase() === 'solid');
    const fuelPhases = Array.from(
      new Set<string>(fuels.map((f: any) => String(f?.fuel_type || '').toLowerCase()).filter(Boolean))
    ).sort();
    const fuelMaterials = fuels.map((f: any) => String(f?.material_name || '')).filter(Boolean);
    const gravity = String(inv.gravity || 'MICROGRAVITY').toUpperCase();
    const isPlanned = gravity === 'PARTIAL_LUNAR';
    const rawPillar = String(inv.fire_safety_pillar || inv.pillar || 'PREVENTION').toUpperCase();
    const category: EvidenceCategory =
      rawPillar === 'DETECTION' || rawPillar === 'SUPPRESSION' ? rawPillar : 'PREVENTION';
    const datasetSource = formatDatasetSource(inv);
    const keyFindings = Array.isArray(inv.key_findings) ? inv.key_findings : [];
    const atms = Array.isArray(inv.atmosphere) ? inv.atmosphere : [];

    atms.forEach((atm: any, idx: number) => {
      const rawO2 = atm?.oxygen_pct ?? 21.0;
      const o2Pct = parseFloat(String(rawO2).replace('%', '')) || 21.0;
      const pPsi = parseFloat(String(atm?.pressure_psi ?? 14.7)) || 14.7;
      const pAtm = Number((pPsi / ATM_TO_PSI).toFixed(4));
      const po2Psi = Number((pPsi * (o2Pct / 100.0)).toFixed(3));
      const flowVal =
        atm?.flow_velocity_cm_s != null && !Number.isNaN(Number(atm.flow_velocity_cm_s))
          ? Number(atm.flow_velocity_cm_s)
          : null;

      points.push({
        point_id: `${inv.id}:${idx}`,
        investigation_id: String(inv.id),
        acronym: String(inv.acronym || inv.id || '').toUpperCase() === inv.acronym ? inv.acronym : String(inv.acronym || inv.id),
        name: String(inv.name || ''),
        dataset_source: datasetSource,
        project: inv.project || null,
        hardware_facility: String(inv.hardware_facility || inv.hardware || 'CIR / MSG'),
        category,
        gravity,
        oxygen_pct: o2Pct,
        pressure_psi: pPsi,
        pressure_atm: pAtm,
        po2_psi: po2Psi,
        diluent: String(atm?.diluent || 'N2'),
        flow_velocity_cm_s: flowVal,
        fuel_materials: fuelMaterials,
        fuel_phases: fuelPhases,
        has_solid_material: hasSolid,
        evidence_status: isPlanned ? 'planned_no_data' : 'executed_flight_test',
        is_planned_no_data: isPlanned,
        is_derived_estimate: false,
        per_run_outcome: null,
        outcome_note: isPlanned
          ? 'Investigation in planning phase — no experimental flight data yet.'
          : keyFindings[0] || 'Investigation-level summary archived in NASA PSI.',
        key_findings: keyFindings,
        relevance_to_crew_habitat: Number(inv.relevance_to_crew_habitat ?? inv.relevance ?? 0.85),
        psi_url: String(inv.psi_url || 'https://psi.nasa.gov'),
      });
    });
  }
  return points;
}

function normalizedDistance(o2A: number, atmA: number, o2B: number, atmB: number): number {
  const do2 = (o2A - o2B) / 90.0;
  const datm = (atmA - atmB) / 3.4;
  return Number(Math.sqrt(do2 * do2 + datm * datm).toFixed(4));
}

export function analyzeEvidenceConditionsLocal(
  points: EvidencePoint[],
  o2Pct: number,
  pressureAtm: number,
  options: {
    tolerance_o2?: number;
    tolerance_atm?: number;
    category_filter?: string | null;
    solid_only?: boolean;
    preset_id?: string | null;
  } = {}
): EvidenceAnalysisResult {
  const targetO2 = Math.max(10.0, Math.min(100.0, Number(o2Pct)));
  const targetAtm = Math.max(0.1, Math.min(3.5, Number(pressureAtm)));
  const targetPsi = Number((targetAtm * ATM_TO_PSI).toFixed(2));
  const tolO2 = Math.max(0.5, Number(options.tolerance_o2 ?? 5.0));
  const tolAtm = Math.max(0.02, Number(options.tolerance_atm ?? 0.15));
  const categoryFilter = options.category_filter ? options.category_filter.toUpperCase() : null;
  const solidOnly = Boolean(options.solid_only);
  const presetId = options.preset_id || null;

  let filteredPool = points;
  if (categoryFilter && categoryFilter !== 'ALL') {
    filteredPool = filteredPool.filter((p) => p.category === categoryFilter);
  }
  if (solidOnly) {
    filteredPool = filteredPool.filter((p) => p.has_solid_material);
  }

  const executedInBox: EnrichedEvidencePoint[] = [];
  const plannedInBox: EnrichedEvidencePoint[] = [];
  const executedAllDistances: EnrichedEvidencePoint[] = [];

  for (const pt of filteredPool) {
    const dO2 = Math.abs(pt.oxygen_pct - targetO2);
    const dAtm = Math.abs(pt.pressure_atm - targetAtm);
    const normDist = normalizedDistance(pt.oxygen_pct, pt.pressure_atm, targetO2, targetAtm);
    const enriched: EnrichedEvidencePoint = {
      ...pt,
      delta_o2_pct: Number((pt.oxygen_pct - targetO2).toFixed(2)),
      delta_atm: Number((pt.pressure_atm - targetAtm).toFixed(4)),
      abs_delta_o2: Number(dO2.toFixed(2)),
      abs_delta_atm: Number(dAtm.toFixed(4)),
      normalized_distance: normDist,
    };

    const inBox = dO2 <= tolO2 + 1e-9 && dAtm <= tolAtm + 1e-9;
    if (pt.is_planned_no_data) {
      if (inBox) plannedInBox.push(enriched);
    } else {
      executedAllDistances.push(enriched);
      if (inBox) executedInBox.push(enriched);
    }
  }

  const byDist = (a: EnrichedEvidencePoint, b: EnrichedEvidencePoint) =>
    a.normalized_distance - b.normalized_distance || a.dataset_source.localeCompare(b.dataset_source);

  executedInBox.sort(byDist);
  plannedInBox.sort(byDist);
  executedAllDistances.sort(byDist);

  const nearestExecuted = executedAllDistances.slice(0, 6);

  const sourceCounts = new Map<string, number>();
  const categoryCounts = new Map<EvidenceCategory, number>();
  let solidExecCount = 0;
  const distinctInvs = new Set<string>();

  for (const pt of executedInBox) {
    sourceCounts.set(pt.dataset_source, (sourceCounts.get(pt.dataset_source) || 0) + 1);
    categoryCounts.set(pt.category, (categoryCounts.get(pt.category) || 0) + 1);
    if (pt.has_solid_material) solidExecCount += 1;
    distinctInvs.add(pt.investigation_id);
  }

  const sourceBreakdown = Array.from(sourceCounts.entries())
    .map(([source, count]) => ({ source, count }))
    .sort((a, b) => b.count - a.count || a.source.localeCompare(b.source));

  const categoryBreakdown = Array.from(categoryCounts.entries())
    .map(([category, count]) => ({ category, count }))
    .sort((a, b) => b.count - a.count || a.category.localeCompare(b.category));

  const nExec = executedInBox.length;
  const nPlanned = plannedInBox.length;
  const nDistinct = distinctInvs.size;
  const closestExec = nearestExecuted[0] || null;
  const hasNearbyProxy = Boolean(
    closestExec && closestExec.abs_delta_o2 <= 10.0 && closestExec.abs_delta_atm <= 0.35
  );

  const limitations: string[] = [];
  if (nExec === 0) {
    limitations.push(
      `Zero executed NASA PSI flight test conditions fall inside the ±${tolO2.toFixed(1)}% O2 / ±${tolAtm.toFixed(2)} atm box.`
    );
  }
  if (solidExecCount === 0) {
    limitations.push('Zero executed solid-material combustion tests fall within the selected tolerance window.');
  }
  if (
    executedInBox.some((pt) => pt.gravity === 'MICROGRAVITY') &&
    (presetId === 'moon_base' || presetId === 'spacesuit')
  ) {
    limitations.push(
      'Executed PSI observations are 0.00g microgravity (or simulated partial-g); partial-lunar gravity (0.166g) has no flight data yet.'
    );
  }
  if (nPlanned > 0) {
    const names = Array.from(new Set(plannedInBox.map((p) => p.acronym))).join(', ');
    limitations.push(
      `Planned missions inside box (${names}) are target designs only and contain zero executed experimental measurements.`
    );
  }
  limitations.push(
    'Per-run pass/fail telemetry is unavailable in the 22-investigation PSI summary schema; findings are investigation-level.'
  );

  let verdictLevel: EvidenceVerdictLevel;
  let verdictTone: EvidenceVerdictTone;
  let verdictSummary: string;

  if (
    nExec >= 5 &&
    nDistinct >= 2 &&
    (solidExecCount >= 2 || (categoryFilter && categoryFilter !== 'ALL' && !solidOnly))
  ) {
    verdictLevel = 'Strong Evidence';
    verdictTone = 'strong';
    verdictSummary = `${nExec} executed microgravity test conditions across ${nDistinct} investigations (${solidExecCount} solid-material conditions) match within ±${tolO2.toFixed(0)}% O2 and ±${tolAtm.toFixed(2)} atm.`;
  } else if (nExec >= 2) {
    verdictLevel = 'Moderate Evidence';
    verdictTone = 'moderate';
    verdictSummary =
      solidExecCount === 0
        ? `${nExec} executed gaseous/liquid test conditions in box, but 0 solid-material tests. Solid polymer flammability cannot be treated as directly validated.`
        : `${nExec} executed test conditions across ${nDistinct} investigation(s) (${solidExecCount} solid-material conditions) match the box; coverage remains limited across pressures/flows.`;
  } else if (nExec === 1 || (nExec === 0 && hasNearbyProxy)) {
    verdictLevel = 'Thin Evidence';
    verdictTone = 'thin';
    if (nExec === 1) {
      const only = executedInBox[0];
      verdictSummary = `Only 1 executed test condition (${only.dataset_source} at ${only.oxygen_pct}% O2, ${only.pressure_atm.toFixed(2)} atm) falls inside the box; ${solidExecCount} solid-material tests.`;
    } else {
      verdictSummary = `0 executed tests inside the box. Nearest executed flight proxy is ${closestExec.dataset_source} (${closestExec.oxygen_pct}% O2, ${closestExec.pressure_atm.toFixed(2)} atm; ΔO2=${closestExec.abs_delta_o2.toFixed(1)}%, ΔP=${closestExec.abs_delta_atm.toFixed(2)} atm) — indirect evidence only.`;
    }
  } else {
    verdictLevel = 'No Direct Evidence';
    verdictTone = 'none';
    verdictSummary = closestExec
      ? `0 executed flight tests near ${targetO2.toFixed(0)}% O2 / ${targetAtm.toFixed(2)} atm (${targetPsi.toFixed(1)} psi). Closest executed PSI condition is ${closestExec.dataset_source} at ${closestExec.oxygen_pct}% O2, ${closestExec.pressure_atm.toFixed(2)} atm.`
      : `0 executed flight tests match the active filters near ${targetO2.toFixed(0)}% O2 / ${targetAtm.toFixed(2)} atm.`;
  }

  const po2Psi = Number((targetPsi * (targetO2 / 100.0)).toFixed(3));
  const flammabilityFactor = Number(Math.pow(Math.max(0.0, po2Psi) / (14.7 * 0.21), 1.4).toFixed(2));
  const presetInfo = HABITAT_PRESETS.find((p) => p.id === presetId) || null;
  const gForPhysics = presetInfo ? presetInfo.gravity_g : 0.0;
  const flameHeightMm =
    gForPhysics <= 0.0
      ? 75.0
      : Number((30.0 * Math.min(3.0, Math.max(1.0, Math.pow(Math.max(0.01, gForPhysics), -0.25)))).toFixed(1));
  const roperConf = gForPhysics <= 0.0 ? 0.4 : gForPhysics >= 0.5 ? 0.85 : gForPhysics >= 0.1 ? 0.7 : 0.45;

  return {
    target: {
      o2_pct: targetO2,
      pressure_atm: Number(targetAtm.toFixed(4)),
      pressure_psi: targetPsi,
      po2_psi: po2Psi,
      tolerance_o2: tolO2,
      tolerance_atm: tolAtm,
      preset_id: presetId,
      preset_label: presetInfo ? presetInfo.label : null,
    },
    derived_physics_estimate: {
      is_derived_estimate: true,
      gravity_g: gForPhysics,
      po2_psi: po2Psi,
      earth_baseline_po2_psi: 3.09,
      oxygen_enhancement_factor: flammabilityFactor,
      estimated_flame_height_mm: flameHeightMm,
      roper_confidence: roperConf,
      note: 'Derived from Dalton partial-pressure scaling (P_O2/3.087)^1.4 and Roper g^-0.25 bounds — NOT an experimental observation.',
    },
    verdict: {
      level: verdictLevel,
      tone: verdictTone,
      summary: verdictSummary,
      executed_in_box_count: nExec,
      planned_in_box_count: nPlanned,
      solid_executed_in_box_count: solidExecCount,
      distinct_investigations_count: nDistinct,
      has_nearby_proxy: hasNearbyProxy,
      limitations,
    },
    matching_executed: executedInBox,
    matching_planned: plannedInBox,
    nearest_executed: nearestExecuted,
    source_breakdown: sourceBreakdown,
    category_breakdown: categoryBreakdown,
  };
}

export function synthesizeGroundedEvidenceAnswerLocal(
  question: string,
  analysis: EvidenceAnalysisResult
): {
  answer: string;
  sources: string[];
  mode: string;
  verdict: EvidenceVerdictLevel;
  limitations: string[];
} {
  const { target, verdict, derived_physics_estimate: derived, matching_executed: inBox, matching_planned: planned, nearest_executed: nearest } = analysis;
  const presetText = target.preset_label ? ` (${target.preset_label} preset)` : '';

  const lines: string[] = [
    `### Evidence Map Assessment — ${target.o2_pct.toFixed(1)}% O₂ at ${target.pressure_atm.toFixed(2)} atm (${target.pressure_psi.toFixed(1)} psi)${presetText}`,
    '',
    `**Verdict:** **${verdict.level}** — ${verdict.summary}`,
    '',
    `- **Query:** ${question}`,
    `- **Tolerance Window:** ±${target.tolerance_o2.toFixed(1)}% O₂ and ±${target.tolerance_atm.toFixed(2)} atm`,
    `- **Executed Flight Conditions Inside Box:** ${verdict.executed_in_box_count} (${verdict.solid_executed_in_box_count} involving solid materials)`,
  ];

  if (planned.length > 0) {
    const plannedDesc = planned
      .map((p) => `${p.acronym} (${p.oxygen_pct}% O₂, ${p.pressure_psi} psi, ${p.gravity})`)
      .join(', ');
    lines.push(`- **Planned Missions Inside Box (No Flight Data Yet):** ${plannedDesc}`);
  }

  lines.push('');
  lines.push('#### 1. Direct & Closest Verified NASA PSI Records');
  const citedRecords = inBox.length > 0 ? inBox.slice(0, 8) : nearest.slice(0, 5);
  const sourceIds: string[] = [];

  if (citedRecords.length > 0) {
    lines.push(
      inBox.length > 0
        ? 'Matching Executed Flight Conditions:'
        : 'No executed conditions inside box. Nearest verified NASA PSI flight conditions:'
    );
    for (const rec of citedRecords) {
      if (!sourceIds.includes(rec.investigation_id)) {
        sourceIds.push(rec.investigation_id);
      }
      const solidTag = rec.has_solid_material ? 'Solid material' : `${rec.fuel_phases.join('/') || 'non-solid'} fuel`;
      const fuelsStr = rec.fuel_materials.slice(0, 3).join(', ') || 'N/A';
      lines.push(
        `- **${rec.dataset_source}** (\`${rec.category}\`, ${solidTag}): ${rec.oxygen_pct}% O₂, ${rec.pressure_atm.toFixed(2)} atm (${rec.pressure_psi} psi), diluent \`${rec.diluent}\`, fuels: ${fuelsStr}. *Finding:* ${rec.outcome_note} ([PSI](${rec.psi_url}))`
      );
    }
  } else {
    lines.push('- No executed NASA PSI records matched the current filters.');
  }

  for (const p of planned) {
    if (!sourceIds.includes(p.investigation_id)) {
      sourceIds.push(p.investigation_id);
    }
  }

  lines.push('');
  lines.push('#### 2. Derived Physics Context (Not Experimental Observation)');
  lines.push(`- **Oxygen Partial Pressure ($P_{O_2}$):** ${derived.po2_psi.toFixed(2)} psi (Earth sea-level baseline: 3.09 psi).`);
  lines.push(`- **Derived Flammability Multiplier:** ${derived.oxygen_enhancement_factor.toFixed(2)}× relative to sea-level air via $(P_{O_2}/3.087)^{1.4}$.`);
  lines.push('');
  lines.push('#### 3. Documented Evidence Limitations');
  for (const lim of verdict.limitations) {
    lines.push(`- ${lim}`);
  }

  return {
    answer: lines.join('\n'),
    sources: sourceIds,
    mode: 'embedded_grounded',
    verdict: verdict.level,
    limitations: verdict.limitations,
  };
}

function escapeCsvCell(value: unknown): string {
  const s = value === null || value === undefined ? '' : String(value);
  if (/[",\r\n]/.test(s)) {
    return `"${s.replace(/"/g, '""')}"`;
  }
  return s;
}

export function buildEvidenceCsv(points: EvidencePoint[]): string {
  const headers = [
    'point_id',
    'investigation_id',
    'dataset_source',
    'acronym',
    'name',
    'category',
    'gravity',
    'oxygen_pct',
    'pressure_atm',
    'pressure_psi',
    'po2_psi',
    'diluent',
    'flow_velocity_cm_s',
    'fuel_phases',
    'fuel_materials',
    'has_solid_material',
    'evidence_status',
    'per_run_outcome',
    'outcome_note',
    'psi_url',
  ];

  const rows = points.map((pt) =>
    [
      pt.point_id,
      pt.investigation_id,
      pt.dataset_source,
      pt.acronym,
      pt.name,
      pt.category,
      pt.gravity,
      pt.oxygen_pct,
      pt.pressure_atm,
      pt.pressure_psi,
      pt.po2_psi,
      pt.diluent,
      pt.flow_velocity_cm_s ?? 'quiescent_or_unspecified',
      pt.fuel_phases.join('; '),
      pt.fuel_materials.join('; '),
      pt.has_solid_material ? 'true' : 'false',
      pt.evidence_status,
      pt.per_run_outcome ?? 'UNAVAILABLE_IN_PSI_SUMMARY',
      pt.outcome_note,
      pt.psi_url,
    ]
      .map(escapeCsvCell)
      .join(',')
  );

  return [headers.join(','), ...rows].join('\r\n');
}

export function downloadEvidenceCsv(points: EvidencePoint[], o2Pct: number, pressureAtm: number): void {
  const csv = buildEvidenceCsv(points);
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  const o2Tag = Math.round(o2Pct);
  const atmTag = pressureAtm.toFixed(2).replace('.', '_');
  link.href = url;
  link.download = `pyros_oxygen_evidence_${o2Tag}pct_${atmTag}atm.csv`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}
