export interface TelemetrySpec {
  gravityLabel: string;
  gravityValue: string;
  gravityCaption: string;
  atmosphereLabel: string;
  atmosphereValue: string;
  atmosphereCaption: string;
  pressureLabel: string;
  pressureValue: string;
  pressureCaption: string;
  pipelineLabel: string;
  pipelineValue: string;
  pipelineCaption: string;
}

export interface EnvironmentSpec {
  id: 'station' | 'mars' | 'rover' | 'moon' | 'combustion';
  indexLabel: string;
  code: string;
  title: string;
  headingLines: [string, string];
  shortSubtitle: string;
  gravityBadge: string;
  href: string;
  launchLabel: string;
  description: string;
  capabilities: [string, string, string];
  image?: string;
  previewBadge: string;
  previewCallout: string;
  telemetry: TelemetrySpec;
}

export const HOME_STATS = [
  { value: '5', label: '3D Environments' },
  { value: '22', label: 'NASA Datasets' },
  { value: '-1.22–2.55 g', label: 'Gravity Envelope' },
] as const;

export const ENVIRONMENTS: EnvironmentSpec[] = [
  {
    id: 'station',
    indexLabel: '01',
    code: 'ENV-01 // ISS ORBITAL',
    title: 'Orbital Research Laboratory',
    headingLines: ['Orbital Research', 'Laboratory'],
    shortSubtitle: 'Destiny & Columbus modules in microgravity',
    gravityBadge: '0.00 g',
    href: '/station',
    launchLabel: 'Launch Orbital Simulation',
    description:
      'Operate Environmental Control and Life Support (ECLSS) oxygen and artificial-gravity envelopes inside the ISS Destiny & Columbus modules alongside 22 historical NASA combustion investigations and the Scenario Intelligence analyzer.',
    capabilities: [
      'ECLSS O2/N2 & artificial gravity controls',
      '22-mission NASA physical dataset presets',
      'Live scenario intelligence & Roper scaling',
    ],
    image: '/assets/showcase/art_iss@2x.png',
    previewBadge: 'ISS // 0.00g MICROGRAVITY',
    previewCallout: 'Destiny & Columbus MSG / CIR Suite',
    telemetry: {
      gravityLabel: 'Gravity Regime',
      gravityValue: '0.00 g (0–2 g ctrl)',
      gravityCaption: 'Microgravity baseline',
      atmosphereLabel: 'Atmosphere',
      atmosphereValue: '21.0% O2 / N2',
      atmosphereCaption: 'Nominal mix (0–100% slider)',
      pressureLabel: 'Total Pressure',
      pressureValue: '101.3 kPa',
      pressureCaption: '14.7 psi cabin baseline',
      pipelineLabel: 'Flame Geometry',
      pipelineValue: 'Spherical Soot Shell',
      pipelineCaption: 'Diffusion-controlled steady state',
    },
  },
  {
    id: 'mars',
    indexLabel: '02',
    code: 'ENV-02 // JEZERO CRATER',
    title: 'Mars Planetary Surface',
    headingLines: ['Mars Planetary', 'Surface'],
    shortSubtitle: 'CO₂ exosphere & pressurized habitat',
    gravityBadge: '0.38 g',
    href: '/mars',
    launchLabel: 'Launch Mars Simulation',
    description:
      'Traverse Jezero Crater delta stratigraphy between the Sky-Crane descent lander, atmospheric research habitat, and an external combustion chamber capable of venting pressurized air directly to tenuous Martian CO2.',
    capabilities: [
      '0.38 g partial buoyancy convection model',
      'Sealed vs vented combustion state toggle',
      '6 surface & avionics camera viewpoints',
    ],
    image: '/assets/showcase/art_mars_sphere@2x.png',
    previewBadge: 'MARS // 0.38g JEZERO DELTA',
    previewCallout: '95.32% CO2 // Hypoxic Vent Testbed',
    telemetry: {
      gravityLabel: 'Gravity Regime',
      gravityValue: '0.38 g (3.72 m/s²)',
      gravityCaption: 'Partial Martian buoyancy',
      atmosphereLabel: 'Atmosphere',
      atmosphereValue: '95.32% CO2 exterior',
      atmosphereCaption: '0.13% ambient O2',
      pressureLabel: 'Total Pressure',
      pressureValue: '0.636 kPa ambient',
      pressureCaption: '101.3 kPa sealed chamber',
      pipelineLabel: 'Chamber Modes',
      pipelineValue: 'Sealed / Vent to CO2',
      pipelineCaption: 'Reduced buoyancy vs Earth 1g',
    },
  },
  {
    id: 'rover',
    indexLabel: '03',
    code: 'ENV-03 // WEB AVIONICS',
    title: 'Rover Electrical Fault Lab',
    headingLines: ['Rover Electrical', 'Fault Lab'],
    shortSubtitle: '28V Warm Electronics Box & FLIR diagnostics',
    gravityBadge: '0.38 g',
    href: '/rover',
    launchLabel: 'Launch Rover Simulation',
    description:
      'Inspect a multi-stage 28V power distribution short circuit across the Power Control Unit, RAD750 RCE CPU, Li-Ion battery bus, and motor PWM controllers using live raycasting and Ironbow FLIR thermal imaging.',
    capabilities: [
      'Normal, Circuit trace & FLIR thermal modes',
      'Component raycasting & bus load curves',
      '7-stage fault progression scrubber',
    ],
    image: '/assets/showcase/art_rover_vehicle@2x.png',
    previewBadge: 'WEB // 28V AVIONICS BUS',
    previewCallout: '7-Stage Thermal Runaway & Ironbow FLIR',
    telemetry: {
      gravityLabel: 'Gravity Regime',
      gravityValue: '0.38 g',
      gravityCaption: 'Warm Electronics Box bay',
      atmosphereLabel: 'Atmosphere',
      atmosphereValue: 'Enclosed chassis gas',
      atmosphereCaption: 'Low-convection avionics bay',
      pressureLabel: 'Total Pressure',
      pressureValue: '101.3 kPa internal',
      pressureCaption: '28.1 V MIL-STD DC rail',
      pipelineLabel: 'Fault Sequence',
      pipelineValue: '7 stages (0–35 s)',
      pipelineCaption: 'Contactor trip at 40.0 A limit',
    },
  },
  {
    id: 'moon',
    indexLabel: '04',
    code: 'ENV-04 // SHACKLETON RIM',
    title: 'Lunar Ice Home Habitat',
    headingLines: ['Lunar Ice Home', 'Habitat'],
    shortSubtitle: 'Water-ice composite shielding & microgrid',
    gravityBadge: '0.165 g',
    href: '/moon',
    launchLabel: 'Launch Lunar Simulation',
    description:
      'Monitor Shackleton Crater solar power routing, habitat ECLSS life support, thermal loops, and the LUCI reduced-gravity combustion test cell inside a translucent regolith and water-ice composite dome.',
    capabilities: [
      'Nominal, Peak Solar, Life Support & Emergency',
      'LUCI 0.165 g buoyancy combustion view',
      'Orbital solar & GCR shielding telemetry',
    ],
    image: '/assets/showcase/art_moon_icehome@2x.png',
    previewBadge: 'LUNA // 0.165g SHACKLETON',
    previewCallout: '1.20 m Water-Ice Shell & LUCI Cell',
    telemetry: {
      gravityLabel: 'Gravity Regime',
      gravityValue: '0.165 g (1.62 m/s²)',
      gravityCaption: 'Lunar south pole rim',
      atmosphereLabel: 'Atmosphere',
      atmosphereValue: 'Vacuum / 21%–34% O2',
      atmosphereCaption: 'External vacuum / hab target',
      pressureLabel: 'Total Pressure',
      pressureValue: '0.00 kPa external',
      pressureCaption: '101.3 kPa ice dome hab',
      pipelineLabel: 'Habitat Shielding',
      pipelineValue: '1.20 m water-ice shell',
      pipelineCaption: 'SOLA-driven PV microgrid',
    },
  },
  {
    id: 'combustion',
    indexLabel: '05',
    code: 'ENV-05 // CFD PHYSICS LAB',
    title: 'Multi-Gravity Flame Solver',
    headingLines: ['Multi-Gravity', 'Flame Solver'],
    shortSubtitle: 'Reaction Navier–Stokes & Roper scaling',
    gravityBadge: '-1.22 g – 2.55 g',
    href: '/combustion',
    launchLabel: 'Launch Multi-Gravity Simulation',
    description:
      'Simulate buoyant vs diffusive jet flames across candle, cylindrical, and spherical microgravity burner geometries with a synchronized axial 2D temperature slice and live Roper hydrodynamic analysis.',
    capabilities: [
      'Hotkeys: 1–6 across gravity regimes',
      '2D thermal cross-section slice inspector',
      'Grashof, Rayleigh, Peclet & Froude readouts',
    ],
    previewBadge: 'CFD // 64x96x64 SOLVER',
    previewCallout: 'Gr = g·beta·dT·L^3 / nu^2',
    telemetry: {
      gravityLabel: 'Gravity Regime',
      gravityValue: '-1.22 g – 2.55 g',
      gravityCaption: 'Target acceleration (-12 to 25 m/s²)',
      atmosphereLabel: 'Atmosphere',
      atmosphereValue: '2% – 100% O2',
      atmosphereCaption: 'Configurable gas mix',
      pressureLabel: 'Total Pressure',
      pressureValue: 'Incompressible CFD',
      pressureCaption: 'Jacobi pressure solver',
      pipelineLabel: 'Solver Pipeline',
      pipelineValue: 'WebGPU / WebGL2 + 2D Slice',
      pipelineCaption: 'Gr, Ra, Pe & real-time telemetry',
    },
  },
];

export const DEFAULT_ENV_ID: EnvironmentSpec['id'] = 'combustion';
