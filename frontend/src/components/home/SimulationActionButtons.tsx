'use client';

import React from 'react';
import Link from 'next/link';

interface SimulationActionButtonsProps {
  href: string;
  launchLabel: string;
  onOpenArchive: () => void;
}

export default function SimulationActionButtons({
  href,
  launchLabel,
  onOpenArchive,
}: SimulationActionButtonsProps) {
  return (
    <div className="term-action-row">
      <Link href={href} className="term-btn-launch">
        <span>{launchLabel}</span>
        <svg
          width="16"
          height="16"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2.2"
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden="true"
        >
          <line x1="4" y1="12" x2="20" y2="12" />
          <polyline points="14 6 20 12 14 18" />
        </svg>
      </Link>

      <button
        type="button"
        className="term-btn-archive"
        onClick={onOpenArchive}
      >
        <svg
          width="15"
          height="15"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.75"
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden="true"
        >
          <path d="M3 6a2 2 0 0 1 2-2h4.5l2 2H19a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V6z" />
        </svg>
        <span>Browse Flight Archive</span>
      </button>
    </div>
  );
}
