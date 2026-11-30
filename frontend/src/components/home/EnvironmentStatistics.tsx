'use client';

import React from 'react';
import { HOME_STATS } from './environmentData';

export default function EnvironmentStatistics() {
  return (
    <section className="term-intro-bar" aria-label="Environment overview">
      <div className="term-intro-copy">
        <h1 className="term-intro-heading">Select simulation environment</h1>
        <p className="term-intro-desc">
          Inspect 3D spacecraft hardware, planetary atmospheres, electrical fault progression, and
          reduced-gravity flame scaling against empirical NASA datasets.
        </p>
      </div>

      <div className="term-stats-strip" aria-label="Platform capabilities summary">
        {HOME_STATS.map((stat) => (
          <div key={stat.label} className="term-stat-cell">
            <span className="term-stat-value">{stat.value}</span>
            <span className="term-stat-label">{stat.label}</span>
          </div>
        ))}
      </div>
    </section>
  );
}
