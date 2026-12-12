'use client';

import React, { useState } from 'react';
import type { GuideAnimationKind } from '@/lib/guideCatalog';

interface GuideAnimationProps {
  kind: GuideAnimationKind;
}

function GravityFlamesAnimation() {
  const [regime, setRegime] = useState<'0g' | 'partial' | '1g' | 'hyper'>('0g');

  const meta = {
    '0g': {
      label: '0.00 g — ISS Microgravity (Gr → 0)',
      note: 'Zero buoyant updraft. Oxygen diffuses radially from all sides, forming a calm, soot-free blue spherical diffusion dome.',
      accent: '#38bdf8',
    },
    partial: {
      label: '0.165 g / 0.38 g — Moon & Mars',
      note: 'Partial buoyancy elongates the flame relative to 0g while slowing natural convection (sqrt(g)), letting hot gases linger.',
      accent: '#e5a03b',
    },
    '1g': {
      label: '1.00 g — Earth Sea Level',
      note: 'Strong thermal buoyancy pulls fresh air upward around the base, creating a tall flickering teardrop plume (10–14 Hz).',
      accent: '#ea7a31',
    },
    hyper: {
      label: '2.50 g — Hyper-Gravity Centrifuge',
      note: 'Intense buoyant acceleration necks the plume sharply upward, boosting turbulent mixing and heat release rate.',
      accent: '#ef6464',
    },
  }[regime];

  return (
    <div className="gd-anim-card">
      <div className="gd-anim-head">
        <div className="gd-anim-title-group">
          <span className="gd-anim-kicker">INTERACTIVE FLAME PHYSICS VISUALIZER</span>
          <span className="gd-anim-title">See How Gravity Reshapes Combustion</span>
        </div>
        <div className="gd-anim-toggle-row" role="group" aria-label="Select gravity regime">
          {([
            ['0g', '0.00 g'],
            ['partial', '0.16–0.38 g'],
            ['1g', '1.00 g'],
            ['hyper', '2.50 g'],
          ] as const).map(([key, lbl]) => (
            <button
              key={key}
              type="button"
              className={`gd-anim-pill ${regime === key ? 'is-active' : ''}`}
              onClick={() => setRegime(key)}
            >
              {lbl}
            </button>
          ))}
        </div>
      </div>

      <div className="gd-anim-stage">
        <svg viewBox="0 0 380 148" className="gd-anim-svg" aria-label={meta.label}>
          <defs>
            <radialGradient id="gdSphereGlow" cx="50%" cy="50%" r="50%">
              <stop offset="0%" stopColor="#e0f2fe" stopOpacity="0.95" />
              <stop offset="48%" stopColor="#38bdf8" stopOpacity="0.6" />
              <stop offset="100%" stopColor="#38bdf8" stopOpacity="0" />
            </radialGradient>
            <linearGradient id="gdPlumeGrad" x1="0" y1="1" x2="0" y2="0">
              <stop offset="0%" stopColor="#38bdf8" />
              <stop offset="35%" stopColor="#f59e0b" />
              <stop offset="100%" stopColor="#ea7a31" stopOpacity="0.25" />
            </linearGradient>
          </defs>

          <g stroke="rgba(196, 209, 139, 0.1)" strokeWidth="1">
            <line x1="20" y1="32" x2="360" y2="32" strokeDasharray="3 4" />
            <line x1="20" y1="74" x2="360" y2="74" strokeDasharray="3 4" />
            <line x1="20" y1="116" x2="360" y2="116" />
          </g>

          <text x="22" y="22" fill={meta.accent} fontFamily="var(--font-terminal-mono), monospace" fontSize="10" fontWeight="700">
            {meta.label.toUpperCase()}
          </text>

          {regime === '0g' && (
            <g className="gd-svg-pulse-ring">
              <circle cx="190" cy="82" r="44" fill="none" stroke="rgba(56,189,248,0.28)" strokeWidth="1" strokeDasharray="4 3" />
              <circle cx="190" cy="82" r="30" fill="url(#gdSphereGlow)" />
              <circle cx="190" cy="82" r="14" fill="rgba(224, 242, 254, 0.9)" />
              <path d="M126 82 L144 82 M140 78 L144 82 L140 86" stroke="#c4d18b" strokeWidth="1.4" fill="none" />
              <path d="M254 82 L236 82 M240 78 L236 82 L240 86" stroke="#c4d18b" strokeWidth="1.4" fill="none" />
              <text x="22" y="136" fill="#cfc7ae" fontFamily="var(--font-terminal-mono), monospace" fontSize="9.5">
                ISOTROPIC DIFFUSION // SPHERICAL SOOT SHELL
              </text>
            </g>
          )}

          {regime === 'partial' && (
            <g className="gd-svg-flame-sway">
              <path d="M190 112 C166 100, 166 62, 190 36 C214 62, 214 100, 190 112 Z" fill="url(#gdPlumeGrad)" opacity="0.9" />
              <path d="M190 112 C178 102, 179 74, 190 54 C201 74, 202 102, 190 112 Z" fill="#fef08a" opacity="0.92" />
              <text x="22" y="136" fill="#cfc7ae" fontFamily="var(--font-terminal-mono), monospace" fontSize="9.5">
                PARTIAL BUOYANCY // SLOWER COOLING &amp; WIDER PREHEAT ZONE
              </text>
            </g>
          )}

          {regime === '1g' && (
            <g className="gd-svg-flame-flicker">
              <path d="M190 112 C171 96, 174 52, 190 18 C206 52, 209 96, 190 112 Z" fill="url(#gdPlumeGrad)" />
              <path d="M190 111 C181 98, 183 66, 190 42 C197 66, 199 98, 190 111 Z" fill="#fffbeb" opacity="0.94" />
              <path d="M144 112 L166 90 M236 112 L214 90" stroke="#38bdf8" strokeWidth="1.4" fill="none" />
              <text x="22" y="136" fill="#cfc7ae" fontFamily="var(--font-terminal-mono), monospace" fontSize="9.5">
                BUOYANT TEARDROP // 10–14 HZ CONVECTIVE FLICKER
              </text>
            </g>
          )}

          {regime === 'hyper' && (
            <g className="gd-svg-flame-flicker">
              <path d="M190 112 C178 92, 180 44, 190 10 C200 44, 202 92, 190 112 Z" fill="url(#gdPlumeGrad)" />
              <path d="M190 111 C184 95, 185 60, 190 30 C195 60, 196 95, 190 111 Z" fill="#ffffff" opacity="0.95" />
              <path d="M148 112 L176 74 M232 112 L204 74" stroke="#ef6464" strokeWidth="1.6" fill="none" />
              <text x="22" y="136" fill="#cfc7ae" fontFamily="var(--font-terminal-mono), monospace" fontSize="9.5">
                STRONG NECKING // HIGH GRASHOF TURBULENT JET
              </text>
            </g>
          )}

          <rect x="186" y="112" width="8" height="20" rx="1.5" fill="#464b42" stroke="#c4d18b" strokeWidth="0.8" />
        </svg>
        <p className="gd-anim-caption">{meta.note}</p>
      </div>
    </div>
  );
}

function PortalWorkflowAnimation() {
  const [selectedEnv, setSelectedEnv] = useState(0);
  const envs = [
    { code: '01 STATION', route: '/station', g: '0.00 g', note: 'ISS GLB orbit -> Destiny interior, ECLSS O2, 22-mission presets & Scenario SI.' },
    { code: '02 MARS', route: '/mars', g: '0.38 g', note: 'Jezero Crater outpost, HDU habitat, lander & CIR-M CO2 hypoxic venting.' },
    { code: '03 ROVER', route: '/rover', g: '0.38 g', note: 'Curiosity GLB -> Warm Electronics Box, 7 fault stages, FLIR & 28V Bus.' },
    { code: '04 MOON', route: '/moon', g: '0.165 g', note: 'Shackleton Ice Home, 5 power/thermal modes & LUCI lunar vacuum vent.' },
    { code: '05 CFD LAB', route: '/combustion', g: '-1.2–2.5g', note: '64x96x64 Navier-Stokes flame solver, 2D voxel slice & Roper bars.' },
  ];
  const cur = envs[selectedEnv];

  return (
    <div className="gd-anim-card">
      <div className="gd-anim-head">
        <div className="gd-anim-title-group">
          <span className="gd-anim-kicker">INTERACTIVE PORTAL SIMULATOR</span>
          <span className="gd-anim-title">Click 01–05 to Preview Each Destination</span>
        </div>
        <div className="gd-anim-toggle-row">
          {envs.map((e, i) => (
            <button
              key={e.code}
              type="button"
              className={`gd-anim-pill ${selectedEnv === i ? 'is-active' : ''}`}
              onClick={() => setSelectedEnv(i)}
            >
              {e.code}
            </button>
          ))}
        </div>
      </div>
      <div className="gd-anim-flow-row">
        <div className="gd-flow-node gd-flow-step-1">
          <span className="gd-flow-num">SELECTED ROUTE</span>
          <strong>{cur.route}</strong>
          <span>Gravity: {cur.g}</span>
        </div>
        <span className="gd-flow-arrow" aria-hidden="true">→</span>
        <div className="gd-flow-node gd-flow-step-2 is-cta" style={{ flex: '2 1 260px' }}>
          <span className="gd-flow-num">WHAT YOU OPERATE INSIDE</span>
          <strong>{cur.code}</strong>
          <span>{cur.note}</span>
        </div>
      </div>
    </div>
  );
}

function ExteriorInteriorAnimation() {
  const [o2Preset, setO2Preset] = useState<'11' | '21' | '32' | '100'>('21');
  const eclss = {
    '11': { pO2: '11.1 kPa', louver: '18°', rpm: '1,250 RPM', state: 'HYPOXIC // RED ALERT (FLAMEOUT)', tone: '#ef6464' },
    '21': { pO2: '21.3 kPa', louver: '45°', rpm: '2,400 RPM', state: 'NOMINAL SEA-LEVEL EQUIVALENT', tone: '#4db882' },
    '32': { pO2: '32.4 kPa', louver: '68°', rpm: '3,350 RPM', state: 'ENRICHED EVA // ELEVATED BURN RATE', tone: '#e5a03b' },
    '100': { pO2: '101.3 kPa', louver: '90°', rpm: '4,800 RPM', state: 'PURE O2 // CRITICAL FLAMMABILITY', tone: '#ef6464' },
  }[o2Preset];

  return (
    <div className="gd-anim-card">
      <div className="gd-anim-head">
        <div className="gd-anim-title-group">
          <span className="gd-anim-kicker">ISS ECLSS TELEMETRY SIMULATOR</span>
          <span className="gd-anim-title">Test How Cabin O2 Modulates Hardware &amp; Alerts</span>
        </div>
        <div className="gd-anim-toggle-row">
          {([
            ['11', '11% Hyp'],
            ['21', '21% Air'],
            ['32', '32% EVA'],
            ['100', '100% O2'],
          ] as const).map(([k, lbl]) => (
            <button
              key={k}
              type="button"
              className={`gd-anim-pill ${o2Preset === k ? 'is-active' : ''}`}
              onClick={() => setO2Preset(k)}
            >
              {lbl}
            </button>
          ))}
        </div>
      </div>
      <div className="gd-anim-flow-row">
        <div className="gd-flow-node">
          <span className="gd-flow-num">PARTIAL PRESSURE</span>
          <strong>{eclss.pO2}</strong>
          <span>Louver: {eclss.louver} · {eclss.rpm}</span>
        </div>
        <div className="gd-flow-node" style={{ flex: '2 1 240px', borderColor: eclss.tone }}>
          <span className="gd-flow-num" style={{ color: eclss.tone }}>CABIN STATE</span>
          <strong>{eclss.state}</strong>
          <span>Exterior Orbit → Click SIMULATE → Interior Destiny/Columbus HUD</span>
        </div>
      </div>
    </div>
  );
}

function HypoxicVentAnimation() {
  const [vented, setVented] = useState(false);

  return (
    <div className="gd-anim-card">
      <div className="gd-anim-head">
        <div className="gd-anim-title-group">
          <span className="gd-anim-kicker">CIR-M HYPOXIC SUPPRESSION DEMO</span>
          <span className="gd-anim-title">Sealed Habitat Air vs Martian CO2 Venting</span>
        </div>
        <button
          type="button"
          className={`gd-anim-pill ${vented ? 'is-active' : ''}`}
          onClick={() => setVented((v) => !v)}
        >
          {vented ? 'Reseal & Reignite' : 'Vent Chamber to Mars Air'}
        </button>
      </div>
      <div className="gd-anim-stage">
        <svg viewBox="0 0 380 116" className="gd-anim-svg" aria-label="Sealed vs Vented chamber demo">
          <rect
            x="20"
            y="14"
            width="340"
            height="88"
            rx="6"
            fill="rgba(16,18,14,0.85)"
            stroke={vented ? '#e5a03b' : '#4db882'}
            strokeWidth="1.5"
            strokeDasharray={vented ? '5 3' : 'none'}
          />
          <text x="34" y="34" fill={vented ? '#e5a03b' : '#4db882'} fontFamily="var(--font-terminal-mono), monospace" fontSize="10" fontWeight="700">
            {vented ? 'VENTED // 0.13% O2 · 0.636 kPa · 95.32% CO2' : 'SEALED // 21.0% O2 · 101.3 kPa · 0.38 g'}
          </text>
          {!vented ? (
            <g className="gd-svg-flame-flicker">
              <path d="M190 86 C176 72, 178 48, 190 32 C202 48, 204 72, 190 86 Z" fill="#f59e0b" />
              <path d="M190 85 C183 75, 184 56, 190 44 C196 56, 197 75, 190 85 Z" fill="#fef08a" />
            </g>
          ) : (
            <g>
              <path d="M180 72 Q190 58 202 48" stroke="#9aa4b4" strokeWidth="2" strokeLinecap="round" fill="none" opacity="0.55" />
              <path d="M276 56 L345 56 M338 50 L345 56 L338 62" stroke="#e5a03b" strokeWidth="1.6" fill="none" />
              <text x="34" y="88" fill="#cfc7ae" fontFamily="var(--font-terminal-mono), monospace" fontSize="9.5">
                HYPOXIC EXTINCTION — AMBIENT pO2 = 0.0008 kPa
              </text>
            </g>
          )}
          <rect x="186" y="86" width="8" height="12" fill="#464b42" />
        </svg>
      </div>
    </div>
  );
}

function RoverFaultAnimation() {
  const [stageIdx, setStageIdx] = useState(0);
  const stages = [
    { s: 'S1', t: '0–5 s', temp: '24.5°C', bus: '28.1 V / 14.2 A', contactor: 'CLOSED (NOMINAL)', desc: 'Steady nominal operation inside Warm Electronics Box.' },
    { s: 'S2', t: '5–10 s', temp: '68.0°C', bus: '28.0 V / 16.5 A', contactor: 'CLOSED (THERMAL STRESS)', desc: 'Martian dust insulates passive radiators under 0.38g.' },
    { s: 'S3', t: '10–15 s', temp: '138.4°C', bus: '27.4 V / 24.8 A', contactor: 'CLOSED (RUNAWAY)', desc: 'PCU Q1–Q4 MOSFET junction hits thermal runaway glow.' },
    { s: 'S4', t: '15–20 s', temp: '164.0°C', bus: '24.2 V / 33.1 A', contactor: 'CLOSED (MICRO-ARC)', desc: 'Dielectric breakdown triggers high-voltage PCB sparks.' },
    { s: 'S5', t: '20–25 s', temp: '188.5°C', bus: '21.8 V / 37.9 A', contactor: 'CLOSED (POLYMER FIRE)', desc: 'Localized FR-4 & conformal-coating micro-flame ignites.' },
    { s: 'S6', t: '25–30 s', temp: '204.2°C', bus: '19.6 V / 39.8 A', contactor: 'CLOSED (PROPAGATION)', desc: 'Conductive heat spreads along adjacent capacitor rails.' },
    { s: 'S7', t: '30–35 s', temp: '142.0°C ↓', bus: '0.0 V / 0.0 A', contactor: 'OPEN (ISOLATED SAFE MODE)', desc: '40.0 A fault trip opens solid-state contactor, starving fire.' },
  ];
  const st = stages[stageIdx];

  return (
    <div className="gd-anim-card">
      <div className="gd-anim-head">
        <div className="gd-anim-title-group">
          <span className="gd-anim-kicker">INTERACTIVE 7-STAGE FAULT SCRUBBER</span>
          <span className="gd-anim-title">Click Any Stage S1–S7 to Preview Thermal &amp; Bus Response</span>
        </div>
        <div className="gd-anim-toggle-row">
          {stages.map((item, i) => (
            <button
              key={item.s}
              type="button"
              className={`gd-anim-pill ${stageIdx === i ? 'is-active' : ''}`}
              onClick={() => setStageIdx(i)}
            >
              {item.s}
            </button>
          ))}
        </div>
      </div>

      <div className="gd-anim-flow-row">
        <div className="gd-flow-node">
          <span className="gd-flow-num">{st.s} // {st.t}</span>
          <strong>PCU: {st.temp}</strong>
          <span>Bus: {st.bus}</span>
        </div>
        <div className="gd-flow-node is-cta" style={{ flex: '2 1 240px' }}>
          <span className="gd-flow-num">{st.contactor}</span>
          <strong>{st.desc}</strong>
          <span>Tip: Enable FLIR inside /rover to view Ironbow 20–210+°C gradient</span>
        </div>
      </div>
    </div>
  );
}

function LunarPowerAnimation() {
  const [mode, setMode] = useState<'nominal' | 'peak' | 'eclss' | 'thermal' | 'emerg'>('nominal');
  const modes = {
    nominal: { label: 'Nominal', solar: '14.8 kW', draw: '8.4 kW', rfc: '94%', ice: '-22.4°C', note: 'Balanced SOLA generation charging Regenerative Fuel Cells.' },
    peak: { label: 'Peak Solar', solar: '21.6 kW', draw: '8.8 kW', rfc: '99%', ice: '-20.1°C', note: 'Max crater-rim illumination saturates RFC H2/O2 reserves.' },
    eclss: { label: 'Life Support', solar: '14.5 kW', draw: '11.2 kW', rfc: '91%', ice: '-22.0°C', note: 'Prioritizes O2 scrubbing and pressurized airlock circulation.' },
    thermal: { label: 'Thermal Loop', solar: '13.9 kW', draw: '12.4 kW', rfc: '86%', ice: '-8.2°C ⚠', note: 'Elevated thermal rejection stresses the 1.20 m water-ice shell.' },
    emerg: { label: 'Emergency', solar: '3.2 kW', draw: '4.1 kW', rfc: '42% ↓', ice: '-26.5°C', note: 'Curtails non-essential ISRU loads to preserve habitat life support.' },
  }[mode];

  return (
    <div className="gd-anim-card">
      <div className="gd-anim-head">
        <div className="gd-anim-title-group">
          <span className="gd-anim-kicker">INTERACTIVE LUNAR MICROGRID SIMULATOR</span>
          <span className="gd-anim-title">Test the 5 Shackleton Habitat Operating Modes</span>
        </div>
        <div className="gd-anim-toggle-row">
          {([
            ['nominal', 'Nominal'],
            ['peak', 'Peak Solar'],
            ['eclss', 'Life Support'],
            ['thermal', 'Thermal Loop'],
            ['emerg', 'Emergency'],
          ] as const).map(([k, lbl]) => (
            <button
              key={k}
              type="button"
              className={`gd-anim-pill ${mode === k ? 'is-active' : ''}`}
              onClick={() => setMode(k)}
            >
              {lbl}
            </button>
          ))}
        </div>
      </div>
      <div className="gd-anim-flow-row">
        <div className="gd-flow-node">
          <span className="gd-flow-num">SOLA / DRAW</span>
          <strong>{modes.solar} / {modes.draw}</strong>
          <span>RFC Reserve: {modes.rfc} · Ice: {modes.ice}</span>
        </div>
        <div className="gd-flow-node is-cta" style={{ flex: '2 1 240px' }}>
          <span className="gd-flow-num">MODE: {modes.label.toUpperCase()}</span>
          <strong>{modes.note}</strong>
          <span>LUCI Rig (CIR-L): Vent to 3×10⁻¹⁰ Pa lunar vacuum anytime</span>
        </div>
      </div>
    </div>
  );
}

function CfdSolverAnimation() {
  const [burner, setBurner] = useState<'candle' | 'circle' | 'droplet'>('candle');
  const [optics, setOptics] = useState<'blackbody' | 'chemi' | 'flir'>('blackbody');

  const burnerDesc = {
    candle: 'Laminar wax wick diffusion flame — shows clear buoyancy vs diffusion transition.',
    circle: 'CIR-2 Aerospace Jet Nozzle — tests high-Froude forced fuel momentum.',
    droplet: 'ISS FLEX Tethered Droplet — yields concentric spherical diffusion flames at 0.0g.',
  }[burner];

  const opticsDesc = {
    blackbody: 'Planck Blackbody + CH* Radicals (realistic soot orange + blue base).',
    chemi: 'Blue 431nm Chemiluminescence — isolates reaction front without soot glare.',
    flir: 'Thermal FLIR False-Color — maps internal voxel temperature contours.',
  }[optics];

  return (
    <div className="gd-anim-card">
      <div className="gd-anim-head">
        <div className="gd-anim-title-group">
          <span className="gd-anim-kicker">64×96×64 NAVIER-STOKES + OPTICS MATRIX</span>
          <span className="gd-anim-title">Combine Any Burner Geometry with Spectral Diagnostics</span>
        </div>
        <div className="gd-anim-toggle-row">
          {(['candle', 'circle', 'droplet'] as const).map((b) => (
            <button
              key={b}
              type="button"
              className={`gd-anim-pill ${burner === b ? 'is-active' : ''}`}
              onClick={() => setBurner(b)}
            >
              {b === 'circle' ? 'Cylindrical' : b[0].toUpperCase() + b.slice(1)}
            </button>
          ))}
          {(['blackbody', 'chemi', 'flir'] as const).map((o) => (
            <button
              key={o}
              type="button"
              className={`gd-anim-pill ${optics === o ? 'is-active' : ''}`}
              onClick={() => setOptics(o)}
            >
              {o === 'chemi' ? 'Blue 431nm' : o.toUpperCase()}
            </button>
          ))}
        </div>
      </div>
      <div className="gd-anim-flow-row">
        <div className="gd-flow-node gd-flow-step-1">
          <span className="gd-flow-num">BURNER MESH</span>
          <strong>{burner === 'circle' ? 'Cylindrical Jet' : burner.toUpperCase()}</strong>
          <span>{burnerDesc}</span>
        </div>
        <span className="gd-flow-arrow" aria-hidden="true">+</span>
        <div className="gd-flow-node gd-flow-step-2 is-cta">
          <span className="gd-flow-num">SPECTRAL MODE</span>
          <strong>{optics === 'chemi' ? 'CH* 431nm' : optics.toUpperCase()}</strong>
          <span>{opticsDesc}</span>
        </div>
        <span className="gd-flow-arrow" aria-hidden="true">→</span>
        <div className="gd-flow-node gd-flow-step-3">
          <span className="gd-flow-num">2D VOXEL SLICE</span>
          <strong>Z-Plane 0–63</strong>
          <span>Hover left slice for Temp / Vel / O2 / Fuel / Pressure</span>
        </div>
      </div>
    </div>
  );
}

function OxygenQuadrantAnimation() {
  const [o2, setO2] = useState(34);
  const [psi, setPsi] = useState(8.2);

  const pO2 = psi * (o2 / 100);
  const enhancement = Math.pow(Math.max(0.01, pO2 / 3.087), 1.4);
  const regime =
    pO2 > 3.6
      ? { label: 'HYPEROXIC (ELEVATED RISK)', color: '#ef6464' }
      : pO2 < 2.5
        ? { label: 'HYPOXIC (LOW O2 PARTIAL PRESSURE)', color: '#e5a03b' }
        : { label: 'NORMOXIC (EARTH-EQUIV pO2)', color: '#4db882' };

  const plotX = 40 + (o2 / 100) * 290;
  const plotY = 100 - Math.min(1, psi / 20) * 78;

  return (
    <div className="gd-anim-card">
      <div className="gd-anim-head">
        <div className="gd-anim-title-group">
          <span className="gd-anim-kicker">LIVE DALTON pO2 &amp; FLAMMABILITY CALCULATOR</span>
          <span className="gd-anim-title">Test How O2% &amp; Total Pressure Interact</span>
        </div>
        <div className="gd-anim-toggle-row">
          <button type="button" className="gd-anim-pill" onClick={() => { setO2(21); setPsi(14.7); }}>ISS</button>
          <button type="button" className="gd-anim-pill" onClick={() => { setO2(34); setPsi(8.2); }}>Moon (8.2)</button>
          <button type="button" className="gd-anim-pill" onClick={() => { setO2(34); setPsi(10.2); }}>Gateway (10.2)</button>
          <button type="button" className="gd-anim-pill" onClick={() => { setO2(100); setPsi(4.3); }}>Suit</button>
        </div>
      </div>

      <div className="gd-calc-grid">
        <div className="gd-calc-sliders">
          <label className="gd-calc-row">
            <span>Oxygen Concentration: <strong>{o2}%</strong></span>
            <input type="range" min={5} max={100} step={1} value={o2} onChange={(e) => setO2(Number(e.target.value))} />
          </label>
          <label className="gd-calc-row">
            <span>Total Pressure: <strong>{psi.toFixed(1)} psi</strong> ({(psi / 14.696).toFixed(2)} atm)</span>
            <input type="range" min={1} max={20} step={0.1} value={psi} onChange={(e) => setPsi(Number(e.target.value))} />
          </label>
          <div className="gd-calc-readout" style={{ borderColor: regime.color }}>
            <strong style={{ color: regime.color }}>{regime.label}</strong>
            <span>pO2 = {pO2.toFixed(2)} psi (Earth = 3.09 psi) · O2 Index E = {enhancement.toFixed(2)}×</span>
          </div>
        </div>

        <svg viewBox="0 0 360 124" className="gd-anim-svg" aria-label="Interactive Oxygen vs Pressure quadrant">
          <line x1="40" y1="18" x2="40" y2="100" stroke="#c4d18b" strokeWidth="1.2" />
          <line x1="40" y1="100" x2="340" y2="100" stroke="#c4d18b" strokeWidth="1.2" />
          <text x="148" y="116" fill="#cfc7ae" fontFamily="var(--font-terminal-mono), monospace" fontSize="9.5">
            OXYGEN % (0% → 100%)
          </text>
          <text x="10" y="66" fill="#cfc7ae" fontFamily="var(--font-terminal-mono), monospace" fontSize="9" transform="rotate(-90 10 66)">
            PSI (0–20)
          </text>
          <circle cx={40 + 0.21 * 290} cy={100 - (14.7 / 20) * 78} r="3.5" fill="#4db882" opacity="0.6" />
          <circle cx={40 + 0.34 * 290} cy={100 - (8.2 / 20) * 78} r="3.5" fill="#e5a03b" opacity="0.6" />
          <circle cx={40 + 1.0 * 290} cy={100 - (4.3 / 20) * 78} r="3.5" fill="#ef6464" opacity="0.6" />
          {/* Live User Crosshair */}
          <line x1={plotX} y1="18" x2={plotX} y2="100" stroke={regime.color} strokeDasharray="3 3" strokeWidth="1" />
          <line x1="40" y1={plotY} x2="340" y2={plotY} stroke={regime.color} strokeDasharray="3 3" strokeWidth="1" />
          <circle cx={plotX} cy={plotY} r="5.5" fill={regime.color} stroke="#171914" strokeWidth="1.5" />
        </svg>
      </div>
    </div>
  );
}

function ArchivesGraphAnimation() {
  return (
    <div className="gd-anim-card">
      <div className="gd-anim-head">
        <div className="gd-anim-title-group">
          <span className="gd-anim-kicker">352-EDGE KNOWLEDGE GRAPH LINEAGE</span>
          <span className="gd-anim-title">How the 22 NASA Investigations Connect Across Hardware</span>
        </div>
      </div>
      <div className="gd-anim-flow-row">
        <div className="gd-flow-node gd-flow-step-1">
          <span className="gd-flow-num">CIR RACK (9 STUDIES)</span>
          <strong>ACME (6) &amp; MDCA (3)</strong>
          <span>BRE, E-FIELD, CFI-G, s-Flame, FLEX, CFI</span>
        </div>
        <span className="gd-flow-arrow" aria-hidden="true">↔</span>
        <div className="gd-flow-node gd-flow-step-2">
          <span className="gd-flow-num">MSG GLOVEBOX (8 STUDIES)</span>
          <strong>SPICE, SAME &amp; DAFT</strong>
          <span>BASS I/II, SLICE, SAME-R, PSI-47 Aerosols</span>
        </div>
        <span className="gd-flow-arrow" aria-hidden="true">↔</span>
        <div className="gd-flow-node gd-flow-step-3 is-cta">
          <span className="gd-flow-num">CARGO &amp; LUNAR (5)</span>
          <strong>Saffire I–III + LUCI/FM2</strong>
          <span>Large Cygnus fires → Planned 0.165g tests</span>
        </div>
      </div>
    </div>
  );
}

function NavigationGesturesAnimation() {
  return (
    <div className="gd-anim-card">
      <div className="gd-anim-head">
        <div className="gd-anim-title-group">
          <span className="gd-anim-kicker">CAMERA &amp; FLIGHT CONTROLS</span>
          <span className="gd-anim-title">Unified Navigation Across All 3D Simulations</span>
        </div>
      </div>
      <div className="gd-kbd-demo-grid">
        <div className="gd-kbd-cluster">
          <div className="gd-kbd-row">
            <kbd>W</kbd>
          </div>
          <div className="gd-kbd-row">
            <kbd>A</kbd>
            <kbd>S</kbd>
            <kbd>D</kbd>
          </div>
          <div className="gd-kbd-row gd-kbd-row-wide">
            <kbd>Space</kbd>
            <kbd>Shift</kbd>
          </div>
          <span className="gd-kbd-caption">Fly horizontally &amp; up/down</span>
        </div>
        <div className="gd-mouse-cluster">
          <div className="gd-mouse-pill">
            <span className="gd-mouse-dot" />
            <span>Click + Drag = Orbit 3D Scene / Pan Plot</span>
          </div>
          <div className="gd-mouse-pill">
            <span className="gd-mouse-dot is-cyan" />
            <span>Scroll Wheel = Zoom Camera / Plot</span>
          </div>
          <div className="gd-mouse-pill">
            <span className="gd-mouse-dot is-amber" />
            <span>Reset / Viewpoint Strip = Instant Recovery</span>
          </div>
        </div>
      </div>
    </div>
  );
}

export default function GuideAnimations({ kind }: GuideAnimationProps) {
  switch (kind) {
    case 'gravity-flames':
      return <GravityFlamesAnimation />;
    case 'portal-workflow':
      return <PortalWorkflowAnimation />;
    case 'exterior-interior':
      return <ExteriorInteriorAnimation />;
    case 'hypoxic-vent':
      return <HypoxicVentAnimation />;
    case 'rover-fault-timeline':
      return <RoverFaultAnimation />;
    case 'lunar-power-grid':
      return <LunarPowerAnimation />;
    case 'cfd-solver-flow':
      return <CfdSolverAnimation />;
    case 'oxygen-quadrant':
      return <OxygenQuadrantAnimation />;
    case 'archives-graph':
      return <ArchivesGraphAnimation />;
    case 'navigation-gestures':
      return <NavigationGesturesAnimation />;
    default:
      return <GravityFlamesAnimation />;
  }
}
