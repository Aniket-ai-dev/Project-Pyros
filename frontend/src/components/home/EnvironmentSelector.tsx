'use client';

import React from 'react';
import EnvironmentCard from './EnvironmentCard';
import type { EnvironmentSpec } from './environmentData';

interface EnvironmentSelectorProps {
  environments: EnvironmentSpec[];
  selectedId: EnvironmentSpec['id'];
  onSelect: (id: EnvironmentSpec['id']) => void;
}

export default function EnvironmentSelector({
  environments,
  selectedId,
  onSelect,
}: EnvironmentSelectorProps) {
  const handleKeyDown = (e: React.KeyboardEvent<HTMLButtonElement>, idx: number) => {
    if (e.key === 'ArrowDown' || e.key === 'ArrowRight') {
      e.preventDefault();
      const next = environments[(idx + 1) % environments.length];
      onSelect(next.id);
    } else if (e.key === 'ArrowUp' || e.key === 'ArrowLeft') {
      e.preventDefault();
      const prev = environments[(idx - 1 + environments.length) % environments.length];
      onSelect(prev.id);
    }
  };

  return (
    <aside className="term-dark-surface term-selector-panel" aria-label="Simulation environments">
      <div className="term-env-list" role="tablist" aria-orientation="vertical">
        {environments.map((env, idx) => (
          <EnvironmentCard
            key={env.id}
            env={env}
            active={env.id === selectedId}
            onSelect={() => onSelect(env.id)}
            onKeyDown={(e) => handleKeyDown(e, idx)}
          />
        ))}
      </div>

      <div className="term-selector-footer">
        <div className="term-footer-brand">
          <img
            src="/nasa.png"
            alt="NASA Space Apps Challenge"
            width={112}
            height={44}
            className="term-footer-spaceapps-img"
          />
          <span className="term-footer-sep" aria-hidden="true" />
          <span className="term-footer-label-sub">2026 // PSI</span>
        </div>
        <div className="term-footer-stripes" aria-hidden="true" />
      </div>
    </aside>
  );
}
