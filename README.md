<div align="center">

<img src="image/logo.png" alt="Project Pyros Mission Patch" width="160" />

# PROJECT PYROS

**Exploring the Science of Fire Beyond Earth.**

*Predictive Yield & Risk in Orbital Spacefire — Bridging NASA Physical Sciences Informatics (PSI) Microgravity Combustion Data, Reduced-Order Physics Scaling, and Interactive 3D WebGL Simulation.*

<p>
  <a href="https://projectpyros.earth/"><strong>🌐 Live Platform: projectpyros.earth</strong></a> ·
  <a href="#official-project-pyros-launch-video"><strong>🎬 Launch Video</strong></a> ·
  <a href="#application-preview"><strong>📸 Screenshots</strong></a> ·
  <a href="#installation-and-quickstart"><strong>⚡ Quickstart</strong></a> ·
  <a href="#api-documentation"><strong>📡 API Docs</strong></a>
</p>

<p>
  <img src="https://img.shields.io/badge/NASA%20Space%20Apps%202026-Global%20Nominee-1e3a8a?style=for-the-badge&logo=nasa&logoColor=white" alt="NASA Space Apps 2026 Global Nominee" />
  <img src="https://img.shields.io/badge/Python-3.12-3776AB?style=for-the-badge&logo=python&logoColor=white" alt="Python 3.12" />
  <img src="https://img.shields.io/badge/Next.js-14.2-000000?style=for-the-badge&logo=nextdotjs&logoColor=white" alt="Next.js 14.2" />
  <img src="https://img.shields.io/badge/Three.js-0.170.0-000000?style=for-the-badge&logo=threedotjs&logoColor=white" alt="Three.js 0.170.0" />
  <img src="https://img.shields.io/badge/FastAPI-0.100%2B-009688?style=for-the-badge&logo=fastapi&logoColor=white" alt="FastAPI" />
  <img src="https://img.shields.io/badge/NASA%20PSI-22%20KB%20Investigations-15803d?style=for-the-badge" alt="22 NASA PSI KB Investigations" />
  <img src="https://img.shields.io/badge/Evidence%20Map-2%2C055%20Runs-b45309?style=for-the-badge" alt="2,055 Experimental Runs" />
</p>

</div>

---

**PROJECT PYROS** (**P**redictive **Y**ield & **R**isk in **O**rbital **S**pacefire) is an aerospace fire-safety research dashboard, scientific evidence workbench, and interactive 3D WebGL/WebGPU simulation suite developed by **Team 2Bits** for the 2026 NASA International Space Apps Challenge (*"Flame in Freefall: SI-Powered Fire Safety Insights from Microgravity Combustion Data"*). It connects two decades of orbital combustion research from the **NASA Physical Sciences Informatics (PSI)** repository and **NASA Technical Reports Server (NTRS)** with deterministic reduced-order physics scaling, a 352-edge NetworkX knowledge graph, and multi-environment 3D exploration scenes across orbital stations, lunar habitats, Martian outposts, and pressurized rovers.

> **Status & Scientific Transparency:** Every simulation preset, reduced-order scaling estimate, and planned partial-gravity placeholder (LUCI, FM2) is explicitly separated from empirical flight measurements in the codebase and UI. See [Performance and Technical Limitations](#performance-and-technical-limitations) and [NASA Policy Notice and Disclaimer](#nasa-policy-notice-and-disclaimer) before using any outputs for engineering trade studies.

---

## Official Project Pyros Launch Video

Watch the official 40-second Project Pyros launch showcase demonstrating the mission patch, microgravity flame diffusion physics, live `https://projectpyros.earth/` environments, and the Oxygen & Pressure Evidence Map.

<div align="center">
  <a href="https://github.com/user-attachments/assets/2b0073aa-9934-459b-bf5b-6d38bee7fef1" title="Watch the Official Project Pyros Launch Video">
    <img src="docs/assets/launch-video-thumbnail.jpg" alt="Official Project Pyros Launch Video Thumbnail — Flames in Freefall" width="820" />
  </a>
  <br />
  <sub><em>Click the preview frame above to open the launch video, or play directly below on GitHub:</em></sub>
</div>

https://github.com/user-attachments/assets/2b0073aa-9934-459b-bf5b-6d38bee7fef1

---

## Application Preview

All screenshots below were captured directly from the live running Next.js + Three.js + FastAPI application (`http://localhost:3000` backed by `http://localhost:8000`) with zero synthetic mockups.

### Mission Command Portal & Scientific Verification Tools

<div align="center">

| Mission Command Portal (`/`) | NASA PSI Investigation Archives (`22` Missions) |
| :---: | :---: |
| <img src="docs/assets/project-pyros-hero.png" alt="Project Pyros Mission Command Portal showing environment selector, telemetry summary, and launch actions" width="440" /> | <img src="docs/assets/nasa-investigation-explorer.png" alt="Microgravity Combustion Investigation Archives modal displaying 22 NASA PSI spaceflight investigations with pillar and fuel filters" width="440" /> |

| Criteria Verification Audit (`6` Steps) | Oxygen & Pressure Evidence Map (`/oxygen-map`) |
| :---: | :---: |
| <img src="docs/assets/criteria-audit.png" alt="Criteria Compliance Audit modal displaying habitable crew environment mapping across all 22 NASA PSI investigations" width="440" /> | <img src="docs/assets/oxygen-evidence-map.png" alt="Project Pyros Oxygen and Pressure Evidence Map plotting 2,055 experimental runs against habitat target presets" width="440" /> |

</div>

### 1. Space Station Laboratory (`/station`)
An orbital 3D exterior (`iss_international_space_station.glb`) transitions smoothly into an ISS Destiny & Columbus pressurized laboratory interior with interactive Environmental Control and Life Support System (ECLSS) oxygen modulation, Microgravity Science Glovebox (MSG) inspection, and live backend telemetry sync (`API ONLINE`).

<div align="center">

| ISS Low-Earth-Orbit Exterior (`/station`) | Destiny & Columbus Interior & ECLSS Controls | Enriched EVA Protocol (`32.0% O2`) |
| :---: | :---: | :---: |
| <img src="docs/assets/space-station-orbit.png" alt="ISS Orbital Research Laboratory 3D exterior view above Earth atmospheric limb" width="290" /> | <img src="docs/assets/space-station-lab.png" alt="ISS Destiny and Columbus pressurized interior corridor with ECLSS HUD, candle rig, and Microgravity Science Glovebox" width="290" /> | <img src="docs/assets/atmospheric-controls.png" alt="Interactive ECLSS controls set to 32% EVA oxygen showing partial pressure, oxidizer index, and louver aperture updates" width="290" /> |

</div>

### 2. Moon Base — Shackleton Lunar Ice Home (`/moon`)
Set on the lunar south pole rim ($0.165\text{g}$ / $1.62\text{ m/s}^2$), this scene renders the translucent quilted NASA Inflatable Ice Home radiation shield, support power/ECLSS modules, the **LUCI Reduced-G Chamber (`CIR-L RIG`)** with lunar vacuum venting, and five live habitat simulation modes (`Nominal`, `Peak Solar`, `Life Support`, `Thermal Loop`, and `Emergency`).

<div align="center">

| Shackleton Lunar Ice Home (`Nominal`) | Habitat Simulation Mode (`Thermal Loop`) |
| :---: | :---: |
| <img src="docs/assets/moon-base-artemis.png" alt="Moon Base Shackleton Lunar Ice Home habitat with LUCI reduced-gravity chamber and power grid telemetry" width="440" /> | <img src="docs/assets/simulation-modes.png" alt="Moon Base Thermal Loop simulation mode showing live solar array, RFC reserve, and ice shield temperature updates" width="440" /> |

</div>

### 3. Martian Rover Electrical Fault Lab (`/rover`)
Opens on the surface of Mars with an animated Curiosity rover (`nasa_curiosity_clean.glb`) before transitioning inside the sealed Warm Electronics Box (WEB) containing a motherboard backplane, elevated mezzanine Power Conditioning Unit (PCU) on brass standoffs, SpaceVPX card cage, 7-stage fault timeline (0–35 s), and Ironbow FLIR thermal view.

<div align="center">

| Curiosity Rover Mars Exterior (`/rover`) | WEB Stage 5 Fault (`Internal Fire`) | Ironbow FLIR Thermal Diagnostic Mode |
| :---: | :---: | :---: |
| <img src="docs/assets/martian-rover-exterior.png" alt="NASA Curiosity Rover 3D exterior on Martian regolith prior to entering Warm Electronics Box" width="290" /> | <img src="docs/assets/martian-rover.png" alt="Rover Warm Electronics Box at Stage 5 localized thermal event showing glowing heatsink, smoke plume, and fault curve" width="290" /> | <img src="docs/assets/rover-flir-thermal.png" alt="Rover Warm Electronics Box in Ironbow FLIR thermal diagnostic mode with temperature scale" width="290" /> |

</div>

### 4. Mars Surface Outpost (`/mars`) & 5. Multi-Gravity Flame Solver (`/combustion`)
The Jezero Crater surface outpost ($0.38\text{g}$, $0.636\text{ kPa}$, $95.32\%\text{ CO}_2$) pairs a pressurized Ice Home dome and Surveyor-style lander with an external `CIR-M` combustion test chamber demonstrating rapid hypoxic flame extinction upon venting to ambient Martian air. Separately, `/combustion` runs the real-time 64×96×64 Eulerian Navier-Stokes fluid solver with a synchronized 2D axial temperature slice.

<div align="center">

| Jezero Crater Surface Outpost (`/mars`) | Hypoxic Venting Extinction (`0.13% O2`) | 64×96×64 Multi-Gravity CFD Flame Solver (`/combustion`) |
| :---: | :---: | :---: |
| <img src="docs/assets/mars-surface-outpost.png" alt="Mars Jezero Crater outpost with Ice Home habitat dome, support hardware, and sealed combustion cell" width="290" /> | <img src="docs/assets/mars-hypoxic-venting.png" alt="Mars combustion cell after venting to 0.13% O2 Martian atmosphere showing flame extinction and residual smoke wisp" width="290" /> | <img src="docs/assets/combustion-flame-solver.png" alt="Real-time WebGL2 64x96x64 Navier-Stokes flame solver showing 2D axial cross-section, dimensionless numbers, and Roper chart" width="290" /> |

</div>

---

## Table of Contents

1. [Official Project Pyros Launch Video](#official-project-pyros-launch-video)
2. [Application Preview](#application-preview)
3. [Executive Summary](#executive-summary)
4. [Challenge Alignment](#challenge-alignment)
5. [Scientific Problem and Motivation](#scientific-problem-and-motivation)
6. [Key Features](#key-features)
7. [The Interactive 3D Scenes and Simulation Labs](#the-interactive-3d-scenes-and-simulation-labs)
8. [The 22 NASA PSI Investigations](#the-22-nasa-psi-investigations)
9. [Hardware Lineages and Knowledge Graph](#hardware-lineages-and-knowledge-graph)
10. [Atmospheric Regimes](#atmospheric-regimes)
11. [Partial-Gravity Physics](#partial-gravity-physics)
12. [Terrestrial Applications and Earth Spinoffs](#terrestrial-applications-and-earth-spinoffs)
13. [System Architecture](#system-architecture)
14. [Repository Structure](#repository-structure)
15. [Installation and Quickstart](#installation-and-quickstart)
16. [Environment Configuration](#environment-configuration)
17. [Application Usage Guide](#application-usage-guide)
18. [API Documentation](#api-documentation)
19. [Scientific Data and References](#scientific-data-and-references)
20. [Automated Verification](#automated-verification)
21. [Performance and Technical Limitations](#performance-and-technical-limitations)
22. [Roadmap](#roadmap)
23. [Contributing](#contributing)
24. [License](#license)
25. [Credits and Attribution](#credits-and-attribution)
26. [NASA Policy Notice and Disclaimer](#nasa-policy-notice-and-disclaimer)
27. [Contact and Project Links](#contact-and-project-links)

---

## Executive Summary

NASA's **Physical Sciences Informatics (PSI)** database houses over two decades of microgravity combustion experiments conducted aboard the International Space Station (ISS), Space Shuttle, and uncrewed Cygnus cargo vehicles. While this open-access archive is scientifically rich, flight test records are dispersed across distinct facility racks (CIR, MDCA, MSG), cargo platforms (Cygnus), fuel phases (gases, liquid droplets, solid polymers/fabrics, aerosols), and atmospheric regimes (from hypoxic extinction boundaries up to 85% $\text{O}_2$ in CFI-G).

**PROJECT PYROS** unifies these datasets into a single engineering and research workbench:
- **Curated + Unified Evidence Layer:** Combines **22 structured NASA PSI investigations** (`backend/src/data/psi_knowledge_base.py`) with **2,055 experimental run records** (`2,040` PSI CSV rows from `test_data.csv` + `15` NASA NTRS report-derived runs for Saffire IV–VI and SoFIE-GEL), **49 executed test-matrix summary conditions**, and **3 planned lunar entries** (`2,107` total plottable records in `ScientificDataEngine`).
- **Graph-Structured Hardware & Lineage Reasoning:** Builds a deterministic **22-node, 352-edge NetworkX MultiDiGraph** linking shared facilities, projects, fuel phases, series continuations, and shared diagnostic instrumentation.
- **Deterministic Reduced-Order Physics Guardrails:** Separates empirical measurements from model-derived scaling laws (`CombustionPhysics` and `physics_registry.py`), computing Dalton $P_{\mathrm{O}_2}$, Grashof convection velocity scales, Roper-inspired buoyant flame-height heuristics, and quiescent microgravity flow thresholds with explicit applicability tiers.
- **Interactive 3D Scientific Environments:** Renders five real-time Three.js environments (`/station`, `/moon`, `/rover`, `/mars`, `/combustion`) plus an analytical Evidence Map (`/oxygen-map`) in a unified Next.js 14 application.

---

## Challenge Alignment

Developed for the 2026 NASA International Space Apps Challenge (*"Flame in Freefall: SI-Powered Fire Safety Insights from Microgravity Combustion Data"*), Project Pyros addresses each core challenge objective through implemented software components:

| Challenge Objective | Project Pyros Implementation | Verification / Grounding |
| :--- | :--- | :--- |
| **Habitable Crew Environments** | Filters and ranks investigations relevant to spacecraft (Cygnus Saffire), space stations (ISS CIR/MSG), lunar habitats (LUCI, FM2), Martian outposts, and pressurized rovers. | `Investigation.relevance_to_crew_habitat` in `psi_knowledge_base.py`; `CriteriaAuditModal` Step 1. |
| **Hardware & Sensor Lineages** | Maps 6 ACME gaseous investigations in CIR, 3 MDCA droplet studies, 4 MSG SPICE flow-duct experiments, and the DAFT/SAME aerosol instrument lineage. | 352-edge `InvestigationGraph` (`SHARES_HARDWARE`, `SHARED_INSTRUMENT`, `CONTINUATION_OF`); `verify.py`. |
| **Atmospheric Regimes** | Compares Sea-Level Air, Exploration Atmospheres (`30%–34% O2` at `8.2–10.2 psi`), Spacesuits (`100% O2` at `4.3 psi`), and hyperoxic `CFI-G` (`85% O2`). | `physics_registry.py`, `evidence_map.py`, `/oxygen-map` scatter & NASA-STD-6001B divergence matrix. |
| **Partial-Gravity Extrapolation** | Bounds behavior between $0\text{g}$ (ISS) and $1\text{g}$ (Earth) for Moon ($0.165\text{g}$/$0.166\text{g}$) and Mars ($0.38\text{g}$) using deterministic equations while flagging the absence of partial-g flight combustion datasets. | `CombustionPhysics`, `GravityExtrapolator`, and explicit `requires_scientific_review` / `extrapolated_beyond_training_data` badges. |
| **Resilient Analysis & Zero Placeholder Data** | Preserves missing experimental axes as explicit `null` (`None`) rather than coercing to zero; combines optional LLM synthesis (Gemini / OpenAI) with a 15-scenario grounded cache and deterministic fallback solvers. | `test_scientific_integrity.py` & `test_evidence_map.py` (all missing-axis & reconciliation checks pass). |
| **Terrestrial Fire-Safety Links** | Connects spaceflight combustion findings to documented NASA technology transfers (SCBA composite air tanks, mine smoke/dust detectors, PBI/Nomex turnout attire) and ISS water-mist research. | `/spinoffs` endpoint (`api.py`), `CriteriaAuditModal` Step 5, and qualified spinoff citations. |

---

## Scientific Problem and Motivation

1. **Absence of Buoyant Convection in Orbital Microgravity ($0\text{g}$):** On Earth, hot combustion gases rise due to buoyancy, creating the familiar teardrop flame and drawing fresh oxygen into the base while venting soot and $\mathrm{CO}_2$ upward. In orbital freefall, natural convection vanishes ($Gr \to 0$). Flames become governed by slow molecular diffusion and forced HVAC/ECLSS ventilation, burning spherically, producing larger coagulated smoke aerosols (`SAME`), or continuing as invisible, low-temperature **cool flames** (`FLEX`, `CFI`, `CFI-G`) after visible flames appear extinguished.
2. **Failure of Earth-Gravity Flammability Standards in Low Velocity Spaceflight Flow:** `BASS`, `BASS-II`, `Saffire I–VI`, and `SoFIE-GEL` proved that materials passing terrestrial upward flame-spread tests (`NASA-STD-6001B Test 1`) can sustain combustion at lower oxygen fractions or low forced-flow velocities ($1\text{–}20\text{ cm/s}$) in microgravity.
3. **The Exploration Atmosphere Trade-off:** Deep-space habitats and pressurized rovers (Artemis / Gateway) reduce total cabin pressure ($8.2\text{–}10.2\text{ psi}$) and raise oxygen mole fraction ($30\%\text{–}34\%\text{ O}_2$) to shorten EVA pre-breathe purges before exiting into $4.3\text{ psi}$ / $100\%\text{ O}_2$ spacesuits. Higher oxygen concentration and lower nitrogen diluent heat capacity increase ignition sensitivity and flame temperature.
4. **The Partial-Gravity Data Gap ($0\text{g} < g < 1\text{g}$):** Public PSI combustion datasets in this archive contain orbital microgravity ($0\text{g}$) and simulated electric-field partial-gravity (`E-FIELD Flames`) runs, with **zero executed lunar ($0.165\text{g}$) or Martian ($0.38\text{g}$) surface flight datasets**. Future payloads such as **LUCI** and **FM2** aim to close this gap.

---

## Key Features

- **5 Interactive 3D Simulation Environments + Analytical Evidence Map:**
  - **Orbital Research Laboratory (`/station`):** Real `iss_international_space_station.glb` orbit approach transitioning into the Destiny & Columbus laboratory interior with ECLSS $\text{O}_2$ / gravity controls, MSG glovebox, Mission presets, and Scenario SI analyzer.
  - **Moon Base — Shackleton Lunar Ice Home (`/moon`):** Lunar south pole habitat with translucent water-ice shell, `LUCI` reduced-g chamber (`CIR-L RIG`) with vacuum venting, and 5 operational simulation modes.
  - **Rover Electrical Fault Lab (`/rover`):** Animated Curiosity rover (`nasa_curiosity_clean.glb`) exterior transitioning into a 3D Warm Electronics Box (WEB) with 7-stage thermal/arcing fault scrubber, component raycasting, and Ironbow FLIR view.
  - **Mars Planetary Surface (`/mars`):** Jezero Crater terrain, Sky-Crane/Surveyor-style lander, Ice Home dome, and `CIR-M` combustion test cell demonstrating rapid hypoxic extinction upon venting to $0.636\text{ kPa}$ ($0.13\%\text{ O}_2$) Martian air.
  - **Multi-Gravity Flame Solver (`/combustion`):** 64×96×64 GPU Eulerian Navier-Stokes reaction solver (WebGL2 with WebGPU module support), 3 burner geometries (`Candle`, `Cylindrical`, `Droplet`), real-time 2D axial thermal cross-section slice, and live dimensionless numbers ($Gr, Ra, Pe, Fr$).
  - **Oxygen & Pressure Evidence Map (`/oxygen-map`):** Interactive scatter plot of `2,107` unified records (`2,055` runs, `49` matrix conditions, `3` planned), 6-bucket mutually exclusive reconciliation, 6-model physics registry, 8-check experiment-vs-simulation comparability gate, 7-parameter one-at-a-time (OAT) sensitivity analysis, 10-dimension research gap workbench, `NASA-STD-6001B` divergence matrix, Grounded AI Q&A, and JSON/Markdown/CSV reproducible report exports.
- **22 Curated NASA PSI Investigations + NTRS Extensions:** Searchable Investigation Explorer modal with fuel-phase filters, sensor configurations, within-investigation variable lists, and graph-powered side-by-side comparison.
- **6-Step Criteria Compliance Audit & 11 Official NASA Sources Modal:** Interactive evaluator tour verifying challenge requirements alongside direct canonical links to `psi.nasa.gov`, `ntrs.nasa.gov`, `standards.nasa.gov`, NASA SP-2016-627, Apollo 204 reports, and NASA Spinoff records.
- **Resilient Backend Architecture:** Operates with full LangChain/LangGraph LLM reasoning when `GOOGLE_API_KEY` or `OPENAI_API_KEY` is provided, and seamlessly switches to a 15-entry grounded scenario cache and deterministic Python physics solvers when offline or rate-limited.

---

## The Interactive 3D Scenes and Simulation Labs

Project Pyros provides **four core mission-environment scenes** (`/station`, `/moon`, `/rover`, `/mars`), a **dedicated 3D GPU CFD Flame Solver** (`/combustion`), and the **Oxygen & Pressure Evidence Map** (`/oxygen-map`), all integrated into the Next.js App Router frontend.

```
┌──────────────────────────────────────────────────────────────────────────────────────────────────────────────────┐
│                                     PROJECT PYROS INTERACTIVE SCENE SUITE                                        │
├──────────────────────────┬───────────────────────────┬───────────────────────────┬───────────────────────────────┤
│  1. ORBITAL STATION LAB  │  2. MOON ICE HOME BASE    │  3. ROVER AVIONICS WEB    │  4. MARS SURFACE OUTPOST      │
│  Route: /station         │  Route: /moon             │  Route: /rover            │  Route: /mars                 │
├──────────────────────────┼───────────────────────────┼───────────────────────────┼───────────────────────────────┤
│ • Microgravity (0.00g)   │ • Lunar Gravity (0.165g)  │ • Partial Gravity (0.38g) │ • Partial Gravity (0.38g)     │
│ • ISS GLB Orbit Exterior │ • Shackleton Crater Rim   │ • Curiosity GLB Exterior  │ • Jezero Crater PBR Terrain   │
│ • Destiny & Columbus Bay │ • NASA Ice Home Dome      │ • Sealed Warm Box (WEB)   │ • Ice Home & Science Lander   │
│ • ECLSS Air & Louvers    │ • SOLA Grid & RFC Telemetry│ • 7-Stage Fault Timeline  │ • Dust Phenomena & Haze       │
│ • Unified Shader Flame   │ • LUCI Chamber + Vacuum   │ • Component Raycasting    │ • Hypoxic Venting Extinction  │
│ • Explorer & Audit Modals│ • 5 Simulation Modes      │ • Normal/Circuit/FLIR View│ • 6 Surface Camera Presets    │
└──────────────────────────┴───────────────────────────┴───────────────────────────┴───────────────────────────────┘
```

### 1. Space Station Laboratory (`/station`)
- **Implementation:** [`SpaceStationView.tsx`](frontend/src/components/views/SpaceStationView.tsx), [`SpaceStationExteriorScene.js`](frontend/src/station/SpaceStationExteriorScene.js), [`SpaceStationScene.js`](frontend/src/station/SpaceStationScene.js), [`stationMain.js`](frontend/src/station/stationMain.js).
- **Orbital Exterior to Interior Flow:** Loads `iss_international_space_station.glb` in Low Earth Orbit with a Rayleigh atmospheric limb and procedural cloud layer; clicking **SIMULATE** animates an approach toward the Destiny/Columbus laboratory modules before revealing the pressurized interior.
- **Laboratory Geometry & Navigation:** Octagonal module interior with International Standard Payload Racks (ISPR), Microgravity Science Glovebox (MSG), blue crew handrails, floating physics props (which respond to **Toss Objects** / **Reset** and artificial gravity), 5 camera viewpoints (`Corridor`, `Glovebox MSG`, `Flame Rig`, `ECLSS Louvers`, `Crew Hatch`), and 6-DOF WASD/Space/Shift flight + OrbitControls.
- **ECLSS & Combustion Visualization:** Modulates oxygen concentration (`0%–100%` slider plus `0% Vac`, `11% Hyp`, `21% Air`, `32% EVA`, `100% O2` presets), cabin lighting (`Nominal` / `Sleep` / automatic `Emergency` warning at $\le 10\%\ \mathrm{O}_2$), louver aperture, turbine RPM, and a unified volumetric shader candle flame inside both the MSG and room rig (note: the 64×96×64 GPGPU Navier-Stokes pass is offloaded from `/station` to `/combustion` for frame-rate stability).
- **Live Data Modals & Analysis:** Opens the **22-Investigation Archives Explorer** (with side-by-side comparison via `GET /investigations/{inv1}/compare/{inv2}`), **6-Step Criteria Audit**, **22-mission preset loader**, and **Scenario SI** query panel (`POST /scenario` with embedded fallback).

### 2. Moon Base — Shackleton Lunar Ice Home (`/moon`)
- **Implementation:** [`MoonBaseView.tsx`](frontend/src/components/views/MoonBaseView.tsx), [`MoonBaseScene.js`](frontend/src/moon/MoonBaseScene.js), [`moonMain.js`](frontend/src/moon/moonMain.js).
- **Lunar Terrain & Sky:** Procedural periodic Perlin fBm grey lunar regolith with impact craters, instanced breccia boulders, pitch-black exosphere sky ($3.0\times 10^{-10}\text{ Pa}$) with starfield, sharp unattenuated sunlight shadows, and Earth visible in the lunar sky.
- **NASA Inflatable Ice Home Architecture:** Translucent frosted quilted water-ice membrane shell (`1.20 m` modeled shell thickness concept) over multi-level interior decks, pressurized airlock vestibule, flexible corrugated umbilical ducts, left NASA telemetry support module with gimbaled dish, and right ECLSS power/reactant module.
- **LUCI Reduced-G Chamber (`CIR-L RIG`):** External combustion test cell on a stand demonstrating reduced-gravity ($0.165\text{g}$) flame morphology and instant flame extinction + outgassing smoke plume when vented to lunar vacuum (**Vent Chamber to Lunar Vacuum** button).
- **5 Interactive Simulation Modes:** `Nominal`, `Peak Solar`, `Life Support`, `Thermal Loop`, and `Emergency` (updating live HUD telemetry for Solar Array Gen `kW`, Habitat Draw `kW`, Regenerative Fuel Cell reserve `%`, Ice Shield Temp `°C`, and lighting state). *(Note: UI HUD values in `MoonBaseView.tsx` such as `0.11 m/s` convection flow are scene-level reference indicators; exact reduced-order backend scaling is documented in [Partial-Gravity Physics](#partial-gravity-physics).)*

### 3. Martian Rover Electrical Fault Lab (`/rover`)
- **Implementation:** [`RoverCircuitView.tsx`](frontend/src/components/views/RoverCircuitView.tsx), [`RoverMarsExteriorScene.js`](frontend/src/rover/RoverMarsExteriorScene.js), [`RoverCircuitScene.js`](frontend/src/rover/RoverCircuitScene.js), [`roverMain.js`](frontend/src/rover/roverMain.js).
- **Exterior to Warm Electronics Box (WEB):** Opens on Mars ($0.38\text{g}$) with the animated `nasa_curiosity_clean.glb` rover before transitioning inside the enclosed WEB avionics chassis backed by gold quilted MLI insulation.
- **Dense 3D Avionics Bay:** Motherboard backplane, elevated mezzanine Power Conditioning Unit (PCU Q1–Q4) on brass standoffs, 3U SpaceVPX card cage (dual RAD750 RCE flight computer), Li-Ion battery/contactor distribution, actuator motor controller, RF link, routed Kapton cable harnesses, loop heat pipes, and 600+ procedural SMD/power components.
- **7-Stage Chronological Failure Timeline (`0–35 s`):**
  1. `S1 (0–5 s)`: Nominal `28.1 V` / `14.2 A` operation (`24.5 °C` PCU).
  2. `S2 (5–10 s)`: Martian dust cooling stress & radiator insulation.
  3. `S3 (10–15 s)`: PCU power MOSFET runaway overheating (`138 °C` heatsink glow).
  4. `S4 (15–20 s)`: Dielectric breakdown, electrical short, and micro-arcing sparks.
  5. `S5 (20–25 s)`: Localized `0.38g` polymer/conformal-coating micro-flame & rising smoke.
  6. `S6 (25–30 s)`: Conductive thermal propagation & secondary bus rail collapse.
  7. `S7 (30–35 s)`: Fault Protection solid-state contactor trip (`ISOLATED`), starving the arc/fire and entering `SAFE MODE`.
- **Diagnostic Modes & Controls:** Switchable `Normal`, `Circuit` (high-contrast animated traces), and `FLIR` (Ironbow thermal color mapping on heatsink/PCBs with `20 °C–210+ °C` legend), interactive 3D component raycasting, optional Web Audio fault synthesizer, and 8 subsystem camera presets.

### 4. Mars Surface Outpost (`/mars`)
- **Implementation:** [`MarsSurfaceView.tsx`](frontend/src/components/views/MarsSurfaceView.tsx), [`MarsSurfaceScene.js`](frontend/src/mars/MarsSurfaceScene.js), [`marsMain.js`](frontend/src/mars/marsMain.js).
- **Jezero Crater Environment ($0.38\text{g}$ / $3.72\text{ m/s}^2$):** Procedural 2D fBm iron-oxide regolith with Sobel-computed normal/roughness maps, Jezero crater basin, instanced boulders and pebbles, butterscotch atmospheric dust sky dome, drifting dust devils, and a Martian gas telemetry breakdown (`95.32% CO2`, `2.70% N2`, `1.60% Ar`, `0.13% O2`, `0.08% CO` at `0.636 kPa`).
- **Surface Outpost & Hypoxic Venting Demonstration:** Features the pressurized Ice Home habitat dome, Surveyor-class science lander with steerable mastcam, and the `CIR-M` partial-gravity combustion cell. Clicking **Vent Chamber to Mars Air** drops the chamber from sealed Earth-air (`21% O2 / 101.3 kPa`) to ambient Martian conditions (`0.13% O2 / 0.636 kPa`), extinguishing the flame visually due to hypoxic oxygen deprivation and pressure drop without chemical suppressants.

### 5. Multi-Gravity Flame Solver (`/combustion`) & Oxygen Evidence Map (`/oxygen-map`)
- **`/combustion`** ([`CombustionLabView.tsx`](frontend/src/components/views/CombustionLabView.tsx), [`WebGL2FluidSolver.js`](frontend/src/physics/WebGL2FluidSolver.js), [`VolumetricFirePass.js`](frontend/src/rendering/VolumetricFirePass.js)): Real-time `64×96×64` 3D Eulerian Navier-Stokes reaction solver with Jacobi pressure projection, live 2D axial cross-section temperature/voxel probe, multi-gravity Roper comparison bars (`0g`–`3g`), `Candle` / `Cylindrical` / `Droplet` burners, and keyboard presets `1`–`6` spanning `-1.22g` to `+2.55g`.
- **`/oxygen-map`** ([`OxygenMapView.tsx`](frontend/src/components/oxygen-map/OxygenMapView.tsx), [`oxygenEvidenceMap.ts`](frontend/src/lib/oxygenEvidenceMap.ts)): Interactive empirical evidence explorer plotting all `2,107` records on the `(O2%, Pressure)` plane with target habitat presets (`ISS`, `Test Standard`, `Moon Base`, `Spacesuit`), multi-parameter filters, 8-check simulation comparability gate, 6-model physics registry, OAT sensitivity sweeps, `NASA-STD-6001B` divergence matrix, and reproducible report exports.

---

## The 22 NASA PSI Investigations

`backend/src/data/psi_knowledge_base.py` structures **22 core NASA PSI combustion science investigations** (`18` completed microgravity ISS/Cygnus investigations, `1` simulated partial-gravity ACME investigation, `1` completed microgravity/MSG precursor & dust series split across `DAFT`/`DAFT-2`, and `2` **planned** lunar investigations `LUCI` and `FM2`).

> **Flight Status & Data Audit Notes:**
> - **Completed vs. Planned:** Investigations **1–20** represent completed orbital investigations on the ISS or Cygnus. Investigations **21 (`LUCI`)** and **22 (`FM2`)** are **Planned** (`is_planned_no_data = True` in `ScientificDataEngine`) with **zero executed lunar-surface datasets** in Project Pyros's PSI archive. (Note: NASA and Voyager Technologies have conducted suborbital precursor flights for LUCI, while FM2 is slated for CLPS lunar surface delivery; neither provides lunar-surface PSI datasets in this repository yet.)
> - **BRE Burner Geometry Correction:** `psi_knowledge_base.py` currently encodes BRE's fuel geometry as `"spherical burner (6.4 diameter)"`; official NASA Glenn BRE documentation specifies **flat porous circular burners (25 mm and 50 mm diameter)** tuned to emulate condensed-phase solid/liquid burning rates, whereas `s-Flame` and `CFI-G` used the `6.4 mm` spherical porous burner. Both are noted below for transparency.
> - **DAFT & SAME Chronology / PSI-47:** Official NASA mission records show **DAFT** began during ISS Expedition 10 to validate a modified P-Trak ultrafine particle counter on ISS background cabin aerosols prior to **SAME** (Expedition 15 in MSG). Both share the DustTrak / P-Trak aerosol diagnostic lineage, and NASA PSI archive ID `PSI-47` combines `DAFT` and `DAFT-2` (2 CSV runs in `test_data.csv`, linked to both KB records without duplication).
> - **Additional NTRS Series in the Evidence Map:** Beyond the 22 curated KB records, `ScientificDataEngine` also indexes `15` experimental runs extracted from NASA Technical Reports for **Saffire IV–VI** (`NTRS 20210011521`, `NTRS 20240002981`) and **SoFIE-GEL** (`NTRS 20240007628`), bringing the Evidence Map index to `24` investigations (`2,055` total individual runs).

| ID | Acronym | Investigation Name | Hardware Facility | Gravity | Fuel Phase & Material (KB Spec) | Tested $\text{O}_2$ Range (KB) | Status & PSI Ref |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| 1 | **BRE** | Burning Rate Emulator | CIR (ACME) | $0.00\text{g}$ | Gas: Methane, ethylene *(NASA ref: 25/50 mm flat porous burner; KB lists 6.4 mm spherical)* | $15.0\%\text{–}21.0\%$ | Executed ([`PSI-20`](https://psi.nasa.gov/physci/repo/search?q=PSI-20)) |
| 2 | **E-FIELD Flames** | Electric-Field Effects on Laminar Diffusion Flames | CIR (ACME) | Simulated Partial (DC E-field in $0\text{g}$) | Gas: Methane, ethylene (`1.6 mm` coflow nozzle) | $21.0\%\text{–}24.0\%$ | Executed ([`PSI-22`](https://psi.nasa.gov/physci/repo/search?q=PSI-22)) |
| 3 | **CFI-G** | Cool Flames Investigation with Gases | CIR (ACME) | $0.00\text{g}$ | Gas: Propane, DME, $n$-butane/$\mathrm{N}_2$ (`6.4 mm` spherical burner, inside-out flame) | $40.0\%\text{–}85.0\%$ | Executed ([`PSI-159`](https://psi.nasa.gov/physci/repo/search?q=PSI-159)) |
| 4 | **s-Flame** | Structure & Response of Spherical Diffusion Flames | CIR (ACME) | $0.00\text{g}$ | Gas: Methane, ethylene (`6.4 mm` spherical burner) | $15.0\%\text{–}21.0\%$ | Executed ([`PSI-23`](https://psi.nasa.gov/physci/repo/search?q=PSI-23)) |
| 5 | **CLD Flame** | Coflow Laminar Diffusion Flame | CIR (ACME) | $0.00\text{g}$ | Gas: Methane, ethylene (`1.6 mm` coflow nozzle) | $21.0\%\text{–}24.0\%$ | Executed ([`PSI-21`](https://psi.nasa.gov/physci/repo/search?q=PSI-21)) |
| 6 | **Flame Design** | Flame Design (Carbon Control in Diffusion Flames) | CIR (ACME) | $0.00\text{g}$ | Gas: Ethylene, ethylene/$\mathrm{N}_2$ (`1.6 mm` coflow nozzle) | $21.0\%\text{–}40.0\%$ | Executed ([`PSI-10`](https://psi.nasa.gov/physci/repo/search?q=PSI-10)) |
| 7 | **FLEX** | Flame Extinguishment Experiment | CIR (MDCA) | $0.00\text{g}$ | Liquid: $n$-heptane, methanol, decane droplets (`1.5–5.0 mm`) | $21.0\%$ ($\mathrm{N}_2/\mathrm{CO}_2/\mathrm{He}$) | Executed ([`PSI-69`](https://psi.nasa.gov/physci/repo/search?q=PSI-69)) |
| 8 | **FLEX-2** | Flame Extinguishment Experiment-2 | CIR (MDCA) | $0.00\text{g}$ | Liquid: $n$-heptane, $n$-decane, methanol, heptane/hexadecane droplets (`2.0–5.0 mm`) | $15.0\%\text{–}21.0\%$ | Executed ([`PSI-68`](https://psi.nasa.gov/physci/repo/search?q=PSI-68)) |
| 9 | **CFI** | Cool Flames Investigation | CIR (MDCA) | $0.00\text{g}$ | Liquid: $n$-decane, $n$-dodecane, $n$-hexadecane droplets (`3.0–5.0 mm`) | $14.0\%\text{–}21.0\%$ | Executed ([`PSI-39`](https://psi.nasa.gov/physci/repo/search?q=PSI-39)) |
| 10 | **BASS** | Burning and Suppression of Solids | MSG (SPICE flow duct) | $0.00\text{g}$ | Solid: SIBAL cotton/fiberglass, PMMA acrylic, Nomex strips | $15.0\%\text{–}21.0\%$ | Executed ([`PSI-26`](https://psi.nasa.gov/physci/repo/search?q=PSI-26)) |
| 11 | **BASS-II** | Burning and Suppression of Solids — II | MSG (SPICE flow duct) | $0.00\text{g}$ | Solid: SIBAL cloth, Mylar film, PMMA rod, Nomex/Kevlar composite | $16.0\%\text{–}21.0\%$ | Executed ([`PSI-25`](https://psi.nasa.gov/physci/repo/search?q=PSI-25)) |
| 12 | **SPICE** | Smoke Point In Co-flow Experiment | MSG (SPICE flow duct) | $0.00\text{g}$ | Gas: Methane, ethylene, propane, 50/50 $\mathrm{N}_2$-diluted ethylene (`1.6 mm` nozzle) | $21.0\%\text{–}24.0\%$ | Executed ([`PSI-107`](https://psi.nasa.gov/physci/repo/search?q=PSI-107)) |
| 13 | **SLICE** | Structure and Liftoff In Combustion Experiment | MSG (SPICE flow duct) | $0.00\text{g}$ | Gas: Methane, propane, ethylene (`1.6 mm` coflow nozzle) | $21.0\%$ (`15–50 cm/s`) | Executed ([`PSI-106`](https://psi.nasa.gov/physci/repo/search?q=PSI-106)) |
| 14 | **Saffire-I** | Spacecraft Fire Experiment-I | Cygnus (Uncrewed) | $0.00\text{g}$ | Solid: Large SIBAL cotton-fiberglass sheet (`400×950 mm`) | $21.0\%$ (`20 cm/s`) | Executed ([`PSI-98`](https://psi.nasa.gov/physci/repo/search?q=PSI-98)) |
| 15 | **Saffire-II** | Spacecraft Fire Experiment-II | Cygnus (Uncrewed) | $0.00\text{g}$ | Solid: 9 coupons incl. Nomex HT90-40, SIBAL, Elkanite silicone, PMMA (`50×150 mm`) | $21.0\%$ (`20 cm/s`) | Executed ([`PSI-99`](https://psi.nasa.gov/physci/repo/search?q=PSI-99)) |
| 16 | **Saffire-III** | Spacecraft Fire Experiment-III | Cygnus (Uncrewed) | $0.00\text{g}$ | Solid: Large SIBAL cotton-fiberglass sheet (`400×950 mm`, pulsed/steady flow) | $21.0\%$ (`20 cm/s`) | Executed ([`PSI-100`](https://psi.nasa.gov/physci/repo/search?q=PSI-100)) |
| 17 | **SAME** | Smoke Aerosol Measurement Experiment | MSG (ISS Glovebox) | $0.00\text{g}$ | Overheated Solid Aerosols: Teflon (PTFE), Kapton, cellulose lampwick, silicone rubber | $21.0\%$ (quiescent) | Executed ([`PSI-102`](https://psi.nasa.gov/physci/repo/search?q=PSI-102)) |
| 18 | **SAME-R** | Smoke Aerosol Measurement Experiment — Reflight | MSG (ISS Glovebox) | $0.00\text{g}$ | Overheated Solid Aerosols: PTFE, Kapton, cellulose, silicone rubber (extended runs) | $21.0\%$ (quiescent) | Executed ([`PSI-101`](https://psi.nasa.gov/physci/repo/search?q=PSI-101)) |
| 19 | **DAFT** | Dust and Aerosol Measurement Feasibility Test | MSG / ISS Cabin | $0.00\text{g}$ | Ambient Cabin Dust & Nuisance Aerosols (no intentional burn fuel; P-Trak/DustTrak) | $21.0\%$ (ISS cabin) | Executed ([`PSI-47`](https://psi.nasa.gov/physci/repo/search?q=PSI-47)) |
| 20 | **DAFT-2** | Dust and Aerosol Measurement Feasibility Test — 2 | MSG / ISS Cabin | $0.00\text{g}$ | Multi-location ISS Ambient Dust & Nuisance Aerosols (`PSI-47` shared archive) | $21.0\%$ (ISS cabin) | Executed ([`PSI-47`](https://psi.nasa.gov/physci/repo/search?q=PSI-47)) |
| 21 | **LUCI** | Lunar Combustion Investigation | Gateway / Lunar Surface (Planned) | $0.165\text{–}0.166\text{g}$ | Gas / Solid (TBD spacecraft materials & methane) | $21.0\%\text{ @ }14.7\text{ psi}$; $34.0\%\text{ @ }8.2\text{ psi}$ | **Planned** (`0` lunar PSI runs) |
| 22 | **FM2** | Flammability on the Moon | CLPS Lunar Surface (Planned) | $0.165\text{–}0.166\text{g}$ | Solid (TBD spacecraft materials, e.g. SIBAL/acrylic rods) | $34.0\%\text{ @ }8.2\text{ psia}$ | **Planned** (`0` lunar PSI runs) |

---

## Hardware Lineages and Knowledge Graph

`backend/src/knowledge/graph.py` constructs a deterministic **NetworkX `MultiDiGraph`** across the `22` knowledge-base investigations, containing **`22` nodes and `352` directed edges** (verified directly via `InvestigationGraph.build()` and `GET /graph/summary`):

| Edge Type | Count | What the Graph Edge Represents |
| :--- | :---: | :--- |
| `SHARES_FUEL_TYPE` | 150 | Bidirectional links between investigations studying the same fuel phase (`gas`, `liquid`, `solid`). |
| `SHARES_HARDWARE` | 134 | Bidirectional links sharing exact hardware strings or parent facility families (`CIR` family, `MSG` family, `Cygnus`). |
| `SAME_PROJECT` | 36 | Bidirectional links within the same parent campaign (`ACME`: 6 nodes → 30 edges; `Saffire`: 3 nodes → 6 edges). |
| `COMPLEMENTARY_PILLAR` | 16 | Directed links connecting investigations across different fire-safety pillars (`PREVENTION`, `DETECTION`, `SUPPRESSION`) that overlap in fuel phase. |
| `SHARED_INSTRUMENT` | 10 | Curated domain links: bidirectional `SAME`/`SAME-R` ↔ `DAFT`/`DAFT-2` (8 edges for shared aerosol hardware) and `BRE` ↔ `BASS` (2 edges for gaseous emulation of solid flammability). |
| `CONTINUATION_OF` | 6 | Directed series progression: `Saffire-I → II → III`, `FLEX → FLEX-2`, `BASS → BASS-II`, `SAME → SAME-R`, `DAFT → DAFT-2`. |
| **Total** | **352** | **Deterministic software traversal edges across 22 investigation nodes.** |

> **Important Epistemological Distinction:** A `graph.py` relationship edge is a **software indexing link** derived from metadata and curated challenge rules so the retrieval/comparison engine can surface related studies. It is **not** standalone proof of physical equivalence or experimental interchangeability between two flight campaigns.

```mermaid
flowchart TD
    subgraph CIR["Combustion Integrated Rack (CIR)"]
        ACME["ACME Suite (6 Gaseous Studies)<br/>BRE · E-FIELD Flames · CFI-G<br/>s-Flame · CLD Flame · Flame Design"]
        MDCA["MDCA Apparatus (3 Liquid Droplet Studies)<br/>FLEX · FLEX-2 · CFI"]
    end

    subgraph MSG["Microgravity Science Glovebox (MSG)"]
        SPICE_DUCT["SPICE Flow Duct (4 Solid & Gas Studies)<br/>BASS · BASS-II · SPICE · SLICE"]
        SAME_INST["Smoke Aerosol Suite<br/>SAME · SAME-R (ISS Smoke Sizing)"]
        DAFT_INST["Dust & Aerosol Suite<br/>DAFT · DAFT-2 (ISS Cabin Dust / PSI-47)"]
        DAFT_INST <-->|"SHARED_INSTRUMENT<br/>(P-Trak / DustTrak lineage)"| SAME_INST
    end

    subgraph CYGNUS["Cygnus Uncrewed Cargo Vehicle"]
        SAFFIRE["Saffire I → II → III<br/>Large-Scale Spacecraft Fires"]
    end

    subgraph ARTEMIS["Planned Partial-Gravity Campaigns"]
        PARTIAL_G["LUCI · FM2<br/>(0.165g–0.166g Planned; 0 Flight Runs)"]
    end

    ACME -.->|"BRE gaseous emulation<br/>of solid limits"| SPICE_DUCT
    SPICE_DUCT -.->|"Small-scale vs large-scale<br/>SIBAL & PMMA spread"| SAFFIRE
    SAFFIRE -.->|"Microgravity baseline<br/>for planned lunar tests"| PARTIAL_G
```

---

## Atmospheric Regimes

Human exploration architectures balance astronaut joint mobility (requiring low spacesuit pressure), decompression sickness ("the bends") pre-breathe overhead, and spacecraft cabin fire risk.

Project Pyros implements Dalton's Law and a semi-empirical power-law screening index in `CombustionPhysics` (`backend/src/extrapolator/physics_constraints.py` and `backend/src/data/physics_registry.py`):

$$P_{\mathrm{O}_2} = P_{\text{total}} \cdot \frac{X_{\mathrm{O}_2}}{100}, \qquad E = \left(\frac{P_{\mathrm{O}_2}}{P_{\mathrm{O}_2,\text{ref}}}\right)^{1.4} \quad \left(P_{\mathrm{O}_2,\text{ref}} = 14.7 \times 0.21 = 3.087\text{ psi}\right)$$

Notice that the codebase tracks **two distinct exploration lunar baselines** (explicitly disclosed in `api.py` line 766 and `evidence_map.py`):
- **Gateway / Transit Benchmark (`10.2 psi, 34% O2`)** — used as `/scenario` default for Lunar Base queries.
- **Artemis EAWG Surface Habitat Target (`8.2 psi, 34% O2`)** — used in `/oxygen-map`, `LUCI`, and `FM2`.

| Atmospheric Regime | Total Pressure | $\text{O}_2$ Conc. | $P_{\mathrm{O}_2}$ | Index $E = (P_{\mathrm{O}_2}/3.087)^{1.4}$ | Codebase Classification & Scientific Caveat |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **Earth Sea Level / ISS Cabin** | `14.70 psi` (`101.35 kPa`) | `21.0%` | `3.087 psi` | `1.00×` | Normoxic reference baseline. |
| **Exploration Test Standard** (`/oxygen-map`) | `10.20 psi` (`70.33 kPa`) | `30.0%` | `3.060 psi` | `0.99×` | Near-normoxic $P_{\mathrm{O}_2}$, elevated $\mathrm{O}_2\%$ (`30%`). |
| **Lunar / Gateway Benchmark** (`/scenario`) | `10.20 psi` (`70.33 kPa`) | `34.0%` | `3.468 psi` | `1.18×` | Hyperoxic $P_{\mathrm{O}_2}$ and enriched $\mathrm{O}_2\%$. |
| **Artemis EAWG Moon Base** (`/oxygen-map`, `FM2`) | `8.20 psi` (`56.54 kPa`) | `34.0%` | `2.788 psi` | `0.87×` | **Triggers `requires_scientific_review`!** See note below. |
| **Spacesuit EVA** | `4.30 psi` (`29.65 kPa`) | `100.0%` | `4.300 psi` | `1.59×` | Hyperoxic pure oxygen; drastically lowers minimum ignition energy. |
| **ACME CFI-G Maximum** | `14.70 psi` (`101.35 kPa`) | `85.0%` | `12.495 psi` | `7.08×` | Extreme hyperoxic microgravity gas test point (`12.50 psi` $P_{\mathrm{O}_2}$). |
| **Apollo 1 Pad Reference** (`/incidents`) | `16.70 psi` (`115.14 kPa`) | `100.0%` | `16.700 psi` | `10.63×` | Historical catastrophic hyperoxic fire reference (`1967`). |

> **Why Oxygen Partial Pressure ($P_{\mathrm{O}_2}$) Is NOT a Universal Standalone Flammability Predictor:**
> As explicitly enforced by `classify_model_applicability("oxygen_enhancement")` in `backend/src/data/physics_registry.py`, evaluating $E = (P_{\mathrm{O}_2}/3.087)^{1.4}$ on the Artemis EAWG habitat (`8.2 psi`, `34% O2`) produces $P_{\mathrm{O}_2} = 2.788\text{ psi}$ and $E = 0.87\times < 1.0$. That apparent reduction is **scientifically misleading if interpreted alone**: lowering total pressure removes inert nitrogen ($\mathrm{N}_2$) thermal mass, which **raises adiabatic flame temperature, lowers ignition energy, and accelerates flame spread** at higher oxygen mole fractions ($34\%\ \mathrm{O}_2$) despite lower total pressure. Furthermore, $E$ ignores material chemistry, sample thickness, diluent heat capacity ($\mathrm{CO}_2$/$\mathrm{He}$ vs. $\mathrm{N}_2$), and forced airflow velocity, and cannot substitute for `NASA-STD-6001B` qualification testing.

---

## Partial-Gravity Physics

Because **zero partial-gravity ($0.165\text{g}$ lunar or $0.38\text{g}$ Martian) flight combustion runs exist in the repository's PSI dataset**, Project Pyros uses deterministic reduced-order scaling laws in `backend/src/extrapolator/physics_constraints.py` and `backend/src/data/physics_registry.py` strictly as **bounding aids**, clearly classified as `extrapolated_beyond_training_data` or `not_validated` when outside empirical calibration.

### 1. Roper-Inspired Buoyant Flame Height Heuristic
In classical combustion theory, Roper (1977) derived $L_f \propto g^{-1/3}$ for buoyancy-controlled *slot* laminar diffusion flames (while showing circular-port diffusion flame height is nearly gravity-independent in momentum/diffusion-controlled regimes). In `CombustionPhysics.flame_height_scaling`, Project Pyros implements a **project-specific reduced-order bounding heuristic** relative to a nominal $L_f(1\text{g}) = 30.0\text{ mm}$ flame:

$$L_f(g) = \begin{cases} 2.5 \cdot L_f(1\text{g}) & \text{if } g \le 0 \quad (\text{heuristic } 0\text{g cap}) \\ L_f(1\text{g}) \cdot \min\!\left(3.0,\ \max\!\left(1.0,\ \max(0.01, g)^{-0.25}\right)\right) & \text{if } g > 0 \end{cases}$$

### 2. Grashof Natural Convection Velocity Scale
`CombustionPhysics.natural_convection_velocity` evaluates the order-of-magnitude Boussinesq/Grashof buoyant plume velocity scale using `g_earth = 9.81 m/s²`, effective thermal expansion $\beta = 1/800\ \text{K}^{-1}$, temperature rise $\Delta T = 500\text{ K}$, and characteristic length $L = 0.05\text{ m}$:

$$V_{\text{conv}}(g) = \sqrt{\max\!\left(0,\ g \cdot 9.81 \cdot \beta \cdot \Delta T \cdot L\right)}$$

*(Note: Unlike an earlier README formula that erroneously included a factor of `2` inside the square root, the actual implementation uses `g * 9.81 * beta * dT * L` without `2`, yielding `0.5537 m/s` at 1g.)*

### Computed Scaling Reference Table (`CombustionPhysics`)

| Environment | Gravity $g$ | Buoyancy Ratio ($Gr_g/Gr_{1\text{g}}$ iso-pressure) | Heuristic Flame Height $L_f$ | Convective Velocity $V_{\text{conv}}$ | Evidence / Validation Status |
| :--- | :---: | :---: | :---: | :---: | :--- |
| **Earth (1g)** | `1.000g` | `1.000` | `30.0 mm` (`1.00×`) | `0.5537 m/s` | Terrestrial laboratory reference (`L_f,1g = 30 mm`) |
| **Mars (0.38g)** | `0.380g` | `0.380` | `38.2 mm` (`1.27×`) | `0.3413 m/s` | **Model extrapolation only** (`0` Mars flight runs) |
| **Moon (0.165g / 0.166g)** | `0.165g` / `0.166g` | `0.165` / `0.166` | `47.1 mm` / `47.0 mm` (`1.57×`) | `0.2249` / `0.2256 m/s` | **Model extrapolation only** (`LUCI`/`FM2` planned) |
| **ISS Microgravity (0g)** | `0.000g` | `0.000` | `75.0 mm` (`2.50×` cap) | `0.0000 m/s` | **Not validated by buoyant Roper law**; diffusion/forced-flow dominated |

### 3. ACME E-FIELD Flames: Electrostatic Ionic Wind vs. Gravitational Buoyancy
In the ISS **E-FIELD Flames** investigation, high-voltage DC electric fields acted on combustion chemi-ions ($\mathrm{CHO}^+$, $\mathrm{H}_3\mathrm{O}^+$, electrons) to generate an "ionic wind" body force that reshaped microgravity diffusion flames. As `backend/src/data/citations.py` explicitly notes, this electric body force acts strictly on charged species (`ions`) rather than bulk gas mass density, so it provides **qualitative flow mimicry rather than true gravitational mass-buoyancy equivalence**.

### 4. Separation of Epistemic Categories in Project Pyros
- **Experimentally Observed (Empirical):** `2,055` individual run records (`test_data.csv` + NTRS Saffire IV–VI / SoFIE-GEL) and `49` KB matrix summary points in microgravity (`0g`) or `E-FIELD` (`SIMULATED_PARTIAL`), plus `2` planned records (`LUCI`, `FM2`) with `0` flight runs.
- **Mathematical Extrapolation:** `CombustionPhysics` / `physics_registry.py` equations (`Roper g^-0.25` heuristic, `Grashof` velocity scale, `(P_O2/3.087)^1.4` screening index, power-law spread bounds).
- **Project-Specific Modeling Assumptions:** Constant `L_f,1g = 30.0 mm`, `2.5×` microgravity cap, fixed $\beta = 1/800\ \text{K}^{-1}$, $\Delta T = 500\text{ K}$, $L = 0.05\text{ m}$, fixed exponent `1.4`, and the `0.5 cm/s` quiescent extinction cutoff (`quiescent_extinction` stays `NOT_VALIDATED` whenever `flow_velocity_cm_s` is `null`).
- **Visualization Parameters:** The 3D WebGL shaders in `/station`, `/moon`, `/rover`, and `/mars`, and the `64×96×64` normalized grid solver in `/combustion` are visual and educational physics simulations, not certified aerospace CFD qualification tools.

---

## Terrestrial Applications and Earth Spinoffs

It is important to distinguish **documented historical NASA Spinoff transfers (1970s–1980s)** from **modern ISS PSI research insights (2000s–2020s)** and **broader industry parallels**:

1. **Lightweight Composite SCBA Breathing Cylinders — [NASA Spinoff 9582](https://spinoff.nasa.gov/node/9582) (1970s Apollo Lineage):**
   - **Documented Transfer:** NASA Johnson Space Center collaborated with the National Bureau of Standards and industry (e.g., Scott Aviation) using aluminum-lined filament-wound fiberglass pressure-vessel technology derived from **Apollo Portable Life Support Systems (PLSS)**, reducing firefighter breathing tank weight by ~40% (from ~35 lb steel to ~20 lb composite).
   - **PSI Connection:** Later high-pressure gas containment and flow-control work aboard ISS (`ACME` / `CIR`) shares engineering heritage in safe lightweight pressurized gas vessels rather than having created Spinoff 9582.
2. **Dual-Mode Smoke vs. Dust Particle Discrimination — [NASA Spinoff 9407](https://spinoff.nasa.gov/node/9407) (1970s–1990s Shuttle Lineage):**
   - **Documented Transfer:** Combustion particle sensors originally developed for Space Shuttle orbiters (e.g., the Brunswick Incipient Fire Detector) were adapted to discriminate true smoke from coal/rock dust in underground mines and industrial tunnels, reported by NASA Spinoff as reducing false alarms by over 85%.
   - **PSI Connection:** Modern ISS investigations **`DAFT`** (Expedition 10) and **`SAME` / `SAME-R`** (Expedition 15 in MSG) extended this fundamental aerosol discrimination science to quantify microgravity smoke particle coagulation vs. cabin background aerosols.
3. **Firefighter Turnout Gear & High-Temperature Fibers (PBI / Nomex) — [NASA Spinoff 9918](https://spinoff.nasa.gov/node/9918) (1970s–1980s Project FIRES):**
   - **Documented Transfer:** Following the Apollo 1 tragedy, NASA advanced non-flammable Polybenzimidazole (PBI) and aromatic polyamide (Nomex) textiles for Apollo/Skylab/Shuttle flight suits and cabin materials, which transferred via Project FIRES into modern municipal firefighter turnout coats resisting flashover heat up to ~$1{,}000\,^\circ\text{F}$ ($538\,^\circ\text{C}$).
   - **PSI Connection:** Modern **`BASS`**, **`BASS-II`**, and **`Saffire`** experiments directly evaluate Nomex, Kevlar, and SIBAL blends in low-speed microgravity flows, informing spacecraft material certification beyond terrestrial `NASA-STD-6001B` tests.
4. **Fine-Water Mist Portable Fire Extinguishers (ISS Operational Technology, ~2016):**
   - **Documented Development:** To replace Halon (phased out under the Montreal Protocol) and avoid toxic/asphyxiating $\mathrm{CO}_2$ buildup in ISS modules, NASA partnered with ADA Technologies and the Colorado School of Mines to deploy compressed-nitrogen **Fine-Water Mist** portable extinguishers aboard the ISS.
   - **Relation to `FLEX` / `FLEX-2`:** **`FLEX`** and **`FLEX-2`** investigated isolated liquid droplet burning and gaseous suppression ($\mathrm{CO}_2$ and $\mathrm{He}$) inside CIR/MDCA—advancing fundamental droplet suppression physics—while commercial terrestrial water-mist systems evolved broadly in industrial and transit fire protection alongside NASA's ISS FWM development rather than being direct commercializations of `FLEX`.

---

## System Architecture

Project Pyros uses a decoupled **Next.js 14 App Router + Three.js frontend** communicating via REST JSON with a **FastAPI + Scientific Data Engine + NetworkX + Optional LangChain/LangGraph backend**:

```mermaid
flowchart LR
    subgraph FE["Frontend (Next.js 14.2 + React 18 + Three.js 0.170.0)"]
        Portal["/ Home Portal<br/>HomeDashboard · NasaSourcesModal"]
        Scenes["3D WebGL / WebGPU Scenes<br/>/station · /moon · /rover · /mars · /combustion"]
        EvMap["/oxygen-map Evidence Workbench<br/>OxygenMapView · 2,107 Snapshot Fallback"]
        ClientSvc["NASADataService.js<br/>Auto-fallback & Offline Snapshots"]
        Portal --> ClientSvc
        Scenes --> ClientSvc
        EvMap --> ClientSvc
    end

    subgraph BE["Backend (FastAPI · backend/src/api.py)"]
        API["REST API Endpoints<br/>/health · /investigations · /physics/bounds<br/>/scenario · /evidence-map/* · /graph/summary"]
        SDE["ScientificDataEngine<br/>test_data.csv (2,040) + NTRS (15)<br/>+ 22 KB Investigations (52 matrix pts)"]
        Graph["InvestigationGraph (NetworkX)<br/>22 Nodes · 352 Directed Edges"]
        Phys["CombustionPhysics & PhysicsRegistry<br/>Dalton · Roper · Grashof · 6-Tier Applicability"]
        RAG["Optional LLM Pipeline (src/pipeline.py)<br/>FAISS + BM25 RRF · LangGraph Extrapolator<br/>+ 15-Entry Grounded Cache Fallback"]

        API --> SDE
        API --> Graph
        API --> Phys
        API --> RAG
        RAG --> Graph
        RAG --> Phys
    end

    ClientSvc <-->|"HTTP JSON (localhost:8000 / Render)"| API
```

### Data Flow & Resilience
1. **Frontend Boot & Offline Resilience:** `OxygenMapView.tsx` hydrates synchronously from the compiled [`scientificEvidenceSnapshot.json`](frontend/src/data/scientificEvidenceSnapshot.json) (`2,107` records matching the backend SHA-256 `aba312da...`) so first paint never displays `0/0 Runs`, then asynchronously syncs with `GET /evidence-map/points` via [`NASADataService.js`](frontend/src/services/NASADataService.js).
2. **Physics Guardrails Before LLM Output:** Requests to `/physics/bounds`, `/evidence-map/*`, and `/scenario` always compute deterministic bounds (`CombustionPhysics` + `physics_registry.py`) and graph context (`InvestigationGraph`).
3. **LLM Optionality & Automatic Fallback:** If `GOOGLE_API_KEY` or `OPENAI_API_KEY` is configured in `.env`, `api.py` initializes `NASAFireSafetyPipeline` (`mode: "full"`). Without a key, or upon HTTP 429/503 quota errors, requests automatically route through `match_grounded_cache()` (`15` pre-computed scenarios) and deterministic Python solvers (`_deterministic_scenario_analysis`, `_deterministic_compare_investigations`, `_deterministic_extrapolate`, `synthesize_grounded_evidence_answer`).

---

## Repository Structure

```text
nasaspaceapp/
├── README.md                          # Project documentation (this file)
├── render.yaml                        # Render.com web service spec (rootDir: backend)
├── test_data.csv                      # Root copy of 2,055 experimental run records
├── project-pyros-video_github.mp4     # Gitignored local launch video export (hosted via GitHub asset URL)
├── image/
│   ├── logo.png                       # Official Project Pyros mission patch
│   ├── moon.png                       # Moon graphic asset
│   └── nasa.png                       # NASA insignia asset
├── docs/
│   └── assets/                        # Launch video thumbnail & 15 verified app screenshots
├── backend/
│   ├── requirements.txt               # Python runtime dependencies
│   ├── pytest.ini                     # Pytest test discovery config
│   ├── Dockerfile                     # Multi-stage Python 3.12 container
│   ├── Procfile / render.yaml         # Cloud deployment configs
│   ├── SI_DISCLOSURE.md               # AI-assisted engineering & data provenance disclosure
│   ├── data/vectorstore/              # Pre-built FAISS vector index (index.faiss, index.pkl)
│   ├── scripts/
│   │   ├── verify.py                  # 29-assertion NASA challenge description compliance script
│   │   ├── export_evidence_snapshot.py# Generates frontend scientificEvidenceSnapshot.json
│   │   ├── demo.py / status.py / test_api.py / test_llm.py
│   ├── src/
│   │   ├── api.py                     # FastAPI REST server & deterministic solvers
│   │   ├── config.py                  # Centralized env config (LLM provider, FAISS path)
│   │   ├── pipeline.py                # Hybrid RAG + Graph + Extrapolator orchestrator + cooldown
│   │   ├── chains/                    # comparator, ranker, summarizer, prompts, grounded_cache (15)
│   │   ├── data/
│   │   │   ├── models.py              # Pydantic v2 investigation & atmosphere schemas
│   │   │   ├── psi_knowledge_base.py  # 22 curated NASA PSI investigations
│   │   │   ├── scientific_data_engine.py # Unified 2,107-record engine + test_data.csv ingestion
│   │   │   ├── evidence_map.py        # 6-bucket reconciliation, 8-check gate, OAT sweeps, reports
│   │   │   ├── physics_registry.py    # 6 canonical derived physics models & applicability tiers
│   │   │   ├── citations.py           # Verified PSI / NTRS / standard citation registry
│   │   │   ├── psi_connector.py       # Live psi.nasa.gov health check + local fallback
│   │   │   └── test_data.csv          # Canonical experimental runs CSV (SHA-256: aba312da...)
│   │   ├── extrapolator/              # physics_constraints.py, gravity_extrapolator.py, numerical_extractor.py
│   │   ├── knowledge/graph.py         # NetworkX MultiDiGraph (22 nodes, 352 edges)
│   │   ├── retrieval/                 # hybrid_retriever.py (FAISS+BM25 RRF), query_expansion.py
│   │   └── static/                    # Backend legacy dashboard (/dashboard) & manual (/guide)
│   └── tests/                         # test_api.py, test_pipeline.py, test_evidence_map.py, test_scientific_integrity.py
├── frontend/
│   ├── package.json                   # Next.js 14.2.18, React 18.3.1, Three.js 0.170.0
│   ├── next.config.mjs                # Cache headers for .glb/.jpg & NEXT_PUBLIC_API_URL default
│   ├── .env.production                # Production API URL configuration
│   ├── public/                        # Static 3D models (iss_international_space_station.glb, nasa_curiosity_clean.glb), fonts, textures
│   ├── src/
│   │   ├── app/                       # Next.js App Router pages: /, /station, /moon, /rover, /mars, /combustion, /oxygen-map
│   │   ├── components/                # React HUDs, viewport wrappers, home portal, NasaSourcesModal, oxygen-map panels
│   │   ├── lib/                       # oxygenEvidenceMap.ts, physicsRegistry.ts, evidenceSimulationBridge.ts, glbModelCache.js
│   │   ├── station/                   # SpaceStationExteriorScene.js, SpaceStationScene.js, stationMain.js, stationModelCache.js
│   │   ├── moon/                      # MoonBaseScene.js, moonMain.js
│   │   ├── rover/                     # RoverMarsExteriorScene.js, RoverCircuitScene.js, roverMain.js, roverModelCache.js
│   │   ├── mars/                      # MarsSurfaceScene.js, marsMain.js
│   │   ├── physics/                   # CombustionPhysics.js, WebGL2FluidSolver.js, WebGPUFluidSolver.js
│   │   ├── rendering/                 # VolumetricFirePass.js, ChamberScene.js
│   │   ├── services/                  # NASADataService.js, ScenarioSimulationMapper.js
│   │   └── ui/                        # InvestigationExplorer.js, CriteriaAuditModal.js, Controls.js, SliceInspector.js
│   ├── tests/                         # oxygenEvidenceMap.test.mjs, roverModelCache.test.mjs, stationModelCache.test.mjs
│   └── *.html                         # Legacy pre-Next.js standalone HTML entrypoints (see Quickstart note)
└── frontend_legacy_backup/            # Archived legacy static HTML/JS snapshot
```

---

## Installation and Quickstart

### Prerequisites
- **Python 3.11 or 3.12** (verified locally on Python `3.12.6`)
- **Node.js 20+** and **npm** (verified locally on Node `v22.12.0` / npm `11.8.0`)
- **Git**

### Step 1: Clone the Repository
```bash
git clone https://github.com/your-org/nasaspaceapp.git
cd nasaspaceapp
```

### Step 2: Start the Backend REST API (`http://localhost:8000`)

> **Note:** A virtual environment (`backend/.venv`) is **not** pre-bundled in the repository; create one on first setup.

**Linux / macOS:**
```bash
cd backend
python3 -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt
uvicorn src.api:app --host 0.0.0.0 --port 8000 --reload
```

**Windows (PowerShell):**
```powershell
cd backend
python -m venv .venv
.\.venv\Scripts\Activate.ps1
pip install -r requirements.txt
python -m uvicorn src.api:app --host 0.0.0.0 --port 8000 --reload
```

Verify the backend in a browser or terminal:
- **Health Check:** [`http://localhost:8000/health`](http://localhost:8000/health)
- **22 Investigations API:** [`http://localhost:8000/investigations`](http://localhost:8000/investigations)
- **Knowledge Graph Summary (`22` nodes, `352` edges):** [`http://localhost:8000/graph/summary`](http://localhost:8000/graph/summary)
- **Interactive Swagger Docs:** [`http://localhost:8000/docs`](http://localhost:8000/docs)

### Step 3: Start the Next.js Frontend (`http://localhost:3000`)

Open a **second terminal** from the repository root:

```bash
cd frontend
npm install
npm run dev
```

*(For a production build matching `https://projectpyros.earth/`, run `npm run build` followed by `npm run start`.)*

Open your browser to:
- **Mission Command Portal:** [`http://localhost:3000/`](http://localhost:3000/)
- **Space Station Laboratory:** [`http://localhost:3000/station`](http://localhost:3000/station)
- **Moon Base — Shackleton Lunar Ice Home:** [`http://localhost:3000/moon`](http://localhost:3000/moon)
- **Martian Rover Electrical Fault Lab:** [`http://localhost:3000/rover`](http://localhost:3000/rover)
- **Mars Surface Outpost:** [`http://localhost:3000/mars`](http://localhost:3000/mars)
- **Multi-Gravity Flame Solver (CFD):** [`http://localhost:3000/combustion`](http://localhost:3000/combustion)
- **Oxygen & Pressure Evidence Map:** [`http://localhost:3000/oxygen-map`](http://localhost:3000/oxygen-map)

> **Why Next.js (`:3000`) Instead of `python -m http.server 8080`:** Earlier versions of Project Pyros served standalone HTML files (`frontend/station.html`, `moon.html`, `rover.html`, `mars.html`) via `python -m http.server 8080`. The active codebase migrated shared services (`NASADataService.js`, `CriteriaAuditModal.js`) to import TypeScript modules (`../lib/oxygenEvidenceMap`, `../lib/physicsRegistry`) and package specifiers (`three/examples/jsm/...`) compiled by Next.js 14. Use `npm run dev` or `npm run start` on port `3000` for the working application.

---

## Environment Configuration

**No API keys or `.env` files are required** to run Project Pyros locally: the backend starts automatically in `data-only` mode using `ScientificDataEngine`, `InvestigationGraph`, `CombustionPhysics`, and the 15-entry grounded scenario cache, while `NASADataService.js` targets `http://localhost:8000` automatically on `localhost`.

If you want to enable optional LLM reasoning or point the frontend to a remote backend, configure the variables below:

| Variable | Scope | Required? | Purpose | Safe Example Value |
| :--- | :--- | :---: | :--- | :--- |
| `GOOGLE_API_KEY` | Backend | Optional | Enables Google Gemini LLM chains (`NASAFireSafetyPipeline`, `/evidence-map/ask`). | `your-google-ai-studio-key` |
| `OPENAI_API_KEY` | Backend | Optional | Alternative OpenAI LLM & embedding backend (`gpt-4o`, `text-embedding-3-small`). | `sk-your-openai-key` |
| `LLM_PROVIDER` | Backend | Optional | Selects LLM backend (`google` or `openai`; defaults based on key presence). | `google` |
| `LLM_MODEL` | Backend | Optional | Model identifier (`gemini-3.5-flash-lite` for Google, `gpt-4o` for OpenAI). | `gemini-3.5-flash-lite` |
| `RETRIEVAL_TOP_K` | Backend | Optional | Configured in `.env` / `Config.retrieval_top_k` (`10` default in `config.py`). | `10` |
| `HYBRID_ALPHA` | Backend | Optional | Dense vs. sparse RRF weighting (`0.6` default in `config.py`). | `0.6` |
| `PORT` | Backend | Optional | HTTP bind port when running `python -m src.api` directly (`8000` default). | `8000` |
| `NEXT_PUBLIC_API_URL` | Frontend | Optional | Remote FastAPI base URL for non-localhost builds (`next.config.mjs` & `.env.production`). | `https://project-pyros.onrender.com` |
| `NEXT_DIST_DIR` | Frontend | Optional | Custom Next.js build output directory (`next.config.mjs`, defaults to `.next`). | `.next` |

---

## Application Usage Guide

1. **Mission Command Portal (`/`):** Select from the 5 simulation environments (`01 Orbital` through `05 Flame Solver`) or click **Browse Flight Archive** to open the 22-mission Investigation Explorer, **Science Missions** to step through the 6-tab Criteria Audit, **Sources** for the 11 official NASA portals & NTRS citations, or **Oxygen Map** to open the analytical evidence workbench.
2. **Navigating 3D Environments:**
   - **Exterior-to-Interior Missions (`/station`, `/rover`):** Drag to orbit the 3D `GLB` spacecraft/rover exterior, then click **SIMULATE** to trigger the camera transition inside. Use **Orbital Exterior** / **Mars Exterior** in the top bar to return outside.
   - **Camera Controls:** Left-drag to orbit, scroll to zoom, `WASD` / `Space` / `Shift` to fly through modules or terrain, and click bottom viewpoint pills (`Corridor`, `Glovebox MSG`, `Flame Rig`, `Ice Home Dome`, `LUCI Chamber`, `Combustion Cell`, etc.) for automated camera framing.
3. **Interactive Experiments:**
   - On `/station`: Adjust the **Oxygen fraction (%)** slider or presets (`0% Vac`–`100% O2`), toggle artificial gravity (`0.00g`–`2.00g`), load any of the 22 NASA missions in the **Missions** tab, or run natural-language queries in **Scenario SI**.
   - On `/moon`: Switch between `Nominal`, `Peak Solar`, `Life Support`, `Thermal Loop`, and `Emergency` modes, or click **Vent Chamber to Lunar Vacuum** in the top-right `LUCI Reduced-G Chamber` widget.
   - On `/rover`: Scrub the `0–35 s` fault timeline (`S1`–`S7`), click subsystems on the PCB to inspect live telemetry, and switch rendering modes (`Normal`, `Circuit`, `FLIR`).
   - On `/mars`: Click **Vent Chamber to Mars Air** in the top-right `CIR-M RIG` widget to extinguish the flame under $0.13\%\ \mathrm{O}_2$ / $0.636\text{ kPa}$ Martian ambient conditions.
   - On `/combustion`: Toggle `Candle`, `Cylindrical`, and `Droplet` burners, press keys `1`–`6` across gravity regimes, and hover the **2D Axial Cross-Section** canvas to inspect voxel temperatures.
4. **Evidence Map (`/oxygen-map`):** Select a habitat preset (`ISS`, `Test Standard`, `Moon Base`, `Spacesuit`), tune tolerances or multi-parameter filters, click any scatter point to inspect its provenance/measurements in the drawer, compare against simulation via the **8-Check Gate**, or export reproducible **JSON / Markdown / CSV** reports.

---

## API Documentation

Interactive OpenAPI / Swagger UI is served at [`http://localhost:8000/docs`](http://localhost:8000/docs) (and ReDoc at `/redoc`). All endpoints listed below exist in [`backend/src/api.py`](backend/src/api.py):

### Core Health, Investigation & Graph Endpoints

| Method | Endpoint | Purpose | Parameters / Body | Error Cases |
| :--- | :--- | :--- | :--- | :--- |
| `GET` | `/` | Serves legacy dashboard HTML (`Accept: text/html`) or JSON engine status | Optional `Accept` header | `200 OK` |
| `GET` | `/health` | System health, loaded KB count (`22`), LLM mode (`full` / `data-only`), live PSI check | None | `200 OK` |
| `GET` | `/psi/sync-status` | Live connectivity check to `psi.nasa.gov` with 30 s cache & local archive fallback | None | `200 OK` |
| `GET` | `/investigations` | List all 22 KB investigations with summaries | Query: `pillar`, `fuel_type`, `hardware`, `min_relevance` (`0.0–1.0`) | `422` on invalid query bounds |
| `GET` | `/investigations/{investigation_id}` | Full dossier, fuels, atmosphere (`null` preserved), sensors, findings | Path: `investigation_id` (case/hyphen-insensitive, e.g., `bre`, `flex2`) | `404` if ID not found |
| `GET` | `/investigations/{investigation_id}/related` | Knowledge-graph neighbors within `max_hops` | Path: `investigation_id`; Query: `max_hops` (`1–3`, default `1`) | `404` if ID not found; `422` if `max_hops` out of range |
| `GET` | `/investigations/{inv1}/compare/{inv2}` | Natural-language graph relationship explanation between two studies | Path: `inv1`, `inv2` (e.g., `same`, `daft`) | `404` if either ID missing |
| `GET` | `/graph/summary` | Node count (`22`), directed edge count (`352`), and node metadata list | None | `200 OK` |
| `GET` | `/incidents` | Historical spaceflight fires (`apollo1`, `apollo13`, `mir1997`) | None | `200 OK` |
| `GET` | `/spinoffs` | Historical NASA fire-safety Spinoff records (`9582`, `9407`, `9918`) | None | `200 OK` |
| `GET` | `/dashboard`, `/guide` | Legacy standalone backend HTML dashboard and manual | None | `404` if static file missing |

### Physics, Scenario Analysis & Evidence Map Endpoints

| Method | Endpoint | Purpose | Parameters / Body | Error Cases |
| :--- | :--- | :--- | :--- | :--- |
| `POST` | `/physics/bounds` | Pure deterministic Roper, Grashof, Dalton $P_{\mathrm{O}_2}$, and quiescent bounds | JSON: `gravity_g` (`0–1`), `o2_pct` (`0–100`), `pressure_psi` (`>0`) | `422` on invalid numeric bounds |
| `POST` | `/query` | Natural-language fire safety Q&A (grounded cache $\to$ LLM $\to$ deterministic solver) | JSON: `{"question": "..."}` | `422` if `question` missing |
| `POST` | `/scenario` | Full scenario analysis with ranked investigations & physics bounds | JSON: `{"scenario": "..."}` | `422` if `scenario` missing |
| `POST` | `/compare` | Compare `2–5` investigations via LLM synthesis or deterministic graph comparison | JSON: `{"investigation_ids": ["bre", "bass"]}` | `404` if any ID missing; `422` if `<2` or `>5` IDs |
| `POST` | `/extrapolate` | Partial-gravity flammability extrapolation | JSON: `{"scenario": "..."}` | `422` if `scenario` missing |
| `GET` | `/evidence-map/points` | Returns all `2,107` Scientific Data Engine records, presets, incidents & SHA-256 identity | None | `200 OK` |
| `POST` | `/evidence-map/analyze` | 6-bucket reconciliation, 6 physics models, 10-dim gaps & OAT sweeps | JSON: `EvidenceMapAnalyzeRequest` (`o2_pct`, `pressure_atm`, tolerances, filters) | `422` on invalid ranges |
| `GET` | `/evidence-map/models` | Canonical 6-model physics registry specifications & applicability tiers | Query: `o2_pct`, `pressure_atm`, `gravity_g`, `airflow_cm_s`, tolerances | `422` on invalid ranges |
| `POST` | `/evidence-map/sensitivity` | 7-parameter one-at-a-time (OAT) empirical density & model sensitivity sweeps | JSON: `EvidenceMapAnalyzeRequest` | `422` on invalid ranges |
| `POST` | `/evidence-map/compare-simulation` | Compare one selected NASA record against simulation values via 8-check gate | JSON: `EvidenceCompareSimRequest` (`record_id`, target simulation params) | `404` if `record_id` missing |
| `POST` | `/evidence-map/report` | Export reproducible report (`json`, `markdown`/`md`, or `csv`) | Query: `format` (`json\|markdown\|md\|csv`); JSON: `EvidenceMapAnalyzeRequest` | `422` on invalid format/params |
| `POST` | `/evidence-map/ask` | Grounded Q&A restricted to retrieved Evidence Map records & gap disclosures | JSON: `EvidenceMapAskRequest` (`question` min 2 chars + analyze filters) | `422` if `question` too short |

### Verified Example Requests & Responses

<details>
<summary><strong>Click to expand observed request/response examples from local server testing</strong></summary>

#### 1. `GET /health`
```bash
curl -s http://localhost:8000/health
```
```json
{
  "status": "healthy",
  "engine": "NASA Fire Safety Intelligence Engine",
  "investigations_loaded": 22,
  "llm_available": true,
  "mode": "full",
  "psi_connection": {
    "status": "online",
    "mode": "live_connected",
    "repository": "NASA Physical Sciences Informatics (PSI)",
    "url": "https://psi.nasa.gov",
    "latency_ms": 1386.9,
    "verified_investigations": 22,
    "fallback_active": false
  }
}
```
*(When no API key is configured, `llm_available` is `false` and `mode` is `"data-only"`.)*

#### 2. `GET /graph/summary`
```bash
curl -s http://localhost:8000/graph/summary
```
```json
{
  "nodes": 22,
  "edges": 352,
  "investigations": [ "...22 investigation node objects..." ]
}
```

#### 3. `GET /investigations/same/compare/daft`
```bash
curl -s http://localhost:8000/investigations/same/compare/daft
```
```json
{
  "explanation": "Relationship between SAME and DAFT:\n  • [SHARES_HARDWARE] Both use MSG hardware\n  • [SHARED_INSTRUMENT] Smoke/aerosol detection instrument from SAME was repurposed for dust detection in DAFT\n  • [SHARED_INSTRUMENT] DAFT used the same instrument as SAME for dust instead of smoke detection"
}
```

#### 4. `POST /physics/bounds`
```bash
curl -s -X POST http://localhost:8000/physics/bounds \
  -H "Content-Type: application/json" \
  -d '{"gravity_g": 0.165, "o2_pct": 34.0, "pressure_psi": 8.2}'
```
```json
{
  "target": { "gravity_g": 0.165, "o2_pct": 34.0, "pressure_psi": 8.2 },
  "bounds": {
    "buoyancy_strength": { "value": 0.165, "description": "Buoyancy is 16% of Earth's" },
    "natural_convection_velocity_m_s": { "value": 0.2249, "earth_baseline": 0.5537 },
    "oxygen_partial_pressure_psi": { "value": 2.79, "earth_baseline_psi": 3.09, "regime": "NORMOXIC (Earth-Equivalent Metabolism)" },
    "oxygen_enhancement_factor": { "value": 0.87, "description": "Materials are ~0.87x more flammable based on partial pressure" },
    "flame_height_scaling": { "estimated_mm": 47.1, "confidence": 0.7, "earth_baseline_mm": 30.0, "regime": "Roper buoyancy-governed" },
    "flame_spread_rate_mm_s": { "lower_bound": 0.6, "upper_bound": 1.33, "note": "Representative solid fuel, horizontal orientation" },
    "quiescent_extinction": { "quiescent_regime": false, "buoyancy_absent": false, "extinction_risk": "STABLE_PROPAGATION" }
  }
}
```

#### 5. `POST /scenario`
```bash
curl -s -X POST http://localhost:8000/scenario \
  -H "Content-Type: application/json" \
  -d '{"scenario": "Lunar base at 34% O2 and 10.2 psi"}'
```
- **In `full` LLM mode:** returns `{"answer": "...", "ranked_investigations": [...], "extrapolation": {...}, "sources": [...]}`.
- **In `data-only` deterministic fallback mode:** returns `{"scenario": "...", "environment": "Lunar Surface Base / Gateway", "preset_pressure_note": "...", "bounds": {...}, "ranked_investigations": [...], "answer": "...", "sources": [...], "confidence": "..."}`.

</details>

---

## Scientific Data and References

All primary NASA portals, NTRS reports, standards, and classical combustion sources referenced in Project Pyros are mapped below to the exact features they support:

| Source / Identifier | Canonical Link | Used in Project Pyros For |
| :--- | :--- | :--- |
| **NASA Physical Sciences Informatics (PSI)** | [psi.nasa.gov](https://psi.nasa.gov/) · [Combustion Search](https://psi.nasa.gov/physci/repo/search?q=combustion) | Empirical metadata and `2,040` CSV run records across ISS/Cygnus combustion campaigns (`psi_knowledge_base.py`, `test_data.csv`). |
| **CIR / ACME Official Investigation (`ID 758`)** | [PSI Detail 758](https://psi.nasa.gov/physci/repo/investigation-detail/758) | Grounds the 6 ACME gaseous investigations (`BRE`, `E-FIELD Flames`, `CFI-G`, `s-Flame`, `CLD Flame`, `Flame Design`) and CIR interior/chamber references. |
| **Saffire Official Investigation (`ID 1747`)** | [PSI Detail 1747](https://psi.nasa.gov/physci/repo/investigation-detail/1747) | Grounds large-scale Cygnus spacecraft fire spread (`Saffire I–III`) and material flammability screening. |
| **FLEX Official Investigation (`ID 331`)** | [PSI Detail 331](https://psi.nasa.gov/physci/repo/investigation-detail/331) | Grounds isolated alkane/alcohol droplet combustion, $\mathrm{CO}_2$/$\mathrm{He}$ diluent suppression, and droplet cool-flame discovery (`FLEX`, `FLEX-2`, `CFI`). |
| **SAME Official Investigation (`ID 278`)** | [PSI Detail 278](https://psi.nasa.gov/physci/repo/investigation-detail/278) | Grounds microgravity smoke aerosol sizing (`SAME`, `SAME-R`) and shared aerosol instrumentation with `DAFT`/`DAFT-2` (`PSI-47`). |
| **NTRS 20210011521 (Saffire IV & V)** | [ntrs.nasa.gov/citations/20210011521](https://ntrs.nasa.gov/citations/20210011521) | Supplies large-scale Cygnus calorimetry, burn duration, and $\mathrm{CO}/\mathrm{CO}_2$ telemetry (`22.0%–26.2% O2`, `0.698–0.987 atm`) in `ScientificDataEngine`. |
| **NTRS 20240002981 (Saffire VI)** | [ntrs.nasa.gov/citations/20240002981](https://ntrs.nasa.gov/citations/20240002981) | Supplies Cygnus exploration-atmosphere tests (`28.8%–31.0% O2`, `0.534–0.545 atm`) for PMMA, SIBAL cloth, and Nomex non-ignition in `ScientificDataEngine`. |
| **NTRS 20240007628 (SoFIE-GEL)** | [ntrs.nasa.gov/citations/20240007628](https://ntrs.nasa.gov/citations/20240007628) | Supplies `SoFIE-GEL` `4 cm` PMMA sphere forced-flow (`0.44–49.68 cm/s`) quenching and blowoff limits in `ScientificDataEngine`. |
| **NASA-STD-6001B** | [standards.nasa.gov/standard/NASA/NASA-STD-6001](https://standards.nasa.gov/standard/NASA/NASA-STD-6001) | Frames terrestrial `1g` material qualification vs. `0g`/partial-g divergence matrix inside `/oxygen-map` and `physics_registry.py`. |
| **NASA SP-2016-627 (ISS Combustion Guide)** | [PDF Guide](https://www.nasa.gov/wp-content/uploads/2015/10/iss_combustion_science_guide_tagged.pdf) | Conceptual framing for buoyancy elimination, droplet cool flames, solid spread, and ISS rack instrumentation. |
| **NASA Glenn Combustion & Reacting Systems** | [nasa.gov/glenn/combustion-and-reacting-systems](https://www.nasa.gov/glenn/combustion-and-reacting-systems) | Engineering overview of CIR, MDCA, MSG SPICE duct, Saffire, SoFIE, and future Artemis lunar combustion research (`LUCI`, `FM2`). |
| **Apollo 204 (Apollo 1) Review Board & SMA** | [history.nasa.gov/Apollo204/report.html](https://history.nasa.gov/Apollo204/report.html) · [SMA Apollo 1](https://sma.nasa.gov/sma-disciplines/accllp/apollo-1) · [SMA Apollo 13](https://sma.nasa.gov/sma-disciplines/accllp/apollo-13) · [Mir Fire](https://www.nasa.gov/history/25-years-ago-fire-aboard-space-station-mir/) | Grounds the three historical incident overlays in `/incidents` and `/oxygen-map`. |
| **NASA Spinoff Database (`9582`, `9407`, `9918`)** | [9582](https://spinoff.nasa.gov/node/9582) · [9407](https://spinoff.nasa.gov/node/9407) · [9918](https://spinoff.nasa.gov/node/9918) | Grounds historical Apollo/Shuttle firefighting and mine-safety spinoffs in `/spinoffs` and `CriteriaAuditModal`. |
| **Roper (1977)** | *Combustion and Flame*, 29, 219–226 ("The prediction of laminar jet diffusion flame sizes: Part I. Theoretical model") | Theoretical motivation for buoyancy-dominated Froude flame-height scaling (`CombustionPhysics.flame_height_scaling`). |
| **Ronney (1998)** | *Symposium (International) on Combustion*, 27(2), 2485–2506 ("Understanding combustion processes through microgravity research") | Qualitative behavior of lean/rich flammability limits, radiative quenching, and low-velocity transport shifts between $0\text{g}$ and $1\text{g}$. |

---

## Automated Verification

Project Pyros includes backend pytest suites, challenge-criteria verification scripts, frontend Node unit tests, and TypeScript/Next.js production build verification. **All software checks below were executed and observed passing on the current codebase.**

> **Software Verification vs. Scientific Validation:** Passing automated unit, API, and build checks confirms software correctness, data integrity (e.g., `null` preservation, SHA-256 dataset parity, non-duplication), and endpoint availability. It does **not** constitute physical validation of partial-gravity combustion predictions.

### 1. Backend Integration & Scientific Integrity Suite (`52` pytest tests)
```bash
cd backend
python -m pytest -v
```
*Observed result:* **`52 passed`** (`tests/test_api.py`, `tests/test_evidence_map.py`, `tests/test_pipeline.py`, `tests/test_scientific_integrity.py`) — verifies `/health`, `/incidents`, `/spinoffs`, `/physics/bounds`, `/query`, `/scenario`, `/compare`, `/extrapolate`, `/evidence-map/*`, `2,055` experimental run counts, `PSI-47` non-duplication, `null` preservation, 6-model applicability tiers, 8-check comparison gating, and `scientificEvidenceSnapshot.json` SHA-256 parity.

### 2. NASA Challenge Description Compliance Verifier (`29` assertions)
```bash
cd backend
python scripts/verify.py
```
*Observed result:* **`ALL CHECKS PASSED`** across all `29` `[PASS]` assertions emitted by `verify.py` (6 ACME experiments on CIR, FLEX CO₂/He diluents, MDCA droplet studies, MSG SPICE flow duct, Saffire in Cygnus, SAME/DAFT links, BRE quiescent gas emulation, E-FIELD simulated partial-g, CFI-G up to 85% $\text{O}_2$, LUCI/FM2 planned lunar gravity, all 3 fire-safety pillars).

### 3. Frontend Unit & GLB Cache Tests (`15` Node tests)
```bash
cd frontend
node --test tests/*.test.mjs
```
*Observed result:* **`15 passed, 0 failed`** (`oxygenEvidenceMap.test.mjs`, `roverModelCache.test.mjs`, `stationModelCache.test.mjs` — verifies snapshot hydration, unit conversions, `null` preservation, 5-tier verdict logic, 6-model applicability, 8-check gate, and real `iss_international_space_station.glb` / `nasa_curiosity_clean.glb` loading and cloning).

### 4. Production Next.js & TypeScript Build Verification
```bash
cd frontend
npm run build
```
*Observed result:* Compiled cleanly with zero TypeScript or bundler errors across all routes (`/`, `/station`, `/moon`, `/rover`, `/mars`, `/combustion`, `/oxygen-map`).

---

## Performance and Technical Limitations

- **Zero Partial-Gravity Experimental Datasets:** No lunar (`0.165g`) or Martian (`0.38g`) experimental combustion runs exist in the repository (`LUCI` and `FM2` have `0` flight runs). All partial-gravity outputs are uncalibrated extrapolations or visual simulations.
- **Reduced-Order Physics Screening Approximations:**
  - `CombustionPhysics.oxygen_enhancement_factor` uses a material-agnostic `(P_O2 / 3.087)^1.4` power law that misrepresents risk in hypobaric oxygen-enriched regimes (e.g., `8.2 psi / 34% O2`), where reduced $\mathrm{N}_2$ heat capacity elevates flame temperature.
  - `CombustionPhysics.flame_height_scaling` uses a heuristic $g^{-0.25}$ correlation (`2.5×` cap at $0\text{g}$, `3.0×` ceiling) relative to a fixed `30.0 mm` baseline rather than solving fuel-specific radiative-diffusive balances or slot-vs-circular Roper regimes.
  - `CombustionPhysics.natural_convection_velocity` fixes $\beta = 1/800\ \text{K}^{-1}$, $\Delta T = 500\text{ K}$, and $L = 0.05\text{ m}$, omitting forced ventilation airflow; note also that the Moon (`0.11 m/s`) and Mars (`0.17 m/s`) HUD panels display simplified scene constants rather than querying the backend formula dynamically.
- **CSV Provenance & Missing Measurements:** Across `2,055` experimental run records in `ScientificDataEngine`, `193` lack pressure, `10` lack $\mathrm{O}_2$, `1` lacks both, and `2,041` carry incomplete provenance flags pending live row-level PSI verification.
- **3D WebGL Asset & GPU Considerations:** The `iss_international_space_station.glb` (`~18.7 MiB` / `19.65 MB`) and `nasa_curiosity_clean.glb` (`~8.35 MiB` / `8.76 MB`) models require WebGL2 hardware acceleration or SwiftShader fallback on low-power devices, and the `/combustion` `64×96×64` solver exhibits low frame rates under software rendering.
- **Legacy Files & Minor UI Label Discrepancies:**
  - `frontend/*.html` (`station.html`, `moon.html`, `rover.html`, `mars.html`, `index.html`) and `frontend_legacy_backup/` are pre-Next.js legacy files; they should not be served directly with `python -m http.server` because imported modules now rely on Next.js TypeScript/ESM bundling.
  - In `frontend/src/ui/CriteriaAuditModal.js` (line 185), the Step 2 summary card briefly describes `CLD Flame` as *"Cool flame extinction dynamics under low strain"*, whereas `CLD Flame` is accurately documented in `psi_knowledge_base.py` and NASA CIR archives as **Coflow Laminar Diffusion Flame** (soot and steady axisymmetric flame structure).

---

## Roadmap

### Completed
- [x] Unified `ScientificDataEngine` integrating 22 curated NASA PSI investigations, `2,040` CSV runs, and `15` NTRS Saffire IV–VI / SoFIE-GEL runs (`2,107` total plottable records) with explicit `null` preservation.
- [x] Deterministic `InvestigationGraph` (`22` nodes, `352` edges) and `CombustionPhysics` / `physics_registry.py` 6-model applicability & uncertainty engine.
- [x] FastAPI backend with automatic deterministic fallback + 15-entry grounded scenario cache and 52 passing pytest checks.
- [x] Next.js 14 + Three.js 3D simulation suite (`/`, `/station`, `/moon`, `/rover`, `/mars`, `/combustion`, `/oxygen-map`) deployed to [`https://projectpyros.earth/`](https://projectpyros.earth/).

### In Progress
- [ ] Reconciling minor metadata inconsistencies between UI modals and backend KB records (e.g., `CriteriaAuditModal.js` `CLD Flame` summary blurb and BRE `flat porous burner` vs. `spherical burner` geometry note).
- [ ] Consolidating or deprecating legacy static HTML files (`frontend/*.html`) and leftover root `__pycache__` directories (`src/`, `tests/`) to simplify repository maintenance.
- [ ] Adding an explicit open-source `LICENSE` file at the repository root.

### Planned
- [ ] Ingesting future partial-gravity datasets once **LUCI** and **FM2** publish experimental flight data to NASA PSI.
- [ ] Adding fuel-specific Limiting Oxygen Index (LOI), diluent thermal conductivity ($\mathrm{He}$, $\mathrm{CO}_2$, $\mathrm{N}_2$), and forced-flow opposed/concurrent spread correlations to replace the material-agnostic `E = (P_O2/3.087)^1.4` screening index.
- [ ] Row-level live synchronization with the NASA PSI API beyond summary portal health checks.
- [ ] WebGPU compute shader path validation across desktop and mobile browsers for the `/combustion` CFD solver.

---

## Contributing

Contributions that strengthen scientific rigor, fix metadata discrepancies, improve physics models, or enhance 3D simulation performance are welcome.

1. **Fork & Clone:**
   ```bash
   git clone https://github.com/<your-username>/nasaspaceapp.git
   cd nasaspaceapp
   git checkout -b feat/your-improvement
   ```
2. **Follow Setup & Verification:** Install backend and frontend dependencies per [Installation and Quickstart](#installation-and-quickstart).
3. **Preserve Scientific Provenance:**
   - Never fabricate NASA PSI measurements, NTRS report IDs, or experimental outcomes, and never coerce missing measurements (`None` / `null`) to `0`.
   - Any new physics correlation must register its equations, assumptions, limitations, and applicability domain in `backend/src/data/physics_registry.py` (and mirror in `frontend/src/lib/physicsRegistry.ts`).
   - Run `backend/scripts/export_evidence_snapshot.py` whenever `test_data.csv` or `psi_knowledge_base.py` changes so frontend snapshot parity tests pass.
4. **Run All Checks Before Opening a Pull Request:**
   ```bash
   cd backend && python -m pytest -v && python scripts/verify.py
   cd ../frontend && node --test tests/*.test.mjs && npm run build
   ```

---

## License

> **Repository License Notice:** No `LICENSE` file is currently present in the root of this repository. An earlier draft of `README.md` displayed an MIT license badge without a corresponding `LICENSE` file; that unverified badge has been removed pending formal license selection by the repository maintainers. Third-party assets retain their own explicit licenses noted below.

---

## Credits and Attribution

- **Project Team:** Developed by **Team 2Bits** for the 2026 NASA International Space Apps Challenge.
- **NASA Curiosity Rover 3D Model (`nasa_curiosity_clean.glb`):** *"[NASA Curiosity (Clean)](https://sketchfab.com/3d-models/nasa-curiosity-clean-0696a383f3e841d2b5c7636ee8a58aba)"* by **Thomas Flynn** ([sketchfab.com/nebulousflynn](https://sketchfab.com/nebulousflynn)), licensed under [CC-BY-4.0](https://creativecommons.org/licenses/by/4.0/).
- **ISS 3D Model (`iss_international_space_station.glb`):** *"[ISS- International Space Station](https://sketchfab.com/3d-models/iss-international-space-station-8fccda739b464719b32fffda5b1fb328)"* by **Content House Studios, LLC**, licensed under [CC-BY-4.0](https://creativecommons.org/licenses/by/4.0/).
- **Display Font (`Nasalization Rg.otf`):** *Nasalization* by Typodermic Fonts (desktop license EULA included in [`Typodermic Desktop EULA 2026.pdf`](Typodermic%20Desktop%20EULA%202026.pdf)).
- **Scientific Data & Public Imagery:** Sourced from NASA Physical Sciences Informatics (`psi.nasa.gov`), NASA Technical Reports Server (`ntrs.nasa.gov`), NASA Glenn Research Center, NASA Technical Standards (`NASA-STD-6001B`), and the NASA Spinoff database (`spinoff.nasa.gov`).
- **Development Disclosure:** See [`backend/SI_DISCLOSURE.md`](backend/SI_DISCLOSURE.md) for full details on AI-assisted engineering and human verification.

---

## NASA Policy Notice and Disclaimer

> **NASA Policy Notice:** Project Pyros is an independently developed software platform and is **not** operated, endorsed, or certified by NASA or the U.S. Government. NASA does not endorse any non-U.S. Government entity and is not responsible for information contained on non-U.S. Government websites. Users must comply with any applicable data-use parameters of referenced third-party or NASA repositories.
>
> **Research & Engineering Disclaimer:** Project Pyros is **not** a certified spacecraft fire-safety qualification tool. Reduced-order scaling laws, synthetic 3D visualizations, and optional LLM-synthesized narratives are provided solely for educational visualization, exploratory dataset navigation, and preliminary trade-study framing. They are **not** a substitute for validated engineering analysis, peer-reviewed computational combustion models, or authoritative `NASA-STD-6001B` materials qualification testing for flight-critical decisions.

---

## Contact and Project Links

- **Official Website:** [https://projectpyros.earth/](https://projectpyros.earth/)
- **Official Launch Video:** [Project Pyros Launch Showcase](https://github.com/user-attachments/assets/2b0073aa-9934-459b-bf5b-6d38bee7fef1)
- **Primary Data Portal:** [NASA Physical Sciences Informatics (PSI)](https://psi.nasa.gov/)

<div align="center">
  <sub><strong>Project Pyros — Team 2Bits · 2026 NASA International Space Apps Challenge Global Nominee</strong></sub>
</div>
