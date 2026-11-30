'use client';

import React, { useEffect, useRef } from 'react';

export default function FlameSolverPreview() {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const containerRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    const container = containerRef.current;
    if (!canvas || !container) return;

    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const reducedMotionQuery = window.matchMedia('(prefers-reduced-motion: reduce)');
    let prefersReducedMotion = reducedMotionQuery.matches;
    const onMotionChange = (e: MediaQueryListEvent) => {
      prefersReducedMotion = e.matches;
    };
    reducedMotionQuery.addEventListener?.('change', onMotionChange);

    let rafId: number | null = null;
    let width = 340;
    let height = 320;

    const updateSize = () => {
      const rect = container.getBoundingClientRect();
      width = Math.max(220, Math.round(rect.width));
      height = Math.max(170, Math.round(rect.height));
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.round(width * dpr);
      canvas.height = Math.round(height * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };

    updateSize();
    const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(updateSize) : null;
    ro?.observe(container);

    const drawBurnerNozzle = (cx: number, topY: number, baseH: number, bodyW: number) => {
      // Burner upper stem
      const stemW = bodyW * 0.62;
      const stemH = baseH * 0.42;
      const stemGrad = ctx.createLinearGradient(cx - stemW / 2, topY, cx + stemW / 2, topY);
      stemGrad.addColorStop(0, '#232721');
      stemGrad.addColorStop(0.35, '#596055');
      stemGrad.addColorStop(0.7, '#343931');
      stemGrad.addColorStop(1, '#1d201b');
      ctx.fillStyle = stemGrad;
      ctx.fillRect(cx - stemW / 2, topY, stemW, stemH);

      // Collar ring
      ctx.fillStyle = '#687064';
      ctx.fillRect(cx - bodyW * 0.48, topY + stemH - 2, bodyW * 0.96, 4);

      // Lower housing cylinder
      const bodyGrad = ctx.createLinearGradient(cx - bodyW / 2, topY + stemH, cx + bodyW / 2, topY + stemH);
      bodyGrad.addColorStop(0, '#1c1f1a');
      bodyGrad.addColorStop(0.3, '#4b5247');
      bodyGrad.addColorStop(0.75, '#2b2f28');
      bodyGrad.addColorStop(1, '#161814');
      ctx.fillStyle = bodyGrad;
      ctx.fillRect(cx - bodyW / 2, topY + stemH + 2, bodyW, baseH - stemH - 6);

      // Stepped base pedestal
      const footW = bodyW * 1.48;
      ctx.fillStyle = '#333830';
      ctx.fillRect(cx - footW / 2, topY + baseH - 6, footW, 6);

      // Subtle rim stroke
      ctx.strokeStyle = 'rgba(196, 209, 139, 0.34)';
      ctx.lineWidth = 1;
      ctx.strokeRect(cx - stemW / 2, topY, stemW, stemH);
      ctx.strokeRect(cx - bodyW / 2, topY + stemH + 2, bodyW, baseH - stemH - 8);
      ctx.strokeRect(cx - footW / 2, topY + baseH - 6, footW, 6);
    };

    const drawFrame = (tSec: number) => {
      ctx.clearRect(0, 0, width, height);

      const pulse = prefersReducedMotion ? 0 : Math.sin(tSec * 2.1);
      const shimmerA = prefersReducedMotion ? 0 : Math.sin(tSec * 5.2);
      const shimmerB = prefersReducedMotion ? 0 : Math.cos(tSec * 8.4);

      // Coordinates matching reference layout
      const leftX = width * 0.305;
      const sphereY = height * 0.545;
      const outerGuideR = Math.min(width, height) * 0.145;
      const midGuideR = outerGuideR * 0.68;

      const rightX = width * 0.745;
      const plumeBaseY = height * 0.735;
      const plumeHeight = height * 0.45;
      const plumeMaxW = Math.min(width * 0.175, 64);

      // ------------------------------------------------------------------
      // LEFT: 0.00g SPHERE (Isotropic diffusion flame + cyan guide rings)
      // ------------------------------------------------------------------
      ctx.save();

      // Faint blue outer halo
      const haloR = outerGuideR * (1.02 + pulse * 0.03);
      const sphereHalo = ctx.createRadialGradient(leftX, sphereY, 2, leftX, sphereY, haloR);
      sphereHalo.addColorStop(0, 'rgba(56, 189, 248, 0.34)');
      sphereHalo.addColorStop(0.45, 'rgba(37, 150, 215, 0.18)');
      sphereHalo.addColorStop(1, 'rgba(12, 14, 10, 0)');
      ctx.fillStyle = sphereHalo;
      ctx.beginPath();
      ctx.arc(leftX, sphereY, haloR, 0, Math.PI * 2);
      ctx.fill();

      // Concentric dashed measurement guide circles
      ctx.strokeStyle = `rgba(78, 184, 224, ${0.58 + pulse * 0.1})`;
      ctx.lineWidth = 1.1;
      ctx.setLineDash([5, 4]);
      ctx.beginPath();
      ctx.arc(leftX, sphereY, outerGuideR + pulse * 1.4, 0, Math.PI * 2);
      ctx.stroke();

      ctx.strokeStyle = 'rgba(78, 184, 224, 0.42)';
      ctx.setLineDash([3, 3]);
      ctx.beginPath();
      ctx.arc(leftX, sphereY, midGuideR, 0, Math.PI * 2);
      ctx.stroke();

      // Axis crosshairs through sphere center
      ctx.setLineDash([]);
      ctx.strokeStyle = 'rgba(78, 184, 224, 0.3)';
      ctx.lineWidth = 0.9;
      ctx.beginPath();
      ctx.moveTo(leftX - outerGuideR * 1.32, sphereY);
      ctx.lineTo(leftX + outerGuideR * 1.32, sphereY);
      ctx.moveTo(leftX, sphereY - outerGuideR * 1.32);
      ctx.lineTo(leftX, sphereY + outerGuideR * 1.25);
      ctx.stroke();

      // Spherical diffusion flame body
      const flameR = midGuideR * (0.72 + pulse * 0.025);
      const diffGrad = ctx.createRadialGradient(leftX, sphereY - 2, 1, leftX, sphereY, flameR);
      diffGrad.addColorStop(0, 'rgba(255, 246, 204, 0.95)');
      diffGrad.addColorStop(0.28, 'rgba(125, 211, 252, 0.88)');
      diffGrad.addColorStop(0.7, 'rgba(37, 150, 215, 0.45)');
      diffGrad.addColorStop(1, 'rgba(14, 116, 144, 0.0)');
      ctx.fillStyle = diffGrad;
      ctx.beginPath();
      ctx.arc(leftX, sphereY - 1, flameR, 0, Math.PI * 2);
      ctx.fill();

      // Left burner nozzle
      drawBurnerNozzle(leftX, sphereY + flameR * 0.35, height * 0.22, 22);
      ctx.restore();

      // ------------------------------------------------------------------
      // RIGHT: 1.00g PLUME (Buoyant yellow/orange/white/cyan teardrop)
      // ------------------------------------------------------------------
      ctx.save();
      const tipShiftX = shimmerA * 1.6 + shimmerB * 0.9;
      const tipY = plumeBaseY - plumeHeight * (1 + shimmerA * 0.018);

      // Soft ambient fire glow
      const plumeGlow = ctx.createRadialGradient(
        rightX,
        plumeBaseY - plumeHeight * 0.44,
        4,
        rightX,
        plumeBaseY - plumeHeight * 0.44,
        plumeHeight * 0.72
      );
      plumeGlow.addColorStop(0, 'rgba(251, 191, 36, 0.26)');
      plumeGlow.addColorStop(0.55, 'rgba(234, 88, 12, 0.1)');
      plumeGlow.addColorStop(1, 'rgba(12, 14, 10, 0)');
      ctx.fillStyle = plumeGlow;
      ctx.beginPath();
      ctx.arc(rightX, plumeBaseY - plumeHeight * 0.44, plumeHeight * 0.72, 0, Math.PI * 2);
      ctx.fill();

      // Outer luminous orange-yellow flame envelope
      const outerGrad = ctx.createLinearGradient(rightX, plumeBaseY, rightX, tipY);
      outerGrad.addColorStop(0, 'rgba(56, 189, 248, 0.88)');
      outerGrad.addColorStop(0.16, 'rgba(245, 158, 11, 0.95)');
      outerGrad.addColorStop(0.55, 'rgba(250, 204, 21, 0.95)');
      outerGrad.addColorStop(0.85, 'rgba(234, 88, 12, 0.85)');
      outerGrad.addColorStop(1, 'rgba(234, 88, 12, 0.0)');

      ctx.fillStyle = outerGrad;
      ctx.beginPath();
      ctx.moveTo(rightX, plumeBaseY + 2);
      ctx.bezierCurveTo(
        rightX - plumeMaxW * 0.86,
        plumeBaseY - plumeHeight * 0.14,
        rightX - plumeMaxW * 0.66,
        plumeBaseY - plumeHeight * 0.58,
        rightX + tipShiftX,
        tipY
      );
      ctx.bezierCurveTo(
        rightX + plumeMaxW * 0.66,
        plumeBaseY - plumeHeight * 0.58,
        rightX + plumeMaxW * 0.86,
        plumeBaseY - plumeHeight * 0.14,
        rightX,
        plumeBaseY + 2
      );
      ctx.closePath();
      ctx.fill();

      // Bright incandescent inner core
      const coreTipY = tipY + plumeHeight * 0.22;
      const coreW = plumeMaxW * 0.46;
      const coreGrad = ctx.createLinearGradient(rightX, plumeBaseY - 4, rightX, coreTipY);
      coreGrad.addColorStop(0, 'rgba(125, 211, 252, 0.92)');
      coreGrad.addColorStop(0.24, 'rgba(254, 249, 195, 0.96)');
      coreGrad.addColorStop(0.75, 'rgba(253, 224, 71, 0.92)');
      coreGrad.addColorStop(1, 'rgba(251, 146, 60, 0.1)');

      ctx.fillStyle = coreGrad;
      ctx.beginPath();
      ctx.moveTo(rightX, plumeBaseY - 2);
      ctx.bezierCurveTo(
        rightX - coreW,
        plumeBaseY - plumeHeight * 0.16,
        rightX - coreW * 0.72,
        plumeBaseY - plumeHeight * 0.48,
        rightX + tipShiftX * 0.65,
        coreTipY
      );
      ctx.bezierCurveTo(
        rightX + coreW * 0.72,
        plumeBaseY - plumeHeight * 0.48,
        rightX + coreW,
        plumeBaseY - plumeHeight * 0.16,
        rightX,
        plumeBaseY - 2
      );
      ctx.closePath();
      ctx.fill();

      // Lower cyan CH* radical collar around burner lip
      const cyanSkirt = ctx.createRadialGradient(rightX, plumeBaseY - 4, 2, rightX, plumeBaseY - 4, plumeMaxW * 0.56);
      cyanSkirt.addColorStop(0, 'rgba(186, 230, 253, 0.95)');
      cyanSkirt.addColorStop(0.55, 'rgba(56, 189, 248, 0.72)');
      cyanSkirt.addColorStop(1, 'rgba(56, 189, 248, 0)');
      ctx.fillStyle = cyanSkirt;
      ctx.beginPath();
      ctx.ellipse(rightX, plumeBaseY - 5, plumeMaxW * 0.5, 16, 0, 0, Math.PI * 2);
      ctx.fill();

      // Right burner nozzle
      drawBurnerNozzle(rightX, plumeBaseY + 1, height * 0.16, 26);

      // Tiny crosshair spark above plume apex (matching reference)
      const markerY = tipY - 12;
      ctx.strokeStyle = '#fbbf24';
      ctx.lineWidth = 1.1;
      ctx.beginPath();
      ctx.moveTo(rightX - 5, markerY);
      ctx.lineTo(rightX + 5, markerY);
      ctx.moveTo(rightX, markerY - 5);
      ctx.lineTo(rightX, markerY + 5);
      ctx.stroke();

      ctx.restore();

      // Labels & equation annotations
      ctx.save();
      const labelFontSize = height < 230 ? 10.5 : 12;
      ctx.textAlign = 'center';
      ctx.font = `500 ${labelFontSize}px "IBM Plex Mono", monospace`;

      // Left label
      ctx.fillStyle = '#e5dec6';
      ctx.fillText('0.00g sphere', leftX, Math.max(18, sphereY - outerGuideR - 14));

      // Right label
      ctx.fillStyle = '#e8b968';
      ctx.fillText('1.00g plume', rightX, Math.max(20, tipY - 20));

      // Equation readout
      ctx.textAlign = 'left';
      ctx.fillStyle = '#cfc8b0';
      ctx.font = `500 ${height < 230 ? 10 : 11.5}px "IBM Plex Mono", monospace`;
      ctx.fillText('Gr = g·beta·dT·L^3 / nu^2', width * 0.12, height * 0.905);

      ctx.restore();
    };

    const tick = (nowMs: number) => {
      drawFrame(nowMs * 0.001);
      if (!prefersReducedMotion) {
        rafId = requestAnimationFrame(tick);
      }
    };

    drawFrame(0);
    if (!prefersReducedMotion) {
      rafId = requestAnimationFrame(tick);
    }

    return () => {
      if (rafId !== null) cancelAnimationFrame(rafId);
      ro?.disconnect();
      reducedMotionQuery.removeEventListener?.('change', onMotionChange);
    };
  }, []);

  return (
    <div ref={containerRef} className="term-viz-canvas-layer" aria-label="Multi-gravity flame scaling comparison: 0.00g sphere vs 1.00g plume">
      <canvas
        ref={canvasRef}
        style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', display: 'block' }}
      />
    </div>
  );
}
