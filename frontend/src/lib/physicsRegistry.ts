/**
 * Canonical Physics Model Registry & Transparent Uncertainty Disclosure (TypeScript Parity).
 * Mirrors backend/src/data/physics_registry.py & backend/src/data/citations.py.
 */

export const PHYSICS_ENGINE_VERSION = 'pyros-physics-2.0.0';
export const ATM_TO_PSI = 14.696;
export const ATM_TO_KPA = 101.325;
export const PSI_TO_KPA = 6.894757;
export const ENHANCEMENT_REF_PO2_PSI = 3.087;

export type ApplicabilityClassification =
  | 'validated_in_regime'
  | 'reduced_order_scaling'
  | 'semi_empirical_approximation'
  | 'extrapolated_beyond_training_data'
  | 'requires_scientific_review'
  | 'not_validated';

export const APPLICABILITY_CLASSIFICATIONS: ApplicabilityClassification[] = [
  'validated_in_regime',
  'reduced_order_scaling',
  'semi_empirical_approximation',
  'extrapolated_beyond_training_data',
  'requires_scientific_review',
  'not_validated',
];

export const APPLICABILITY_LABELS: Record<ApplicabilityClassification, string> = {
  validated_in_regime: 'Validated in regime',
  reduced_order_scaling: 'Reduced-order scaling',
  semi_empirical_approximation: 'Semi-empirical approximation',
  extrapolated_beyond_training_data: 'Extrapolated beyond training data',
  requires_scientific_review: 'Requires scientific review',
  not_validated: 'Not validated / Missing required input',
};

export interface CitationRegistryEntry {
  citation_id: string;
  title: string;
  author_or_organization: string;
  publication_date: string;
  document_identifier: string;
  canonical_url: string;
  relevant_section_or_page: string;
  supported_claim: string;
  source_tier: 'primary_experimental' | 'secondary_summary' | 'theoretical_reference' | 'standard_reference' | string;
  verification_status: 'verified_url_in_archive' | 'requires_bibliographic_verification' | string;
  source_number?: number;
  category?: string;
  challenge_brief_url?: string;
  alternate_urls?: Array<{ label: string; url: string }>;
  used_for_in_pyros?: string;
}

export interface OfficialNasaResource extends CitationRegistryEntry {
  source_number: number;
  short_label: string;
  category:
    | 'Primary Data Repository'
    | 'Technical Reports'
    | 'Research Center'
    | 'Safety Standard'
    | 'Researcher Guide'
    | 'Flight Investigation'
    | 'Historical Report'
    | 'Technology Transfer';
  used_for_in_pyros: string;
  related_campaigns: string[];
  spinoff_links?: Array<{ spinoff_id: string; title: string; url: string }>;
}

export interface CuratedNtrsCitationItem {
  id: string;
  campaign_group: 'CIR' | 'Saffire I–VI' | 'FLEX' | 'SAME' | 'SoFIE';
  document_identifier: string;
  title: string;
  organization: string;
  canonical_url: string;
  alternate_url?: string;
  summary: string;
  key_metrics: string;
}

export interface Std6001bFlightEvidence {
  acronym: string;
  psi_or_ntrs_id: string;
  finding: string;
  canonical_url: string;
  campaign_filter?: string;
  investigation_filter?: string;
}

export interface Std6001bDivergenceRow {
  test_id: string;
  test_code: string;
  test_title: string;
  nasa_std_section: string;
  standard_note: string;
  one_g_protocol: string;
  microgravity_contradiction: string;
  partial_g_risk: string;
  severity: 'critical' | 'high';
  trigger_hint: string;
  flight_evidence: Std6001bFlightEvidence[];
}

export const NASA_OFFICIAL_RESOURCES: OfficialNasaResource[] = [
  {
    source_number: 1,
    citation_id: 'src_nasa_psi',
    short_label: 'NASA PSI Portal',
    category: 'Primary Data Repository',
    title: 'NASA Physical Sciences Informatics (PSI) Data Repository',
    author_or_organization: 'NASA Biological and Physical Sciences (BPS) Division',
    publication_date: 'Active Open-Access Repository',
    document_identifier: 'PSI (psi.nasa.gov)',
    canonical_url: 'https://psi.nasa.gov/',
    alternate_urls: [
      { label: 'PSI Combustion Search', url: 'https://psi.nasa.gov/physci/repo/search?q=combustion' },
    ],
    relevant_section_or_page: 'Combustion Science Flight Investigations & Dataset Archives',
    supported_claim:
      'Primary empirical dataset source for 22 ISS/Cygnus/Shuttle combustion investigations and 2,040 PSI experimental run records in test_data.csv.',
    used_for_in_pyros:
      'Provides the 22 curated PSI investigations, 52 test-matrix conditions, 2,040 CSV experimental runs, and Investigation Explorer mission dossiers.',
    related_campaigns: ['ACME', 'CIR / MDCA Droplet', 'MSG / SPICE Flow Duct', 'MSG / SAME-DAFT', 'Saffire I–III'],
    source_tier: 'primary_experimental',
    verification_status: 'verified_url_in_archive',
  },
  {
    source_number: 2,
    citation_id: 'src_nasa_ntrs',
    short_label: 'NASA NTRS',
    category: 'Technical Reports',
    title: 'NASA Technical Reports Server (NTRS) — Scientific & Technical Aerospace Reports',
    author_or_organization: 'NASA Scientific and Technical Information (STI) Program',
    publication_date: 'Active STI Archive',
    document_identifier: 'NTRS (ntrs.nasa.gov)',
    canonical_url: 'https://ntrs.nasa.gov/',
    alternate_urls: [
      { label: 'Saffire IV–V (20210011521)', url: 'https://ntrs.nasa.gov/citations/20210011521' },
      { label: 'Saffire VI (20240002981)', url: 'https://ntrs.nasa.gov/citations/20240002981' },
      { label: 'SoFIE-GEL (20240007628)', url: 'https://ntrs.nasa.gov/citations/20240007628' },
    ],
    relevant_section_or_page: 'Citations 20210011521, 20240002981, 20240007628',
    supported_claim:
      'Peer-reviewed technical reports supplying Saffire IV–VI large-scale Cygnus exploration-atmosphere telemetry and SoFIE-GEL PMMA sphere extinction limits.',
    used_for_in_pyros:
      'Grounds the 15 NTRS report-derived experimental runs (8 Saffire IV–VI runs across 22%–31% O2 + 7 SoFIE-GEL PMMA sphere quenching/blowoff runs).',
    related_campaigns: ['Saffire IV–VI', 'SoFIE'],
    source_tier: 'primary_experimental',
    verification_status: 'verified_url_in_archive',
  },
  {
    source_number: 3,
    citation_id: 'src_nasa_glenn_combustion',
    short_label: 'NASA Glenn Combustion',
    category: 'Research Center',
    title: 'NASA Glenn Research Center — Combustion and Reacting Systems',
    author_or_organization: 'NASA Glenn Research Center (GRC)',
    publication_date: 'Active Program Reference',
    document_identifier: 'NASA GRC Combustion & Reacting Systems',
    canonical_url: 'https://www.nasa.gov/glenn/combustion-and-reacting-systems',
    relevant_section_or_page: 'Combustion Physics, CIR/MSG Hardware, & Microgravity Fire Safety',
    supported_claim:
      'Lead NASA center engineering documentation for CIR, ACME, MDCA, MSG SPICE flow duct, Saffire, and SoFIE spaceflight combustion hardware.',
    used_for_in_pyros:
      'Defines flight rack hardware lineages (CIR, MDCA, MSG, Cygnus), diagnostic optics, and knowledge-graph hardware relationships.',
    related_campaigns: ['ACME', 'CIR / MDCA Droplet', 'MSG / SPICE Flow Duct', 'Saffire IV–VI', 'SoFIE'],
    source_tier: 'secondary_summary',
    verification_status: 'verified_url_in_archive',
  },
  {
    source_number: 4,
    citation_id: 'std_nasa_6001',
    short_label: 'NASA-STD-6001B',
    category: 'Safety Standard',
    title: 'NASA-STD-6001B: Flammability, Offgassing, and Compatibility Requirements and Test Procedures',
    author_or_organization: 'NASA Technical Standards Program / Office of the Chief Engineer',
    publication_date: 'Active Technical Standard (NASA-STD-6001B w/Change 3)',
    document_identifier: 'NASA-STD-6001B',
    canonical_url: 'https://standards.nasa.gov/standard/NASA/NASA-STD-6001',
    challenge_brief_url: 'https://standards.nasa.gov/standard/NA',
    alternate_urls: [
      { label: 'Challenge Brief Link', url: 'https://standards.nasa.gov/standard/NA' },
      { label: 'NASA Technical Standards System', url: 'https://standards.nasa.gov/' },
    ],
    relevant_section_or_page:
      'Test 1 (Upward Flame Propagation), Test 2 (Heat/Smoke Release), Test 4 (Wire Insulation), Test 7 (Offgassing; includes historical Test 16)',
    supported_claim:
      'Establishes baseline 1g material qualification tests; Pyros cross-checks where 0g/partial-g low-velocity flows and reduced-N2 atmospheres diverge from 1g Test 1–16 pass criteria.',
    used_for_in_pyros:
      'Anchors the NASA-STD-6001B Divergence Matrix, oxygen partial-pressure screening disclaimers, and material flammability audit checks.',
    related_campaigns: ['MSG / SPICE Flow Duct', 'Saffire I–III', 'Saffire IV–VI', 'SoFIE', 'MSG / SAME-DAFT'],
    source_tier: 'standard_reference',
    verification_status: 'verified_url_in_archive',
  },
  {
    source_number: 5,
    citation_id: 'src_nasa_sp_2016_627',
    short_label: 'NASA SP-2016-627',
    category: 'Researcher Guide',
    title: "NASA SP-2016-627: A Researcher's Guide to International Space Station Combustion Science",
    author_or_organization: 'NASA ISS Program Science Office / Glenn Research Center',
    publication_date: '2016 (NASA SP-2016-627)',
    document_identifier: 'NASA SP-2016-627',
    canonical_url: 'https://www.nasa.gov/wp-content/uploads/2015/10/iss_combustion_science_guide_tagged.pdf',
    challenge_brief_url: 'https://www.nasa.gov/sites/default/files/atoms/files/iss_combustion_science_guide_tagged.pdf',
    alternate_urls: [
      { label: 'NASA Guide Landing Page', url: 'https://www.nasa.gov/general/a-researchers-guide-to-combustion-science/' },
      { label: 'Legacy Challenge Brief PDF URL', url: 'https://www.nasa.gov/sites/default/files/atoms/files/iss_combustion_science_guide_tagged.pdf' },
    ],
    relevant_section_or_page: 'ISS Combustion Facilities, Buoyancy Elimination, Fire Safety & Exploration',
    supported_claim:
      'Authoritative NASA synthesis of microgravity droplet cool flames, gaseous diffusion flames, solid material spread, and ISS rack instrumentation.',
    used_for_in_pyros:
      'Frames the microgravity vs partial-gravity extrapolation theory, Roper diffusion bounds, and CIR/MSG facility capabilities.',
    related_campaigns: ['ACME', 'CIR / MDCA Droplet', 'MSG / SPICE Flow Duct'],
    source_tier: 'secondary_summary',
    verification_status: 'verified_url_in_archive',
  },
  {
    source_number: 6,
    citation_id: 'src_inv_cir_758',
    short_label: 'CIR (ID 758)',
    category: 'Flight Investigation',
    title: 'NASA Official Flight Investigation Page — Combustion Integrated Rack (CIR / ACME)',
    author_or_organization: 'NASA Physical Sciences Informatics / ISS Research Explorer',
    publication_date: 'Active Flight Investigation Record',
    document_identifier: 'investigation-detail/758 (CIR)',
    canonical_url: 'https://psi.nasa.gov/physci/repo/investigation-detail/758',
    challenge_brief_url: 'investigation-detail/758',
    alternate_urls: [
      {
        label: 'ISS Research Explorer (#id=758)',
        url: 'https://www.nasa.gov/mission_pages/station/research/experiments/explorer/Investigation.html?#id=758',
      },
    ],
    relevant_section_or_page: 'CIR 100-L Chamber & ACME Modular Diagnostics (ID 758)',
    supported_claim:
      'Documents the ISS Combustion Integrated Rack supporting BRE, CFI-G, E-FIELD Flames, s-Flame, CLD Flame, Flame Design, and SoFIE.',
    used_for_in_pyros:
      'Links all 6 ACME gaseous investigations and CIR hardware 3D simulation scenes to their official NASA facility profile.',
    related_campaigns: ['ACME', 'SoFIE'],
    source_tier: 'primary_experimental',
    verification_status: 'verified_url_in_archive',
  },
  {
    source_number: 7,
    citation_id: 'src_inv_saffire_1747',
    short_label: 'Saffire (ID 1747)',
    category: 'Flight Investigation',
    title: 'NASA Official Flight Investigation Page — Spacecraft Fire Experiment (Saffire)',
    author_or_organization: 'NASA Physical Sciences Informatics / ISS Research Explorer',
    publication_date: 'Active Flight Investigation Record',
    document_identifier: 'investigation-detail/1747 (Saffire)',
    canonical_url: 'https://psi.nasa.gov/physci/repo/investigation-detail/1747',
    challenge_brief_url: 'investigation-detail/1747',
    alternate_urls: [
      {
        label: 'ISS Research Explorer (#id=1747)',
        url: 'https://www.nasa.gov/mission_pages/station/research/experiments/explorer/Investigation.html?#id=1747',
      },
    ],
    relevant_section_or_page: 'Cygnus Large-Scale Spacecraft Fire Investigation (ID 1747)',
    supported_claim:
      'Documents meter-scale microgravity spacecraft fabric and PMMA fire growth aboard uncrewed Cygnus cargo vehicles (Saffire I–VI).',
    used_for_in_pyros:
      'Backs Saffire I–III PSI datasets, Saffire IV–VI exploration-atmosphere benchmarks, and Test 1 / Test 2 scale divergence evidence.',
    related_campaigns: ['Saffire I–III', 'Saffire IV–VI'],
    source_tier: 'primary_experimental',
    verification_status: 'verified_url_in_archive',
  },
  {
    source_number: 8,
    citation_id: 'src_inv_flex_331',
    short_label: 'FLEX (ID 331)',
    category: 'Flight Investigation',
    title: 'NASA Official Flight Investigation Page — Flame Extinguishment Experiment (FLEX)',
    author_or_organization: 'NASA Physical Sciences Informatics / ISS Research Explorer',
    publication_date: 'Active Flight Investigation Record',
    document_identifier: 'investigation-detail/331 (FLEX)',
    canonical_url: 'https://psi.nasa.gov/physci/repo/investigation-detail/331',
    challenge_brief_url: 'investigation-detail/331',
    alternate_urls: [
      {
        label: 'ISS Research Explorer (#id=331)',
        url: 'https://www.nasa.gov/mission_pages/station/research/experiments/explorer/Investigation.html?#id=331',
      },
    ],
    relevant_section_or_page: 'MDCA Droplet Extinction & Cool Flame Discovery (ID 331)',
    supported_claim:
      'Documents microgravity isolated alkane/alcohol droplet burning, CO2/He diluent suppression, and low-temperature radiative cool flames.',
    used_for_in_pyros:
      'Backs FLEX, FLEX-2, and CFI droplet experimental runs, quiescent radiative extinction thresholds, and suppression models.',
    related_campaigns: ['CIR / MDCA Droplet'],
    source_tier: 'primary_experimental',
    verification_status: 'verified_url_in_archive',
  },
  {
    source_number: 9,
    citation_id: 'src_inv_same_278',
    short_label: 'SAME (ID 278)',
    category: 'Flight Investigation',
    title: 'NASA Official Flight Investigation Page — Smoke Aerosol Measurement Experiment (SAME)',
    author_or_organization: 'NASA Physical Sciences Informatics / ISS Research Explorer',
    publication_date: 'Active Flight Investigation Record',
    document_identifier: 'investigation-detail/278 (SAME)',
    canonical_url: 'https://psi.nasa.gov/physci/repo/investigation-detail/278',
    challenge_brief_url: 'investigation-detail/278',
    alternate_urls: [
      {
        label: 'ISS Research Explorer (#id=278)',
        url: 'https://www.nasa.gov/mission_pages/station/research/experiments/explorer/Investigation.html?#id=278',
      },
    ],
    relevant_section_or_page: 'MSG Overheated Material Smoke Aerosol Diagnostics (ID 278)',
    supported_claim:
      'Documents microgravity smoke particle size growth from overheated wire insulation/polymers and hardware repurposing to DAFT lunar dust monitoring.',
    used_for_in_pyros:
      'Backs SAME, SAME-R, and DAFT/DAFT-2 detection pillar telemetry, Test 7 offgassing/smoke divergence, and sensor repurposing graph edges.',
    related_campaigns: ['MSG / SAME-DAFT'],
    source_tier: 'primary_experimental',
    verification_status: 'verified_url_in_archive',
  },
  {
    source_number: 10,
    citation_id: 'src_apollo_204_report',
    short_label: 'Apollo 204 Report',
    category: 'Historical Report',
    title: 'NASA History Office — Report of the Apollo 204 (Apollo 1) Review Board',
    author_or_organization: 'NASA History Division / Apollo 204 Review Board',
    publication_date: 'April 5, 1967',
    document_identifier: 'Apollo 204 Review Board Report',
    canonical_url: 'https://history.nasa.gov/Apollo204/report.html',
    alternate_urls: [
      { label: 'NASA SMA Apollo 1 Case Study', url: 'https://sma.nasa.gov/sma-disciplines/accllp/apollo-1' },
    ],
    relevant_section_or_page: 'Findings, Determinations, Wire Insulation Arc & 100% O2 / 16.7 psi Cabin Fire',
    supported_claim:
      'Documents the 16.7 psi pure-O2 launch pad fire caused by scratched silver-plated copper wire Teflon insulation and non-flame-resistant cabin materials.',
    used_for_in_pyros:
      'Anchors the Apollo 1 historical incident marker on the O2/Pressure map (100% O2 / 16.7 psi) and motivates NASA-STD-6001B electrical wire & material rules.',
    related_campaigns: ['Saffire I–III', 'MSG / SPICE Flow Duct'],
    source_tier: 'standard_reference',
    verification_status: 'verified_url_in_archive',
  },
  {
    source_number: 11,
    citation_id: 'src_nasa_spinoff_db',
    short_label: 'NASA Spinoff DB',
    category: 'Technology Transfer',
    title: 'NASA Spinoff Database — Space Fire Safety & Life-Support Technology Transfer',
    author_or_organization: 'NASA Technology Transfer Program',
    publication_date: 'Active Spinoff Archive',
    document_identifier: 'NASA Spinoff (9582, 9407, 9918)',
    canonical_url: 'https://spinoff.nasa.gov/',
    relevant_section_or_page: 'Spinoff 9582 (Composite SCBA), 9407 (Mine Smoke/Dust Detector), 9918 (PBI/Nomex Gear)',
    supported_claim:
      'Documents terrestrial firefighting and mine-safety innovations derived from Apollo PLSS pressure vessels, Shuttle/ISS smoke detectors (SAME/DAFT), and flame-resistant polymers.',
    used_for_in_pyros:
      'Grounds Challenge Objective 05 (Earth Spinoffs) in Criteria Audit and links spacecraft fire research to terrestrial safety outcomes.',
    related_campaigns: ['MSG / SAME-DAFT', 'MSG / SPICE Flow Duct', 'ACME'],
    spinoff_links: [
      { spinoff_id: '9582', title: 'Composite SCBA Air Tanks (9582)', url: 'https://spinoff.nasa.gov/node/9582' },
      { spinoff_id: '9407', title: 'Mine Smoke & Dust Detectors (9407)', url: 'https://spinoff.nasa.gov/node/9407' },
      { spinoff_id: '9918', title: 'PBI/Nomex Turnout Gear (9918)', url: 'https://spinoff.nasa.gov/node/9918' },
    ],
    source_tier: 'secondary_summary',
    verification_status: 'verified_url_in_archive',
  },
];

export const OFFICIAL_CITATIONS_OVERRIDES: Record<string, CitationRegistryEntry> = {
  ...Object.fromEntries(NASA_OFFICIAL_RESOURCES.map((res) => [res.citation_id, res])),
  ntrs_20210011521: {
    citation_id: 'ntrs_20210011521',
    title: 'Fire Safety Implications of Preliminary Results from Saffire IV and V Experiments on Large Scale Spacecraft Fires',
    author_or_organization: 'NASA Technical Reports Server (NTRS) / Glenn Research Center',
    publication_date: '2021 (NTRS 20210011521)',
    document_identifier: 'NTRS 20210011521',
    canonical_url: 'https://ntrs.nasa.gov/citations/20210011521',
    relevant_section_or_page: 'Saffire IV & V Cygnus calorimetry and gas increments',
    supported_claim:
      'Saffire IV and V large-scale Cygnus fire spread, heat release rate, burn duration, and CO/CO2 increments across 22.0%-26.2% O2 and 0.698-0.987 atm at 20 cm/s airflow.',
    source_tier: 'primary_experimental',
    verification_status: 'verified_url_in_archive',
  },
  ntrs_20240002981: {
    citation_id: 'ntrs_20240002981',
    title: 'Preliminary Results from the Saffire VI Experiment',
    author_or_organization: 'NASA Technical Reports Server (NTRS) / Glenn Research Center',
    publication_date: '2024 (NTRS 20240002981)',
    document_identifier: 'NTRS 20240002981',
    canonical_url: 'https://ntrs.nasa.gov/citations/20240002981',
    relevant_section_or_page: 'Saffire VI exploration atmosphere (28.8%-31.0% O2 / ~0.54 atm)',
    supported_claim:
      'Saffire VI Cygnus exploration-atmosphere tests (28.8%-31.0% O2, 0.534-0.545 atm) for SIBAL cloth and PMMA plus Nomex non-ignition (VI-1) at 20 cm/s airflow.',
    source_tier: 'primary_experimental',
    verification_status: 'verified_url_in_archive',
  },
  ntrs_20240007628: {
    citation_id: 'ntrs_20240007628',
    title: 'Extinction of Solid Diffusion Flame in Microgravity: Details of Quenching and Blowoff Processes',
    author_or_organization: 'NASA Technical Reports Server (NTRS) / Glenn Research Center',
    publication_date: '2024 (NTRS 20240007628)',
    document_identifier: 'NTRS 20240007628',
    canonical_url: 'https://ntrs.nasa.gov/citations/20240007628',
    relevant_section_or_page: 'SoFIE-GEL 4 cm PMMA sphere quenching & blowoff curves',
    supported_claim:
      'SoFIE-GEL 4 cm PMMA sphere microgravity forced-flow (0.44-49.68 cm/s) quenching, blowoff, and pulsating flame limits.',
    source_tier: 'primary_experimental',
    verification_status: 'verified_url_in_archive',
  },
};

export const CURATED_FLIGHT_NTRS_CITATIONS: CuratedNtrsCitationItem[] = [
  {
    id: 'cir-758',
    campaign_group: 'CIR',
    document_identifier: 'PSI investigation-detail/758 · SP-2016-627',
    title: 'Combustion Integrated Rack (CIR) & ACME Gaseous Combustion Investigation Suite',
    organization: 'NASA Glenn Research Center / ISS',
    canonical_url: 'https://psi.nasa.gov/physci/repo/investigation-detail/758',
    alternate_url: 'https://www.nasa.gov/glenn/combustion-and-reacting-systems',
    summary: '100-L microgravity combustion chamber hosting BRE, CFI-G (up to 85% O2), E-FIELD Flames, s-Flame, CLD Flame, and Flame Design.',
    key_metrics: '6 ACME investigations · 14.0%–85.0% O2 · Quiescent & coflow burners',
  },
  {
    id: 'saffire-4-5',
    campaign_group: 'Saffire I–VI',
    document_identifier: 'NTRS 20210011521',
    title: 'Fire Safety Implications of Preliminary Results from Saffire IV and V Experiments on Large Scale Spacecraft Fires',
    organization: 'NASA Technical Reports Server (NTRS) / GRC',
    canonical_url: 'https://ntrs.nasa.gov/citations/20210011521',
    alternate_url: 'https://psi.nasa.gov/physci/repo/investigation-detail/1747',
    summary: 'Large-scale Cygnus spacecraft fire growth, calorimetry heat-release rate, and CO/CO2 cabin gas increments.',
    key_metrics: '22.0%–26.2% O2 · 0.698–0.987 atm · 20 cm/s airflow',
  },
  {
    id: 'saffire-6',
    campaign_group: 'Saffire I–VI',
    document_identifier: 'NTRS 20240002981',
    title: 'Preliminary Results from the Saffire VI Experiment',
    organization: 'NASA Technical Reports Server (NTRS) / GRC',
    canonical_url: 'https://ntrs.nasa.gov/citations/20240002981',
    alternate_url: 'https://psi.nasa.gov/physci/repo/investigation-detail/1747',
    summary: 'Exploration-atmosphere tests in Cygnus for 1-sided/2-sided PMMA, SIBAL cloth, and Nomex non-ignition (VI-1).',
    key_metrics: '28.8%–31.0% O2 · 0.534–0.545 atm · 780–1200 s sustained burns',
  },
  {
    id: 'flex-331',
    campaign_group: 'FLEX',
    document_identifier: 'PSI investigation-detail/331 · PSI-69 / PSI-68',
    title: 'Flame Extinguishment Experiment (FLEX / FLEX-2) & Radiative Cool-Flame Transitions',
    organization: 'NASA Glenn Research Center / CIR MDCA',
    canonical_url: 'https://psi.nasa.gov/physci/repo/investigation-detail/331',
    alternate_url: 'https://www.nasa.gov/wp-content/uploads/2015/10/iss_combustion_science_guide_tagged.pdf',
    summary: 'Isolated heptane, decane, and methanol droplet burning, CO2/He diluent suppression, and low-temperature cool flames.',
    key_metrics: '14%–35% O2 · N2 / CO2 / He diluents · Two-stage hot-to-cool extinction',
  },
  {
    id: 'same-278',
    campaign_group: 'SAME',
    document_identifier: 'PSI investigation-detail/278 · PSI-102 / PSI-101',
    title: 'Smoke Aerosol Measurement Experiment (SAME / SAME-R) & DAFT Sensor Repurposing',
    organization: 'NASA Glenn Research Center / ISS MSG',
    canonical_url: 'https://psi.nasa.gov/physci/repo/investigation-detail/278',
    alternate_url: 'https://spinoff.nasa.gov/node/9407',
    summary: 'Microgravity smoke particle size distribution from overheated wire insulation and materials; repurposed to DAFT dust detection.',
    key_metrics: 'Teflon, Kapton, silicone, cellulose · Larger 0g coagulated soot modes',
  },
  {
    id: 'sofie-gel',
    campaign_group: 'SoFIE',
    document_identifier: 'NTRS 20240007628',
    title: 'Extinction of Solid Diffusion Flame in Microgravity: Details of Quenching and Blowoff Processes',
    organization: 'NASA Technical Reports Server (NTRS) / GRC',
    canonical_url: 'https://ntrs.nasa.gov/citations/20240007628',
    alternate_url: 'https://psi.nasa.gov/physci/repo/investigation-detail/758',
    summary: 'SoFIE-GEL 4 cm PMMA sphere microgravity forced-flow quenching, blowoff, and self-sustained pulsating flames.',
    key_metrics: '0.44–49.68 cm/s flow · 14.21%–26.25% O2 · Quenching vs blowoff limits',
  },
];

export const NASA_STD_6001B_DIVERGENCE_MATRIX: Std6001bDivergenceRow[] = [
  {
    test_id: 'test_1_upward_flame',
    test_code: 'Test 1',
    test_title: 'Upward Flame Propagation (Material Flammability Screening)',
    nasa_std_section: 'NASA-STD-6001B Test 1',
    standard_note: 'Primary screening test: vertical 1g burn must self-extinguish within 15.2 cm (6 in) without dripping/transferring flame.',
    one_g_protocol:
      'Tests quiescent 1g upward flame spread on small coupons at worst-case cabin O2 and pressure, assuming buoyant plumes dominate preheating and clear combustion products.',
    microgravity_contradiction:
      'BASS-II, Saffire I–VI, and SoFIE-GEL demonstrate that materials passing or appearing benign in 1g Test 1 can sustain combustion at LOWER O2 concentrations (14.2%–16% O2) or burn faster/longer in 0g low-velocity concurrent/opposed flow (1–20 cm/s) due to thinner oxidizer boundary layers and reduced radiant/convective loss. Reduced-N2 exploration atmospheres (e.g., 34% O2 / 8.2 psi) also elevate flame temperature even at lower P_O2.',
    partial_g_risk:
      'At 0.165g (Moon) and 0.38g (Mars), weak buoyant plumes (~0.22–0.34 m/s) combine continuous oxidizer entrainment with reduced convective cooling. Zero partial-g flight measurements exist yet (LUCI and FM2 remain planned).',
    severity: 'critical',
    trigger_hint: 'Triggered whenever screening solid polymers/fabrics in 0g/partial-g airflow or low-pressure enriched O2 (e.g., 34% O2 / 8.2 psi).',
    flight_evidence: [
      {
        acronym: 'BASS-II',
        psi_or_ntrs_id: 'PSI-25',
        finding: 'Low-speed 0g opposed/concurrent flows shift solid extinction limits below quiescent 1g thresholds.',
        canonical_url: 'https://psi.nasa.gov/physci/repo/search?q=PSI-25',
        investigation_filter: 'bass2',
      },
      {
        acronym: 'Saffire IV–VI',
        psi_or_ntrs_id: 'NTRS 20210011521 / 20240002981',
        finding: 'Meter-scale SIBAL and 1-/2-sided PMMA sustained 780–1200 s burns at 20 cm/s in 22%–31% O2 (0.53–0.99 atm).',
        canonical_url: 'https://ntrs.nasa.gov/citations/20240002981',
        campaign_filter: 'Saffire IV–VI',
      },
      {
        acronym: 'SoFIE-GEL',
        psi_or_ntrs_id: 'NTRS 20240007628',
        finding: '4 cm PMMA spheres burned down to 14.21%–14.99% O2 across 4.8–49.7 cm/s forced flow.',
        canonical_url: 'https://ntrs.nasa.gov/citations/20240007628',
        campaign_filter: 'SoFIE',
      },
    ],
  },
  {
    test_id: 'test_2_heat_smoke',
    test_code: 'Test 2',
    test_title: 'Heat & Visible Smoke Release Rates (Supplemental Large-Area Test)',
    nasa_std_section: 'NASA-STD-6001B Test 2',
    standard_note: 'Supplemental 1g cone-calorimetry test applied to large exposed surface areas (>0.37 m² / 4 ft²) or materials needing HRR/obscuration data.',
    one_g_protocol:
      'Uses terrestrial 1g buoyant oxygen-consumption calorimetry and optical smoke obscuration to bound peak heat release rate (HRR) and visibility loss.',
    microgravity_contradiction:
      'Saffire IV–V telemetry shows reduced-pressure / enriched-O2 spacecraft flows alter radiant heat-flux fraction and soot yield vs 1g cone tests. In CIR droplet/gaseous tests (FLEX, FLEX-2, Flame Design), longer soot residence times increase radiative losses and enable non-visible low-temperature cool flames whose heat-release kinetics and smoke modes diverge from 1g Test 2.',
    partial_g_risk:
      'Reduced gravity alters plume entrainment and soot coagulation rates, preventing direct 1:1 translation of 1g Test 2 HRR and optical obscuration thresholds to lunar/Martian compartments.',
    severity: 'high',
    trigger_hint: 'Critical for large-surface interior cabin panels, enriched O2 habitats, and soot/cool-flame regimes.',
    flight_evidence: [
      {
        acronym: 'Saffire IV–V',
        psi_or_ntrs_id: 'NTRS 20210011521',
        finding: 'Direct 0g oxygen-consumption calorimetry HRR and gas increment curves in Cygnus at 20 cm/s flow.',
        canonical_url: 'https://ntrs.nasa.gov/citations/20210011521',
        campaign_filter: 'Saffire IV–VI',
      },
      {
        acronym: 'FLEX / FLEX-2',
        psi_or_ntrs_id: 'investigation-detail/331',
        finding: 'Revealed self-sustaining cool flames and two-stage radiative extinction not predicted by 1g radiant ignition.',
        canonical_url: 'https://psi.nasa.gov/physci/repo/investigation-detail/331',
        campaign_filter: 'CIR / MDCA Droplet',
      },
      {
        acronym: 'Flame Design',
        psi_or_ntrs_id: 'PSI-10',
        finding: 'Demonstrated 0g soot-inception and radiant quenching sensitivity to O2/N2 dilution in CIR.',
        canonical_url: 'https://psi.nasa.gov/physci/repo/investigation-detail/758',
        investigation_filter: 'flamedesign',
      },
    ],
  },
  {
    test_id: 'test_7_offgassing',
    test_code: 'Test 7',
    test_title: 'Determination of Offgassed Products (Toxic Cabin Contamination)',
    nasa_std_section: 'NASA-STD-6001B Test 7',
    standard_note: 'Tests volatile toxic gas offgassing in closed 20.9% O2 chambers (50 °C, 72 h) against Spacecraft Maximum Allowable Concentrations (SMAC).',
    one_g_protocol:
      'Qualifies materials and assembled articles under static thermal conditioning assuming uniform cabin air mixing and ceiling-mounted smoke/gas transport.',
    microgravity_contradiction:
      'SAME, SAME-R, and the 1997 Mir fire prove that in 0g without buoyancy, smoldering polymers and overheated electronics form stagnant, localized toxic CO/smoke aerosol pockets instead of rising to overhead sensors. Furthermore, Saffire VI-3/VI-4 recorded >8,100 ppm CO2 and >300 ppm CO increments during sustained spacecraft burns, while DAFT/DAFT-2 showed background dust triggers nuisance alarms.',
    partial_g_risk:
      'Weak natural convection in lunar (0.165g) or Martian (0.38g) habitats slows thermal plume dispersion and demands dual-wavelength optical/CO multi-sensor detection calibrated for 0g/partial-g aerosol sizes.',
    severity: 'high',
    trigger_hint: 'Governs ECLSS closed-loop air quality, smoke detector placement, and crew toxic-gas exposure.',
    flight_evidence: [
      {
        acronym: 'SAME / SAME-R',
        psi_or_ntrs_id: 'investigation-detail/278',
        finding: 'Quantified shifted microgravity smoke aerosol particle size distributions from overheated Teflon, Kapton, and silicone.',
        canonical_url: 'https://psi.nasa.gov/physci/repo/investigation-detail/278',
        campaign_filter: 'MSG / SAME-DAFT',
      },
      {
        acronym: 'Saffire VI',
        psi_or_ntrs_id: 'NTRS 20240002981',
        finding: 'Measured >8,100 ppm CO2 and >300 ppm CO spikes in sealed Cygnus atmosphere during PMMA burns.',
        canonical_url: 'https://ntrs.nasa.gov/citations/20240002981',
        campaign_filter: 'Saffire IV–VI',
      },
      {
        acronym: 'DAFT / DAFT-2',
        psi_or_ntrs_id: 'PSI-47',
        finding: 'Repurposed SAME optical sensor to separate toxic combustion smoke from nuisance spacecraft/lunar dust.',
        canonical_url: 'https://spinoff.nasa.gov/node/9407',
        investigation_filter: 'daft_daft2',
      },
    ],
  },
  {
    test_id: 'test_16_4_wire_overload',
    test_code: 'Test 16 / Test 4',
    test_title: 'Test 16 / Test 4 — Electrical Wire Overload & Insulation Flammability',
    nasa_std_section: 'NASA-STD-6001B Test 4 (Wire Flammability) · Historical Test 16 (Assembled Articles -> Test 7)',
    standard_note:
      'Standard clarification: In NASA-STD-6001B, Test 4 explicitly governs Electrical Wire Insulation Flammability (15° from vertical), whereas historical Test 16 covered Assembled-Article Offgassing and was merged into Test 7. Both wire-overload ignition and assembled-harness behavior diverge in 0g.',
    one_g_protocol:
      'Qualifies wire insulation (Test 4) and assembled electrical housings (historical Test 16 / Test 7) in 1g, where molten polymer drips away from the hot conductor and buoyant air cools localized Joule heating.',
    microgravity_contradiction:
      'In microgravity, molten insulation does NOT drip clear of energized conductors — surface tension keeps molten polymer droplets clinging to the hot wire core while low-speed ECLSS airflow (5–20 cm/s) sustains persistent smoldering and wire-to-wire propagation. Apollo 1 and Apollo 13 demonstrated catastrophic arc ignition of Teflon wire insulation in high-O2 cabins, while ACME E-FIELD Flames showed electric fields directly perturb flame structure via ionic wind.',
    partial_g_risk:
      'Inside enclosed pressurized rovers (Mars/Moon) and high-O2 habitats, weak buoyancy traps heat in avionics bays (Warm Electronics Boxes) and alters molten-insulation drip and arc-tracking clearance.',
    severity: 'critical',
    trigger_hint: 'Directly relevant to Mars Rover 28V WEB electrical fault scene, ISS avionics harnesses, and Artemis habitats.',
    flight_evidence: [
      {
        acronym: 'Apollo 1 (AS-204)',
        psi_or_ntrs_id: 'Apollo 204 Review Board',
        finding: 'Scratched Teflon wire insulation arc in 16.7 psi 100% O2 cabin led directly to NASA-STD-6001 creation.',
        canonical_url: 'https://history.nasa.gov/Apollo204/report.html',
      },
      {
        acronym: 'SAME-R',
        psi_or_ntrs_id: 'PSI-101 / ID 278',
        finding: 'Characterized microgravity smoke aerosols from pyrolyzed aircraft/spacecraft electrical wire insulations.',
        canonical_url: 'https://psi.nasa.gov/physci/repo/investigation-detail/278',
        investigation_filter: 'samer',
      },
      {
        acronym: 'E-FIELD Flames',
        psi_or_ntrs_id: 'PSI-22 / ID 758',
        finding: 'Proved DC electric fields exert ionic wind forces on microgravity flames near energized hardware.',
        canonical_url: 'https://psi.nasa.gov/physci/repo/investigation-detail/758',
        investigation_filter: 'efield',
      },
    ],
  },
];

export function getOfficialInvestigationDetailLink(
  investigationId?: string | null,
  acronym?: string | null,
  campaign?: string | null,
): { label: string; url: string } | null {
  const idLow = String(investigationId || '').toLowerCase();
  const acrLow = String(acronym || '').toLowerCase();
  const campLow = String(campaign || '').toLowerCase();

  if (
    campLow.includes('acme') ||
    campLow.includes('sofie') ||
    ['bre', 'efield', 'cfig', 'sflame', 'cldflame', 'flamedesign', 'sofie_gel'].includes(idLow)
  ) {
    return {
      label: 'NASA Official CIR Page (ID 758)',
      url: 'https://psi.nasa.gov/physci/repo/investigation-detail/758',
    };
  }
  if (idLow.includes('saffire') || acrLow.includes('saffire') || campLow.includes('saffire')) {
    return {
      label: 'NASA Official Saffire Page (ID 1747)',
      url: 'https://psi.nasa.gov/physci/repo/investigation-detail/1747',
    };
  }
  if (idLow.startsWith('flex') || idLow === 'cfi' || acrLow.includes('flex') || campLow.includes('droplet')) {
    return {
      label: 'NASA Official FLEX Page (ID 331)',
      url: 'https://psi.nasa.gov/physci/repo/investigation-detail/331',
    };
  }
  if (idLow.startsWith('same') || idLow.startsWith('daft') || acrLow.includes('same') || campLow.includes('same')) {
    return {
      label: 'NASA Official SAME Page (ID 278)',
      url: 'https://psi.nasa.gov/physci/repo/investigation-detail/278',
    };
  }
  return null;
}

export interface ModelUncertaintyBreakdown {
  measurement_uncertainty: string;
  parameter_uncertainty: string;
  model_form_uncertainty: string;
  regime_extrapolation_uncertainty: string;
  missing_data_uncertainty: string;
  overall_confidence: string;
  baseline_value_computed: number | null;
}

export interface PhysicsModelSpecItem {
  id: string;
  model_id: string;
  name: string;
  is_derived_estimate: boolean;
  is_simulation_or_theory?: boolean;
  engine_version?: string;
  equation: string;
  equation_latex?: string;
  substitution_trace?: string;
  inputs: { symbol: string; value: number | string | null; unit: string; alt?: string }[];
  output: { value: number | string | null; unit: string; secondary: string; availability?: string };
  theoretical_basis: string;
  source_basis?: string;
  citation_ids?: string[];
  assumptions: string[];
  limitations?: string[];
  applicability_limits: string[];
  valid_domain?: Record<string, string>;
  applicability_classification?: ApplicabilityClassification;
  applicability_label?: string;
  applicability_conditions_met?: string[];
  applicability_warnings?: string[];
  uncertainty?: ModelUncertaintyBreakdown;
  sensitivity_note: string;
}

export interface PhysicsModelsSpec {
  is_derived_estimate: boolean;
  engine_version: string;
  models_count?: number;
  applicability_classifications?: ApplicabilityClassification[];
  disclaimer: string;
  models: PhysicsModelSpecItem[];
}

export function atmToPsi(atm: number): number {
  return atm * ATM_TO_PSI;
}

export function psiToAtm(psi: number): number {
  return psi / ATM_TO_PSI;
}

export function atmToKpa(atm: number): number {
  return atm * ATM_TO_KPA;
}

export function kpaToAtm(kpa: number): number {
  return kpa / ATM_TO_KPA;
}

export function psiToKpa(psi: number): number {
  return psi * PSI_TO_KPA;
}

export function kpaToPsi(kpa: number): number {
  return kpa / PSI_TO_KPA;
}

export function oxygenPartialPressurePsi(pressurePsi: number, o2Pct: number): number {
  return Math.max(0, pressurePsi) * (Math.max(0, o2Pct) / 100);
}

export function oxygenEnhancementFactor(
  o2Pct: number,
  pressurePsi: number = 14.7,
  baselineO2: number = 21.0,
  baselinePressurePsi: number = 14.7
): number {
  const po2Base = baselinePressurePsi * (baselineO2 / 100);
  if (po2Base <= 0) return 1.0;
  const po2Actual = oxygenPartialPressurePsi(pressurePsi, o2Pct);
  return Math.pow(po2Actual / po2Base, 1.4);
}

export function flameHeightScaling(gravityG: number, earthFlameHeightMm: number = 30.0): [number, number] {
  if (gravityG <= 0) {
    return [Number((earthFlameHeightMm * 2.5).toFixed(2)), 0.4];
  }
  const factor = Math.min(3.0, Math.max(1.0, Math.pow(Math.max(0.01, gravityG), -0.25)));
  const conf = gravityG >= 0.8 ? 0.85 : gravityG >= 0.3 ? 0.7 : 0.45;
  return [Number((earthFlameHeightMm * factor).toFixed(2)), conf];
}

export function naturalConvectionVelocity(gravityG: number, deltaTK: number = 500.0, lengthScaleM: number = 0.05): number {
  return Math.sqrt(Math.max(0, gravityG * 9.81 * (1 / 800) * deltaTK * lengthScaleM));
}

export function buoyancyStrength(gravityG: number): number {
  return Math.max(0, gravityG);
}

export function quiescentExtinctionCheck(gravityG: number, flowVelocityCmS: number) {
  const isQ = gravityG < 0.01 && flowVelocityCmS < 0.5;
  return {
    quiescent_regime: isQ,
    buoyancy_absent: gravityG < 0.01,
    extinction_risk: isQ ? 'HIGH_SELF_EXTINGUISHING' : 'STABLE_PROPAGATION',
    guidance: isQ
      ? 'Flames in zero-gravity will self-extinguish due to oxygen starvation unless forced ventilation (> 0.5 cm/s) supplies fresh oxidizer.'
      : 'Convective or forced flow sustains oxidizer transport to the flame zone.',
  };
}

export function roperConfidenceLabelLocal(roperConf: number, gravityG: number): string {
  if (gravityG <= 0) return 'Unvalidated 0g buoyant correlation (2.5x heuristic fallback)';
  if (gravityG < 0.9) return 'Low / uncalibrated partial-g extrapolation (0 NASA flight validations)';
  if (roperConf >= 0.8) return 'Heuristic 1g buoyant Roper scaling';
  return 'Heuristic reduced-gravity Roper scaling';
}

const MODEL_META: Record<
  string,
  {
    name: string;
    equation: string;
    equation_latex: string;
    source_basis: string;
    citation_ids: string[];
    assumptions: string[];
    limitations: string[];
    valid_domain: Record<string, string>;
  }
> = {
  dalton_po2: {
    name: 'Dalton Partial Pressure of Oxygen',
    equation: 'P_O2 = P_total * (X_O2 / 100)',
    equation_latex: 'P_{O_2} = P_{total} \\cdot (X_{O_2} / 100)',
    source_basis: "Dalton's Law of Partial Pressures for ideal bulk gas mixtures.",
    citation_ids: ['theory_dalton', 'std_nasa_6001'],
    assumptions: [
      'Well-mixed homogeneous bulk cabin gas',
      'Ideal gas compressibility (Z ~ 1.0) at habitat temperatures (~295 K)',
    ],
    limitations: [
      'Does not resolve local oxidizer boundary-layer depletion or pyrolysis gas dilution at the flame front.',
      'Omits diluent heat capacity differences (e.g., He or CO2 vs N2) at identical P_O2.',
    ],
    valid_domain: {
      pressure_psi: 'P_total > 0 psi (ideal gas regime)',
      o2_pct: '0% <= X_O2 <= 100%',
      gravity_g: 'Gravity-independent thermodynamic identity',
    },
  },
  oxygen_enhancement: {
    name: 'Oxygen Flammability Enhancement Index',
    equation: 'E = (P_O2 / P_O2_ref)^1.4, P_O2_ref = 14.7 * 0.21 = 3.087 psi',
    equation_latex: 'E = (P_{O_2} / 3.087)^{1.4}',
    source_basis: 'Semi-empirical P_O2 flammability screening power law (CombustionPhysics.oxygen_enhancement_factor).',
    citation_ids: ['theory_ronney_1998', 'std_nasa_6001'],
    assumptions: [
      'Fixed power-law exponent 1.4 relative to Earth normoxic 21% O2 / 14.7 psi air',
      'Material-agnostic bulk screening indicator only',
    ],
    limitations: [
      'Material-agnostic index: cannot predict material-specific LOI or NASA-STD-6001 pass/fail.',
      'Non-monotonic mole-fraction effect: at reduced total pressure (e.g. 8.2 psi / 34% O2 Moon Base -> P_O2 = 2.788 psi, E = 0.867x), reduced N2 heat capacity raises flame temperature and accelerates spread even when E < 1.0x.',
      'Breaks down for non-nitrogen diluents (He, CO2) or high-pressure soot regimes.',
    ],
    valid_domain: {
      pressure_psi: '5.0 <= P_total <= 30.0 psi cabin screening range',
      o2_pct: '15% <= X_O2 <= 45% air/N2',
    },
  },
  roper_flame_height: {
    name: 'Roper Buoyant Diffusion Flame Scaling',
    equation: 'L_f(g) = L_f,1g * min(3.0, max(1.0, max(0.01, g)^-0.25))  [for g <= 0: L_f = 2.5 * L_f,1g]',
    equation_latex: 'L_f(g) = L_{f,1g} \\cdot \\min(3.0, \\max(1.0, \\max(0.01, g)^{-0.25}))',
    source_basis: 'Roper (1977) buoyant laminar diffusion flame correlation.',
    citation_ids: ['theory_roper_1977', 'cit_cldflame', 'cit_flamedesign'],
    assumptions: [
      'Steady laminar buoyancy-dominated circular/slot diffusion flame',
      'Reference baseline L_f,1g = 30.0 mm constant across laboratory burners',
      'Heuristic g <= 0 clamp of 2.5x applied when buoyant acceleration vanishes',
    ],
    limitations: [
      'Zero partial-gravity (0.165g lunar or 0.38g Mars) flight validation runs exist in Pyros; LUCI and FM2 remain planned.',
      'Breaks down in 0g microgravity (2.5x is an engineering cap, not buoyant Roper theory).',
      'Does not apply to forced-convection crossflows above ~10 cm/s or solid surface flame spread.',
    ],
    valid_domain: {
      gravity_g: '0.05g <= g <= 1.0g buoyant laminar; unvalidated in 0g and uncalibrated in partial-g',
      airflow_cm_s: '< 10 cm/s',
    },
  },
  natural_convection: {
    name: 'Buoyant Natural Convection Velocity Scale',
    equation: 'V_conv = sqrt(max(0, g * 9.81 * (1/800) * dT * L))',
    equation_latex: 'V_{conv} = \\sqrt{\\max(0, g \\cdot 9.81 \\cdot \\beta \\cdot \\Delta T \\cdot L)}',
    source_basis: 'Order-of-magnitude Grashof/Boussinesq buoyant plume velocity scale.',
    citation_ids: ['theory_grashof_convection', 'cit_bass', 'cit_sflame'],
    assumptions: [
      'Fixed effective thermal expansion coefficient beta = 1/800 K^-1 (~film temperature 800 K)',
      'Characteristic temperature rise dT = 500 K and characteristic flame/sample length L = 0.05 m',
    ],
    limitations: [
      'Excludes forced HVAC/ECLSS ventilation airflow and radiative cooling losses.',
      'Does not treat ACME E-FIELD Flames electric-field ionic wind as equivalent to gravitational buoyancy.',
      'No partial-gravity NASA flight measurements validate partial-g V_conv magnitudes in this archive.',
    ],
    valid_domain: {
      gravity_g: 'Order-of-magnitude scale across 0 <= g <= 1.0g',
      length_scale_m: '0.05 m nominal sample size',
    },
  },
  buoyancy_grashof_ratio: {
    name: 'Iso-Pressure Buoyancy / Grashof Gravity Ratio',
    equation: 'Gr_g / Gr_1g = max(0, g) / 1.0  (constant rho, dT, L, nu; full P-dependence ~ g * (P / 14.7)^2)',
    equation_latex: 'Gr_g / Gr_{1g} = g / 1.0',
    source_basis: 'Buoyancy body-force ratio relative to 1g Earth contrasting fixed-density vs ideal-gas pressure Grashof scaling.',
    citation_ids: ['theory_grashof_convection', 'theory_ronney_1998'],
    assumptions: [
      'One-parameter ratio varies gravity g while holding rho, beta, dT, L, nu fixed',
      'Ideal-gas Grashof pressure correction uses rho proportional to P',
    ],
    limitations: [
      'Fixed-property Gr_g/Gr_1g ignores the (P/14.7)^2 density factor that reduces Grashof buoyancy at hypobaric Moon Base (8.2 psi -> 0.31x density squared).',
      'Reduced-order dimensionless proxy only.',
    ],
    valid_domain: {
      pressure_psi: 'Near 14.7 psi; requires review when P deviates > 2.5 psi from 14.7 psi',
      gravity_g: '0 <= g <= 2.0g',
    },
  },
  quiescent_extinction: {
    name: 'Quiescent Microgravity Radiative Extinction Check',
    equation: 'is_quiescent = (g < 0.01) AND (u_airflow < 0.5 cm/s)  [blocked if u_airflow is null]',
    equation_latex: 'Quiescent \\iff (g < 0.01) \\land (u_{flow} < 0.5\\ cm/s)',
    source_basis: 'Empirical low-flow microgravity flame extinction / oxygen-transport threshold.',
    citation_ids: ['cit_bass', 'cit_flex', 'cit_flamedesign', 'theory_ronney_1998'],
    assumptions: [
      'Requires BOTH gravity g < 0.01 Earth-g AND measured/specified bulk flow < 0.5 cm/s',
      'Unreported airflow MUST NOT be coerced to 0.0 cm/s',
    ],
    limitations: [
      'When airflow velocity is unreported (null), this model is NOT VALIDATED and produces no binary quiescent verdict.',
      'Ignores crew movement wakes, thruster impulses, and AC electric-field ionic convection.',
    ],
    valid_domain: {
      gravity_g: 'Governing regime: g < 0.01g microgravity',
      flow_velocity_cm_s: 'Requires explicit non-null bulk airflow measurement (cm/s)',
    },
  },
};

export function classifyModelApplicabilityLocal(
  modelId: string,
  params: {
    gravity_g: number;
    o2_pct: number;
    pressure_psi: number;
    flow_velocity_cm_s?: number | null;
    has_experimental_partial_g_data?: boolean;
  }
): { classification: ApplicabilityClassification; met: string[]; warnings: string[] } {
  const { gravity_g, o2_pct, pressure_psi, flow_velocity_cm_s = null, has_experimental_partial_g_data = false } = params;
  const po2Psi = oxygenPartialPressurePsi(pressure_psi, o2_pct);
  const met: string[] = [];
  const warnings: string[] = [];

  if (modelId === 'dalton_po2') {
    if (pressure_psi <= 0 || o2_pct < 0 || o2_pct > 100) {
      warnings.push(`Invalid thermodynamic input: P=${pressure_psi.toFixed(3)} psi, X_O2=${o2_pct.toFixed(2)}%.`);
      return { classification: 'not_validated', met, warnings };
    }
    met.push(`Ideal-gas mixture bounds satisfied (P=${pressure_psi.toFixed(2)} psi > 0, X_O2=${o2_pct.toFixed(1)}%).`);
    if (pressure_psi > 100) {
      warnings.push('Elevated pressure (>100 psi) may introduce minor non-ideal compressibility corrections.');
      return { classification: 'reduced_order_scaling', met, warnings };
    }
    return { classification: 'validated_in_regime', met, warnings };
  }

  if (modelId === 'oxygen_enhancement') {
    if (pressure_psi <= 0 || o2_pct <= 0 || o2_pct > 100) {
      warnings.push(`Invalid oxidizer state: P=${pressure_psi.toFixed(3)} psi, X_O2=${o2_pct.toFixed(2)}%.`);
      return { classification: 'not_validated', met, warnings };
    }
    if (o2_pct > 21.5 && po2Psi < ENHANCEMENT_REF_PO2_PSI) {
      const enh = oxygenEnhancementFactor(o2_pct, pressure_psi);
      warnings.push(
        `SCIENTIFIC REVIEW REQUIRED: O2 mole fraction (${o2_pct.toFixed(1)}%) exceeds 21% while P_O2 (${po2Psi.toFixed(3)} psi) < 3.087 psi, producing E < 1.0x (${enh.toFixed(3)}x). Reduced N2 thermal sink actually increases spread hazard relative to P_O2 alone.`
      );
      return { classification: 'requires_scientific_review', met, warnings };
    }
    if (po2Psi > 6.5 || o2_pct > 45 || pressure_psi < 5 || pressure_psi > 30) {
      warnings.push(`Target (${o2_pct.toFixed(1)}% O2, ${pressure_psi.toFixed(2)} psi) exits standard 15-45% O2 / 5-30 psi cabin screening bounds.`);
      return { classification: 'extrapolated_beyond_training_data', met, warnings };
    }
    met.push(`Cabin screening bounds satisfied (P_O2=${po2Psi.toFixed(2)} psi).`);
    return { classification: 'semi_empirical_approximation', met, warnings };
  }

  if (modelId === 'roper_flame_height') {
    if (gravity_g <= 0) {
      warnings.push('g <= 0g has zero buoyancy; buoyant Roper g^-0.25 scaling is NOT VALIDATED in quiescent 0g (uses 2.5x heuristic cap).');
      return { classification: 'not_validated', met, warnings };
    }
    if (gravity_g < 0.9) {
      if (!has_experimental_partial_g_data) {
        warnings.push(`Partial gravity (${gravity_g.toFixed(3)}g) is uncalibrated by NASA partial-g flight tests (0 flight runs; LUCI/FM2 remain planned).`);
      }
      met.push(`Positive buoyant g=${gravity_g.toFixed(3)}g enables formal g^-0.25 evaluation.`);
      return { classification: 'extrapolated_beyond_training_data', met, warnings };
    }
    if (gravity_g <= 1.1) {
      met.push(`Near-Earth buoyant gravity (g=${gravity_g.toFixed(3)}g).`);
      if (flow_velocity_cm_s !== null && flow_velocity_cm_s >= 10) {
        warnings.push(`Forced airflow (${flow_velocity_cm_s.toFixed(1)} cm/s >= 10 cm/s) violates pure natural-buoyancy Roper regime.`);
        return { classification: 'requires_scientific_review', met, warnings };
      }
      return { classification: 'reduced_order_scaling', met, warnings };
    }
    warnings.push(`Hypergravity (${gravity_g.toFixed(3)}g > 1.1g) lies outside 1g calibration.`);
    return { classification: 'extrapolated_beyond_training_data', met, warnings };
  }

  if (modelId === 'natural_convection') {
    if (gravity_g <= 0.005) {
      met.push(`Yields V_conv -> 0 m/s in microgravity (${gravity_g.toFixed(4)}g).`);
      warnings.push('Excludes forced ECLSS airflow and ACME electric-field ionic wind.');
      return { classification: 'reduced_order_scaling', met, warnings };
    }
    if (gravity_g < 0.9) {
      met.push(`Grashof velocity scale for g=${gravity_g.toFixed(3)}g with dT=500K, L=0.05m.`);
      warnings.push(`Partial gravity (${gravity_g.toFixed(3)}g) has 0 flight validation measurements in Pyros; omits forced ventilation.`);
      return { classification: 'extrapolated_beyond_training_data', met, warnings };
    }
    if (gravity_g <= 1.1) {
      met.push('Near-1g natural convection scale with dT=500K, beta=1/800 K^-1, L=0.05m.');
      return { classification: 'semi_empirical_approximation', met, warnings };
    }
    warnings.push(`Hypergravity (${gravity_g.toFixed(3)}g > 1.1g) exceeds standard 1g correlation range.`);
    return { classification: 'extrapolated_beyond_training_data', met, warnings };
  }

  if (modelId === 'buoyancy_grashof_ratio') {
    if (Math.abs(pressure_psi - 14.7) > 2.5) {
      const pCorr = Math.pow(pressure_psi / 14.7, 2);
      met.push(`1-parameter gravity ratio evaluated at g=${gravity_g.toFixed(3)}g.`);
      warnings.push(`Pressure ${pressure_psi.toFixed(2)} psi deviates >2.5 psi from 14.7 psi: density scaling shifts true Grashof number by (P/14.7)^2 = ${pCorr.toFixed(3)}x.`);
      return { classification: 'requires_scientific_review', met, warnings };
    }
    met.push(`Iso-pressure gravity ratio near 14.7 psi (P=${pressure_psi.toFixed(2)} psi).`);
    return { classification: 'reduced_order_scaling', met, warnings };
  }

  if (modelId === 'quiescent_extinction') {
    if (flow_velocity_cm_s === null || flow_velocity_cm_s === undefined || Number.isNaN(flow_velocity_cm_s)) {
      warnings.push('NOT VALIDATED: Airflow velocity is unreported (null). Never coerce missing airflow to 0.0 cm/s.');
      return { classification: 'not_validated', met, warnings };
    }
    if (gravity_g >= 0.01) {
      warnings.push(`Gravity (${gravity_g.toFixed(3)}g >= 0.01g) sustains buoyant convection; microgravity quiescent extinction check is non-governing.`);
      return { classification: 'not_validated', met, warnings };
    }
    met.push(`Microgravity (g=${gravity_g.toFixed(4)}g < 0.01g) with explicit airflow (${flow_velocity_cm_s.toFixed(2)} cm/s).`);
    return { classification: 'semi_empirical_approximation', met, warnings };
  }

  return { classification: 'not_validated', met, warnings: [`Unknown model: ${modelId}`] };
}

export function buildPhysicsModelsRegistrySpecLocal(params: {
  o2_pct: number;
  pressure_atm: number;
  gravity_g: number;
  airflow_cm_s?: number | null;
  tolerance_o2?: number;
  tolerance_atm?: number;
  earth_flame_height_mm?: number;
  has_experimental_partial_g_data?: boolean;
}): PhysicsModelsSpec {
  const {
    o2_pct,
    pressure_atm,
    gravity_g,
    airflow_cm_s = null,
    tolerance_o2 = 2.0,
    tolerance_atm = 0.05,
    earth_flame_height_mm = 30.0,
    has_experimental_partial_g_data = false,
  } = params;

  const pPsi = atmToPsi(pressure_atm);
  const pKpa = atmToKpa(pressure_atm);
  const po2Psi = Number(oxygenPartialPressurePsi(pPsi, o2_pct).toFixed(3));
  const po2Kpa = Number((po2Psi * PSI_TO_KPA).toFixed(2));
  const enh = Number(oxygenEnhancementFactor(o2_pct, pPsi).toFixed(3));
  const enhLo = Number(oxygenEnhancementFactor(Math.max(0, o2_pct - tolerance_o2), atmToPsi(Math.max(0.05, pressure_atm - tolerance_atm))).toFixed(3));
  const enhHi = Number(oxygenEnhancementFactor(Math.min(100, o2_pct + tolerance_o2), atmToPsi(pressure_atm + tolerance_atm)).toFixed(3));
  const [lfMm, roperConf] = flameHeightScaling(gravity_g, earth_flame_height_mm);
  const vConv = Number(naturalConvectionVelocity(gravity_g).toFixed(4));
  const grRatio = Number(buoyancyStrength(gravity_g).toFixed(4));
  const pDensityGr = Number((grRatio * Math.pow(pPsi / 14.7, 2)).toFixed(4));

  const hasAirflow = airflow_cm_s !== null && airflow_cm_s !== undefined && !Number.isNaN(Number(airflow_cm_s));
  const qCheck = hasAirflow ? quiescentExtinctionCheck(gravity_g, Number(airflow_cm_s)) : null;
  const qVal = qCheck ? (qCheck.quiescent_regime ? 1.0 : 0.0) : null;

  const makeModel = (
    modelId: string,
    inputs: { symbol: string; value: number | string | null; unit: string; alt?: string }[],
    substitutionTrace: string,
    outputValue: number | null,
    outputUnit: string,
    outputSecondary: string,
    sensitivityNote: string
  ): PhysicsModelSpecItem => {
    const meta = MODEL_META[modelId];
    const { classification, met, warnings } = classifyModelApplicabilityLocal(modelId, {
      gravity_g,
      o2_pct,
      pressure_psi: pPsi,
      flow_velocity_cm_s: hasAirflow ? Number(airflow_cm_s) : null,
      has_experimental_partial_g_data,
    });
    const overallMap: Record<ApplicabilityClassification, string> = {
      validated_in_regime: 'high_exact_law',
      semi_empirical_approximation: 'moderate_screening_trend',
      reduced_order_scaling: 'moderate_order_of_magnitude',
      extrapolated_beyond_training_data: 'low_uncalibrated_extrapolation',
      requires_scientific_review: 'requires_scientific_review',
      not_validated: 'indeterminate_or_not_validated',
    };
    return {
      id: modelId,
      model_id: modelId,
      name: meta.name,
      is_derived_estimate: true,
      is_simulation_or_theory: true,
      engine_version: PHYSICS_ENGINE_VERSION,
      equation: meta.equation,
      equation_latex: meta.equation_latex,
      substitution_trace: substitutionTrace,
      inputs,
      output: {
        value: outputValue,
        unit: outputUnit,
        secondary: outputSecondary,
        availability: outputValue !== null ? 'calculated' : 'missing_input_blocked',
      },
      theoretical_basis: meta.source_basis,
      source_basis: meta.source_basis,
      citation_ids: [...meta.citation_ids],
      assumptions: [...meta.assumptions],
      limitations: [...meta.limitations],
      applicability_limits: [...meta.limitations],
      valid_domain: { ...meta.valid_domain },
      applicability_classification: classification,
      applicability_label: APPLICABILITY_LABELS[classification],
      applicability_conditions_met: met,
      applicability_warnings: warnings,
      uncertainty: {
        measurement_uncertainty: 'Not reported in PSI/NTRS summary tables unless stated in specific row notes (never fabricated).',
        parameter_uncertainty:
          modelId === 'oxygen_enhancement'
            ? `Power-law propagation across +-${tolerance_o2.toFixed(1)}% O2 & +-${tolerance_atm.toFixed(3)} atm spans ${enhLo.toFixed(3)}x to ${enhHi.toFixed(3)}x.`
            : modelId === 'dalton_po2'
              ? `Exact linear sensitivity: +-${tolerance_o2.toFixed(1)}% O2 shifts P_O2 by +-${Math.abs((pPsi * tolerance_o2) / 100).toFixed(3)} psi.`
              : 'Assumes canonical laboratory scaling parameters (L_f,1g = 30.0 mm, dT = 500 K, beta = 1/800 K^-1, L = 0.05 m).',
        model_form_uncertainty: meta.limitations[0],
        regime_extrapolation_uncertainty:
          gravity_g > 0.005 && gravity_g < 0.9 && modelId !== 'dalton_po2'
            ? 'Zero partial-gravity (0.165g lunar / 0.38g Mars) flight combustion measurements exist in Pyros; partial-g outputs are uncalibrated.'
            : 'Subject to chamber confinement, radiative loss, and diluent assumptions.',
        missing_data_uncertainty:
          !hasAirflow && ['quiescent_extinction', 'natural_convection', 'roper_flame_height'].includes(modelId)
            ? 'airflow_cm_s (NOT_REPORTED — preserved as null)'
            : 'All formula inputs supplied explicitly (material/diluent excluded).',
        overall_confidence: overallMap[classification],
        baseline_value_computed: outputValue,
      },
      sensitivity_note: sensitivityNote,
    };
  };

  const models: PhysicsModelSpecItem[] = [
    makeModel(
      'dalton_po2',
      [
        { symbol: 'P_total', value: Number(pPsi.toFixed(3)), unit: 'psi', alt: `${pressure_atm.toFixed(3)} atm / ${pKpa.toFixed(1)} kPa` },
        { symbol: 'X_O2', value: Number(o2_pct.toFixed(2)), unit: '% O2' },
      ],
      `P_O2 = ${pPsi.toFixed(3)} psi * (${o2_pct.toFixed(2)}% / 100) = ${po2Psi.toFixed(3)} psi (${po2Kpa.toFixed(2)} kPa)`,
      po2Psi,
      'psi',
      `${po2Kpa.toFixed(1)} kPa (Earth sea-level baseline = 3.087 psi)`,
      `Linear in P_total and X_O2 (+-${tolerance_o2.toFixed(1)}% O2 shifts P_O2 by +-${Math.abs((pPsi * tolerance_o2) / 100).toFixed(3)} psi).`
    ),
    makeModel(
      'oxygen_enhancement',
      [
        { symbol: 'P_O2', value: po2Psi, unit: 'psi' },
        { symbol: 'P_O2_ref', value: ENHANCEMENT_REF_PO2_PSI, unit: 'psi (Earth 14.7 psi x 21% O2)' },
      ],
      `E = (${po2Psi.toFixed(3)} / 3.087)^1.4 = ${enh.toFixed(3)}x  [window span: ${enhLo.toFixed(3)}x .. ${enhHi.toFixed(3)}x]`,
      enh,
      'dimensionless x',
      `Sensitivity (+-${tolerance_o2.toFixed(1)}% O2, +-${tolerance_atm.toFixed(2)} atm): ${enhLo.toFixed(2)}x - ${enhHi.toFixed(2)}x; review required if E < 1.0x at >21% O2`,
      `Across +-${tolerance_o2.toFixed(1)}% O2 and +-${tolerance_atm.toFixed(2)} atm perturbations, index spans ${enhLo.toFixed(2)}x to ${enhHi.toFixed(2)}x.`
    ),
    makeModel(
      'roper_flame_height',
      [
        { symbol: 'g', value: Number(gravity_g.toFixed(4)), unit: 'Earth-g' },
        { symbol: 'L_f,1g', value: earth_flame_height_mm, unit: 'mm (nominal 1g ref)' },
      ],
      gravity_g <= 0
        ? `L_f(0g) = ${earth_flame_height_mm.toFixed(1)} * 2.5 [heuristic clamp] = ${lfMm.toFixed(1)} mm (conf=${roperConf.toFixed(2)})`
        : `L_f(${gravity_g.toFixed(3)}g) = ${earth_flame_height_mm.toFixed(1)} * min(3.0, max(1.0, max(0.01, ${gravity_g.toFixed(3)})^-0.25)) = ${lfMm.toFixed(1)} mm`,
      lfMm,
      'mm',
      `Scale = ${(lfMm / earth_flame_height_mm).toFixed(2)}x vs 30.0 mm 1g baseline; heuristic confidence = ${roperConf.toFixed(2)}`,
      '0.38g Mars -> 38.2 mm; 0.165g Moon -> 47.0 mm; 0g -> 75.0 mm heuristic cap (0 partial-g flight runs in Pyros).'
    ),
    makeModel(
      'natural_convection',
      [
        { symbol: 'g', value: Number(gravity_g.toFixed(4)), unit: 'Earth-g' },
        { symbol: 'beta', value: 0.00125, unit: 'K^-1 (1/800)' },
        { symbol: 'dT', value: 500, unit: 'K' },
        { symbol: 'L', value: 0.05, unit: 'm' },
      ],
      `V_conv = sqrt(max(0, ${gravity_g.toFixed(3)} * 9.81 * (1/800) * 500 * 0.05)) = ${vConv.toFixed(4)} m/s (${(vConv * 100).toFixed(2)} cm/s)`,
      vConv,
      'm/s',
      `${(vConv * 100).toFixed(2)} cm/s buoyant plume velocity scale (forced airflow & ionic wind omitted)`,
      'Scales as sqrt(g): 1g -> 0.5536 m/s; 0.38g Mars -> 0.3413 m/s; 0.165g Moon -> 0.2249 m/s; 0g -> 0.0000 m/s.'
    ),
    makeModel(
      'buoyancy_grashof_ratio',
      [
        { symbol: 'g', value: Number(gravity_g.toFixed(4)), unit: 'Earth-g' },
        { symbol: 'P_total', value: Number(pPsi.toFixed(2)), unit: 'psi (density P^2 check)' },
      ],
      `Gr_g / Gr_1g [fixed property] = ${grRatio.toFixed(4)}; density-corrected (P/14.7)^2 check = ${pDensityGr.toFixed(4)}`,
      grRatio,
      'dimensionless ratio vs 1g',
      `Fixed-property g-ratio = ${grRatio.toFixed(3)}x; ideal-gas density-adjusted Grashof ratio = ${pDensityGr.toFixed(3)}x`,
      'Linear in g at constant properties, but quadratic in P ((P/14.7)^2) when hypobaric or hyperbaric gas density varies.'
    ),
    makeModel(
      'quiescent_extinction',
      [
        { symbol: 'g', value: Number(gravity_g.toFixed(4)), unit: 'Earth-g' },
        { symbol: 'u_airflow', value: hasAirflow ? Number(airflow_cm_s) : null, unit: hasAirflow ? 'cm/s' : 'NOT_REPORTED' },
      ],
      !hasAirflow
        ? `BLOCKED: g=${gravity_g.toFixed(4)}g, u_airflow=NOT_REPORTED (null) -> cannot classify without coercing null to 0.0 cm/s`
        : `Quiescent = (${gravity_g.toFixed(4)} < 0.01) AND (${Number(airflow_cm_s).toFixed(2)} < 0.5 cm/s) -> ${qCheck?.quiescent_regime}`,
      qVal,
      qVal !== null ? 'boolean indicator (1=quiescent, 0=convective)' : 'unavailable',
      qCheck ? `${qCheck.extinction_risk} (quiescent_regime=${qCheck.quiescent_regime})` : 'NOT_VALIDATED — Airflow velocity unreported (null)',
      qCheck ? qCheck.guidance : 'Provide explicit bulk airflow_cm_s (0.0 only for documented quiescent tests) to evaluate.'
    ),
  ];

  return {
    is_derived_estimate: true,
    engine_version: PHYSICS_ENGINE_VERSION,
    models_count: models.length,
    applicability_classifications: [...APPLICABILITY_CLASSIFICATIONS],
    disclaimer: 'Theoretical/model-derived outputs ONLY — never substitute for NASA experimental combustion measurements or claim NASA-STD-6001 compliance.',
    models,
  };
}
