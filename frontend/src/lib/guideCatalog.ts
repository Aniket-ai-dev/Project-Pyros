export type GuideSectionId =
  | 'quickstart'
  | 'portal'
  | 'station'
  | 'mars'
  | 'rover'
  | 'moon'
  | 'combustion'
  | 'oxygen-map'
  | 'archives'
  | 'shortcuts';

export type GuideAnimationKind =
  | 'gravity-flames'
  | 'portal-workflow'
  | 'exterior-interior'
  | 'hypoxic-vent'
  | 'rover-fault-timeline'
  | 'lunar-power-grid'
  | 'cfd-solver-flow'
  | 'oxygen-quadrant'
  | 'archives-graph'
  | 'navigation-gestures';

export type GuidePhase = 'exterior' | 'interior' | 'any';
export type GuideLevel = 'beginner' | 'intermediate' | 'advanced';

export interface GuideWorkflowStep {
  step: number;
  title: string;
  level: GuideLevel;
  action: string;
  result: string;
}

export interface GuideControlItem {
  id: string;
  name: string;
  uiLocation: string;
  level: GuideLevel;
  controlType:
    | 'Button'
    | 'Slider'
    | 'Tabs'
    | 'Viewpoints'
    | 'Mode Switch'
    | 'Plot / Canvas'
    | 'Input / Filter'
    | 'Shortcut'
    | 'Workbench';
  whatToDo: string;
  whatItDoes: string;
  tryThis?: string;
  spotlightSelector?: string;
  activateSelector?: string;
  requiredPhase?: GuidePhase;
}

export interface GuideTourStep {
  id: string;
  title: string;
  badge: string;
  level: GuideLevel;
  targetSelector: string;
  fallbackSelector?: string;
  activateSelector?: string;
  ensureHudOpenSelector?: string;
  requiredPhase?: GuidePhase;
  whatToDo: string;
  whatItDoes: string;
  placement?: 'top' | 'bottom' | 'left' | 'right' | 'center';
}

export interface GuideDeepDiveItem {
  title: string;
  badge: string;
  summary: string;
  technicalDetails: string[];
}

export interface GuideFormulaItem {
  name: string;
  formula: string;
  plainMeaning: string;
}

export interface GuideGlossaryItem {
  term: string;
  shortTag: string;
  plainExplanation: string;
}

export interface GuideSection {
  id: GuideSectionId;
  order: number;
  navLabel: string;
  code: string;
  title: string;
  subtitle: string;
  routeHref?: string;
  routeLabel?: string;
  animationKind: GuideAnimationKind;
  beginnerOverview: string;
  whatYouLearn: string[];
  workflowSteps: GuideWorkflowStep[];
  controls: GuideControlItem[];
  deepDive: GuideDeepDiveItem[];
  tourSteps: GuideTourStep[];
  formulas?: GuideFormulaItem[];
  shortcuts?: { keys: string[]; action: string }[];
  keywords: string[];
}

export const BEGINNER_GLOSSARY: GuideGlossaryItem[] = [
  {
    term: 'Microgravity (0.00 g)',
    shortTag: 'ISS ORBIT',
    plainExplanation:
      'Orbital freefall where hot gases no longer rise by buoyancy. Diffusion flames turn into calm blue spherical shells fed radially by molecular diffusion and forced HVAC ventilation.',
  },
  {
    term: 'Partial Gravity (0.165g / 0.38g)',
    shortTag: 'MOON & MARS',
    plainExplanation:
      'Lunar (0.165g) and Martian (0.38g) gravity restore partial buoyancy. Convection slows down (proportional to sqrt(g)), extending flames axially under Roper scaling while zero actual lunar/Martian flight fire datasets exist yet.',
  },
  {
    term: 'ECLSS (Life Support)',
    shortTag: 'CABIN AIR',
    plainExplanation:
      'Environmental Control and Life Support System — governs cabin O2 fraction, nitrogen diluent, total pressure (101.3 kPa nominal), louver aperture, and turbine mass flow.',
  },
  {
    term: 'Oxygen Partial Pressure (pO2)',
    shortTag: 'DALTON LAW',
    plainExplanation:
      'pO2 = P_total × (O2% / 100). Flammability scales far more closely with pO2 and diluent heat capacity than O2% alone (Earth baseline = 3.087 psi / 21.3 kPa).',
  },
  {
    term: 'Limiting Oxygen Index (LOI)',
    shortTag: 'EXTINCTION',
    plainExplanation:
      'The minimum oxygen threshold needed to sustain combustion (~17.5% nominal solid reference; <14% hypoxic extinction in CFD Lab). Dropping below LOI or venting to Mars/Moon ambient snuffs fire.',
  },
  {
    term: 'NASA-STD-6001B Divergence',
    shortTag: 'SAFETY GAP',
    plainExplanation:
      'Materials passing Earth 1g upward flame-spread screening (Test 1) can burn faster or at lower O2 in low-speed 0g orbital airflows (verified by BASS-II, Saffire, and SoFIE-GEL).',
  },
  {
    term: 'Warm Electronics Box (WEB)',
    shortTag: 'ROVER BAY',
    plainExplanation:
      'Sealed, insulated 28V avionics bay inside Mars rovers. Martian dust insulates external cooling radiators, causing MOSFET junction runaway, micro-arcing, polymer fire, and 40A contactor trip.',
  },
  {
    term: 'Ironbow FLIR Thermal Shader',
    shortTag: 'HEAT MAP',
    plainExplanation:
      'False-color infrared mapping (20°C purple/blue to 210+°C bright yellow/white) visualizing PCB heat localization and radiator degradation inside the rover.',
  },
  {
    term: 'Cool Flames (FLEX / CFI / CFI-G)',
    shortTag: 'LOW-TEMP',
    plainExplanation:
      'Invisible, low-temperature (~500–800 K) chemical oxidation regimes observed after visible soot flames appear to extinguish in microgravity.',
  },
  {
    term: '6-Bucket Reconciliation',
    shortTag: 'DATA AUDIT',
    plainExplanation:
      'Mutually exclusive Evidence Map partition: Exact + Close + O2-only + Pressure-only + Missing-both + Outside always sums strictly to 2,055 experimental runs without double-counting.',
  },
  {
    term: '8-Check Comparability Gate',
    shortTag: 'RESIDUAL GUARD',
    plainExplanation:
      'Strict scientific gate blocking invalid numerical residuals whenever an experiment and simulation differ in gravity regime (e.g. 0g vs 0.165g), fuel phase, geometry, or unreported axes.',
  },
  {
    term: 'Grashof, Rayleigh, Péclet & Froude',
    shortTag: 'CFD NUMBERS',
    plainExplanation:
      'Dimensionless numbers comparing buoyancy vs viscosity (Gr), convective instability (Ra), forced advection vs thermal diffusion (Pe), and inertia vs gravity (Fr).',
  },
];

export const GUIDE_SECTIONS: GuideSection[] = [
  {
    id: 'quickstart',
    order: 1,
    navLabel: 'Start Here',
    code: 'GUIDE-00 // COMPLETE ORIENTATION',
    title: 'Welcome to Project Pyros',
    subtitle: 'From beginner orientation to advanced aerospace research & physics workflows',
    routeHref: '/',
    routeLabel: 'Open Home Portal',
    animationKind: 'gravity-flames',
    beginnerOverview:
      'Project Pyros bridges real NASA Physical Sciences Informatics (PSI) & NTRS microgravity combustion research (22 curated investigations, 2,055 individual experimental runs, 2,107 total records) with 5 interactive 3D WebGL/WebGPU simulations and an empirical Evidence Map. Beginners can explore safely by toggling presets, while engineers and researchers can inspect Navier-Stokes voxel slices, 8-check comparability gates, 7-parameter OAT sensitivity sweeps, and Scenario Intelligence.',
    whatYouLearn: [
      'How zero-gravity (0.00g), lunar (0.165g), Martian (0.38g), and Earth (1.00g) gravity transform flame shape and convective velocity.',
      'How to operate every 3D spacecraft exterior-to-interior sequence, viewpoint camera, HUD tab, and diagnostic mode.',
      'How to validate habitat atmospheres (ISS, Exploration 30–34% O2, Spacesuit 100% O2) against empirical NASA runs without fabricating partial-g data.',
      'How to cross-handoff conditions between the Oxygen Evidence Map, 22-Mission Archive, and live 3D simulators.',
    ],
    workflowSteps: [
      {
        step: 1,
        title: 'Choose an Environment (Portal or Topbar)',
        level: 'beginner',
        action: 'Pick 01–05 on the Home Portal (or press keys 1–5) and click Launch Simulation—or switch directly using the top bar on any simulation page.',
        result: 'Opens the 3D WebGL simulation or the /oxygen-map analytical workstation.',
      },
      {
        step: 2,
        title: 'Master Exterior Entry & Viewport Controls',
        level: 'beginner',
        action: 'On /station and /rover, orbit the 3D GLB model first, then click SIMULATE to fly inside. Drag to orbit, scroll to zoom, WASD + Space/Shift to fly, or click bottom viewpoint pills.',
        result: 'Frames hardware up close without getting lost; Reset Camera restores framing anytime.',
      },
      {
        step: 3,
        title: 'Test Scenarios, Faults & CFD Solvers',
        level: 'intermediate',
        action: 'Vary O2% and artificial gravity in /station, vent test cells in /mars & /moon, scrub 7 fault stages + FLIR in /rover, and press 1–6 or probe the 2D voxel slice in /combustion.',
        result: 'Visualizes flame morphology changes, thermal runaway, hypoxic extinction, and hydrodynamic readouts live.',
      },
      {
        step: 4,
        title: 'Audit Against NASA Data & Handoff',
        level: 'advanced',
        action: 'Use /oxygen-map, 22 NASA Missions Archive, Scenario SI, and the 6-Step Criteria Audit to check empirical support, 8-check residual gates, and export CSV/JSON/MD reports.',
        result: 'Links 3D visualizations directly to verifiable NASA flight provenance and SHA-256 report manifests.',
      },
    ],
    controls: [
      {
        id: 'qs-guide-btn',
        name: 'Global Guide Button (#btn-platform-guide)',
        uiLocation: 'Top-right header on every page',
        level: 'beginner',
        controlType: 'Button',
        whatToDo: 'Click Guide anytime to open this handbook pre-focused on your active route, or switch sections on the left.',
        whatItDoes: 'Gives immediate access to beginner guides, full control directories, advanced engineering specs, and the Live Screen Tour.',
        spotlightSelector: '#btn-platform-guide',
      },
      {
        id: 'qs-topbar-routes',
        name: 'Simulation Route Switcher',
        uiLocation: 'Center of SimulationTopBar on all 6 lab pages',
        level: 'beginner',
        controlType: 'Tabs',
        whatToDo: 'Click Orbital, Mars, Rover, Moon, Physics Lab, or Oxygen Map—or click the Project Pyros patch logo on the left to go Home.',
        whatItDoes: 'Navigates cleanly between every 3D scene and the Evidence Map.',
        spotlightSelector: '.topbar-nav-links',
      },
      {
        id: 'qs-controls-popover',
        name: 'Quick Controls Popover (H / ?)',
        uiLocation: 'Top-right utility bar in simulation views',
        level: 'beginner',
        controlType: 'Shortcut',
        whatToDo: 'Press H or ? (or click Controls) inside any 3D simulation.',
        whatItDoes: 'Displays a quick overlay of route-specific mouse and keyboard hotkeys.',
      },
      {
        id: 'qs-handoff-bridge',
        name: 'Cross-App Evidence Handoff Banner',
        uiLocation: 'Top-right floating banner after launching from /oxygen-map',
        level: 'advanced',
        controlType: 'Workbench',
        whatToDo: 'When arriving at a simulator from Oxygen Map, toggle between applying Experimental Run Conditions vs Target Habitat Scenario.',
        whatItDoes: 'Pushes exact NASA record O2/pressure/gravity/fuel or habitat targets into the 3D scene via sessionStorage without mutating original records.',
      },
    ],
    deepDive: [
      {
        title: 'Strict Scientific Separation & Zero-Placeholder Rule',
        badge: 'DATA INTEGRITY',
        summary: 'Project Pyros never blurs empirical flight test measurements with model extrapolations or planned mission placeholders.',
        technicalDetails: [
          'Unreported measurements in NASA PSI CSV / NTRS records stay explicit null (rendered as "Not reported"), never coerced to 0 or 14.7 psi.',
          'Planned lunar campaigns (LUCI, FM2) are flagged is_planned_no_data = True with 0 executed flight data points.',
          'All derived physics estimates (Dalton pO2, O2 Enhancement E, Roper Lf, Grashof velocity) carry explicit applicability tiers and uncertainty caveats.',
        ],
      },
      {
        title: 'Offline Resilience & Embedded Physics Parity',
        badge: 'ZERO-DOWNTIME ARCHITECTURE',
        summary: 'Every 3D lab, Evidence Map calculation, Scenario SI fallback, and 22-mission archive works instantaneously even if the external FastAPI server is offline.',
        technicalDetails: [
          'Client-side oxygenEvidenceMap.ts mirrors backend evidence_map.py parity (verified by automated tests across 2,107 snapshot points).',
          'NASADataService probes /health with graceful cold-start handling and deterministic NASA embedded synthesis fallback.',
        ],
      },
    ],
    tourSteps: [
      {
        id: 'qs-t1',
        title: 'Select Any Simulation Environment',
        badge: 'ORIENTATION // STEP 1',
        level: 'beginner',
        targetSelector: '.term-env-list',
        whatToDo: 'Click any environment (01 Station through 05 CFD Flame Solver) or press keys 1–5.',
        whatItDoes: 'Previews its gravity regime, atmosphere, and solver capabilities on the right.',
        placement: 'right',
      },
      {
        id: 'qs-t2',
        title: 'Launch 3D Simulation or Open Flight Archive',
        badge: 'ORIENTATION // STEP 2',
        level: 'beginner',
        targetSelector: '.term-action-row',
        whatToDo: 'Click Launch Simulation to open the 3D lab, or Browse Flight Archive to inspect 22 NASA investigations.',
        whatItDoes: 'Enters interactive WebGL/WebGPU simulation or opens searchable NASA dossiers.',
        placement: 'top',
      },
      {
        id: 'qs-t3',
        title: 'Open Evidence Map, Science Missions & Guide',
        badge: 'ORIENTATION // STEP 3',
        level: 'intermediate',
        targetSelector: '.term-header-nav',
        whatToDo: 'Explore Oxygen Map (2,107 records), Science Missions (6-step audit), Sources (11 portals), Engine Diagnostics, or Guide.',
        whatItDoes: 'Connects visual simulations to verifiable empirical datasets and documentation.',
        placement: 'bottom',
      },
    ],
    keywords: ['beginner', 'start', 'overview', 'orientation', 'advanced', 'handoff', 'integrity', 'basics'],
  },
  {
    id: 'portal',
    order: 2,
    navLabel: 'Mission Portal (/)',
    code: 'ENV-00 // HOME TERMINAL',
    title: 'Mission Command Portal',
    subtitle: 'Central launch terminal, API diagnostics, 22-mission archive, and NASA audit gateway',
    routeHref: '/',
    routeLabel: 'Open Home Portal',
    animationKind: 'portal-workflow',
    beginnerOverview:
      'The Mission Command Portal (/) is your master control board. Select any of the 5 simulation environments on the left rail, inspect its baseline gravity/atmosphere specs at the bottom, launch directly into 3D, or open the 22-NASA-mission archive, 6-step Criteria Audit, 11 Official Sources, and Oxygen Map from the top header.',
    whatYouLearn: [
      'How to navigate all 5 simulation environments with mouse clicks, Arrow keys, or number keys 1–5.',
      'How to verify live backend API connectivity vs Embedded Physics mode via the Engine Diagnostics popover.',
      'How to launch historical NASA investigations directly from the Flight Archive into the ISS 3D lab.',
    ],
    workflowSteps: [
      {
        step: 1,
        title: 'Inspect Environments 01–05',
        level: 'beginner',
        action: 'Click cards 01–05 on the left rail (or press keys 1–5 / ArrowUp / ArrowDown).',
        result: 'Switches the preview artwork/schematic, capability tags, launch target, and 4 bottom telemetry cards.',
      },
      {
        step: 2,
        title: 'Launch Simulation or Flight Archive',
        level: 'beginner',
        action: 'Click the green Launch button to open the 3D scene, or click Browse Flight Archive to inspect 22 NASA datasets.',
        result: 'Inside the Flight Archive, you can even queue any NASA investigation directly into /station.',
      },
      {
        step: 3,
        title: 'Open Verification & Data Tools',
        level: 'advanced',
        action: 'Use the header buttons: Engine Status (re-probe /health), Oxygen Map, Science Missions (6-step criteria audit), Sources (11 NASA portals + NTRS citations), and Guide.',
        result: 'Provides full scientific auditability and instant cross-navigation.',
      },
    ],
    controls: [
      {
        id: 'portal-rail',
        name: 'Environment Selector Rail (01–05)',
        uiLocation: 'Left panel (.term-env-list)',
        level: 'beginner',
        controlType: 'Tabs',
        whatToDo: 'Click any row (Station, Mars, Rover, Moon, Flame Solver) or press number keys 1–5 or Arrow keys.',
        whatItDoes: 'Updates the active preview stage, launch link, and bottom telemetry specification strip.',
        tryThis: 'Press keys 1 through 5 sequentially to compare gravity regimes from 0.00g to 2.55g.',
        spotlightSelector: '.term-env-list',
      },
      {
        id: 'portal-launch',
        name: 'Launch Simulation CTA',
        uiLocation: 'Center-bottom action bar',
        level: 'beginner',
        controlType: 'Button',
        whatToDo: 'Click Launch Orbital / Mars / Rover / Lunar / Multi-Gravity Simulation.',
        whatItDoes: 'Navigates to the selected interactive 3D route.',
        spotlightSelector: '.term-btn-launch',
      },
      {
        id: 'portal-archive',
        name: 'Browse Flight Archive (22 NASA Missions)',
        uiLocation: 'Next to Launch button',
        level: 'intermediate',
        controlType: 'Button',
        whatToDo: 'Click Browse Flight Archive to filter by Pillar, Fuel Type, Hardware, and open side-by-side mission comparisons.',
        whatItDoes: 'Opens InvestigationExplorer with full sensor tables, within-investigation variables, and "Launch in Station".',
        spotlightSelector: '.term-btn-archive',
      },
      {
        id: 'portal-telemetry',
        name: 'Technical Telemetry Spec Bar',
        uiLocation: 'Bottom right row',
        level: 'beginner',
        controlType: 'Plot / Canvas',
        whatToDo: 'Review Gravity Regime, Atmosphere, Total Pressure, and Solver Pipeline.',
        whatItDoes: 'Displays the exact operating envelope of the selected simulation environment.',
        spotlightSelector: '.term-telemetry-bar',
      },
      {
        id: 'portal-status-popover',
        name: 'Engine Diagnostics Popover (Embedded Physics / API)',
        uiLocation: 'Top header (first pill button)',
        level: 'advanced',
        controlType: 'Button',
        whatToDo: 'Click the status button to inspect Local CFD vs Live NASA PSI API state and click "Re-probe /health endpoint".',
        whatItDoes: 'Confirms live Render/localhost FastAPI connection or active embedded parity mode without blocking UI.',
        spotlightSelector: '.term-header-nav > button:first-child',
      },
      {
        id: 'portal-oxmap-audit-sources',
        name: 'Oxygen Map, Science Missions & Sources Buttons',
        uiLocation: 'Top header bar',
        level: 'intermediate',
        controlType: 'Button',
        whatToDo: 'Click Oxygen Map (/oxygen-map), Science Missions (6-step NASA Space Apps Criteria Audit), or Sources (11 NASA portals & NTRS search).',
        whatItDoes: 'Opens the empirical data workbench, evaluator verification tour, and canonical NASA documentation library.',
        spotlightSelector: '.term-header-nav',
      },
    ],
    deepDive: [
      {
        title: 'Platform Telemetry & Gravity Envelope',
        badge: 'PORTAL SPECS',
        summary: 'The portal statistics strip tracks 5 interactive 3D environments, 22 NASA PSI datasets, and a -1.22g to +2.55g CFD solver envelope.',
        technicalDetails: [
          'SupersonicLaunchLoader runs a WebGL2 dual-pass optical shockwave & FBM smoke shader on first session (skip anytime with Skip / Esc).',
          'Global hotkeys 1–5 automatically disable themselves when any modal (Explorer, Audit, Sources, or Guide) or text field is active.',
        ],
      },
    ],
    tourSteps: [
      {
        id: 'pt-1',
        title: 'Select Environment (Keys 1–5)',
        badge: 'PORTAL // RAIL',
        level: 'beginner',
        targetSelector: '.term-env-list',
        whatToDo: 'Click any of the 5 environments (Station, Mars, Rover, Moon, CFD Solver) or press keys 1–5.',
        whatItDoes: 'Switches the selected environment preview and updates all telemetry cards.',
        placement: 'right',
      },
      {
        id: 'pt-2',
        title: 'Review Specs & Capabilities',
        badge: 'PORTAL // PREVIEW',
        level: 'beginner',
        targetSelector: '.term-feature-panel',
        whatToDo: 'Inspect the capability pills and schematic preview for your selected simulation.',
        whatItDoes: 'Shows what instruments, lighting modes, and physics solvers await inside.',
        placement: 'left',
      },
      {
        id: 'pt-3',
        title: 'Launch Simulation or 22-Mission Archive',
        badge: 'PORTAL // ACTIONS',
        level: 'beginner',
        targetSelector: '.term-action-row',
        whatToDo: 'Click Launch Simulation to open the 3D scene, or Browse Flight Archive to inspect 22 NASA dossiers.',
        whatItDoes: 'Transitions straight into 3D or opens the NASA PSI Archive explorer.',
        placement: 'top',
      },
      {
        id: 'pt-4',
        title: 'Check Gravity, Atmosphere & Pipeline Specs',
        badge: 'PORTAL // TELEMETRY',
        level: 'intermediate',
        targetSelector: '.term-telemetry-bar',
        whatToDo: 'Compare Gravity, Atmosphere, Pressure, and Solver Pipeline metrics across environments.',
        whatItDoes: 'Gives exact baseline physical parameters prior to launch.',
        placement: 'top',
      },
      {
        id: 'pt-5',
        title: 'Diagnostics, Oxygen Map, Audit & Sources',
        badge: 'PORTAL // HEADER TOOLS',
        level: 'advanced',
        targetSelector: '.term-header-nav',
        whatToDo: 'Click Engine Status to re-probe /health, open Oxygen Map, launch Science Missions (6-step audit), or search 11 Sources.',
        whatItDoes: 'Provides direct access to backend health, empirical datasets, and official NASA links.',
        placement: 'bottom',
      },
    ],
    shortcuts: [
      { keys: ['1', '–', '5'], action: 'Select environment 01–05' },
      { keys: ['↑', '↓'], action: 'Navigate environment list' },
      { keys: ['Esc'], action: 'Close active modal or guide' },
    ],
    keywords: ['home', 'portal', 'launch', 'archive', 'sources', 'science missions', 'health', 'diagnostics', 'supersonic'],
  },
  {
    id: 'station',
    order: 3,
    navLabel: '01 ISS Orbital Lab',
    code: 'ENV-01 // ISS DESTINY & COLUMBUS',
    title: 'Orbital Research Laboratory',
    subtitle: 'Orbit ISS exterior, enter Destiny/Columbus, modulate ECLSS O2, gravity, benchmarks & Scenario SI',
    routeHref: '/station',
    routeLabel: 'Open Station Lab',
    animationKind: 'exterior-interior',
    beginnerOverview:
      'Starts outside the International Space Station orbiting Earth (iss_international_space_station.glb). Click SIMULATE to fly inside Destiny & Columbus modules. Inside, operate the full 4-tab ECLSS Console: modulate cabin Oxygen (0–100%), Artificial Gravity (0–2g), floating payloads, lighting modes, load 22 NASA flight presets, inspect the Roper Scaling curve, and run natural-language Scenario SI analysis.',
    whatYouLearn: [
      'Exterior orbital inspection, progress loader, fallback entry, and smooth fly-in via SIMULATE.',
      'All 5 interior camera viewpoints (Corridor, Glovebox MSG, Flame Rig, ECLSS Louvers, Crew Hatch) + 6-DOF flight.',
      'How Tab 1 (Atmosphere) links O2%, pO2, N2/Ar donut, louver aperture, turbine RPM, payload physics, and RED ALERT lighting.',
      'How Tab 2 (Missions), Tab 3 (Combustion Roper Engine), and Tab 4 (Scenario SI -> SIMULATE SCENARIO) connect NASA data to live 3D.',
    ],
    workflowSteps: [
      {
        step: 1,
        title: 'Orbit Exterior & Click SIMULATE',
        level: 'beginner',
        action: 'Drag around the orbiting 3D ISS above Earth’s Rayleigh atmosphere, wait for model load, and click SIMULATE (or "Open Interior Lab →" fallback if needed).',
        result: 'Flies toward Destiny/Columbus, fades smoothly, and unveils the pressurized interior lab.',
      },
      {
        step: 2,
        title: 'Frame Key Hardware with Viewpoints or WASD',
        level: 'beginner',
        action: 'Click Flame Rig or Glovebox MSG on the bottom strip, or fly freely with W/A/S/D + Space/Shift and click flames/louvers in 3D.',
        result: 'Frames the Microgravity Science Glovebox (MSG), spherical flame rig, or ventilation louvers.',
      },
      {
        step: 3,
        title: 'Control ECLSS O2, Gravity, Payloads & Lighting (Tab 1)',
        level: 'intermediate',
        action: 'Test O2 presets (0% Vac, 11% Hyp, 21% Air, 32% EVA, 100% O2) or the 5-bar chart; slide Centrifugal Gravity (0–2g); click Impulse / Reset Objects; toggle Daylight / Night.',
        result: 'Updates N2/O2/Ar donut, louver degrees, turbine RPM, floating physics props, and flame shape live.',
      },
      {
        step: 4,
        title: 'Run Flight Benchmarks, Roper Engine & Scenario SI (Tabs 2–4)',
        level: 'advanced',
        action: 'Load curated missions (Saffire-I, BASS-II, FLEX-2, Artemis, Skylab) in Missions tab, sweep Roper bounds in Combustion tab, or enter a prompt in Scenario SI and click Analyze Scenario → SIMULATE SCENARIO.',
        result: 'Injects real NASA or AI-extracted (g, O2%, psi) conditions straight into the 3D station and opens docked Archive controls.',
      },
    ],
    controls: [
      {
        id: 'st-simulate',
        name: 'SIMULATE Button & Model Progress / Fallback',
        uiLocation: 'Exterior arrival overlay (#btn-station-simulate)',
        level: 'beginner',
        controlType: 'Button',
        whatToDo: 'Orbit the 3D ISS, watch the GLB loader reach 100%, then click SIMULATE (or Retry / Open Interior Lab if offline).',
        whatItDoes: 'Triggers the automated approach fly-in sequence into Destiny & Columbus modules.',
        spotlightSelector: '#btn-station-simulate',
        requiredPhase: 'exterior',
      },
      {
        id: 'st-viewpoints',
        name: '5 Laboratory Camera Viewpoints',
        uiLocation: 'Bottom center strip (.viewpoint-strip)',
        level: 'beginner',
        controlType: 'Viewpoints',
        whatToDo: 'Click Corridor, Glovebox MSG, Flame Rig, ECLSS Louvers, or Crew Hatch.',
        whatItDoes: 'Smoothly transitions camera position and look-at target inside the station module.',
        spotlightSelector: '.viewpoint-strip',
        requiredPhase: 'interior',
      },
      {
        id: 'st-o2-controls',
        name: 'Tab 1 — Oxygen Slider, 5 Presets & 5-Bar Selector',
        uiLocation: 'Left HUD → Atmosphere tab (#slider-station-oxygen)',
        level: 'beginner',
        controlType: 'Slider',
        whatToDo: 'Drag Oxygen fraction (0–100%), click preset pills (0% Vac to 100% O2), or click any vertical bar in the 5-bar chart.',
        whatItDoes: 'Updates Cabin O2 KPI, N2/O2/Ar SVG donut, pO2, Phi oxidizer index, LOI margin vs 17.5%, Louver deg, Turbine RPM, O2 mass flow, and emergency alert banners.',
        tryThis: 'Click 11% Hyp or drag below 10% O2 to trigger the automatic RED ALERT emergency cabin lighting.',
        spotlightSelector: '#slider-station-oxygen',
        activateSelector: '[data-tab="tab-atmosphere"]',
        requiredPhase: 'interior',
      },
      {
        id: 'st-gravity-payloads',
        name: 'Tab 1 — Artificial Gravity, Cabin Payloads & Lighting',
        uiLocation: 'Left HUD → Atmosphere tab (lower card)',
        level: 'intermediate',
        controlType: 'Slider',
        whatToDo: 'Drag Centrifugal Gravity (0.00g–2.00g) or click 0.00g / 0.17g / 0.38g / 1.00g / 1.50g; click Impulse or Reset Objects; switch Daylight / Night.',
        whatItDoes: 'Moves floating cabin objects under simulated gravity, tosses payloads with Impulse, and shifts cabin ambient lighting.',
        spotlightSelector: '#slider-station-gravity',
        activateSelector: '[data-tab="tab-atmosphere"]',
        requiredPhase: 'interior',
      },
      {
        id: 'st-missions-tab',
        name: 'Tab 2 — Curated Flight Benchmarks & 22-Mission Archive',
        uiLocation: 'Left HUD → Missions tab',
        level: 'intermediate',
        controlType: 'Tabs',
        whatToDo: 'Click any benchmark card (ISS Saffire-I, BASS-II, ACME FLEX-2, Artemis, Skylab EVA) or "Open Full 22-Investigation Archive".',
        whatItDoes: 'Applies that mission’s flight g / O2% / psi directly to the station and links to the NASA-STD-6001B divergence matrix.',
        spotlightSelector: '#tab-missions .mission-scroll-list',
        activateSelector: '[data-tab="tab-missions"]',
        requiredPhase: 'interior',
      },
      {
        id: 'st-combustion-tab',
        name: 'Tab 3 — NASA Physics Bounds Engine & Roper Curve',
        uiLocation: 'Left HUD → Combustion tab',
        level: 'advanced',
        controlType: 'Plot / Canvas',
        whatToDo: 'Adjust Target gravity, oxygen, and cabin pressure (3–20 psi) or click ISS/Moon/Mars/EVA/CFIG/Earth presets.',
        whatItDoes: 'Computes Buoyancy ratio, Convective flow m/s, O2 enhancement factor, Flame height (mm), Flame spread rate, and updates the live 0g–2g Roper SVG curve.',
        spotlightSelector: '#roper-chart-svg',
        activateSelector: '[data-tab="tab-combustion"]',
        requiredPhase: 'interior',
      },
      {
        id: 'st-scenario-si',
        name: 'Tab 4 — Scenario Intelligence (SI) & SIMULATE SCENARIO',
        uiLocation: 'Left HUD → Scenario SI tab',
        level: 'advanced',
        controlType: 'Workbench',
        whatToDo: 'Enter a natural-language fire scenario (or click Lunar 34% O2, Mars 0.38g, ISS Cool Flame), click Analyze Scenario, then click SIMULATE SCENARIO.',
        whatItDoes: 'Queries PSI RAG + deterministic physics bounds (with instant embedded fallback), shows precedents/gaps/caveats, and lets you push extracted parameters straight into the 3D station.',
        spotlightSelector: '#scenario-text-input',
        activateSelector: '[data-tab="tab-scenario"]',
        requiredPhase: 'interior',
      },
      {
        id: 'st-topbar-archive-return',
        name: 'Topbar Archive, Docked Drawer & Return to Exterior',
        uiLocation: 'Top Navigation Bar (#btn-open-nasa-explorer, #btn-return-exterior)',
        level: 'advanced',
        controlType: 'Button',
        whatToDo: 'Click Archive to open the 22-mission modal (docks cleanly on the right when running a test!), Audit for criteria checks, HUD to collapse/expand, or Orbital Exterior to fly back out.',
        whatItDoes: 'Supports simultaneous live 3D simulation while stepping through NASA test matrix rows inside the docked archive.',
        spotlightSelector: '#btn-open-nasa-explorer',
        requiredPhase: 'interior',
      },
    ],
    deepDive: [
      {
        title: 'Docked Archive Drawer & Live Simulation Indicator',
        badge: 'DOCKED MODE',
        summary: 'Launching an investigation row from the Archive inside /station docks the InvestigationExplorer into a compact right-side drawer without blocking the 3D viewport.',
        technicalDetails: [
          'The topbar Archive button pulses a green live status dot (has-live-sim) whenever an archive test matrix condition is driving the 3D cabin.',
          'Pending launches queued from the Home Portal or /oxygen-map automatically consume pyros_pending_archive_sim on station entry.',
        ],
      },
      {
        title: 'Roper Scaling & 17.5% LOI Threshold',
        badge: 'ECLSS PHYSICS',
        summary: 'Combustion tab computes buoyancy strength g/g0, convective flow ~sqrt(g), Dalton pO2, and flammability enhancement vs 21% / 14.7 psi sea-level reference.',
        technicalDetails: [
          'At <= 10% O2, the station enters RED ALERT emergency hypoxia lighting and extinguishes the MSG/rig candle flames.',
          'Notice the 64x96x64 GPGPU fluid grid is dedicated to /combustion while /station renders unified volumetric shader flames for smooth 3D interior framerate.',
        ],
      },
    ],
    tourSteps: [
      {
        id: 'st-ext-1',
        title: 'Orbit the ISS in Low Earth Orbit',
        badge: 'STATION EXTERIOR // 1 OF 2',
        level: 'beginner',
        targetSelector: '.st-exterior-mission-block',
        requiredPhase: 'exterior',
        whatToDo: 'Drag to orbit around the 3D International Space Station and scroll to zoom in on solar arrays and modules.',
        whatItDoes: 'Inspects the external ISS structure before entering the Destiny/Columbus laboratories.',
        placement: 'right',
      },
      {
        id: 'st-ext-2',
        title: 'Fly Inside Destiny & Columbus',
        badge: 'STATION EXTERIOR // 2 OF 2',
        level: 'beginner',
        targetSelector: '#btn-station-simulate',
        requiredPhase: 'exterior',
        whatToDo: 'Wait for the GLB model to reach 100% and click SIMULATE to glide inside the pressurized module.',
        whatItDoes: 'Unlocks the interior 3D cabin, 5 viewpoints, ECLSS HUD, 22-mission presets, Roper engine, and Scenario SI.',
        placement: 'top',
      },
      {
        id: 'st-int-1',
        title: 'Laboratory Camera Viewpoints',
        badge: 'STATION INTERIOR // VIEWPOINTS',
        level: 'beginner',
        targetSelector: '.viewpoint-strip',
        requiredPhase: 'interior',
        whatToDo: 'Click Flame Rig, Glovebox MSG, ECLSS Louvers, Corridor, or Crew Hatch.',
        whatItDoes: 'Glides the camera smoothly to each key station subsystem.',
        placement: 'top',
      },
      {
        id: 'st-int-2',
        title: 'Modulate Oxygen %, Presets & Donut Chart',
        badge: 'STATION INTERIOR // ATMOSPHERE',
        level: 'beginner',
        targetSelector: '#slider-station-oxygen',
        fallbackSelector: '#hud-unified-panel',
        activateSelector: '[data-tab="tab-atmosphere"]',
        ensureHudOpenSelector: '#hud-unified-panel.collapsed #tab-reopen-hud, #btn-toggle-hud:not(.active)',
        requiredPhase: 'interior',
        whatToDo: 'Drag Oxygen % or click presets (0% Vac, 11% Hyp, 21% Air, 32% EVA, 100% O2) and watch louver RPM & pO2 update.',
        whatItDoes: 'Changes gas composition, flame behavior, and triggers hypoxia alerts below 14% / 10% O2.',
        placement: 'right',
      },
      {
        id: 'st-int-3',
        title: 'Artificial Gravity, Payloads & Lighting',
        badge: 'STATION INTERIOR // GRAVITY',
        level: 'intermediate',
        targetSelector: '#slider-station-gravity',
        fallbackSelector: '#hud-unified-panel',
        activateSelector: '[data-tab="tab-atmosphere"]',
        requiredPhase: 'interior',
        whatToDo: 'Adjust Centrifugal Gravity (0.00g–2.00g), toss floating payloads with Impulse, or toggle Daylight / Night.',
        whatItDoes: 'Applies real gravity forces to cabin objects and transitions the flame from 0g sphere to 1g plume.',
        placement: 'right',
      },
      {
        id: 'st-int-4',
        title: 'Load NASA Flight Benchmarks',
        badge: 'STATION INTERIOR // MISSIONS',
        level: 'intermediate',
        targetSelector: '#tab-missions .mission-scroll-list',
        fallbackSelector: '#hud-unified-panel',
        activateSelector: '[data-tab="tab-missions"]',
        requiredPhase: 'interior',
        whatToDo: 'Click any preset (Saffire-I, BASS-II, FLEX-2, Artemis, Skylab) or open the full 22-Investigation Archive.',
        whatItDoes: 'Sets cabin conditions to verified historical spaceflight parameters.',
        placement: 'right',
      },
      {
        id: 'st-int-5',
        title: 'NASA Physics Bounds & Roper Curve',
        badge: 'STATION INTERIOR // COMBUSTION',
        level: 'advanced',
        targetSelector: '#roper-chart-svg',
        fallbackSelector: '#hud-unified-panel',
        activateSelector: '[data-tab="tab-combustion"]',
        requiredPhase: 'interior',
        whatToDo: 'Use the sliders and 6 presets in the Combustion tab to sweep gravity (0–2g), O2, and pressure (3–20 psi).',
        whatItDoes: 'Computes convective flow m/s, O2 enhancement factor, flame height, and plots live Roper scaling.',
        placement: 'right',
      },
      {
        id: 'st-int-6',
        title: 'Scenario Intelligence (SI) Analyzer',
        badge: 'STATION INTERIOR // SCENARIO SI',
        level: 'advanced',
        targetSelector: '#scenario-text-input',
        fallbackSelector: '#hud-unified-panel',
        activateSelector: '[data-tab="tab-scenario"]',
        requiredPhase: 'interior',
        whatToDo: 'Pick a prompt chip or type any spacefire scenario, click Analyze Scenario, then click SIMULATE SCENARIO.',
        whatItDoes: 'Runs PSI RAG + physics bounds (or instant embedded fallback) and pushes the result into 3D.',
        placement: 'right',
      },
      {
        id: 'st-int-7',
        title: 'Archive, Audit & Return to Orbit',
        badge: 'STATION INTERIOR // TOPBAR',
        level: 'advanced',
        targetSelector: '#btn-open-nasa-explorer',
        fallbackSelector: '.topbar-tools',
        requiredPhase: 'interior',
        whatToDo: 'Open the 22-mission Archive (docks on the right during simulation!), run Audit, or click Orbital Exterior to exit outside.',
        whatItDoes: 'Gives full research integration right alongside the 3D viewport.',
        placement: 'bottom',
      },
    ],
    shortcuts: [
      { keys: ['W', 'A', 'S', 'D'], action: 'Translate through ISS module (Interior)' },
      { keys: ['Space', 'Shift'], action: 'Elevate / descend camera' },
      { keys: ['Drag'], action: 'Orbit 3D view' },
      { keys: ['Scroll'], action: 'Zoom in / out' },
      { keys: ['Click'], action: 'Inspect flame rig / ECLSS louver' },
    ],
    keywords: ['station', 'iss', 'orbital', 'destiny', 'columbus', 'eclss', 'louver', 'turbine', 'roper', 'scenario si', 'archive', 'glovebox', 'simulate'],
  },
  {
    id: 'mars',
    order: 4,
    navLabel: '02 Mars Surface',
    code: 'ENV-02 // JEZERO CRATER',
    title: 'Mars Planetary Surface',
    subtitle: '0.38g Jezero Delta outpost, CIR-M hypoxic venting, atmospheric species & scaling',
    routeHref: '/mars',
    routeLabel: 'Open Mars Surface',
    animationKind: 'hypoxic-vent',
    beginnerOverview:
      'Explore Jezero Crater (18.38°N, 77.58°E) under 0.38g Martian gravity and tenuous 0.636 kPa CO2 atmosphere (only 0.63% of Earth sea-level pressure). Frame the CIR-M Combustion Test Chamber and click Vent Chamber to Mars Air to prove how Martian ambient gas suppresses open flames instantly via hypoxia without chemical agents, while inspecting all 4 Mars telemetry tabs.',
    whatYouLearn: [
      'How to switch across 5 Jezero Crater camera viewpoints (Panorama, NASA HDU Habitat, Combustion Cell, Lander Site, Jezero Rim).',
      'How the CIR-M Rig demonstrates Sealed (21% O2 / 101.3 kPa) vs Vented (0.13% O2 / 0.636 kPa) hypoxic extinction.',
      'Exact Martian molar gas breakdown (95.32% CO2), convective velocity reduction (sqrt(0.38) = 0.62x Earth), and ISS vs Mars scaling.',
    ],
    workflowSteps: [
      {
        step: 1,
        title: 'Focus on the CIR-M Combustion Cell',
        level: 'beginner',
        action: 'Click Combustion Cell on the bottom viewpoint strip (or traverse Jezero Crater with W/A/S/D + Drag).',
        result: 'Frames the glowing test flame inside the pressurized Martian surface rig.',
      },
      {
        step: 2,
        title: 'Vent Chamber to Martian Atmosphere',
        level: 'beginner',
        action: 'Click Vent Chamber to Mars Air in the top-right floating widget; click again to reseal & reignite.',
        result: 'Status shifts from SEALED (21% O2 // 101.3 kPa) to VENTED / HYPOXIC, extinguishing the flame instantaneously.',
      },
      {
        step: 3,
        title: 'Inspect Atmosphere, Combustion, Environment & Scaling Tabs',
        level: 'advanced',
        action: 'Cycle through all 4 tabs in the left HUD (and apply Oxygen Map handoffs via EvidenceHandoffBanner if arriving from /oxygen-map).',
        result: 'Compares vented ambient pO2 (0.0008 kPa), Jezero thermal/dust parameters, and 0g vs 0.38g extinguish O2 limits (~17.5% vs ~15.8%).',
      },
    ],
    controls: [
      {
        id: 'mars-vent',
        name: 'CIR-M Combustion Chamber Vent Toggle',
        uiLocation: 'Top-right floating panel (#btn-vent-chamber)',
        level: 'beginner',
        controlType: 'Button',
        whatToDo: 'Click Vent Chamber to Mars Air while observing the Combustion Cell, then click again to reseal.',
        whatItDoes: 'Simulates depressurization fire suppression into 95.32% CO2 Martian air (0.636 kPa, 0.13% O2), syncing the left HUD Combustion status strip.',
        tryThis: 'Frame the Combustion Cell first, vent to Mars air, and check the Combustion tab’s vented pO2 readout.',
        spotlightSelector: '#btn-vent-chamber',
      },
      {
        id: 'mars-viewpoints',
        name: '5 Jezero Crater Viewpoints',
        uiLocation: 'Bottom center strip (.viewpoint-strip)',
        level: 'beginner',
        controlType: 'Viewpoints',
        whatToDo: 'Click Panorama, NASA HDU Habitat, Combustion Cell, Lander Site, or Jezero Rim.',
        whatItDoes: 'Positions the camera smoothly around the Draco-loaded NASA HDU habitat, Sky-Crane lander, dust-devil crater rim, and CIR-M rig.',
        spotlightSelector: '.viewpoint-strip',
      },
      {
        id: 'mars-tab-atmo',
        name: 'Tab 1 — Atmosphere (Gas Species & KPIs)',
        uiLocation: 'Left HUD → Atmosphere tab',
        level: 'beginner',
        controlType: 'Tabs',
        whatToDo: 'Inspect Ambient Pressure (0.636 kPa), Surface Gravity (3.72 m/s² / 0.38g), and the 5-gas Martian Molar % table.',
        whatItDoes: 'Explains why external Martian air is unbreathable and incapable of sustaining open hydrocarbon combustion.',
        spotlightSelector: '#hud-mars-panel .cd-tabs-header',
        activateSelector: '#hud-mars-panel .cd-tab-btn:nth-child(1)',
      },
      {
        id: 'mars-tab-comb',
        name: 'Tab 2 — Combustion (Sealed vs Vented Diagnostics)',
        uiLocation: 'Left HUD → Combustion tab',
        level: 'intermediate',
        controlType: 'Tabs',
        whatToDo: 'Click Combustion in the left HUD to monitor live chamber sync state and 0.38g reduced-gravity morphology metrics.',
        whatItDoes: 'Shows buoyancy ratio (0.38x), convective flow factor (0.62x Earth via sqrt(0.38)), and vented ambient pO2.',
        spotlightSelector: '#hud-mars-panel .cd-tabs-body',
        activateSelector: '#hud-mars-panel .cd-tab-btn:nth-child(2)',
      },
      {
        id: 'mars-tab-geo-phys',
        name: 'Tabs 3 & 4 — Environment & ISS-vs-Mars Scaling',
        uiLocation: 'Left HUD → Environment & Scaling tabs',
        level: 'advanced',
        controlType: 'Tabs',
        whatToDo: 'Open Environment for Jezero Delta coordinates, temperature (-63°C mean), solar irradiance (590 W/m²), and tau (0.45); open Scaling for 0g vs 0.38g Grashof comparison.',
        whatItDoes: 'Details Mars surface thermal inertia, Kevlar + Water Wall habitat shielding, buoyant velocity (0.17 m/s), and extinguish limits.',
        spotlightSelector: '#hud-mars-panel .cd-tabs-body',
        activateSelector: '#hud-mars-panel .cd-tab-btn:nth-child(4)',
      },
    ],
    deepDive: [
      {
        title: 'Partial-Buoyancy Physics at 0.38 g',
        badge: 'MARS CONVECTION',
        summary: 'Gravitational acceleration on Mars (3.72 m/s²) yields a natural convection scale factor of sqrt(0.38) ≈ 0.616× Earth sea-level velocity.',
        technicalDetails: [
          'Reduced upward buoyant velocity widens the flame preheat zone and lowers convective flicker frequency relative to 1.00 g.',
          'External Martian atmosphere (95.32% CO2, 0.13% O2, 0.636 kPa) sits far below any hydrocarbon Limiting Oxygen Index, providing instant chemical-free fire extinction upon venting.',
        ],
      },
    ],
    tourSteps: [
      {
        id: 'mr-1',
        title: 'Navigate Mars Outpost Viewpoints',
        badge: 'MARS // VIEWPOINTS',
        level: 'beginner',
        targetSelector: '.viewpoint-strip',
        whatToDo: 'Click Combustion Cell, NASA HDU Habitat, Lander Site, Jezero Rim, or Panorama.',
        whatItDoes: 'Flies the camera cleanly between the habitat, lander, and combustion test rig.',
        placement: 'top',
      },
      {
        id: 'mr-2',
        title: 'Vent Chamber to Martian Air',
        badge: 'MARS // CIR-M RIG',
        level: 'beginner',
        targetSelector: '.floating-env-widget',
        whatToDo: 'Click Vent Chamber to Mars Air to depressurize the combustion cell into 0.636 kPa Martian CO2.',
        whatItDoes: 'Demonstrates immediate hypoxic flame extinction without chemical residue.',
        placement: 'left',
      },
      {
        id: 'mr-3',
        title: 'Inspect Atmosphere & Gas Species',
        badge: 'MARS // ATMOSPHERE',
        level: 'beginner',
        targetSelector: '#hud-mars-panel .cd-tabs-body',
        fallbackSelector: '#hud-mars-panel',
        activateSelector: '#hud-mars-panel .cd-tab-btn:nth-child(1)',
        ensureHudOpenSelector: '#hud-mars-panel.collapsed #tab-reopen-hud, #btn-toggle-hud:not(.active)',
        whatToDo: 'Review Ambient Pressure (0.636 kPa), Gravity (3.72 m/s²), and the 95.32% CO2 gas table.',
        whatItDoes: 'Contrasts external Martian unbreathable air against sealed pressurized habitat air.',
        placement: 'right',
      },
      {
        id: 'mr-4',
        title: 'Live Chamber State & Buoyancy Factor',
        badge: 'MARS // COMBUSTION TAB',
        level: 'intermediate',
        targetSelector: '#hud-mars-panel .cd-tabs-body',
        fallbackSelector: '#hud-mars-panel',
        activateSelector: '#hud-mars-panel .cd-tab-btn:nth-child(2)',
        whatToDo: 'Watch the CHAMBER STATE strip synchronize with your Vent Chamber toggle.',
        whatItDoes: 'Calculates convective velocity scaling (0.62x Earth) and vented ambient pO2.',
        placement: 'right',
      },
      {
        id: 'mr-5',
        title: 'ISS (0g) vs Mars (0.38g) Scaling Matrix',
        badge: 'MARS // SCALING TAB',
        level: 'advanced',
        targetSelector: '#hud-mars-panel .cd-tabs-body',
        fallbackSelector: '#hud-mars-panel',
        activateSelector: '#hud-mars-panel .cd-tab-btn:nth-child(4)',
        whatToDo: 'Inspect Grashof ratio, buoyant velocity (0.17 m/s), radiation share, and ~15.8% extinguish O2 limit.',
        whatItDoes: 'Summarizes how partial Martian gravity sits between microgravity and terrestrial fires.',
        placement: 'right',
      },
    ],
    shortcuts: [
      { keys: ['W', 'A', 'S', 'D'], action: 'Traverse Jezero Crater terrain' },
      { keys: ['Space', 'Shift'], action: 'Adjust camera altitude' },
      { keys: ['Drag'], action: 'Orbit planetary scene' },
      { keys: ['Scroll'], action: 'Zoom camera' },
    ],
    keywords: ['mars', 'jezero', 'vent', 'co2', 'hypoxic', 'cir-m', '0.38g', 'lander', 'hdu', 'scaling', 'geology'],
  },
  {
    id: 'rover',
    order: 5,
    navLabel: '03 Rover Fault Lab',
    code: 'ENV-03 // WEB 28V AVIONICS',
    title: 'Rover Electrical Fault Lab',
    subtitle: 'Curiosity exterior → 28V Warm Electronics Box, 7-stage fault scrubber, FLIR, Audio & Raycasting',
    routeHref: '/rover',
    routeLabel: 'Open Rover Lab',
    animationKind: 'rover-fault-timeline',
    beginnerOverview:
      'Opens on Mars beside NASA’s Curiosity rover (nasa_curiosity_clean.glb). Click SIMULATE to inspect inside the enclosed 28V Warm Electronics Box (WEB), where Martian dust cooling degradation causes a mezzanine Power Conditioning Unit (PCU) MOSFET thermal runaway, dielectric arcing, localized polymer combustion, and autonomous solid-state contactor trip at 40.0 A.',
    whatYouLearn: [
      'How to enter the Curiosity rover’s Warm Electronics Box and return to Mars exterior anytime.',
      'How to scrub, play, and adjust speed (0.5x / 1x / 2x) across all 7 chronological fault stages (S1–S7, 0–35 s).',
      'How to switch 3D rendering between Normal, Circuit (animated PCB traces), and Ironbow FLIR thermal imaging (20°C–210+°C).',
      'How to raycast-click boards in 3D, listen to synthesized electrical arc audio, capture PNG snapshots, and inspect the 28V Power Bus.',
    ],
    workflowSteps: [
      {
        step: 1,
        title: 'Orbit Curiosity & Enter WEB',
        level: 'beginner',
        action: 'Rotate around the Curiosity rover on Mars, wait for the GLB model to load, then click SIMULATE.',
        result: 'Transitions inside the Kapton-harnessed Warm Electronics Box containing the motherboard, mezzanine PCU, SpaceVPX RAD750 CPU, and Li-Ion bus.',
      },
      {
        step: 2,
        title: 'Play or Step Through Stages S1–S7',
        level: 'beginner',
        action: 'Click stage pills S1–S7, drag the 0–35s scrubber, or click Prev / Play-Pause / Next / Reset and 0.5x / 1x / 2x speed.',
        result: 'Traces the exact escalation from 24.5°C nominal (S1) → dust stress (S2) → 138°C+ runaway (S3) → arcing sparks (S4) → polymer flame (S5–S6) → 40A contactor isolation (S7).',
      },
      {
        step: 3,
        title: 'Toggle Normal / Circuit / FLIR & Raycast Modules',
        level: 'intermediate',
        action: 'Use the top-right Rendering Diagnostic Mode box (Normal / Circuit / FLIR) and click any of the 8 bottom camera viewpoints or click a 3D board directly.',
        result: 'Overlays live PCB traces or Ironbow thermal gradients (with °C legend) and selects that module in the Components Inspector.',
      },
      {
        step: 4,
        title: 'Inspect 28V Power Bus, Audio Arc & PNG Capture',
        level: 'advanced',
        action: 'Open the 28V Power Bus and Components HUD tabs, toggle Audio in the top bar for live arc synthesis, and click the camera Snapshot icon.',
        result: 'Audits solid-state contactor trip behavior (CLOSED → ISOLATED at T+30 s), hears fault onset, and saves a high-res PNG screenshot.',
      },
    ],
    controls: [
      {
        id: 'rv-simulate',
        name: 'SIMULATE Button (Curiosity Exterior)',
        uiLocation: 'Left mission overlay on /rover (#btn-rover-simulate)',
        level: 'beginner',
        controlType: 'Button',
        whatToDo: 'Once Curiosity loads, click SIMULATE (or "Open Interior Lab →" fallback).',
        whatItDoes: 'Executes a 4-stage camera approach into the rover Warm Electronics Box.',
        spotlightSelector: '#btn-rover-simulate',
        requiredPhase: 'exterior',
      },
      {
        id: 'rv-optics',
        name: 'Rendering Diagnostic Mode (Normal / Circuit / FLIR)',
        uiLocation: 'Top-right floating panel (.floating-env-widget)',
        level: 'beginner',
        controlType: 'Mode Switch',
        whatToDo: 'Switch between Normal hardware shading, Circuit animated bus traces, and FLIR Ironbow infrared thermal mapping.',
        whatItDoes: 'Reveals Ironbow IR temperature gradients (20°C–210+°C legend) and live current paths across PCBs.',
        tryThis: 'Jump to Stage S5, turn on FLIR, and watch the PCU heatsink glow hot yellow/white.',
        spotlightSelector: '.floating-env-widget',
        requiredPhase: 'interior',
      },
      {
        id: 'rv-timeline',
        name: 'Tab 1 — Fault Timeline (S1–S7, Scrubber, Transport & Speed)',
        uiLocation: 'Left HUD → Fault Timeline tab',
        level: 'beginner',
        controlType: 'Slider',
        whatToDo: 'Click S1–S7, drag the 0–35s slider, click Prev / Pause / Next / Reset, and change speed (0.5x, 1x, 2x).',
        whatItDoes: 'Controls the 35-second thermal-arc-fire-isolation sequence and updates the live PCU Temp & 28V Bus SVG curve.',
        spotlightSelector: '.stage-timeline-row',
        activateSelector: '#hud-unified-panel .cd-tab-btn:nth-child(1)',
        requiredPhase: 'interior',
      },
      {
        id: 'rv-viewpoints',
        name: '8 Subsystem Camera Viewpoints',
        uiLocation: 'Bottom center strip (.viewpoint-strip)',
        level: 'intermediate',
        controlType: 'Viewpoints',
        whatToDo: 'Click Bay Overview, PCU Q1-Q4, Regulator, Thermal Sweep, RAD750 CPU, Li-Ion Bus, Motor Drive, or RF Link.',
        whatItDoes: 'Frames each specific subsystem inside the dense 3D avionics chassis.',
        spotlightSelector: '.viewpoint-strip',
        requiredPhase: 'interior',
      },
      {
        id: 'rv-bus',
        name: 'Tab 2 — 28V Power Bus & Contactor Isolation',
        uiLocation: 'Left HUD → 28V Power Bus tab',
        level: 'advanced',
        controlType: 'Tabs',
        whatToDo: 'Open 28V Power Bus while running Stages S4–S7 to watch Bus Voltage, Bus Current (40.0 A trip limit), PCU Heatsink Temp (110°C max), and Solid-State Contactor state.',
        whatItDoes: 'Verifies overcurrent bus isolation opening solid-state contactors at T+30 s to starve the arc/fire.',
        spotlightSelector: '.rover-bus-status-bar',
        activateSelector: '#hud-unified-panel .cd-tab-btn:nth-child(2)',
        requiredPhase: 'interior',
      },
      {
        id: 'rv-components',
        name: 'Tab 3 — Components Selector & 3D Raycast Inspection',
        uiLocation: 'Left HUD → Components tab (or click 3D boards directly)',
        level: 'advanced',
        controlType: 'Tabs',
        whatToDo: 'Click EPS PCU, CDH RAD750 CPU, PWR Li-Ion Battery, ACT Motor Controller, or RF UHF/X-Band—or click any hardware board directly inside the 3D scene.',
        whatItDoes: 'Reads live Surface Temp (°C), Rail Voltage (V), Draw Current (A), Health Margin %, and engineering role for that component.',
        spotlightSelector: '.rover-module-grid',
        activateSelector: '#hud-unified-panel .cd-tab-btn:nth-child(3)',
        requiredPhase: 'interior',
      },
      {
        id: 'rv-audio-snap',
        name: 'Audio Synthesizer, PNG Snapshot & Mars Exterior Return',
        uiLocation: 'Top Navigation Bar (#btn-toggle-audio, #btn-screenshot, #btn-return-exterior)',
        level: 'advanced',
        controlType: 'Button',
        whatToDo: 'Enable Audio for Web Audio electrical arc synthesis, click the camera icon to export a PNG snapshot, or click Mars Exterior to return outside Curiosity.',
        whatItDoes: 'Adds diagnostic audio feedback and preserves WebGL canvas screenshots via preserveDrawingBuffer.',
        spotlightSelector: '#btn-toggle-audio',
        requiredPhase: 'interior',
      },
    ],
    deepDive: [
      {
        title: '7-Stage Thermal Runaway & Overcurrent Isolation Mechanics',
        badge: 'WEB AVIONICS PHYSICS',
        summary: 'Models 0.38g low-convection avionics bay failure progression from dust insulation to autonomous solid-state bus isolation.',
        technicalDetails: [
          'S1 (0–5s): Nominal 28.1 V / 14.2 A, PCU 24.5°C. S2 (5–10s): Dust accumulation degrades radiator cooling.',
          'S3 (10–15s): PCU Q1–Q4 power stage thermal runaway (>138°C heatsink glow). S4 (15–20s): Dielectric breakdown & capacitive micro-arcing.',
          'S5–S6 (20–30s): 0.38g reduced-buoyancy FR-4 / conformal coating ignition & thermal spread. S7 (30–35s): 40.0A trip opens contactor -> SAFE MODE.',
        ],
      },
    ],
    tourSteps: [
      {
        id: 'rv-ext-1',
        title: 'Orbit Curiosity on Mars',
        badge: 'ROVER EXTERIOR // 1 OF 2',
        level: 'beginner',
        targetSelector: '.rv-exterior-mission-block',
        requiredPhase: 'exterior',
        whatToDo: 'Drag to orbit the animated Curiosity rover model and scroll to inspect its chassis.',
        whatItDoes: 'Frames the rover body housing the Warm Electronics Box (WEB).',
        placement: 'right',
      },
      {
        id: 'rv-ext-2',
        title: 'Enter the Warm Electronics Box',
        badge: 'ROVER EXTERIOR // 2 OF 2',
        level: 'beginner',
        targetSelector: '#btn-rover-simulate',
        requiredPhase: 'exterior',
        whatToDo: 'Click SIMULATE once Curiosity finishes loading.',
        whatItDoes: 'Transitions inside the 3D avionics bay with live fault progression and FLIR thermal imaging.',
        placement: 'top',
      },
      {
        id: 'rv-int-1',
        title: 'Switch Rendering Modes (Normal / Circuit / FLIR)',
        badge: 'ROVER INTERIOR // OPTICS',
        level: 'beginner',
        targetSelector: '.floating-env-widget',
        requiredPhase: 'interior',
        whatToDo: 'Click Circuit to illuminate PCB current rails or FLIR for the Ironbow thermal heatmap (20°C–210+°C).',
        whatItDoes: 'Reveals electrical short paths and MOSFET thermal hotspots visually in 3D.',
        placement: 'left',
      },
      {
        id: 'rv-int-2',
        title: 'Scrub & Replay Fault Stages S1–S7',
        badge: 'ROVER INTERIOR // TIMELINE',
        level: 'beginner',
        targetSelector: '.stage-timeline-row',
        fallbackSelector: '#hud-unified-panel',
        activateSelector: '#hud-unified-panel .cd-tab-btn:nth-child(1)',
        ensureHudOpenSelector: '#hud-unified-panel.collapsed #tab-reopen-hud, #btn-toggle-hud:not(.active)',
        requiredPhase: 'interior',
        whatToDo: 'Click S1–S7 pills, drag the 0–35s scrubber, or use Prev/Pause/Next and 0.5x/1x/2x playback controls.',
        whatItDoes: 'Advances chronologically through dust heating, arcing, polymer fire, and safe-mode isolation while plotting the SVG telemetry curve.',
        placement: 'right',
      },
      {
        id: 'rv-int-3',
        title: '8 Subsystem Camera Presets',
        badge: 'ROVER INTERIOR // VIEWPOINTS',
        level: 'intermediate',
        targetSelector: '.viewpoint-strip',
        requiredPhase: 'interior',
        whatToDo: 'Click PCU Q1-Q4, Regulator, Thermal Sweep, RAD750 CPU, Li-Ion Bus, Motor Drive, or RF Link.',
        whatItDoes: 'Focuses the camera smoothly on each avionics card or power rail.',
        placement: 'top',
      },
      {
        id: 'rv-int-4',
        title: 'Audit 28V Bus & Solid-State Contactor Trip',
        badge: 'ROVER INTERIOR // 28V BUS',
        level: 'advanced',
        targetSelector: '.rover-bus-status-bar',
        fallbackSelector: '#hud-unified-panel',
        activateSelector: '#hud-unified-panel .cd-tab-btn:nth-child(2)',
        requiredPhase: 'interior',
        whatToDo: 'Watch Bus Voltage (28.1 V), Current (40.0 A limit), PCU Temp, and Contactor isolation at T+30 s.',
        whatItDoes: 'Shows how autonomous fault protection isolates short-circuit current to stop fire propagation.',
        placement: 'right',
      },
      {
        id: 'rv-int-5',
        title: 'Select or 3D-Raycast Hardware Modules',
        badge: 'ROVER INTERIOR // COMPONENTS',
        level: 'advanced',
        targetSelector: '.rover-module-grid',
        fallbackSelector: '#hud-unified-panel',
        activateSelector: '#hud-unified-panel .cd-tab-btn:nth-child(3)',
        requiredPhase: 'interior',
        whatToDo: 'Pick any module pill here—or click directly on a 3D board inside the rover bay.',
        whatItDoes: 'Displays per-module temperature, rail voltage, current draw, and health margin %.',
        placement: 'right',
      },
      {
        id: 'rv-int-6',
        title: 'Audio Arc Synthesizer & PNG Snapshot',
        badge: 'ROVER INTERIOR // TOOLS',
        level: 'advanced',
        targetSelector: '#btn-toggle-audio',
        fallbackSelector: '.topbar-tools',
        requiredPhase: 'interior',
        whatToDo: 'Toggle Audio for synthesized arc tones, click the camera icon to capture PNG, or return to Mars Exterior.',
        whatItDoes: 'Provides auditory fault cues and one-click high-res screenshots.',
        placement: 'bottom',
      },
    ],
    shortcuts: [
      { keys: ['W', 'A', 'S', 'D'], action: 'Translate inside WEB bay (Interior)' },
      { keys: ['Space', 'Shift'], action: 'Elevate / lower camera' },
      { keys: ['Drag'], action: 'Orbit 3D avionics bay' },
      { keys: ['Click'], action: 'Ray-select PCU / RAD750 / Battery in 3D' },
    ],
    keywords: ['rover', 'curiosity', 'web', 'warm electronics box', 'flir', 'ironbow', 'circuit', 'pcu', 'rad750', '28v', 'contactor', 'raycast', 'audio', 'snapshot'],
  },
  {
    id: 'moon',
    order: 6,
    navLabel: '04 Moon Ice Home',
    code: 'ENV-04 // SHACKLETON CRATER',
    title: 'Lunar Ice Home Habitat',
    subtitle: '0.165g Ice Home dome, 5 operating simulation modes, GCR shielding & LUCI vacuum vent',
    routeHref: '/moon',
    routeLabel: 'Open Moon Base',
    animationKind: 'lunar-power-grid',
    beginnerOverview:
      'Set on Shackleton Crater rim (89.9°S, 0.165g / 1.62 m/s²), the NASA Inflatable Ice Home protects crew with a 1.20 m frozen water-ice shell inside a pitch-black 3×10⁻¹⁰ Pa lunar vacuum. Test 5 real-time 3D-synced base operating modes (Nominal, Peak Solar, Life Support, Thermal Loop, Emergency) and vent the LUCI Reduced-G Chamber (CIR-L Rig) directly to lunar vacuum.',
    whatYouLearn: [
      'How the 5 habitat modes dynamically alter SOLA solar generation, habitat kW load, fuel cell reserve %, ice shell temperature, and 3D lighting.',
      'Why water-ice shielding cuts Galactic Cosmic Ray (GCR) dose by -48% compared to aluminum.',
      'How venting LUCI to lunar vacuum proves rapid zero-residue flame extinction alongside 0.165g partial-g convection context.',
    ],
    workflowSteps: [
      {
        step: 1,
        title: 'Switch Between the 5 Habitat Operating Modes',
        level: 'beginner',
        action: 'In Power Grid tab, click Nominal, Peak Solar, Life Support, Thermal Loop, and Emergency.',
        result: 'Updates the 3D lunar habitat lighting/thermal state and live SOLA, Bus, RFC, and Cryo KPIs simultaneously.',
      },
      {
        step: 2,
        title: 'Frame & Vent the LUCI Reduced-G Chamber',
        level: 'beginner',
        action: 'Click LUCI Chamber in the bottom viewpoint strip, then click Vent Chamber to Lunar Vacuum at top right.',
        result: 'Drops internal chamber atmosphere from 21% O2 (101.3 kPa) to hard lunar vacuum (0% O2), extinguishing the flame immediately.',
      },
      {
        step: 3,
        title: 'Inspect ECLSS & Ice Shielding + LUCI Physics',
        level: 'advanced',
        action: 'Open ECLSS & Ice and LUCI Physics tabs while switching operating modes and venting.',
        result: 'Shows thermal stress warnings on the ice shell, -48% GCR dose reduction, and planned 34% O2 / 56.5 kPa exploration targets.',
      },
    ],
    controls: [
      {
        id: 'moon-modes',
        name: 'Tab 1 — 5 Habitat Operating Modes',
        uiLocation: 'Left HUD → Power Grid tab (.moon-mode-grid)',
        level: 'beginner',
        controlType: 'Mode Switch',
        whatToDo: 'Click Nominal, Peak Solar, Life Support, Thermal Loop, or Emergency.',
        whatItDoes: 'Updates both the 3D scene (lighting/power/thermal visuals) and the 4 live KPI cards (Solar Array Gen kW, Habitat Draw kW, Regenerative FC %, Ice Shield Temp °C).',
        tryThis: 'Toggle Thermal Loop to trigger amber ice-temp indicators, then click Emergency to watch load-shedding alert state.',
        spotlightSelector: '.moon-mode-grid',
        activateSelector: '#hud-moon-panel .cd-tab-btn:nth-child(1)',
      },
      {
        id: 'moon-vent',
        name: 'LUCI Reduced-G Chamber (CIR-L Rig) Vacuum Vent',
        uiLocation: 'Top-right floating widget (#btn-vent-chamber)',
        level: 'beginner',
        controlType: 'Button',
        whatToDo: 'Click Vent Chamber to Lunar Vacuum (and click again to reseal & reignite).',
        whatItDoes: 'Exposes active combustion to 3.0×10⁻¹⁰ Pa lunar exosphere vacuum and updates the LUCI Physics tab sync strip.',
        spotlightSelector: '#btn-vent-chamber',
      },
      {
        id: 'moon-viewpoints',
        name: '4 Lunar Base Viewpoints',
        uiLocation: 'Bottom center strip (.viewpoint-strip)',
        level: 'beginner',
        controlType: 'Viewpoints',
        whatToDo: 'Click Panorama, NASA HDU Habitat, SOLA Power Grid, or LUCI Chamber.',
        whatItDoes: 'Positions the camera cleanly around the translucent Ice Home dome, solar arrays, or combustion test cell.',
        spotlightSelector: '.viewpoint-strip',
      },
      {
        id: 'moon-eclss',
        name: 'Tab 2 — ECLSS & Ice Shielding (Mode-Synced)',
        uiLocation: 'Left HUD → ECLSS & Ice tab',
        level: 'intermediate',
        controlType: 'Tabs',
        whatToDo: 'Open ECLSS & Ice to track Cabin O2 Pressure, 1.20 m frozen water-ice membrane temperature, GCR attenuation (-48%), and live power bus sync.',
        whatItDoes: 'Demonstrates how Vectran-encapsulated water ice shields against cosmic rays while passively buffering thermal mass.',
        spotlightSelector: '#hud-moon-panel .cd-tabs-body',
        activateSelector: '#hud-moon-panel .cd-tab-btn:nth-child(2)',
      },
      {
        id: 'moon-luci',
        name: 'Tab 3 — LUCI Physics (0.165g Partial Gravity)',
        uiLocation: 'Left HUD → LUCI Physics tab',
        level: 'advanced',
        controlType: 'Tabs',
        whatToDo: 'Open LUCI Physics to inspect Buoyancy Ratio (0.165x), Convection Flow (0.11 m/s = 0.41x Earth), and Artemis exploration atmosphere (34% O2 / 56.5 kPa).',
        whatItDoes: 'Connects the LUCI test cell directly to NASA’s planned Gateway/Lunar combustion experiments.',
        spotlightSelector: '#hud-moon-panel .cd-tabs-body',
        activateSelector: '#hud-moon-panel .cd-tab-btn:nth-child(3)',
      },
    ],
    deepDive: [
      {
        title: 'Shackleton Rim Solar & Water-Ice Architecture',
        badge: 'LUNAR HABITAT',
        summary: 'At 89.9°S on Shackleton Crater rim, 86% annual sunlight feeds SOLA photovoltaic microgrids and Regenerative Fuel Cell (RFC) H2/O2 reserves.',
        technicalDetails: [
          '1.20 m frozen water-ice shell suppresses secondary neutron spallation from GCRs (-48% dose vs aluminum) while requiring careful thermal loop regulation.',
          'Note: Scene KPIs reflect interactive operational reference scenarios; strict empirical flight datasets for 0.165g remain zero until LUCI/FM2 fly.',
        ],
      },
    ],
    tourSteps: [
      {
        id: 'mn-1',
        title: 'Test All 5 Habitat Simulation Modes',
        badge: 'MOON // POWER GRID',
        level: 'beginner',
        targetSelector: '.moon-mode-grid',
        fallbackSelector: '#hud-moon-panel',
        activateSelector: '#hud-moon-panel .cd-tab-btn:nth-child(1)',
        ensureHudOpenSelector: '#hud-moon-panel.collapsed #tab-reopen-hud, #btn-toggle-hud:not(.active)',
        whatToDo: 'Click Nominal, Peak Solar, Life Support, Thermal Loop, or Emergency.',
        whatItDoes: 'Updates the 3D Ice Home lighting/thermal state and live SOLA kW, Bus load, RFC %, and Ice Temp cards.',
        placement: 'right',
      },
      {
        id: 'mn-2',
        title: 'Vent LUCI Chamber to Lunar Vacuum',
        badge: 'MOON // CIR-L RIG',
        level: 'beginner',
        targetSelector: '.floating-env-widget',
        whatToDo: 'Click Vent Chamber to Lunar Vacuum to expose the flame rig to 3×10⁻¹⁰ Pa hard vacuum.',
        whatItDoes: 'Extinguishes combustion instantly without chemical suppressants.',
        placement: 'left',
      },
      {
        id: 'mn-3',
        title: 'Lunar Outpost Camera Viewpoints',
        badge: 'MOON // VIEWPOINTS',
        level: 'beginner',
        targetSelector: '.viewpoint-strip',
        whatToDo: 'Switch between Panorama, NASA HDU Habitat, SOLA Power Grid, and LUCI Chamber.',
        whatItDoes: 'Frames each outpost subsystem across the crater rim.',
        placement: 'top',
      },
      {
        id: 'mn-4',
        title: 'Inspect Water-Ice GCR Shield & ECLSS',
        badge: 'MOON // ECLSS & ICE',
        level: 'intermediate',
        targetSelector: '#hud-moon-panel .cd-tabs-body',
        fallbackSelector: '#hud-moon-panel',
        activateSelector: '#hud-moon-panel .cd-tab-btn:nth-child(2)',
        whatToDo: 'Review 1.20 m ice shielding (-48% GCR dose) and live power-mode synchronization.',
        whatItDoes: 'Tracks thermal impact on the water-ice shell across operating modes.',
        placement: 'right',
      },
      {
        id: 'mn-5',
        title: 'Review LUCI 0.165g Partial-G Physics',
        badge: 'MOON // LUCI PHYSICS',
        level: 'advanced',
        targetSelector: '#hud-moon-panel .cd-tabs-body',
        fallbackSelector: '#hud-moon-panel',
        activateSelector: '#hud-moon-panel .cd-tab-btn:nth-child(3)',
        whatToDo: 'Inspect Buoyancy Ratio (0.165x), Convection Flow (0.11 m/s), and the 34% O2 / 56.5 kPa habitat target.',
        whatItDoes: 'Explains why partial-g flames sit between ISS spheres and Earth plumes.',
        placement: 'right',
      },
    ],
    shortcuts: [
      { keys: ['W', 'A', 'S', 'D'], action: 'Traverse lunar crater' },
      { keys: ['Space', 'Shift'], action: 'Adjust camera altitude' },
      { keys: ['Drag'], action: 'Orbit Ice Home base' },
      { keys: ['Scroll'], action: 'Zoom camera' },
    ],
    keywords: ['moon', 'lunar', 'ice home', 'shackleton', 'luci', '0.165g', 'solar', 'rfc', 'gcr', 'vacuum', 'thermal', 'emergency'],
  },
  {
    id: 'combustion',
    order: 7,
    navLabel: '05 CFD Flame Lab',
    code: 'ENV-05 // 64×96×64 NAVIER-STOKES',
    title: 'Multi-Gravity Flame Solver',
    subtitle: 'Live 3D GPU Navier-Stokes fluid solver, 2D voxel slice probe, Roper bars & spectral optics',
    routeHref: '/combustion',
    routeLabel: 'Open CFD Flame Lab',
    animationKind: 'cfd-solver-flow',
    beginnerOverview:
      'A real-time 64×96×64 Eulerian Navier-Stokes reaction solver running directly on your GPU (WebGL2 with WebGPU compute support). Drag Gravity or press hotkeys 1–6 to transition smoothly from ISS 0g spherical diffusion to Earth 1g flickering plumes, switch between Candle / Cylindrical Jet / Droplet geometries, probe the 2D axial voxel cross-section, and inspect live Grashof, Rayleigh, Péclet, and Froude numbers.',
    whatYouLearn: [
      'How to run presets 1–6 (-1.0g inverted to 2.5g hyper-gravity) and see flame geometry transform live.',
      'How every slider across the 3 Right Dock tabs (Environment, Combustion, Optics & Diagnostics) alters fluid physics and shaders.',
      'How to hover the 2D Axial Cross-Section canvas to probe temperature/velocity/O2/fuel/pressure voxels across Z-planes 0–63.',
      'What Grashof (Gr), Rayleigh (Ra), Péclet (Pe), Froude (Fr), and the Multi-Gravity Roper bar chart represent.',
    ],
    workflowSteps: [
      {
        step: 1,
        title: 'Switch Gravity Regimes (Keys 1–6) & Burners',
        level: 'beginner',
        action: 'Press keys 1 (0.0g ISS), 2 (0.165g Moon), 3 (0.38g Mars), 4 (1.0g Earth), 5 (2.5g Hyper), 6 (-1.0g Inverted) and toggle Candle / Cylindrical / Droplet pills.',
        result: 'Reshapes the 3D raymarched flame, 2D axial slice, and hydrodynamic telemetry in real time.',
      },
      {
        step: 2,
        title: 'Test Hypoxic Extinction & Fuel/Wind Controls',
        level: 'intermediate',
        action: 'Under Environment, drop Ambient Oxygen below 14% to trigger the LOI extinction warning, or add Crosswind Shear (u_x). Open Combustion tab to change Fuel Vapor Mixture, Injection Velocity, Vorticity, and click [PILOT SPARK] or [RESET GRID].',
        result: 'Demonstrates Limiting Oxygen Index flameout, wind shear bending, turbulence eddies, and spark reignition.',
      },
      {
        step: 3,
        title: 'Probe 2D Voxel Slice & Switch Spectral Optics',
        level: 'advanced',
        action: 'Open Optics & Diagnostics tab: switch Spectral Emission Mode (Planck Blackbody, Blue 431nm Chemiluminescence, Thermal FLIR, HDR Fire), adjust Raymarching Steps (48–192), change 2D Diagnostic Field (Temp/Velocity/O2/Fuel/Pressure) & Slice Z-Plane (0–63), and hover your cursor over the 2D slice canvas on the left.',
        result: 'Inspects internal reaction shells, soot smoke absorption, and exact cross-sectional voxel fields.',
      },
    ],
    controls: [
      {
        id: 'cb-apparatus',
        name: 'Burner Apparatus Geometry (Candle / Cylindrical / Droplet)',
        uiLocation: 'Right Dock → Top pill strip (.apparatus-selector-group)',
        level: 'beginner',
        controlType: 'Mode Switch',
        whatToDo: 'Click Candle (wick laminar diffusion), Cylindrical (CIR-2 aerospace jet nozzle), or Droplet (ISS FLEX spherical tether).',
        whatItDoes: 'Reconfigures the 3D solver boundary injection mask and burner mesh.',
        spotlightSelector: '.apparatus-selector-group',
      },
      {
        id: 'cb-env-sliders',
        name: 'Tab 1 — Environment (Gravity 1–6, Oxygen, Temp, Crosswind)',
        uiLocation: 'Right Dock → Environment tab',
        level: 'beginner',
        controlType: 'Slider',
        whatToDo: 'Drag Gravity (-12 to +25 m/s²) or click quick buttons (1–6), set Oxygen (2%–100%), Ambient Temp (150–450 K), and Crosswind Shear (-0.6 to +0.6 m/s).',
        whatItDoes: 'Drives buoyancy acceleration, hypoxic LOI warning (<14% O2), thermal preheat, and horizontal advection drift.',
        tryThis: 'Press 1 (0.0g ISS), select Droplet, set Oxygen to 21%, and watch a calm spherical FLEX-style diffusion flame form.',
        spotlightSelector: '#slider-gravity',
        activateSelector: '.inspector-tab-btn[data-tab="env"]',
      },
      {
        id: 'cb-comb-sliders',
        name: 'Tab 2 — Combustion (Fuel Mix, Flow, Velocity, Vorticity, Spark)',
        uiLocation: 'Right Dock → Combustion tab',
        level: 'intermediate',
        controlType: 'Button',
        whatToDo: 'Choose Fuel Vapor Mixture, adjust Fuel Supply Rate (0.1–2.0), Injection Velocity (0–0.5 m/s), Vorticity Confinement (0–0.8), and click [PILOT SPARK] or [RESET GRID].',
        whatItDoes: 'Controls Arrhenius reaction stoichiometry, jet momentum (Froude number), swirl turbulence, ignition pulse, and grid reset.',
        spotlightSelector: '#btn-spark',
        activateSelector: '.inspector-tab-btn[data-tab="combustion"]',
      },
      {
        id: 'cb-optics-sliders',
        name: 'Tab 3 — Optics & Diagnostics (Colormap, Smoke, Steps, 2D Slice Field)',
        uiLocation: 'Right Dock → Optics & Diagnostics tab',
        level: 'advanced',
        controlType: 'Slider',
        whatToDo: 'Select Spectral Emission Mode (Planck, Blue 431nm CH*, Thermal FLIR, HDR), tune Radiative Intensity, Soot Smoke Absorption, Raymarching Steps (48–192), 2D Diagnostic Field, Slice Z-Plane (0–63), and Chamber Bounding Grid checkbox.',
        whatItDoes: 'Controls volumetric raymarching fidelity and switches the 2D cross-section between Temperature, Velocity, O2, Fuel, and Pressure.',
        spotlightSelector: '#select-colormap',
        activateSelector: '.inspector-tab-btn[data-tab="optics"]',
      },
      {
        id: 'cb-left-telemetry',
        name: 'Left Telemetry HUD, Hydrodynamic Numbers & Roper Bars',
        uiLocation: 'Left Dock (#left-dock-container)',
        level: 'intermediate',
        controlType: 'Plot / Canvas',
        whatToDo: 'Monitor Core Temp (K/°C), Thermal Power (kW), Effective Gravity, Solver FPS/ms, Gr/Ra/Pe/Fr numbers, Regime banner, and the 0g–3g Roper comparison bars.',
        whatItDoes: 'Reports live GPU solver state and dimensionless hydrodynamic scaling.',
        spotlightSelector: '#telemetry-hud',
      },
      {
        id: 'cb-slice-probe',
        name: '2D Axial Cross-Section Canvas & Voxel Probe',
        uiLocation: 'Left Dock → Middle panel (.slice-section)',
        level: 'advanced',
        controlType: 'Plot / Canvas',
        whatToDo: 'Hover your mouse directly over the 2D Axial Cross-Section canvas while adjusting Slice Z-Plane or 2D Diagnostic Field in Optics.',
        whatItDoes: 'Slices the 64×96×64 3D voxel grid along Z and samples internal temperature, fuel vapor, oxygen depletion, or velocity.',
        spotlightSelector: '.slice-section',
      },
      {
        id: 'cb-dock-toggles',
        name: 'Telemetry & Parameters Dock Toggles + Audit',
        uiLocation: 'Top Navigation Bar (#btn-toggle-telemetry, #btn-toggle-controls)',
        level: 'beginner',
        controlType: 'Button',
        whatToDo: 'Click Telemetry or Parameters in the top bar to collapse/expand either side dock cleanly (mutually exclusive on mobile <840px).',
        whatItDoes: 'Maximizes canvas viewing space without pausing the GPU simulation.',
        spotlightSelector: '#btn-toggle-telemetry',
      },
    ],
    formulas: [
      {
        name: 'Navier-Stokes Buoyancy & Diffusion',
        formula: 'ρ(∂u/∂t + u·∇u) = -∇p + μ∇²u + ρ₀β(T - T₀)g',
        plainMeaning: 'When g = 0, the buoyant density force vanishes so combustion relies purely on radial diffusion and forced flow.',
      },
      {
        name: 'Grashof (Gr) & Rayleigh (Ra)',
        formula: 'Gr = g · β · ΔT · L³ / ν²  |  Ra = Gr · Pr',
        plainMeaning: 'Ratio of thermal buoyancy to viscous damping. High Gr produces buoyant plume flickering; Gr → 0 yields spherical symmetry.',
      },
      {
        name: 'Froude (Fr) & Péclet (Pe)',
        formula: 'Fr = u / √(g · L)  |  Pe = u · L / α',
        plainMeaning: 'Fr weighs fuel jet inertia against gravity; Pe weighs forced convection heat transport against thermal diffusion.',
      },
    ],
    deepDive: [
      {
        title: '64×96×64 GPGPU Solver & Volumetric Raymarcher',
        badge: 'SOLVER PIPELINE',
        summary: 'Couples an Eulerian velocity/temperature/fuel/oxygen voxel solver (Jacobi pressure projection + vorticity confinement) with a raymarching pass.',
        technicalDetails: [
          'Increasing Raymarching Steps (48 → 192) sharpens fine flame shells and droplet gradients at higher GPU cost.',
          'Chemiluminescence (Blue 431nm) highlights CH* radical reaction zones, isolating cool/blue microgravity fronts from Planck blackbody soot.',
        ],
      },
    ],
    tourSteps: [
      {
        id: 'cb-1',
        title: 'Switch Burner Apparatus (Candle / Jet / Droplet)',
        badge: 'CFD LAB // APPARATUS',
        level: 'beginner',
        targetSelector: '.apparatus-selector-group',
        fallbackSelector: '#right-dock-container',
        ensureHudOpenSelector: '#right-dock-container.collapsed ~ * #btn-toggle-controls, #btn-toggle-controls:not(.active)',
        whatToDo: 'Click Candle, Cylindrical, or Droplet to change the 3D fuel burner geometry.',
        whatItDoes: 'Simulates a candle wick, CIR aerospace jet nozzle, or ISS FLEX spherical droplet.',
        placement: 'left',
      },
      {
        id: 'cb-2',
        title: 'Environment Controls (Gravity 1–6, O2 & Wind)',
        badge: 'CFD LAB // ENVIRONMENT',
        level: 'beginner',
        targetSelector: '#slider-gravity',
        fallbackSelector: '#controls-panel',
        activateSelector: '.inspector-tab-btn[data-tab="env"]',
        whatToDo: 'Press keys 1–6 or drag Gravity, Oxygen (<14% LOI), Temp, and Crosswind sliders.',
        whatItDoes: 'Drives live fluid buoyancy, oxygen starvation, and convective drift.',
        placement: 'left',
      },
      {
        id: 'cb-3',
        title: 'Combustion Kinetics, Fuel Mix & Pilot Spark',
        badge: 'CFD LAB // COMBUSTION',
        level: 'intermediate',
        targetSelector: '#btn-spark',
        fallbackSelector: '#controls-panel',
        activateSelector: '.inspector-tab-btn[data-tab="combustion"]',
        whatToDo: 'Select Fuel Vapor Mixture, adjust Flow/Velocity/Vorticity, and click [PILOT SPARK] or [RESET GRID].',
        whatItDoes: 'Controls stoichiometry, jet inertia, turbulence eddies, and grid reignition.',
        placement: 'left',
      },
      {
        id: 'cb-4',
        title: 'Spectral Optics & 2D Slice Plane',
        badge: 'CFD LAB // OPTICS',
        level: 'advanced',
        targetSelector: '#select-colormap',
        fallbackSelector: '#controls-panel',
        activateSelector: '.inspector-tab-btn[data-tab="optics"]',
        whatToDo: 'Try Blue 431nm CH* or FLIR colormaps, adjust Raymarch Steps, and switch the 2D Diagnostic Field or Z-Plane.',
        whatItDoes: 'Changes shader emission physics and slices any Z-plane (0–63) of the voxel grid.',
        placement: 'left',
      },
      {
        id: 'cb-5',
        title: 'Live Hydrodynamics & 2D Voxel Probe',
        badge: 'CFD LAB // TELEMETRY',
        level: 'intermediate',
        targetSelector: '.slice-section',
        fallbackSelector: '#left-dock-container',
        ensureHudOpenSelector: '#btn-toggle-telemetry:not(.active)',
        whatToDo: 'Hover over the 2D Axial Cross-Section canvas and watch Gr, Ra, Pe, Fr, and Roper bars above/below.',
        whatItDoes: 'Probes internal cross-section fields and quantifies convective vs diffusive regimes.',
        placement: 'right',
      },
      {
        id: 'cb-6',
        title: 'Toggle Side Docks Anytime',
        badge: 'CFD LAB // TOPBAR',
        level: 'beginner',
        targetSelector: '#btn-toggle-telemetry',
        fallbackSelector: '.topbar-tools',
        whatToDo: 'Use Telemetry and Parameters buttons in the top bar to hide/show docks for a fullscreen flame view.',
        whatItDoes: 'Keeps the solver running cleanly while adjusting screen layout.',
        placement: 'bottom',
      },
    ],
    shortcuts: [
      { keys: ['1'], action: '0.0g (ISS Microgravity)' },
      { keys: ['2'], action: '0.165g (Moon)' },
      { keys: ['3'], action: '0.38g (Mars)' },
      { keys: ['4'], action: '1.0g (Earth)' },
      { keys: ['5'], action: '2.5g (Hyper-G)' },
      { keys: ['6'], action: '-1.0g (Inverted)' },
      { keys: ['Drag', 'Scroll'], action: 'Orbit & zoom 3D burner chamber' },
    ],
    keywords: ['combustion', 'cfd', 'navier-stokes', 'flame', 'grashof', 'rayleigh', 'peclet', 'froude', 'slice', 'voxel', 'droplet', 'spark', 'colormap', '431nm', 'vorticity', 'hotkeys'],
  },
  {
    id: 'oxygen-map',
    order: 8,
    navLabel: '06 Oxygen Evidence Map',
    code: 'DATA-01 // 2,107 UNIFIED RECORDS',
    title: 'Oxygen & Pressure Evidence Map',
    subtitle: 'Full scientific workbench: 2,055 runs, 6-bucket audit, 8-check sim gate, 7-param OAT & AI',
    routeHref: '/oxygen-map',
    routeLabel: 'Open Evidence Map',
    animationKind: 'oxygen-quadrant',
    beginnerOverview:
      'The Oxygen & Pressure Evidence Map is Project Pyros’s complete scientific verification workstation. Plot all 2,107 NASA records (2,055 runs + 49 matrix summaries + 3 planned lunar entries) on the (O2%, Pressure) plane, test habitat targets like Moon Base (34% O2 / 8.2 psi), audit strict 6-bucket coverage, run 8-check experiment-vs-simulation comparability gates, sweep 7-parameter OAT sensitivity, check NASA-STD-6001B divergence, ask the Grounded AI, and export SHA-256 manifest reports.',
    whatYouLearn: [
      'How to set target atmospheres via presets, unit toggles (atm / kpa / psi), crosshair clicks, and tolerance boxes.',
      'How to narrow 2,107 records using 14+ multi-dimensional and advanced filters (geometry, airflow, ignition, sensor).',
      'How to use every lower workbench: 25-field Inspector, 8-Check Sim Gate, 7-Param OAT Sensitivity, Gap Proposals, 4-Run Pin Comparison, NASA-STD-6001B Divergence, Grounded AI, and CSV/JSON/MD exports.',
    ],
    workflowSteps: [
      {
        step: 1,
        title: 'Pick Habitat Preset & Target Crosshair',
        level: 'beginner',
        action: 'Select ISS, Test Standard, Moon Base, or Spacesuit (or click anywhere on the scatter plot and resize Tolerance Window Tight/Standard/Wide).',
        result: 'Updates the 5-tier Verdict banner, Exact/Close/O2-only/P-only/Missing-both/Outside counts, and 6 derived physics models.',
      },
      {
        step: 2,
        title: 'Filter & Inspect Individual NASA Runs',
        level: 'intermediate',
        action: 'Filter by Investigation, Campaign, Material, Fuel State, Gravity, Outcome, or click "More Filters". Click any scatter point or table row below.',
        result: 'Opens the 25-field Evidence Inspector Drawer with Measured/Derived/Not-reported provenance and a Pin Compare button.',
      },
      {
        step: 3,
        title: 'Run Gap Analysis, 8-Check Gate & OAT Sensitivity',
        level: 'advanced',
        action: 'Inspect the 10-dim Research Gap cards & Hypothetical Proposals, compare a selected run in the 8-Check Residual Gate, and switch axes in the 7-Param OAT Sensitivity Explorer.',
        result: 'Prevents invalid numerical comparisons across mismatched gravities/geometries and pinpoints exact parameter excursions.',
      },
      {
        step: 4,
        title: 'Launch 3D Simulator, Ask AI or Export Reproducible Reports',
        level: 'advanced',
        action: 'Click Launch Simulator inside the Physics Panel to hand off conditions to /station, /moon, /mars, /rover, or /combustion—or click Ask Grounded AI and Export CSV/JSON/MD.',
        result: 'Creates non-destructive simulator handoffs and exports reproducible v3.0 manifests with CSV SHA-256 hashes.',
      },
    ],
    controls: [
      {
        id: 'ox-presets',
        name: '1. Habitat Reference Presets (ISS / Standard / Moon / Suit)',
        uiLocation: 'Left control panel (top)',
        level: 'beginner',
        controlType: 'Button',
        whatToDo: 'Click ISS (21% / 14.7 psi), Exploration Test Standard (30% / 10.2 psi), Moon Base (34% / 8.2 psi), or Spacesuit (100% / 4.3 psi).',
        whatItDoes: 'Sets target O2%, pressure, gravity, material, and airflow simultaneously for instant evidence matching.',
        spotlightSelector: '.oxmap-preset-grid',
      },
      {
        id: 'ox-targets',
        name: '2 & 3. Atmospheric Targets, Pressure Units & Matching Window',
        uiLocation: 'Left control panel (.oxmap-controls-panel)',
        level: 'beginner',
        controlType: 'Slider',
        whatToDo: 'Switch atm/kpa/psi units, set O2%, Pressure, Gravity (g), Material, Airflow (cm/s), and Tight/Standard/Wide matching tolerances.',
        whatItDoes: 'Resizes the scatter plot dashed tolerance window and recomputes all 6 reconciliation buckets live.',
        spotlightSelector: '.oxmap-controls-panel',
      },
      {
        id: 'ox-filters',
        name: '4. Multi-Dimensional & Advanced Filters',
        uiLocation: 'Left control panel (lower half + More Filters)',
        level: 'intermediate',
        controlType: 'Input / Filter',
        whatToDo: 'Filter by Investigation (24), Campaign (8), Material, Fuel State, Gravity Regime, Record Category, Data Source, Outcome, Pillar, or expand "More Filters" (Geometry, Airflow Min/Max, Ignition, Temp/Sensor).',
        whatItDoes: 'Filters the scatter plot, dynamic coverage KPIs, and separated run tables in real time with exact parity.',
        spotlightSelector: '.oxmap-filter-grid',
      },
      {
        id: 'ox-scatter',
        name: 'Interactive Scatter Plot & Missing-Axis Strips',
        uiLocation: 'Right main canvas (.oxmap-plot-column)',
        level: 'beginner',
        controlType: 'Plot / Canvas',
        whatToDo: 'Click empty plot space to move the target crosshair, scroll to zoom, drag to pan, and hover or click any dot, missing-axis point, historical fire star, or matrix square.',
        whatItDoes: 'Visualizes empirical density across 0–100% O2 and 0–5.2 atm while keeping missing-pressure (193) and missing-O2 (10) runs visible instead of dropping or zero-coercing them.',
        tryThis: 'Zoom into 30–36% O2 near 0.56 atm and click a point to inspect its 25 fields.',
        spotlightSelector: '.oxmap-plot-column',
      },
      {
        id: 'ox-verdict-physics',
        name: '5-Tier Evidence Verdict, 6 Physics Models & Simulator Handoff',
        uiLocation: 'Below scatter chart (.oxmap-verdict-banner)',
        level: 'intermediate',
        controlType: 'Workbench',
        whatToDo: 'Inspect verdict tone & limitations, review Dalton/Roper/Grashof/O2 Enhancement/Quiescent cards, and click Launch Simulator to send conditions to /station, /moon, /mars, /rover, or /combustion.',
        whatItDoes: 'Explicitly distinguishes empirical evidence from derived estimates and creates an EvidenceHandoffBanner session.',
        spotlightSelector: '.oxmap-verdict-banner',
      },
      {
        id: 'ox-gap-proposals',
        name: '10-Parameter Gap Analyzer & Hypothetical Proposals',
        uiLocation: 'Middle section (.oxmap-gap-panel)',
        level: 'advanced',
        controlType: 'Workbench',
        whatToDo: 'Check which of the 10 target dimensions are Supported, Partial, or Unsupported—and review Hypothetical Research Proposals (explicitly tagged NOT APPROVED NASA EXPERIMENTS).',
        whatItDoes: 'Surfaces missing partial-g / high-O2 experimental combinations scientifically.',
        spotlightSelector: '.oxmap-gap-panel',
      },
      {
        id: 'ox-sim-gate',
        name: 'Experiment vs Simulation 8-Check Comparability Gate',
        uiLocation: 'Lower workbench (.oxmap-exp-sim-panel)',
        level: 'advanced',
        controlType: 'Workbench',
        whatToDo: 'Select an experimental run and compare against Active Scenario, Presets, or Mars Ambient across 8 structural comparability checks.',
        whatItDoes: 'Blocks invalid numeric residuals ("NOT DIRECTLY COMPARABLE") whenever gravity, fuel phase, geometry, or unreported axes mismatch.',
        spotlightSelector: '.oxmap-exp-sim-panel',
      },
      {
        id: 'ox-sensitivity',
        name: '7-Parameter OAT Sensitivity & Density Explorer',
        uiLocation: 'Lower workbench (.oxmap-sensitivity-panel)',
        level: 'advanced',
        controlType: 'Plot / Canvas',
        whatToDo: 'Switch between Oxygen, Pressure, Gravity, Airflow density bars and the 7-Param OAT Explorer; click any bar to jump the target crosshair there.',
        whatItDoes: 'Displays empirical support density and non-causal one-at-a-time model sweeps with excursion alerts.',
        spotlightSelector: '.oxmap-sensitivity-panel',
      },
      {
        id: 'ox-coverage-std-queue',
        name: '6-Bucket Coverage, NASA-STD-6001B & 4-Run Comparison Queue',
        uiLocation: 'Lower panels (.oxmap-coverage-card, #std6001-divergence, .oxmap-workbench-panel)',
        level: 'advanced',
        controlType: 'Workbench',
        whatToDo: 'Copy the dataset SHA-256, expand Counting Rules, inspect NASA-STD-6001B vs 0g divergence, pin 2–4 runs side-by-side, and inspect the 10-Regime Coverage Matrix.',
        whatItDoes: 'Proves mutually exclusive reconciliation (sum = 2,055) and highlights where Earth 1g fire standards fail in space.',
        spotlightSelector: '.oxmap-coverage-card',
      },
      {
        id: 'ox-tables-ai-exports',
        name: 'Tabbed Run Tables, Ask Grounded AI & CSV/JSON/MD Exports',
        uiLocation: 'Hero action strip (.oxmap-topbar-actions) & bottom tables (.oxmap-table-panel)',
        level: 'advanced',
        controlType: 'Button',
        whatToDo: 'Switch between Matched Runs, Partial & Missing, and Matrix/Planned tables; click Ask Grounded AI; or download CSV / Report JSON / Report MD.',
        whatItDoes: 'Provides full provenance tables, grounded Q&A strictly citing retrieved runs, and reproducible v3.0 report bundles.',
        spotlightSelector: '.oxmap-topbar-actions',
      },
    ],
    deepDive: [
      {
        title: 'Canonical 6-Bucket Mutual Exclusivity & Null Preservation',
        badge: 'RECONCILIATION SPEC',
        summary: 'Every one of the 2,055 experimental runs enters exactly one bucket: Exact + Close + O2-only + Pressure-only + Missing-both + Outside = 2,055.',
        technicalDetails: [
          'Dataset splits cleanly into 2,040 PSI CSV rows + 15 NTRS Saffire IV–VI / SoFIE-GEL runs = 2,055 runs, plus 49 matrix summaries and 3 planned entries (2,107 total).',
          '193 runs lack pressure, 10 lack O2, and 1 lacks both—preserved explicitly as null and rendered on dedicated missing-axis plot strips.',
        ],
      },
      {
        title: '8-Check Comparability Gate & Non-Causal OAT Policy',
        badge: 'SCIENTIFIC GUARDRAILS',
        summary: 'Prevents misinterpreting 0g proxy data or unvalidated simulations as direct partial-gravity validation.',
        technicalDetails: [
          'Moon Base (34% O2, 8.2 psi, 0.165g) triggers "requires_scientific_review" on Oxygen Enhancement (0.87x) because 1.4-exponent correlation does not guarantee safety at elevated 34% mole fraction.',
          'OAT sensitivity sweeps vary one input at a time purely for reduced-order model exploration, never claiming empirical causality.',
        ],
      },
    ],
    tourSteps: [
      {
        id: 'ox-1',
        title: 'Quick Habitat Presets',
        badge: 'EVIDENCE MAP // PRESETS',
        level: 'beginner',
        targetSelector: '.oxmap-preset-grid',
        fallbackSelector: '.oxmap-controls-panel',
        whatToDo: 'Click any preset (ISS Air, Moon Base 34%, Artemis 26%, Mars Suit, Skylab 72%) to jump straight to a mission target.',
        whatItDoes: 'Snaps O2%, total pressure, and gravity sliders to NASA flight reference values and recalculates the 2,107-record pool.',
        placement: 'right',
      },
      {
        id: 'ox-2',
        title: 'Atmospheric Target Sliders & Gas Check',
        badge: 'EVIDENCE MAP // TARGETS',
        level: 'beginner',
        targetSelector: '.oxmap-controls-panel > .oxmap-control-block:nth-child(3)',
        fallbackSelector: '.oxmap-controls-panel',
        whatToDo: 'Tune Target O2 %, Total Pressure (kPa/psi), and Target Gravity, or press Switch to Mars Ambient.',
        whatItDoes: 'Updates partial O2 pressure (pO2), NASA-STD-6001 flame-risk warnings, and hypoxia status in real time.',
        placement: 'right',
      },
      {
        id: 'ox-3',
        title: 'Evidence Matching Window Tolerances',
        badge: 'EVIDENCE MAP // TOLERANCE',
        level: 'beginner',
        targetSelector: '.oxmap-controls-panel > .oxmap-control-block:nth-child(4)',
        fallbackSelector: '.oxmap-controls-panel',
        whatToDo: 'Widen or tighten the ±O2 % and ±Pressure kPa matching window.',
        whatItDoes: 'Controls the green crosshair tolerance box on the plot and narrows or expands strict empirical evidence matches.',
        placement: 'right',
      },
      {
        id: 'ox-4',
        title: 'Material, Fuel, Gravity & Bucket Filters',
        badge: 'EVIDENCE MAP // FILTERS',
        level: 'intermediate',
        targetSelector: '.oxmap-controls-panel > .oxmap-control-block:nth-child(5)',
        fallbackSelector: '.oxmap-filter-grid',
        whatToDo: 'Filter by Gravity Tier, Material (Nomex, Cotton, Silicone), Fuel (CH4, Heptane), Investigation, or Evidence Bucket.',
        whatItDoes: 'Isolates exactly comparable spaceflight tests across executed runs, matrix specs, incidents, and planned payloads.',
        placement: 'right',
      },
      {
        id: 'ox-5',
        title: 'Plot Zoom Presets & Legend Controls',
        badge: 'EVIDENCE MAP // VIEWPORT',
        level: 'beginner',
        targetSelector: '.oxmap-zoom-toolbar',
        fallbackSelector: '.oxmap-plot-column',
        whatToDo: 'Use Zoom +/−, Presets (Full 0–5.2 atm, Spacecraft 0–1.5 atm, Partial-G Band), or toggle gridlines.',
        whatItDoes: 'Reframes dense mission clusters cleanly without losing your selected atmosphere crosshair.',
        placement: 'bottom',
      },
      {
        id: 'ox-6',
        title: 'Interactive Scatter Plot & Inspector',
        badge: 'EVIDENCE MAP // SCATTER PLOT',
        level: 'beginner',
        targetSelector: '.oxmap-scatter-wrap',
        fallbackSelector: '.oxmap-plot-column',
        whatToDo: 'Click empty canvas space to move the target crosshair, scroll to zoom, or click any dot/square to inspect 25 NASA fields.',
        whatItDoes: 'Visualizes executed experiments, test-matrix boundaries, historical accidents, and planned missions together.',
        placement: 'left',
      },
      {
        id: 'ox-7',
        title: '5-Tier Verdict & Direct 3D Lab Bridge',
        badge: 'EVIDENCE MAP // VERDICT',
        level: 'intermediate',
        targetSelector: '.oxmap-verdict-main',
        fallbackSelector: '.oxmap-verdict-banner',
        whatToDo: 'Read empirical confidence tier and derived physics models, or click Launch Simulator to hand off into Station/Mars/Moon/CFD.',
        whatItDoes: 'Separates proven empirical flight coverage from model extrapolations and transfers atmospheric state directly to 3D.',
        placement: 'bottom',
      },
      {
        id: 'ox-8',
        title: '10-Parameter Gap Analyzer & Proposals',
        badge: 'EVIDENCE MAP // GAP ANALYZER',
        level: 'advanced',
        targetSelector: '.oxmap-gap-head',
        fallbackSelector: '.oxmap-gap-panel',
        whatToDo: 'Check Supported vs Partial vs Unsupported dimensions below and inspect clearly labeled Hypothetical Proposals.',
        whatItDoes: 'Surfaces exact microgravity/partial-gravity or pressure voids where no NASA empirical data exists.',
        placement: 'bottom',
      },
      {
        id: 'ox-9',
        title: '8-Check Experiment vs Simulation Gate',
        badge: 'EVIDENCE MAP // SIM GATE',
        level: 'advanced',
        targetSelector: '.oxmap-exp-sim-selectors',
        fallbackSelector: '.oxmap-exp-sim-panel',
        whatToDo: 'Select any NASA run to compare against your habitat target or Mars ambient across 8 scientific validity checks.',
        whatItDoes: 'Blocks invalid numeric error residuals whenever gravity, oxidizer, or geometry conditions diverge.',
        placement: 'bottom',
      },
      {
        id: 'ox-10',
        title: '7-Parameter OAT Sensitivity & Sweeps',
        badge: 'EVIDENCE MAP // SENSITIVITY',
        level: 'advanced',
        targetSelector: '.oxmap-sens-head',
        fallbackSelector: '.oxmap-sensitivity-panel',
        whatToDo: 'Switch axes (Oxygen, Pressure, Gravity, Airflow, 7-Param OAT Explorer) and click bars to sweep the target crosshair.',
        whatItDoes: 'Exposes empirical density deserts and flammability excursion thresholds across variable sweeps.',
        placement: 'bottom',
      },
      {
        id: 'ox-11',
        title: 'Grounded AI, STD-6001 Audit & Exports',
        badge: 'EVIDENCE MAP // AI & EXPORT',
        level: 'advanced',
        targetSelector: '.oxmap-topbar-actions',
        whatToDo: 'Click Ask Grounded AI, NASA-STD-6001 Audit, 11 Sources, or download CSV / Report JSON / Report MD.',
        whatItDoes: 'Produces SHA-256 checksummed audit reports and source-grounded technical explanations.',
        placement: 'bottom',
      },
    ],
    shortcuts: [
      { keys: ['Click Plot'], action: 'Set target (O2%, Pressure) crosshair' },
      { keys: ['Scroll'], action: 'Zoom scatter envelope (0–5.2 atm)' },
      { keys: ['Drag'], action: 'Pan zoomed scatter plot' },
      { keys: ['Click Dot / Row'], action: 'Open 25-field Evidence Inspector Drawer' },
    ],
    keywords: ['oxygen map', 'evidence', 'scatter', '2107', '2055', '6-bucket', '8-check', 'oat', 'sensitivity', 'std-6001', 'csv', 'json', 'markdown', 'ai', 'gap', 'pin compare', 'handoff'],
  },
  {
    id: 'archives',
    order: 9,
    navLabel: 'Archives, Audits & AI',
    code: 'SYS-08 // RESEARCH TOOLS',
    title: 'Archives, Criteria Audit, Sources & Cross-Lab Bridges',
    subtitle: 'Master the 22-Mission Explorer, Knowledge Graph Comparison, 6-Step Audit, Sources & Scenario SI',
    animationKind: 'archives-graph',
    beginnerOverview:
      'Beyond the 3D scenes, Project Pyros includes powerful cross-platform research modals accessible from the Home Portal, /station, and /oxygen-map: the 22-Mission Investigation Explorer (with Knowledge Graph cross-comparison), the 6-Step NASA Criteria Verification Audit, the 11 Official NASA Sources Library, and the Evidence-to-Simulator Handoff Bridge.',
    whatYouLearn: [
      'How to search, filter, inspect sensors/variables, and compare any 2 NASA missions side-by-side via the 352-edge Knowledge Graph.',
      'What the 6-Step Criteria Audit verifies (Environments, Hardware Lineage, Spacesuits vs Exploration, 0g–1g Physics, Earth Spinoffs, Sources).',
      'How the Evidence-to-Simulator Handoff Banner lets you test NASA test records directly inside /station, /mars, /moon, /rover, and /combustion.',
    ],
    workflowSteps: [
      {
        step: 1,
        title: 'Search & Filter the 22-Investigation Archive',
        level: 'beginner',
        action: 'Open "22 NASA Missions" (Home) or "Archive" (/station & /oxygen-map). Filter by Pillar (Prevention/Detection/Suppression), Fuel Type (Solid/Liquid/Gas/Aerosol), or Hardware (CIR/MDCA/MSG/Cygnus).',
        result: 'Narrows down flight dossiers to the exact NASA campaigns matching your research question.',
      },
      {
        step: 2,
        title: 'Inspect Sensors, Variables & Compare Any 2 Missions',
        level: 'intermediate',
        action: 'Click any mission card to view Diagnostic Sensors and Within-Investigation Variables, or use Cross-Investigation Comparison to link 2 missions (e.g., BASS vs BASS-II or BRE vs BASS).',
        result: 'Displays hardware lineages, fuel differences, and graph traversal relationships (352 directed edges across 22 nodes).',
      },
      {
        step: 3,
        title: 'Run the 6-Step Criteria Audit & Official Sources',
        level: 'advanced',
        action: 'Open Science Missions / Audit to step through all 6 challenge verification panels (including Earth Spinoffs 9582, 9407, 9918), or click Sources for 11 official portals + NTRS papers.',
        result: 'Provides evaluator-ready proof linking software outputs to canonical NASA references.',
      },
    ],
    controls: [
      {
        id: 'arc-explorer',
        name: '22-Investigation Explorer Modal',
        uiLocation: 'Home (Browse Flight Archive) · /station & /oxygen-map (Archive)',
        level: 'intermediate',
        controlType: 'Workbench',
        whatToDo: 'Filter by Pillar, Fuel, Hardware; open any Dossier; inspect Diagnostic Sensors & Within-Investigation Variables; or click Launch in Station / Apply on Map.',
        whatItDoes: 'Bridges historical ISS/Shuttle/Cygnus campaigns directly to live 3D simulation states and docked drawers.',
      },
      {
        id: 'arc-compare',
        name: 'Cross-Investigation Knowledge Graph Compare',
        uiLocation: 'Inside 22-Investigation Explorer',
        level: 'advanced',
        controlType: 'Workbench',
        whatToDo: 'Select two investigations (e.g. FLEX vs FLEX-2, SAME vs DAFT) and run Compare.',
        whatItDoes: 'Computes side-by-side atmospheric/fuel deltas and software indexing paths across 352 NetworkX edges.',
      },
      {
        id: 'arc-audit',
        name: '6-Step NASA Criteria Compliance Audit',
        uiLocation: 'Home (Science Missions) · Topbar (Audit)',
        level: 'intermediate',
        controlType: 'Workbench',
        whatToDo: 'Step through Tabs 01–06 covering Habitable Environments, Hardware & Sensors, Spacesuits & Atmospheres, Partial-G Physics, Earth Spinoffs, and 11 NASA Sources.',
        whatItDoes: 'Demonstrates full requirement verification with live backend status verification.',
      },
      {
        id: 'arc-sources',
        name: 'Official NASA Sources & NTRS Citations Modal',
        uiLocation: 'Home Header (Sources) · /oxygen-map (Sources tab)',
        level: 'beginner',
        controlType: 'Workbench',
        whatToDo: 'Search across the 11 Official NASA Resources (PSI, NTRS, Glenn, SP-2016-627, NASA-STD-6001B, Apollo reports, Spinoffs) and curated flight NTRS papers.',
        whatItDoes: 'Provides instant canonical links and campaign cross-references.',
      },
    ],
    deepDive: [
      {
        title: '352-Edge NetworkX Knowledge Graph Lineage',
        badge: 'GRAPH ENGINE',
        summary: 'Links 22 investigations across 6 edge types: SHARES_FUEL_TYPE (150), SHARES_HARDWARE (134), SAME_PROJECT (36), COMPLEMENTARY_PILLAR (16), SHARED_INSTRUMENT (10), CONTINUATION_OF (6).',
        technicalDetails: [
          'Distinguishes software indexing links (e.g. BRE gaseous emulation <-> BASS solid flammability, SAME <-> DAFT P-Trak/DustTrak) from physical equivalence.',
          'All graph queries work via FastAPI /investigations/{id}/compare/{id2} with automatic client-side embedded fallback.',
        ],
      },
    ],
    tourSteps: [],
    keywords: ['archive', '22 missions', 'explorer', 'compare', 'knowledge graph', 'audit', 'criteria', 'spinoffs', 'sources', 'ntrs', 'nasa-std-6001b'],
  },
  {
    id: 'shortcuts',
    order: 10,
    navLabel: 'Shortcuts & Glossary',
    code: 'REF-10 // CHEAT SHEET',
    title: 'Controls, Shortcuts & Full Glossary',
    subtitle: 'Complete mouse/keyboard bindings, camera recovery tips, and all technical terms',
    animationKind: 'navigation-gestures',
    beginnerOverview:
      'Use this page anytime as your master cheat sheet. Every 3D environment shares unified mouse orbit/zoom and WASD flight bindings, a one-click Reset Camera button, collapsible HUD panels, and plain-English definitions for every NASA and physics term in Project Pyros.',
    whatYouLearn: [
      'Every keyboard shortcut across Home Portal, 3D scenes, CFD Flame Lab, and Controls Popover.',
      'How to recover lost cameras or reopen collapsed HUD panels immediately.',
      'Clear definitions for all 12 core spacefire, avionics, and data-integrity terms.',
    ],
    workflowSteps: [
      {
        step: 1,
        title: 'Orbit & Zoom with Mouse / Trackpad',
        level: 'beginner',
        action: 'Click & drag to orbit around the active apparatus, rover, or habitat; scroll wheel to zoom in/out.',
        result: 'Smoothly inspects 3D models without drifting away from the focal point.',
      },
      {
        step: 2,
        title: 'Fly Freely Inside 3D Labs',
        level: 'beginner',
        action: 'Use W/A/S/D for horizontal movement and Space / Shift to elevate or descend.',
        result: 'Explores tight spaces inside ISS modules, Jezero craters, and the Rover WEB bay.',
      },
      {
        step: 3,
        title: 'Instant Recovery: Reset Camera & Reopen HUD',
        level: 'intermediate',
        action: 'Click Reset in the top bar (or any bottom viewpoint pill) if you lose sight of the scene; click HUD or the left-edge reopen tab if a HUD panel is hidden.',
        result: 'Restores default camera framing and control docks with zero page reload.',
      },
    ],
    controls: [
      {
        id: 'sc-reset',
        name: 'Reset Camera & Viewpoint Strip',
        uiLocation: 'Top-right toolbar (#btn-reset-cam) & bottom bar',
        level: 'beginner',
        controlType: 'Button',
        whatToDo: 'Click Reset in the top bar, or pick any named camera pill along the bottom.',
        whatItDoes: 'Snaps the 3D camera smoothly back to a clean hero framing.',
        spotlightSelector: '#btn-reset-cam',
      },
      {
        id: 'sc-hud-toggle',
        name: 'HUD Collapse / Reopen & Fullscreen',
        uiLocation: 'Top bar (#btn-toggle-hud, #btn-fullscreen) & left edge (#tab-reopen-hud)',
        level: 'beginner',
        controlType: 'Button',
        whatToDo: 'Click HUD (or the < arrow inside the panel) to hide side panels; click Open HUD on the left edge to restore; click Fullscreen for immersive view.',
        whatItDoes: 'Toggles unobstructed 3D viewing without disrupting running simulations.',
      },
    ],
    deepDive: [
      {
        title: 'URL Parameters for Direct Guide & Tour Access',
        badge: 'POWER USER URLS',
        summary: 'Bookmark or share deep links to open the Guide Hub or Live Screen Tour directly on any route.',
        technicalDetails: [
          'Append ?guide=1 to any route (e.g. /combustion?guide=1) to open the Guide Hub scoped to that lab.',
          'Append ?tour=1 (e.g. /rover?tour=1) to launch the Live Screen Spotlight Tour immediately.',
          'Append ?reset_guide=1 (e.g. /?reset_guide=1) to clear your own visitor flag and preview the first-time onboarding.',
        ],
      },
    ],
    tourSteps: [],
    shortcuts: [
      { keys: ['Drag'], action: 'Orbit 3D camera / Pan zoomed Oxygen Map' },
      { keys: ['Scroll'], action: 'Zoom 3D viewport / Zoom Oxygen Map' },
      { keys: ['W', 'A', 'S', 'D'], action: 'Free-fly forward / left / back / right in 3D labs' },
      { keys: ['Space', 'Shift'], action: 'Move camera up / down in 3D labs' },
      { keys: ['1', '–', '5'], action: 'Switch environments 01–05 on Home Portal (/)' },
      { keys: ['1', '–', '6'], action: 'Switch gravity presets in CFD Flame Lab (/combustion)' },
      { keys: ['H', '?'], action: 'Toggle route Navigation Controls popover' },
      { keys: ['←', '→'], action: 'Step backward / forward in Live Screen Tour' },
      { keys: ['Esc'], action: 'Close Guide, Spotlight Tour, or active Modal' },
    ],
    keywords: ['shortcuts', 'keys', 'wasd', 'drag', 'scroll', 'reset', 'hud', 'glossary', 'url', 'parameters', 'terms'],
  },
];

export const ROUTE_TO_SECTION_MAP: Record<string, GuideSectionId> = {
  '/': 'portal',
  '/station': 'station',
  '/mars': 'mars',
  '/rover': 'rover',
  '/moon': 'moon',
  '/combustion': 'combustion',
  '/oxygen-map': 'oxygen-map',
};

export function getSectionForPathname(pathname: string | null | undefined): GuideSectionId {
  if (!pathname) return 'quickstart';
  const normalized = pathname.length > 1 ? pathname.replace(/\/+$/, '') : pathname;
  return ROUTE_TO_SECTION_MAP[normalized] || 'quickstart';
}

export function getGuideSectionById(id: GuideSectionId | string): GuideSection {
  return GUIDE_SECTIONS.find((sec) => sec.id === id) || GUIDE_SECTIONS[0];
}

export function computeTourKey(sectionId: GuideSectionId, phase: GuidePhase = 'any'): string {
  if ((sectionId === 'station' || sectionId === 'rover') && (phase === 'exterior' || phase === 'interior')) {
    return `${sectionId}:${phase}`;
  }
  return sectionId;
}

export function getSpotlightStepsForSection(
  sectionId: GuideSectionId,
  phase: GuidePhase = 'any',
  maxLevel: 'all' | 'essentials' = 'all',
): GuideTourStep[] {
  const section = getGuideSectionById(sectionId);
  const rawSteps =
    section.tourSteps.length > 0 ? section.tourSteps : getGuideSectionById('quickstart').tourSteps;

  let filtered = rawSteps;
  if (phase !== 'any') {
    const phaseMatches = rawSteps.filter(
      (step) => !step.requiredPhase || step.requiredPhase === 'any' || step.requiredPhase === phase,
    );
    if (phaseMatches.length > 0) filtered = phaseMatches;
  }

  if (maxLevel === 'essentials') {
    const basicMatches = filtered.filter((step) => step.level !== 'advanced');
    if (basicMatches.length > 0) filtered = basicMatches;
  }

  return filtered;
}

export function filterGuideSections(query: string): GuideSection[] {
  const q = query.trim().toLowerCase();
  if (!q) return GUIDE_SECTIONS;

  return GUIDE_SECTIONS.filter((sec) => {
    const haystack = [
      sec.title,
      sec.subtitle,
      sec.navLabel,
      sec.beginnerOverview,
      ...sec.keywords,
      ...sec.whatYouLearn,
      ...sec.controls.flatMap((c) => [c.name, c.whatToDo, c.whatItDoes, c.uiLocation, c.level]),
      ...sec.deepDive.flatMap((d) => [d.title, d.summary, ...d.technicalDetails]),
    ]
      .join(' ')
      .toLowerCase();
    return haystack.includes(q);
  });
}
