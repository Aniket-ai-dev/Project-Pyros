'use client';

import React, { useCallback, useMemo, useRef, useState } from 'react';
import {
  ATM_TO_KPA,
  ATM_TO_PSI,
  EvidenceRecord,
  HABITAT_PRESETS,
  HistoricalIncidentPoint,
  PressureUnit,
  ReconciliationCounts,
  atmToKpa,
  atmToPsi,
  formatPressureValue,
  pressureFromAtm,
} from '@/lib/oxygenEvidenceMap';

interface OxygenScatterPlotProps {
  points: EvidenceRecord[];
  matchedPointIds: Set<string>;
  exactPointIds: Set<string>;
  reconciliation: ReconciliationCounts;
  matrixCount: number;
  plannedCount: number;
  incidents: HistoricalIncidentPoint[];
  targetO2: number;
  targetAtm: number;
  toleranceO2: number;
  toleranceAtm: number;
  exactO2: number;
  exactAtm: number;
  pressureUnit: PressureUnit;
  selectedPointId: string | null;
  hoveredPointId: string | null;
  showMatrixConditions: boolean;
  showPlannedMarkers: boolean;
  onSelectTarget: (o2Pct: number, pressureAtm: number) => void;
  onSelectPoint: (point: EvidenceRecord) => void;
  onHoverPoint: (point: EvidenceRecord | null) => void;
}

const SVG_W = 860;
const SVG_H = 560;
const MARGIN = { top: 34, right: 64, bottom: 88, left: 96 };
const PLOT_W = SVG_W - MARGIN.left - MARGIN.right;
const PLOT_H = SVG_H - MARGIN.top - MARGIN.bottom;

const FULL_DOMAIN = { o2Min: 0, o2Max: 100, atmMin: 0, atmMax: 5.3 };
const HABITAT_DOMAIN = { o2Min: 10, o2Max: 100, atmMin: 0, atmMax: 1.8 };

const O2_GRID_FULL = [0, 20, 40, 60, 80, 100];
const ATM_GRID_FULL = [0, 1, 2, 3, 4, 5];

function clamp(v: number, lo: number, hi: number): number {
  return Math.max(lo, Math.min(hi, v));
}

function getNiceTicks(min: number, max: number, count: number): number[] {
  const span = max - min;
  if (span <= 0) return [min];
  const rawStep = span / Math.max(2, count);
  const mag = Math.pow(10, Math.floor(Math.log10(rawStep)));
  const norm = rawStep / mag;
  const niceStep = norm <= 1 ? mag : norm <= 2 ? 2 * mag : norm <= 5 ? 5 * mag : 10 * mag;
  const ticks: number[] = [];
  const start = Math.ceil(min / niceStep) * niceStep;
  for (let t = start; t <= max + 1e-9; t += niceStep) {
    ticks.push(Number(t.toFixed(4)));
  }
  return ticks;
}

interface StaticPointCloudProps {
  plottablePoints: EvidenceRecord[];
  matchedPointIds: Set<string>;
  exactPointIds: Set<string>;
  selectedPointId: string | null;
  hoveredPointId: string | null;
  showMatrixConditions: boolean;
  showPlannedMarkers: boolean;
  o2ToX: (o2: number) => number;
  atmToY: (atm: number) => number;
  onSelectPoint: (pt: EvidenceRecord) => void;
  onHoverPoint: (pt: EvidenceRecord | null) => void;
}

const StaticPointCloud = React.memo(function StaticPointCloud({
  plottablePoints,
  matchedPointIds,
  exactPointIds,
  selectedPointId,
  hoveredPointId,
  showMatrixConditions,
  showPlannedMarkers,
  o2ToX,
  atmToY,
  onSelectPoint,
  onHoverPoint,
}: StaticPointCloudProps) {
  return (
    <g className="ox-point-cloud">
      {plottablePoints.map((pt) => {
        if (pt.record_kind === 'test_matrix_condition' && !showMatrixConditions) return null;
        if (pt.is_planned_no_data && !showPlannedMarkers) return null;
        if (pt.oxygen_pct === null || pt.pressure_atm === null) return null;

        const cx = o2ToX(pt.oxygen_pct);
        const cy = atmToY(pt.pressure_atm);
        const isSelected = selectedPointId === pt.point_id;
        const isHovered = hoveredPointId === pt.point_id;
        const isMatched = matchedPointIds.has(pt.point_id);
        const isExact = exactPointIds.has(pt.point_id);

        if (pt.is_planned_no_data) {
          const r = isSelected || isHovered ? 7.5 : 6;
          return (
            <g
              key={pt.point_id}
              transform={`translate(${cx.toFixed(1)},${cy.toFixed(1)})`}
              className="oxmap-marker oxmap-marker-planned"
              onClick={(e) => {
                e.stopPropagation();
                onSelectPoint(pt);
              }}
              onMouseEnter={() => onHoverPoint(pt)}
              onMouseLeave={() => onHoverPoint(null)}
            >
              <polygon
                points={`0,${-r} ${r},0 0,${r} ${-r},0`}
                fill="rgba(216,155,78,0.12)"
                stroke={isSelected ? '#e9dfc3' : '#d89b4e'}
                strokeWidth={isSelected ? 2.2 : 1.5}
                strokeDasharray="2.5 1.5"
              />
              <text
                x={pt.acronym === 'LUCI' && (pt.oxygen_pct ?? 0) < 25 ? -r - 4 : r + 4}
                y={pt.acronym === 'FM2' ? 12 : -5}
                textAnchor={pt.acronym === 'LUCI' && (pt.oxygen_pct ?? 0) < 25 ? 'end' : 'start'}
                className="oxmap-planned-tag"
              >
                {pt.acronym} (planned)
              </text>
            </g>
          );
        }

        if (pt.record_kind === 'test_matrix_condition') {
          const half = isSelected || isHovered ? 5 : 4;
          const stroke = isSelected
            ? '#e9dfc3'
            : isMatched
              ? '#c4d18b'
              : 'rgba(182,193,146,0.65)';
          return (
            <rect
              key={pt.point_id}
              x={cx - half}
              y={cy - half}
              width={half * 2}
              height={half * 2}
              fill={isMatched ? 'rgba(196,209,139,0.22)' : 'rgba(23,25,20,0.45)'}
              stroke={stroke}
              strokeWidth={isSelected ? 2 : 1.25}
              className="oxmap-marker"
              onClick={(e) => {
                e.stopPropagation();
                onSelectPoint(pt);
              }}
              onMouseEnter={() => onHoverPoint(pt)}
              onMouseLeave={() => onHoverPoint(null)}
            />
          );
        }

        // Individual Experimental Run (solid filled circle)
        const isNtrs = pt.source === 'ntrs';
        const r = isSelected ? 6.2 : isHovered ? 5.6 : isExact ? 4.4 : isMatched ? 3.8 : 2.8;
        const fill = isExact
          ? '#c4d18b'
          : isMatched
            ? isNtrs
              ? '#e3c987'
              : '#98b473'
            : isNtrs
              ? 'rgba(216,178,110,0.72)'
              : 'rgba(143,157,120,0.45)';
        const stroke = isSelected
          ? '#e9dfc3'
          : isHovered
            ? '#c4d18b'
            : isNtrs
              ? '#e3c987'
              : isMatched
                ? '#171914'
                : 'rgba(23,25,20,0.5)';

        return (
          <circle
            key={pt.point_id}
            cx={cx}
            cy={cy}
            r={r}
            fill={fill}
            stroke={stroke}
            strokeWidth={isSelected || isHovered ? 1.8 : isNtrs ? 1.1 : 0.7}
            className="oxmap-marker"
            onClick={(e) => {
              e.stopPropagation();
              onSelectPoint(pt);
            }}
            onMouseEnter={() => onHoverPoint(pt)}
            onMouseLeave={() => onHoverPoint(null)}
          />
        );
      })}
    </g>
  );
});

export function OxygenScatterPlot({
  points,
  matchedPointIds,
  exactPointIds,
  reconciliation,
  matrixCount,
  plannedCount,
  incidents,
  targetO2,
  targetAtm,
  toleranceO2,
  toleranceAtm,
  exactO2,
  exactAtm,
  pressureUnit,
  selectedPointId,
  hoveredPointId,
  showMatrixConditions,
  showPlannedMarkers,
  onSelectTarget,
  onSelectPoint,
  onHoverPoint,
}: OxygenScatterPlotProps) {
  const svgRef = useRef<SVGSVGElement | null>(null);
  const [viewport, setViewport] = useState(FULL_DOMAIN);
  const [showMissingLanes, setShowMissingLanes] = useState(true);
  const [isPanning, setIsPanning] = useState(false);
  const panStateRef = useRef<{
    active: boolean;
    moved: boolean;
    startClientX: number;
    startClientY: number;
    startViewport: typeof FULL_DOMAIN;
  } | null>(null);

  const o2Span = viewport.o2Max - viewport.o2Min;
  const atmSpan = viewport.atmMax - viewport.atmMin;

  const o2ToX = useCallback(
    (o2: number) => MARGIN.left + ((o2 - viewport.o2Min) / o2Span) * PLOT_W,
    [viewport.o2Min, o2Span],
  );
  const atmToY = useCallback(
    (atm: number) => MARGIN.top + PLOT_H - ((atm - viewport.atmMin) / atmSpan) * PLOT_H,
    [viewport.atmMin, atmSpan],
  );

  const xToO2 = useCallback(
    (x: number) => clamp(viewport.o2Min + ((x - MARGIN.left) / PLOT_W) * o2Span, 0, 100),
    [viewport.o2Min, o2Span],
  );
  const yToAtm = useCallback(
    (y: number) => clamp(viewport.atmMin + (1 - (y - MARGIN.top) / PLOT_H) * atmSpan, 0.05, 5.2),
    [viewport.atmMin, atmSpan],
  );

  const zoomAround = useCallback(
    (factor: number, centerO2 = (viewport.o2Min + viewport.o2Max) / 2, centerAtm = (viewport.atmMin + viewport.atmMax) / 2) => {
      setViewport((prev) => {
        const curO2Span = prev.o2Max - prev.o2Min;
        const curAtmSpan = prev.atmMax - prev.atmMin;
        const nextO2Span = clamp(curO2Span * factor, 8, FULL_DOMAIN.o2Max - FULL_DOMAIN.o2Min);
        const nextAtmSpan = clamp(curAtmSpan * factor, 0.35, FULL_DOMAIN.atmMax - FULL_DOMAIN.atmMin);
        const relO2 = (centerO2 - prev.o2Min) / curO2Span;
        const relAtm = (centerAtm - prev.atmMin) / curAtmSpan;
        let nextO2Min = centerO2 - relO2 * nextO2Span;
        let nextO2Max = nextO2Min + nextO2Span;
        if (nextO2Min < FULL_DOMAIN.o2Min) {
          nextO2Max += FULL_DOMAIN.o2Min - nextO2Min;
          nextO2Min = FULL_DOMAIN.o2Min;
        }
        if (nextO2Max > FULL_DOMAIN.o2Max) {
          nextO2Min -= nextO2Max - FULL_DOMAIN.o2Max;
          nextO2Max = FULL_DOMAIN.o2Max;
        }
        let nextAtmMin = centerAtm - relAtm * nextAtmSpan;
        let nextAtmMax = nextAtmMin + nextAtmSpan;
        if (nextAtmMin < FULL_DOMAIN.atmMin) {
          nextAtmMax += FULL_DOMAIN.atmMin - nextAtmMin;
          nextAtmMin = FULL_DOMAIN.atmMin;
        }
        if (nextAtmMax > FULL_DOMAIN.atmMax) {
          nextAtmMin -= nextAtmMax - FULL_DOMAIN.atmMax;
          nextAtmMax = FULL_DOMAIN.atmMax;
        }
        return {
          o2Min: clamp(nextO2Min, FULL_DOMAIN.o2Min, FULL_DOMAIN.o2Max - 8),
          o2Max: clamp(nextO2Max, FULL_DOMAIN.o2Min + 8, FULL_DOMAIN.o2Max),
          atmMin: clamp(nextAtmMin, FULL_DOMAIN.atmMin, FULL_DOMAIN.atmMax - 0.35),
          atmMax: clamp(nextAtmMax, FULL_DOMAIN.atmMin + 0.35, FULL_DOMAIN.atmMax),
        };
      });
    },
    [viewport],
  );

  const clientToSvgPoint = useCallback((clientX: number, clientY: number) => {
    const svg = svgRef.current;
    if (!svg) return null;
    const rect = svg.getBoundingClientRect();
    if (!rect.width || !rect.height) return null;
    return {
      x: ((clientX - rect.left) / rect.width) * SVG_W,
      y: ((clientY - rect.top) / rect.height) * SVG_H,
    };
  }, []);

  const handleMouseDown = useCallback(
    (e: React.MouseEvent<SVGSVGElement>) => {
      if (e.button !== 0) return;
      const svgPt = clientToSvgPoint(e.clientX, e.clientY);
      if (!svgPt) return;
      if (
        svgPt.x < MARGIN.left ||
        svgPt.x > MARGIN.left + PLOT_W ||
        svgPt.y < MARGIN.top ||
        svgPt.y > MARGIN.top + PLOT_H
      ) {
        return;
      }
      panStateRef.current = {
        active: true,
        moved: false,
        startClientX: e.clientX,
        startClientY: e.clientY,
        startViewport: viewport,
      };
    },
    [clientToSvgPoint, viewport],
  );

  const handleMouseMove = useCallback(
    (e: React.MouseEvent<SVGSVGElement>) => {
      const state = panStateRef.current;
      if (!state?.active) return;
      const dxPx = e.clientX - state.startClientX;
      const dyPx = e.clientY - state.startClientY;
      if (!state.moved && Math.hypot(dxPx, dyPx) < 5) return;
      state.moved = true;
      setIsPanning(true);

      const svg = svgRef.current;
      if (!svg) return;
      const rect = svg.getBoundingClientRect();
      const dxSvg = (dxPx / rect.width) * SVG_W;
      const dySvg = (dyPx / rect.height) * SVG_H;
      const spanO2 = state.startViewport.o2Max - state.startViewport.o2Min;
      const spanAtm = state.startViewport.atmMax - state.startViewport.atmMin;
      const shiftO2 = -(dxSvg / PLOT_W) * spanO2;
      const shiftAtm = (dySvg / PLOT_H) * spanAtm;

      let nextO2Min = state.startViewport.o2Min + shiftO2;
      let nextO2Max = nextO2Min + spanO2;
      if (nextO2Min < FULL_DOMAIN.o2Min) {
        nextO2Min = FULL_DOMAIN.o2Min;
        nextO2Max = FULL_DOMAIN.o2Min + spanO2;
      }
      if (nextO2Max > FULL_DOMAIN.o2Max) {
        nextO2Max = FULL_DOMAIN.o2Max;
        nextO2Min = FULL_DOMAIN.o2Max - spanO2;
      }

      let nextAtmMin = state.startViewport.atmMin + shiftAtm;
      let nextAtmMax = nextAtmMin + spanAtm;
      if (nextAtmMin < FULL_DOMAIN.atmMin) {
        nextAtmMin = FULL_DOMAIN.atmMin;
        nextAtmMax = FULL_DOMAIN.atmMin + spanAtm;
      }
      if (nextAtmMax > FULL_DOMAIN.atmMax) {
        nextAtmMax = FULL_DOMAIN.atmMax;
        nextAtmMin = FULL_DOMAIN.atmMax - spanAtm;
      }

      setViewport({ o2Min: nextO2Min, o2Max: nextO2Max, atmMin: nextAtmMin, atmMax: nextAtmMax });
    },
    [],
  );

  const handleMouseUp = useCallback(
    (e: React.MouseEvent<SVGSVGElement>) => {
      const state = panStateRef.current;
      panStateRef.current = null;
      setIsPanning(false);
      if (state && !state.moved) {
        const pt = clientToSvgPoint(e.clientX, e.clientY);
        if (!pt) return;
        if (
          pt.x >= MARGIN.left &&
          pt.x <= MARGIN.left + PLOT_W &&
          pt.y >= MARGIN.top &&
          pt.y <= MARGIN.top + PLOT_H
        ) {
          onSelectTarget(Number(xToO2(pt.x).toFixed(1)), Number(yToAtm(pt.y).toFixed(3)));
        }
      }
    },
    [clientToSvgPoint, onSelectTarget, xToO2, yToAtm],
  );

  const handleWheel = useCallback(
    (e: React.WheelEvent<SVGSVGElement>) => {
      const pt = clientToSvgPoint(e.clientX, e.clientY);
      if (!pt) return;
      if (
        pt.x < MARGIN.left ||
        pt.x > MARGIN.left + PLOT_W ||
        pt.y < MARGIN.top ||
        pt.y > MARGIN.top + PLOT_H
      ) {
        return;
      }
      e.preventDefault();
      zoomAround(e.deltaY > 0 ? 1.18 : 0.84, xToO2(pt.x), yToAtm(pt.y));
    },
    [clientToSvgPoint, xToO2, yToAtm, zoomAround],
  );

  const plottablePoints = useMemo(
    () => points.filter((p) => p.oxygen_pct !== null && p.pressure_atm !== null),
    [points],
  );
  const missingPPoints = useMemo(
    () => points.filter((p) => p.oxygen_pct !== null && p.pressure_atm === null),
    [points],
  );
  const missingO2Points = useMemo(
    () => points.filter((p) => p.oxygen_pct === null && p.pressure_atm !== null),
    [points],
  );
  const missingBothPoints = useMemo(
    () => points.filter((p) => p.oxygen_pct === null && p.pressure_atm === null),
    [points],
  );

  const o2Ticks = useMemo(
    () =>
      o2Span > 70
        ? O2_GRID_FULL
        : getNiceTicks(viewport.o2Min, viewport.o2Max, 5),
    [o2Span, viewport.o2Min, viewport.o2Max],
  );

  const atmTicks = useMemo(
    () =>
      atmSpan > 3.8
        ? ATM_GRID_FULL
        : getNiceTicks(viewport.atmMin, viewport.atmMax, 5),
    [atmSpan, viewport.atmMin, viewport.atmMax],
  );

  const tx1 = o2ToX(Math.max(viewport.o2Min, targetO2 - toleranceO2));
  const tx2 = o2ToX(Math.min(viewport.o2Max, targetO2 + toleranceO2));
  const ty2 = atmToY(Math.max(viewport.atmMin, targetAtm - toleranceAtm));
  const ty1 = atmToY(Math.min(viewport.atmMax, targetAtm + toleranceAtm));

  const ex1 = o2ToX(Math.max(viewport.o2Min, targetO2 - exactO2));
  const ex2 = o2ToX(Math.min(viewport.o2Max, targetO2 + exactO2));
  const ey2 = atmToY(Math.max(viewport.atmMin, targetAtm - exactAtm));
  const ey1 = atmToY(Math.min(viewport.atmMax, targetAtm + exactAtm));

  const cxTarget = o2ToX(targetO2);
  const cyTarget = atmToY(targetAtm);
  const targetVisible =
    targetO2 >= viewport.o2Min &&
    targetO2 <= viewport.o2Max &&
    targetAtm >= viewport.atmMin &&
    targetAtm <= viewport.atmMax;

  const isZoomed =
    viewport.o2Min !== FULL_DOMAIN.o2Min ||
    viewport.o2Max !== FULL_DOMAIN.o2Max ||
    viewport.atmMin !== FULL_DOMAIN.atmMin ||
    viewport.atmMax !== FULL_DOMAIN.atmMax;

  return (
    <div className="oxmap-scatter-shell oxmap-card">
      <div className="hud-terminal-notch" aria-hidden="true" />
      <div className="oxmap-scatter-header">
        <div>
          <span className="oxmap-panel-eyebrow">INTERACTIVE EVIDENCE SPACE · AXIS UNITS ({pressureUnit.toUpperCase()})</span>
          <h2 className="oxmap-panel-title">Oxygen Concentration vs. Atmospheric Pressure (0–5.2 atm)</h2>
        </div>

        <div className="oxmap-zoom-toolbar">
          <button
            type="button"
            className="oxmap-zoom-btn"
            onClick={() => zoomAround(0.75, targetO2, targetAtm)}
            title="Zoom in around current crosshair"
          >
            + Zoom In
          </button>
          <button
            type="button"
            className="oxmap-zoom-btn"
            onClick={() => zoomAround(1.33, targetO2, targetAtm)}
            disabled={!isZoomed}
            title="Zoom out"
          >
            − Zoom Out
          </button>
          <button
            type="button"
            className={`oxmap-zoom-btn ${viewport.atmMax === HABITAT_DOMAIN.atmMax ? 'is-active' : ''}`}
            onClick={() => setViewport(HABITAT_DOMAIN)}
            title="Focus 0–1.8 atm habitat pressure band"
          >
            Habitat Zone
          </button>
          <button
            type="button"
            className={`oxmap-zoom-btn ${!isZoomed ? 'is-active' : ''}`}
            onClick={() => setViewport(FULL_DOMAIN)}
            title="Reset full experimental range including 5.0 atm runs"
          >
            Full (5.2 atm)
          </button>
          <button
            type="button"
            className={`oxmap-zoom-btn ${showMissingLanes ? 'is-active' : ''}`}
            onClick={() => setShowMissingLanes((v) => !v)}
            title="Toggle dedicated lanes for runs missing O2 or Pressure"
          >
            Missing-Axis ({missingPPoints.length + missingO2Points.length + missingBothPoints.length})
          </button>
        </div>
      </div>

      <div className="oxmap-scatter-wrap">
        <svg
          ref={svgRef}
          viewBox={`0 0 ${SVG_W} ${SVG_H}`}
          className={`oxmap-svg ${isPanning ? 'is-panning' : ''}`}
          role="img"
          aria-label="Interactive scatter plot of oxygen concentration versus atmospheric pressure for NASA combustion experiments"
          onMouseDown={handleMouseDown}
          onMouseMove={handleMouseMove}
          onMouseUp={handleMouseUp}
          onMouseLeave={() => {
            panStateRef.current = null;
            setIsPanning(false);
          }}
          onWheel={handleWheel}
        >
          <defs>
            <clipPath id="oxPlotClip">
              <rect x={MARGIN.left} y={MARGIN.top} width={PLOT_W} height={PLOT_H} />
            </clipPath>
            <pattern id="oxEmptyStripe" width="8" height="8" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
              <line x1="0" y1="0" x2="0" y2="8" stroke="rgba(196,209,139,0.10)" strokeWidth="1.5" />
            </pattern>
          </defs>

          <rect x={MARGIN.left} y={MARGIN.top} width={PLOT_W} height={PLOT_H} fill="rgba(16,18,14,0.68)" />

          {/* Highlight EVA 75–100% sparse region */}
          {viewport.o2Max > 85 && (
            <rect
              x={o2ToX(Math.max(85, viewport.o2Min))}
              y={MARGIN.top}
              width={Math.max(0, o2ToX(viewport.o2Max) - o2ToX(Math.max(85, viewport.o2Min)))}
              height={PLOT_H}
              fill="url(#oxEmptyStripe)"
            />
          )}

          {/* Gridlines */}
          {o2Ticks.map((o2) => {
            const x = o2ToX(o2);
            return (
              <g key={`o2-${o2}`}>
                <line x1={x} y1={MARGIN.top} x2={x} y2={MARGIN.top + PLOT_H} className="oxmap-gridline" />
                <text x={x} y={MARGIN.top + PLOT_H + 17} textAnchor="middle" className="oxmap-axis-tick">
                  {o2}%
                </text>
              </g>
            );
          })}

          {atmTicks.map((atm) => {
            const y = atmToY(atm);
            const displayVal = pressureFromAtm(atm, pressureUnit);
            const secVal = pressureUnit === 'atm' ? `${atmToPsi(atm).toFixed(0)} psi` : `${atm.toFixed(1)} atm`;
            return (
              <g key={`atm-${atm}`}>
                <line x1={MARGIN.left} y1={y} x2={MARGIN.left + PLOT_W} y2={y} className="oxmap-gridline" />
                <text x={MARGIN.left - 8} y={y + 4} textAnchor="end" className="oxmap-axis-tick">
                  {pressureUnit === 'kpa' ? displayVal.toFixed(0) : displayVal.toFixed(1)}
                </text>
                <text x={MARGIN.left + PLOT_W + 7} y={y + 4} textAnchor="start" className="oxmap-axis-tick-muted">
                  {secVal}
                </text>
              </g>
            );
          })}

          {/* 1.0 atm Sea-Level Reference */}
          {1.0 >= viewport.atmMin && 1.0 <= viewport.atmMax && (
            <line
              x1={MARGIN.left}
              y1={atmToY(1.0)}
              x2={MARGIN.left + PLOT_W}
              y2={atmToY(1.0)}
              stroke="rgba(233,223,195,0.22)"
              strokeDasharray="4 4"
            />
          )}

          <g clipPath="url(#oxPlotClip)">
            {/* Tolerance Box & Exact Window */}
            {tx2 > tx1 && ty2 > ty1 && (
              <rect
                x={tx1}
                y={ty1}
                width={tx2 - tx1}
                height={ty2 - ty1}
                fill="rgba(196,209,139,0.08)"
                stroke="rgba(196,209,139,0.72)"
                strokeWidth="1.4"
                strokeDasharray="5 4"
              />
            )}
            {ex2 > ex1 && ey2 > ey1 && (
              <rect
                x={ex1}
                y={ey1}
                width={ex2 - ex1}
                height={ey2 - ey1}
                fill="rgba(196,209,139,0.12)"
                stroke="#c4d18b"
                strokeWidth="1"
              />
            )}

            {/* Reference Habitat Benchmarks (simulation-only reference targets) */}
            {HABITAT_PRESETS.map((preset) => {
              const px = o2ToX(preset.o2_pct);
              const py = atmToY(preset.pressure_atm);
              return (
                <g
                  key={preset.id}
                  transform={`translate(${px.toFixed(1)},${py.toFixed(1)})`}
                  className="oxmap-habitat-ref"
                  onClick={(e) => {
                    e.stopPropagation();
                    onSelectTarget(preset.o2_pct, preset.pressure_atm);
                  }}
                >
                  <circle r={4.5} fill="none" stroke="#98b4c8" strokeWidth={1.3} />
                  <line x1={-7} y1={0} x2={7} y2={0} stroke="#98b4c8" strokeWidth={1} />
                  <line x1={0} y1={-7} x2={0} y2={7} stroke="#98b4c8" strokeWidth={1} />
                  <text
                    x={preset.o2_pct > 85 ? -10 : 9}
                    y={preset.id === 'iss' ? 13 : -7}
                    textAnchor={preset.o2_pct > 85 ? 'end' : 'start'}
                    className="oxmap-ref-label"
                  >
                    REF: {preset.short_label}
                  </text>
                </g>
              );
            })}

            {/* Historical Incidents */}
            {incidents.map((inc, idx) => {
              const ix = o2ToX(inc.oxygen_pct);
              const iy = atmToY(inc.pressure_atm);
              const alignLeft = inc.oxygen_pct > 85 || inc.id === 'mir1997';
              const dy = inc.id === 'apollo1' ? -4 : inc.id === 'apollo13' ? 11 : idx % 2 === 0 ? 12 : -5;
              return (
                <g
                  key={inc.id}
                  transform={`translate(${ix.toFixed(1)},${iy.toFixed(1)})`}
                  className="oxmap-incident-marker"
                  onClick={(e) => {
                    e.stopPropagation();
                    onSelectTarget(inc.oxygen_pct, inc.pressure_atm);
                  }}
                >
                  <polygon points="0,-6 5.5,4.5 -5.5,4.5" fill="rgba(200,100,66,0.28)" stroke="#c86442" strokeWidth="1.4" />
                  <text
                    x={alignLeft ? -9 : 8}
                    y={dy}
                    textAnchor={alignLeft ? 'end' : 'start'}
                    className="oxmap-incident-label"
                  >
                    ⚠ {inc.name}
                  </text>
                </g>
              );
            })}

            {/* Memoized Cloud of Unified Scientific Data Engine Records */}
            <StaticPointCloud
              plottablePoints={plottablePoints}
              matchedPointIds={matchedPointIds}
              exactPointIds={exactPointIds}
              selectedPointId={selectedPointId}
              hoveredPointId={hoveredPointId}
              showMatrixConditions={showMatrixConditions}
              showPlannedMarkers={showPlannedMarkers}
              o2ToX={o2ToX}
              atmToY={atmToY}
              onSelectPoint={onSelectPoint}
              onHoverPoint={onHoverPoint}
            />

            {/* Crosshair Reticle */}
            {targetVisible && (
              <g pointerEvents="none">
                <line x1={MARGIN.left} y1={cyTarget} x2={MARGIN.left + PLOT_W} y2={cyTarget} stroke="rgba(196,209,139,0.35)" strokeDasharray="3 3" />
                <line x1={cxTarget} y1={MARGIN.top} x2={cxTarget} y2={MARGIN.top + PLOT_H} stroke="rgba(196,209,139,0.35)" strokeDasharray="3 3" />
                <circle cx={cxTarget} cy={cyTarget} r={7.5} fill="none" stroke="#c4d18b" strokeWidth={1.8} />
                <circle cx={cxTarget} cy={cyTarget} r={2.2} fill="#c4d18b" />
              </g>
            )}
          </g>

          {/* Plot Frame Border */}
          <rect x={MARGIN.left} y={MARGIN.top} width={PLOT_W} height={PLOT_H} fill="none" stroke="rgba(196,209,139,0.28)" />

          {/* Dedicated Explicit Missing-Pressure Lane (never placed at P=0) */}
          {showMissingLanes && missingPPoints.length > 0 && (
            <g className="oxmap-missing-lane">
              <rect
                x={MARGIN.left}
                y={MARGIN.top + PLOT_H + 24}
                width={PLOT_W}
                height={34}
                fill="rgba(216,178,110,0.06)"
                stroke="rgba(216,178,110,0.32)"
                strokeDasharray="3 3"
              />
              <text x={MARGIN.left + 8} y={MARGIN.top + PLOT_H + 36} className="oxmap-missing-lane-label">
                P NOT REPORTED LANE: {missingPPoints.length} runs w/ O₂ plotted ({reconciliation.missing_pressure_runs_count} missing P incl. {reconciliation.missing_both_axes_count} missing both)
              </text>
              {missingPPoints.map((pt) => {
                if (pt.oxygen_pct === null) return null;
                const mx = o2ToX(pt.oxygen_pct);
                const my = MARGIN.top + PLOT_H + 49;
                const isSel = selectedPointId === pt.point_id;
                return (
                  <circle
                    key={`mp-${pt.point_id}`}
                    cx={mx}
                    cy={my}
                    r={isSel ? 4.5 : 2.8}
                    fill={isSel ? '#e9dfc3' : 'rgba(216,178,110,0.75)'}
                    stroke="#171914"
                    strokeWidth={0.7}
                    className="oxmap-marker"
                    onClick={(e) => {
                      e.stopPropagation();
                      onSelectPoint(pt);
                    }}
                    onMouseEnter={() => onHoverPoint(pt)}
                    onMouseLeave={() => onHoverPoint(null)}
                  />
                );
              })}
            </g>
          )}

          {/* Dedicated Missing-O2 Lane */}
          {showMissingLanes && missingO2Points.length > 0 && (
            <g className="oxmap-missing-lane">
              <rect
                x={MARGIN.left - 62}
                y={MARGIN.top}
                width={18}
                height={PLOT_H}
                fill="rgba(216,178,110,0.06)"
                stroke="rgba(216,178,110,0.3)"
                strokeDasharray="3 3"
              />
              {missingO2Points.map((pt) => {
                if (pt.pressure_atm === null) return null;
                const mx = MARGIN.left - 53;
                const my = atmToY(pt.pressure_atm);
                if (my < MARGIN.top || my > MARGIN.top + PLOT_H) return null;
                const isSel = selectedPointId === pt.point_id;
                return (
                  <circle
                    key={`mo2-${pt.point_id}`}
                    cx={mx}
                    cy={my}
                    r={isSel ? 4.5 : 3.1}
                    fill={isSel ? '#e9dfc3' : '#d8b26e'}
                    stroke="#171914"
                    strokeWidth={0.7}
                    className="oxmap-marker"
                    onClick={(e) => {
                      e.stopPropagation();
                      onSelectPoint(pt);
                    }}
                    onMouseEnter={() => onHoverPoint(pt)}
                    onMouseLeave={() => onHoverPoint(null)}
                  />
                );
              })}
            </g>
          )}

          {/* Axis Labels */}
          <text
            x={MARGIN.left + PLOT_W / 2}
            y={SVG_H - 8}
            textAnchor="middle"
            className="oxmap-axis-title"
          >
            AMBIENT OXYGEN CONCENTRATION (% O₂) · SCROLL WHEEL TO ZOOM · DRAG TO PAN · CLICK TO MOVE TARGET
          </text>
          <text
            transform={`translate(16, ${MARGIN.top + PLOT_H / 2}) rotate(-90)`}
            textAnchor="middle"
            className="oxmap-axis-title"
          >
            TOTAL PRESSURE ({pressureUnit.toUpperCase()})
          </text>
        </svg>
      </div>

      {/* Category & Marker Shape Legend (Reconciled Primary + Matrix/Planned) */}
      <div className="oxmap-legend-bar">
        <span className="oxmap-legend-item">
          <i className="ox-dot ox-dot-exact" /> Exact ({reconciliation.exact_matches_count})
        </span>
        <span className="oxmap-legend-item">
          <i className="ox-dot ox-dot-close" /> Close ({reconciliation.close_matches_count})
        </span>
        <span className="oxmap-legend-item">
          <i className="ox-dot ox-dot-ntrs" /> NTRS &amp; Partial (O₂-only {reconciliation.o2_only_matches_count} · P-only {reconciliation.pressure_only_matches_count})
        </span>
        <span className="oxmap-legend-item">
          <i className="ox-dot ox-dot-outside" /> Outside Window ({reconciliation.outside_window_count} / {reconciliation.total_pool_runs})
        </span>
        <span className="oxmap-legend-item">
          <i className="ox-square" /> Matrix Summary ({matrixCount})
        </span>
        <span className="oxmap-legend-item">
          <i className="ox-diamond" /> Planned — 0 Flight Data ({plannedCount})
        </span>
        <span className="oxmap-legend-item">
          <i className="ox-ref-pin" /> Habitat Reference
        </span>
        <span className="oxmap-mono-muted">
          2D plotted: {plottablePoints.length} · 1D missing-axis: {missingPPoints.length} P-null + {missingO2Points.length} O₂-null
        </span>
        {missingBothPoints.length > 0 && (
          <button
            type="button"
            className="oxmap-missing-both-pill"
            onClick={() => onSelectPoint(missingBothPoints[0])}
            title="Inspect record(s) missing both O2 and Pressure"
          >
            Missing Both Axes ({missingBothPoints.length}: {missingBothPoints[0].record_id})
          </button>
        )}
      </div>

      <div className="oxmap-scatter-foot">
        <span>
          Crosshair Target: <strong>{targetO2.toFixed(1)}% O₂</strong> ·{' '}
          <strong>{formatPressureValue(targetAtm, pressureUnit)}</strong> ({atmToPsi(targetAtm).toFixed(1)} psi /{' '}
          {atmToKpa(targetAtm).toFixed(1)} kPa) · Ref{' '}
          <span className="oxmap-mono-muted">1 atm = {ATM_TO_PSI} psi = {ATM_TO_KPA} kPa</span>
        </span>
      </div>
    </div>
  );
}
