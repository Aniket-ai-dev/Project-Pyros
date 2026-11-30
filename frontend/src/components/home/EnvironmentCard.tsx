'use client';

import React from 'react';
import type { EnvironmentSpec } from './environmentData';

interface EnvironmentCardProps {
  env: EnvironmentSpec;
  active: boolean;
  onSelect: () => void;
  onKeyDown: (e: React.KeyboardEvent<HTMLButtonElement>) => void;
}

function FlameThumbGlyph() {
  return (
    <svg
      viewBox="0 0 52 52"
      width="52"
      height="52"
      aria-hidden="true"
      style={{ display: 'block', background: '#0b0d09' }}
    >
      <defs>
        <radialGradient id="thumbFlameGlow" cx="50%" cy="54%" r="48%">
          <stop offset="0%" stopColor="#fde047" stopOpacity="0.45" />
          <stop offset="55%" stopColor="#ea580c" stopOpacity="0.18" />
          <stop offset="100%" stopColor="#0b0d09" stopOpacity="0" />
        </radialGradient>
        <linearGradient id="thumbPlumeOuter" x1="0" y1="1" x2="0" y2="0">
          <stop offset="0%" stopColor="#38bdf8" />
          <stop offset="28%" stopColor="#f59e0b" />
          <stop offset="75%" stopColor="#fde047" />
          <stop offset="100%" stopColor="#ea580c" stopOpacity="0.55" />
        </linearGradient>
      </defs>
      <rect width="52" height="52" fill="#0b0d09" />
      <circle cx="26" cy="27" r="21" fill="url(#thumbFlameGlow)" />
      <path
        d="M26 40 C20 35, 20.5 23, 26 9 C31.5 23, 32 35, 26 40 Z"
        fill="url(#thumbPlumeOuter)"
      />
      <path
        d="M26 38 C23.2 34, 23.5 25, 26 16 C28.5 25, 28.8 34, 26 38 Z"
        fill="#fffbeb"
        opacity="0.92"
      />
      <ellipse cx="26" cy="39" rx="4.2" ry="2.2" fill="#38bdf8" opacity="0.72" />
      <rect x="24" y="40" width="4" height="9" rx="1" fill="#464b42" />
    </svg>
  );
}

export default function EnvironmentCard({
  env,
  active,
  onSelect,
  onKeyDown,
}: EnvironmentCardProps) {
  return (
    <button
      type="button"
      role="tab"
      id={`env-tab-${env.id}`}
      aria-selected={active}
      aria-controls={`env-panel-${env.id}`}
      className={`term-env-card ${active ? 'active' : ''}`}
      onClick={onSelect}
      onKeyDown={onKeyDown}
    >
      <span className="term-env-num">{env.indexLabel}</span>

      <span className="term-env-thumb">
        {env.image ? (
          <img src={env.image} alt={`${env.title} thumbnail`} loading="eager" />
        ) : (
          <FlameThumbGlyph />
        )}
      </span>

      <span className="term-env-meta">
        <span className="term-env-title">{env.title}</span>
        <span className="term-env-desc">{env.shortSubtitle}</span>
      </span>

      <span className="term-env-gravity">{env.gravityBadge}</span>
    </button>
  );
}
