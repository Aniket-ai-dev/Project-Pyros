'use client';

import React, { useMemo, useRef, useState } from 'react';
import {
  ATM_TO_PSI,
  HABITAT_PRESETS,
  type EvidenceCategory,
  type EvidencePoint,
  type HistoricalIncidentPoint,
} from '@/lib/oxygenEvidenceMap';

interface OxygenScatterPlotProps {
  points: EvidencePoint[];
  historicalIncidents: HistoricalIncidentPoint[];
  targetO2: number;
  targetAtm: number;
  toleranceO2: number;
  toleranceAtm: number;
  selectedPointId: string | null;
  categoryFilter: 'ALL' | EvidenceCategory;
  solidOnly: boolean;
  spreadOverlaps: boolean;
  showPlanned: boolean;
  showHistorical: boolean;
  onSelectPoint: (pt: EvidencePoint) => void;
  onMoveCrosshair: (o2Pct: number, pressureAtm: number) => void;
}

interface PlottedNode {
  point: EvidencePoint;
  cx: number;
  cy: number;
  clusterSize: number;
  inBox: boolean;
}

const SVG_W = 820;
const SVG_H = 510;
const PAD_L = 62;
const PAD_R = 26;
const PAD_T = 22;
const PLOT_H = 406;
const NA_BAND_Y = PAD_T + PLOT_H + 14; // y = 442
const NA_BAND_H = 30;
const O2_MIN = 10;
const O2_MAX = 100;
const ATM_MIN = 0;
const ATM_MAX = 3.5;

const PILLAR_COLOR: Record<EvidenceCategory, string> = {
  PREVENTION: '#ea7a31',
  DETECTION: '#e5a03b',
  SUPPRESSION: '#38bdf8',
};

function o2ToX(o2: number): number {
  const clamped = Math.max(O2_MIN, Math.min(O2_MAX, o2));
  return PAD_L + ((clamped - O2_MIN) / (O2_MAX - O2_MIN)) * (SVG_W - PAD_L - PAD_R);
}

function atmToY(atm: number): number {
  const clamped = Math.max(ATM_MIN, Math.min(ATM_MAX, atm));
  return PAD_T + PLOT_H - ((clamped - ATM_MIN) / (ATM_MAX - ATM_MIN)) * PLOT_H;
}

function diamondPath(cx: number, cy: number, r: number): string {
  return `M ${cx} ${cy - r} L ${cx + r} ${cy} L ${cx} ${cy + r} L ${cx - r} ${cy} Z`;
}

export default function OxygenScatterPlot({
  points,
  historicalIncidents,
  targetO2,
  targetAtm,
  toleranceO2,
  toleranceAtm,
  selectedPointId,
  categoryFilter,
  solidOnly,
  spreadOverlaps,
  showPlanned,
  showHistorical,
  onSelectPoint,
  onMoveCrosshair,
}: OxygenScatterPlotProps) {
  const svgRef = useRef<SVGSVGElement | null>(null);
  const [hoveredNode, setHoveredNode] = useState<PlottedNode | null>(null);
  const [hoveredIncident, setHoveredIncident] = useState<HistoricalIncidentPoint | null>(null);

  const visiblePoints = useMemo(() => {
    return points.filter((pt) => {
      if (!showPlanned && pt.is_planned_no_data) return false;
      if (categoryFilter !== 'ALL' && pt.category !== categoryFilter) return false;
      if (solidOnly && !pt.has_solid_material) return false;
      return true;
    });
  }, [points, showPlanned, categoryFilter, solidOnly]);

  const { plottedNodes, clusterAnchors } = useMemo(() => {
    const groups = new Map<string, EvidencePoint[]>();
    for (const pt of visiblePoints) {
      const key = `${pt.oxygen_pct.toFixed(1)}:${pt.pressure_atm.toFixed(3)}`;
      const list = groups.get(key) || [];
      list.push(pt);
      groups.set(key, list);
    }

    const nodes: PlottedNode[] = [];
    const anchors: { key: string; x: number; y: number; count: number; o2: number; atm: number }[] = [];

    groups.forEach((group, key) => {
      const baseX = o2ToX(group[0].oxygen_pct);
      const baseY = atmToY(group[0].pressure_atm);
      const count = group.length;

      if (count > 1 && spreadOverlaps) {
        anchors.push({
          key,
          x: baseX,
          y: baseY,
          count,
          o2: group[0].oxygen_pct,
          atm: group[0].pressure_atm,
        });
      }

      group.forEach((pt, idx) => {
        let cx = baseX;
        let cy = baseY;

        if (count > 1 && spreadOverlaps) {
          // Concentric golden-angle spiral so every co-located point is cleanly hoverable
          const ringIdx = idx;
          const angle = ringIdx * 2.3999632; // golden angle in radians
          const radius = Math.min(18, 5.2 + Math.sqrt(ringIdx + 1) * 2.45);
          cx = Math.max(PAD_L + 6, Math.min(SVG_W - PAD_R - 6, baseX + Math.cos(angle) * radius));
          cy = Math.max(PAD_T + 6, Math.min(PAD_T + PLOT_H - 6, baseY + Math.sin(angle) * radius));
        }

        const dO2 = Math.abs(pt.oxygen_pct - targetO2);
        const dAtm = Math.abs(pt.pressure_atm - targetAtm);
        const inBox = dO2 <= toleranceO2 + 1e-9 && dAtm <= toleranceAtm + 1e-9;

        nodes.push({
          point: pt,
          cx,
          cy,
          clusterSize: count,
          inBox,
        });
      });
    });

    // Draw planned & highlighted points on top
    nodes.sort((a, b) => {
      if (a.point.point_id === selectedPointId) return 1;
      if (b.point.point_id === selectedPointId) return -1;
      if (a.point.is_planned_no_data !== b.point.is_planned_no_data) {
        return a.point.is_planned_no_data ? 1 : -1;
      }
      return 0;
    });

    return { plottedNodes: nodes, clusterAnchors: anchors };
  }, [visiblePoints, spreadOverlaps, targetO2, targetAtm, toleranceO2, toleranceAtm, selectedPointId]);

  const crossX = o2ToX(targetO2);
  const crossY = atmToY(targetAtm);
  const boxX1 = o2ToX(Math.max(O2_MIN, targetO2 - toleranceO2));
  const boxX2 = o2ToX(Math.min(O2_MAX, targetO2 + toleranceO2));
  const boxY1 = atmToY(Math.min(ATM_MAX, targetAtm + toleranceAtm));
  const boxY2 = atmToY(Math.max(ATM_MIN, targetAtm - toleranceAtm));

  const handleSvgClick = (e: React.MouseEvent<SVGSVGElement>) => {
    const targetEl = e.target as HTMLElement | null;
    if (targetEl?.closest('[data-point-node="true"]')) {
      return; // clicking a point inspects the point instead of snapping crosshair away
    }
    const svg = svgRef.current;
    if (!svg) return;
    const rect = svg.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;

    const svgX = ((e.clientX - rect.left) / rect.width) * SVG_W;
    const svgY = ((e.clientY - rect.top) / rect.height) * SVG_H;

    if (svgX < PAD_L || svgX > SVG_W - PAD_R || svgY < PAD_T || svgY > PAD_T + PLOT_H) {
      return;
    }

    const o2Ratio = (svgX - PAD_L) / (SVG_W - PAD_L - PAD_R);
    const atmRatio = 1 - (svgY - PAD_T) / PLOT_H;
    const nextO2 = Math.round((O2_MIN + o2Ratio * (O2_MAX - O2_MIN)) * 2) / 2;
    const nextAtm = Math.round((ATM_MIN + atmRatio * (ATM_MAX - ATM_MIN)) * 100) / 100;
    onMoveCrosshair(
      Math.max(10, Math.min(100, nextO2)),
      Math.max(0.1, Math.min(3.5, nextAtm))
    );
  };

  const o2Ticks = [10, 20, 30, 40, 50, 60, 70, 80, 90, 100];
  const atmTicks = [0, 0.5, 1, 1.5, 2, 2.5, 3, 3.5];

  return (
    <div className="oxmap-plot-card">
      <div className="hud-terminal-notch" aria-hidden="true" />
      <div className="oxmap-plot-header">
        <span className="oxmap-plot-title">PSI ATMOSPHERIC EVIDENCE MATRIX // O₂ MOLE FRACTION VS. PRESSURE</span>
        <span className="oxmap-plot-coords">
          CROSSHAIR: {targetO2.toFixed(1)}% O₂ · {targetAtm.toFixed(2)} ATM (±{toleranceO2}%, ±{toleranceAtm.toFixed(2)} atm)
        </span>
      </div>
      <div className="oxmap-plot-wrap">
        <svg
          ref={svgRef}
          viewBox={`0 0 ${SVG_W} ${SVG_H}`}
          className="oxmap-svg"
          role="img"
          aria-label="Scatter plot of NASA PSI microgravity combustion experiments by oxygen mole fraction and pressure in atmospheres"
          onClick={handleSvgClick}
        >
          <defs>
            <linearGradient id="oxmap-hazard-bg" x1="0%" y1="0%" x2="100%" y2="0%">
              <stop offset="0%" stopColor="rgba(77, 184, 130, 0.14)" />
              <stop offset="35%" stopColor="rgba(165, 183, 108, 0.08)" />
              <stop offset="70%" stopColor="rgba(229, 160, 59, 0.14)" />
              <stop offset="100%" stopColor="rgba(229, 72, 77, 0.24)" />
            </linearGradient>
            <clipPath id="oxmap-plot-clip">
              <rect x={PAD_L} y={PAD_T} width={SVG_W - PAD_L - PAD_R} height={PLOT_H} />
            </clipPath>
          </defs>

          {/* Plot Area Backdrop */}
          <rect
            x={PAD_L}
            y={PAD_T}
            width={SVG_W - PAD_L - PAD_R}
            height={PLOT_H}
            fill="#0c0e0a"
          />
          <rect
            x={PAD_L}
            y={PAD_T}
            width={SVG_W - PAD_L - PAD_R}
            height={PLOT_H}
            fill="url(#oxmap-hazard-bg)"
          />

          {/* Grid Lines */}
          <g stroke="rgba(165, 183, 108, 0.13)" strokeWidth="1">
            {o2Ticks.map((tick) => {
              const x = o2ToX(tick);
              return <line key={`gx-${tick}`} x1={x} y1={PAD_T} x2={x} y2={PAD_T + PLOT_H} />;
            })}
            {atmTicks.map((tick) => {
              const y = atmToY(tick);
              return <line key={`gy-${tick}`} x1={PAD_L} y1={y} x2={SVG_W - PAD_R} y2={y} />;
            })}
          </g>

          {/* Plot Border */}
          <rect
            x={PAD_L}
            y={PAD_T}
            width={SVG_W - PAD_L - PAD_R}
            height={PLOT_H}
            fill="none"
            stroke="rgba(196, 209, 139, 0.32)"
            strokeWidth="1"
          />

          {/* Tolerance Box & Crosshair */}
          <g clipPath="url(#oxmap-plot-clip)">
            <rect
              x={boxX1}
              y={boxY1}
              width={Math.max(2, boxX2 - boxX1)}
              height={Math.max(2, boxY2 - boxY1)}
              fill="rgba(196, 209, 139, 0.08)"
              stroke="rgba(196, 209, 139, 0.62)"
              strokeWidth="1"
              strokeDasharray="3 3"
            />
            <line
              x1={crossX}
              y1={PAD_T}
              x2={crossX}
              y2={PAD_T + PLOT_H}
              stroke="rgba(233, 223, 195, 0.78)"
              strokeWidth="1.15"
            />
            <line
              x1={PAD_L}
              y1={crossY}
              x2={SVG_W - PAD_R}
              y2={crossY}
              stroke="rgba(233, 223, 195, 0.78)"
              strokeWidth="1.15"
            />
            <circle cx={crossX} cy={crossY} r="4.5" fill="none" stroke="#c4d18b" strokeWidth="1.5" />
          </g>

          {/* Habitat Preset Reference Markers */}
          <g clipPath="url(#oxmap-plot-clip)" pointerEvents="none">
            {HABITAT_PRESETS.map((preset) => {
              const hx = o2ToX(preset.o2_pct);
              const hy = atmToY(preset.pressure_atm);
              const isSpacesuit = preset.id === 'spacesuit';
              const isIss = preset.id === 'iss';
              const labelX = isSpacesuit ? hx - 10 : isIss ? hx - 8 : hx + 8;
              const labelY = isSpacesuit ? hy - 10 : isIss ? hy - 12 : preset.id === 'moon_base' ? hy + 16 : hy - 10;
              const anchor = isSpacesuit || isIss ? 'end' : 'start';
              return (
                <g key={preset.id}>
                  <circle
                    cx={hx}
                    cy={hy}
                    r="5.5"
                    fill="none"
                    stroke="rgba(233, 223, 195, 0.78)"
                    strokeWidth="1.2"
                    strokeDasharray="2 2"
                  />
                  <text
                    x={labelX}
                    y={labelY}
                    textAnchor={anchor}
                    fill="rgba(233, 223, 195, 0.9)"
                    fontSize="9.5"
                    fontFamily="var(--font-terminal-mono), 'IBM Plex Mono', monospace"
                    fontWeight="600"
                    letterSpacing="0.06em"
                  >
                    {preset.label.toUpperCase()}
                  </text>
                </g>
              );
            })}
          </g>

          {/* Co-located Cluster Halos */}
          <g clipPath="url(#oxmap-plot-clip)" pointerEvents="none">
            {clusterAnchors.map((cl) => (
              <circle
                key={`cl-${cl.key}`}
                cx={cl.x}
                cy={cl.y}
                r="20"
                fill="rgba(196, 209, 139, 0.04)"
                stroke="rgba(196, 209, 139, 0.28)"
                strokeWidth="1"
                strokeDasharray="2 3"
              />
            ))}
          </g>

          {/* Optional Historical Spaceflight Incidents Overlay (1g / 0g anomalies, strictly separate) */}
          {showHistorical && (
            <g clipPath="url(#oxmap-plot-clip)">
              {historicalIncidents.map((inc) => {
                const ix = o2ToX(inc.oxygen_pct);
                const iy = atmToY(inc.pressure_atm);
                return (
                  <g
                    key={`inc-${inc.id}`}
                    transform={`translate(${ix}, ${iy})`}
                    style={{ cursor: 'pointer' }}
                    onMouseEnter={() => {
                      setHoveredNode(null);
                      setHoveredIncident(inc);
                    }}
                    onMouseLeave={() => setHoveredIncident(null)}
                  >
                    <circle r="9" fill="rgba(229, 72, 77, 0.16)" stroke="#e5484d" strokeWidth="1" strokeDasharray="2 2" />
                    <line x1="-4.5" y1="-4.5" x2="4.5" y2="4.5" stroke="#e5484d" strokeWidth="1.8" />
                    <line x1="4.5" y1="-4.5" x2="-4.5" y2="4.5" stroke="#e5484d" strokeWidth="1.8" />
                  </g>
                );
              })}
            </g>
          )}

          {/* Experimental & Planned Test Points */}
          <g clipPath="url(#oxmap-plot-clip)">
            {plottedNodes.map((node) => {
              const { point, cx, cy, inBox } = node;
              const color = PILLAR_COLOR[point.category] || '#ea7a31';
              const isSelected = point.point_id === selectedPointId;
              const isHovered = hoveredNode?.point.point_id === point.point_id;
              const opacity = point.is_planned_no_data ? 0.95 : inBox || isSelected || isHovered ? 0.96 : 0.72;

              if (point.is_planned_no_data) {
                return (
                  <g
                    key={point.point_id}
                    data-point-node="true"
                    style={{ cursor: 'pointer' }}
                    onMouseEnter={() => {
                      setHoveredIncident(null);
                      setHoveredNode(node);
                    }}
                    onMouseLeave={() => setHoveredNode(null)}
                    onClick={(e) => {
                      e.stopPropagation();
                      onSelectPoint(point);
                    }}
                  >
                    <path
                      d={diamondPath(cx, cy, isSelected || isHovered ? 8.5 : 6.8)}
                      fill="#0c0e0a"
                      stroke={isSelected ? '#e9dfc3' : '#e5a03b'}
                      strokeWidth={isSelected ? 2.2 : 1.75}
                      strokeDasharray={point.has_solid_material ? undefined : '2 1'}
                      opacity={opacity}
                    />
                    {point.has_solid_material && (
                      <circle cx={cx} cy={cy} r="1.8" fill="#e5a03b" />
                    )}
                  </g>
                );
              }

              const radius = isSelected || isHovered ? 6.5 : 4.7;
              return (
                <g
                  key={point.point_id}
                  data-point-node="true"
                  style={{ cursor: 'pointer' }}
                  onMouseEnter={() => {
                    setHoveredIncident(null);
                    setHoveredNode(node);
                  }}
                  onMouseLeave={() => setHoveredNode(null)}
                  onClick={(e) => {
                    e.stopPropagation();
                    onSelectPoint(point);
                  }}
                >
                  {isSelected && (
                    <circle
                      cx={cx}
                      cy={cy}
                      r={radius + 4}
                      fill="none"
                      stroke="#c4d18b"
                      strokeWidth="1.5"
                    />
                  )}
                  <circle
                    cx={cx}
                    cy={cy}
                    r={radius}
                    fill={color}
                    fillOpacity={opacity}
                    stroke={point.has_solid_material ? '#e9dfc3' : 'rgba(12, 14, 10, 0.9)'}
                    strokeWidth={point.has_solid_material ? 1.65 : 1}
                  />
                </g>
              );
            })}
          </g>

          {/* Y-Axis Labels (Pressure atm) */}
          {atmTicks.map((tick) => {
            const y = atmToY(tick);
            return (
              <text
                key={`yl-${tick}`}
                x={PAD_L - 10}
                y={y + 3.5}
                textAnchor="end"
                fill="#a7a58f"
                fontSize="10.5"
                fontFamily="var(--font-terminal-mono), 'IBM Plex Mono', monospace"
              >
                {tick % 1 === 0 ? tick.toFixed(0) : tick.toFixed(1)}
              </text>
            );
          })}
          <text
            x={18}
            y={PAD_T + PLOT_H / 2}
            textAnchor="middle"
            transform={`rotate(-90 18 ${PAD_T + PLOT_H / 2})`}
            fill="#a7a58f"
            fontSize="10.5"
            fontFamily="var(--font-terminal-mono), 'IBM Plex Mono', monospace"
            letterSpacing="0.14em"
          >
            PRESSURE (ATM)
          </text>

          {/* p n/a Strip (Transparently documents 0 missing-pressure rows in verified KB) */}
          <rect
            x={PAD_L}
            y={NA_BAND_Y}
            width={SVG_W - PAD_L - PAD_R}
            height={NA_BAND_H}
            rx="4"
            fill="rgba(16, 18, 14, 0.72)"
            stroke="rgba(196, 209, 139, 0.2)"
            strokeDasharray="3 3"
          />
          <text
            x={PAD_L - 10}
            y={NA_BAND_Y + 19}
            textAnchor="end"
            fill="#a5b76c"
            fontSize="10"
            fontFamily="var(--font-terminal-mono), 'IBM Plex Mono', monospace"
          >
            p n/a
          </text>
          <text
            x={(PAD_L + SVG_W - PAD_R) / 2}
            y={NA_BAND_Y + 19}
            textAnchor="middle"
            fill="#a5b76c"
            fontSize="10"
            fontFamily="var(--font-terminal-mono), 'IBM Plex Mono', monospace"
          >
            0 tests with unspecified pressure in verified 22-investigation PSI dataset (all 52 conditions specify psi)
          </text>

          {/* X-Axis Labels (Oxygen %) */}
          {o2Ticks.map((tick) => {
            const x = o2ToX(tick);
            return (
              <text
                key={`xl-${tick}`}
                x={x}
                y={NA_BAND_Y + NA_BAND_H + 17}
                textAnchor="middle"
                fill="#a7a58f"
                fontSize="10.5"
                fontFamily="var(--font-terminal-mono), 'IBM Plex Mono', monospace"
              >
                {tick}%
              </text>
            );
          })}
          <text
            x={(PAD_L + SVG_W - PAD_R) / 2}
            y={SVG_H - 4}
            textAnchor="middle"
            fill="#a7a58f"
            fontSize="10.5"
            fontFamily="var(--font-terminal-mono), 'IBM Plex Mono', monospace"
            letterSpacing="0.14em"
          >
            OXYGEN (MOLE FRACTION)
          </text>
        </svg>

        {/* Interactive Hover Tooltip */}
        {hoveredNode && (
          <div
            className="oxmap-tooltip"
            style={{
              left: `${Math.min(72, Math.max(4, (hoveredNode.cx / SVG_W) * 100 + (hoveredNode.cx > SVG_W * 0.65 ? -28 : 2)))}%`,
              top: `${Math.min(76, Math.max(4, (hoveredNode.cy / SVG_H) * 100 - 8))}%`,
            }}
          >
            <div className="oxmap-tt-title">
              {hoveredNode.point.dataset_source}
              {hoveredNode.point.fuel_materials.length > 0
                ? ` · ${hoveredNode.point.fuel_materials[0]}`
                : ''}
            </div>
            <div className="oxmap-tt-coords">
              O₂ {hoveredNode.point.oxygen_pct.toFixed(1)}% · {hoveredNode.point.pressure_atm.toFixed(3)} atm (
              {hoveredNode.point.pressure_psi.toFixed(1)} psi) · pO₂ {hoveredNode.point.po2_psi.toFixed(2)} psi
            </div>
            <div className="oxmap-tt-meta">
              <span>{hoveredNode.point.category}</span>
              <span>•</span>
              <span>{hoveredNode.point.has_solid_material ? 'Solid Material' : hoveredNode.point.fuel_phases.join('/') || 'Aerosol/Dust'}</span>
              <span>•</span>
              <span>{hoveredNode.point.is_planned_no_data ? 'PLANNED (NO DATA YET)' : 'Executed Flight'}</span>
            </div>
            <div className="oxmap-tt-note">
              {hoveredNode.point.outcome_note}
            </div>
            {hoveredNode.clusterSize > 1 && spreadOverlaps && (
              <div className="oxmap-tt-cluster">
                Co-located cluster ({hoveredNode.clusterSize} tests at {hoveredNode.point.oxygen_pct}% O₂,{' '}
                {hoveredNode.point.pressure_atm.toFixed(2)} atm) — visually offset for selection.
              </div>
            )}
          </div>
        )}

        {hoveredIncident && (
          <div
            className="oxmap-tooltip oxmap-tooltip--incident"
            style={{
              left: `${Math.min(68, Math.max(4, (o2ToX(hoveredIncident.oxygen_pct) / SVG_W) * 100 - 25))}%`,
              top: `${Math.min(75, Math.max(4, (atmToY(hoveredIncident.pressure_atm) / SVG_H) * 100 - 8))}%`,
            }}
          >
            <div className="oxmap-tt-title">Historical Incident · {hoveredIncident.name}</div>
            <div className="oxmap-tt-coords">
              O₂ {hoveredIncident.oxygen_pct.toFixed(1)}% · {hoveredIncident.pressure_atm.toFixed(3)} atm (
              {hoveredIncident.pressure_psi.toFixed(1)} psi) · {hoveredIncident.gravity_g.toFixed(2)}g
            </div>
            <div className="oxmap-tt-note">
              {hoveredIncident.date} — {hoveredIncident.hazard_rating}. Excluded from PSI experimental count.
            </div>
          </div>
        )}
      </div>

      {/* Scientific Legend (Strictly Reflecting Verified Dataset Categories & Markers) */}
      <div className="oxmap-legend-bar">
        <div className="oxmap-legend-items">
          <span className="oxmap-leg-item">
            <span className="oxmap-dot" style={{ background: PILLAR_COLOR.PREVENTION }} />
            Prevention
          </span>
          <span className="oxmap-leg-item">
            <span className="oxmap-dot" style={{ background: PILLAR_COLOR.DETECTION }} />
            Detection
          </span>
          <span className="oxmap-leg-item">
            <span className="oxmap-dot" style={{ background: PILLAR_COLOR.SUPPRESSION }} />
            Suppression
          </span>
          <span className="oxmap-leg-item">
            <span className="oxmap-dot oxmap-dot--solid" />
            Solid material
          </span>
          <span className="oxmap-leg-item">
            <span className="oxmap-diamond" />
            Planned (No flight data: LUCI, FM2)
          </span>
          {showHistorical && (
            <span className="oxmap-leg-item">
              <span className="oxmap-x-mark">×</span>
              Historical incident (non-PSI)
            </span>
          )}
        </div>
        <span className="oxmap-plot-hint">Click plot to move crosshair · Click marker to inspect</span>
      </div>
    </div>
  );
}
