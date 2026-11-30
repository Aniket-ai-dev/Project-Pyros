'use client';

import React from 'react';

interface TechnicalFeatureLabelsProps {
  capabilities: [string, string, string];
}

function FeatureIcon({ index }: { index: number }) {
  if (index === 0) {
    return (
      <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round">
        <rect x="3" y="4" width="18" height="16" rx="2" />
        <path d="M8 9h8M8 13h5M8 17h3" />
      </svg>
    );
  }
  if (index === 1) {
    return (
      <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round">
        <circle cx="12" cy="12" r="9" />
        <line x1="12" y1="3" x2="12" y2="21" />
        <line x1="3" y1="12" x2="21" y2="12" />
      </svg>
    );
  }
  return (
    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round">
      <circle cx="12" cy="12" r="8" />
      <path d="M12 12l4-3" />
      <circle cx="12" cy="12" r="1.5" fill="currentColor" stroke="none" />
    </svg>
  );
}

export default function TechnicalFeatureLabels({ capabilities }: TechnicalFeatureLabelsProps) {
  return (
    <div className="term-feature-labels">
      {capabilities.map((cap, idx) => (
        <div key={cap} className="term-feature-chip">
          <span className="term-feature-chip-icon" aria-hidden="true">
            <FeatureIcon index={idx} />
          </span>
          <span>{cap}</span>
        </div>
      ))}
    </div>
  );
}
