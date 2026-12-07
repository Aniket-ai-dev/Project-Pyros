'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import {
  CURATED_FLIGHT_NTRS_CITATIONS,
  NASA_OFFICIAL_RESOURCES,
} from '@/lib/physicsRegistry';
import './nasa-sources-modal.css';

interface NasaSourcesModalProps {
  isOpen: boolean;
  onClose: () => void;
  onOpenArchive?: () => void;
}

type SourcesViewMode = 'all' | 'sources' | 'citations';

export default function NasaSourcesModal({
  isOpen,
  onClose,
  onOpenArchive,
}: NasaSourcesModalProps) {
  const [viewMode, setViewMode] = useState<SourcesViewMode>('all');
  const [query, setQuery] = useState('');
  const closeBtnRef = useRef<HTMLButtonElement | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    closeBtnRef.current?.focus({ preventScroll: true });

    return () => {
      window.removeEventListener('keydown', onKeyDown);
      document.body.style.overflow = prevOverflow;
    };
  }, [isOpen, onClose]);

  const normalizedQuery = query.trim().toLowerCase();

  const filteredResources = useMemo(() => {
    if (!normalizedQuery) return NASA_OFFICIAL_RESOURCES;
    return NASA_OFFICIAL_RESOURCES.filter((src) =>
      [
        src.title,
        src.short_label,
        src.category,
        src.document_identifier,
        src.author_or_organization,
        src.used_for_in_pyros,
        src.supported_claim,
        src.canonical_url,
        ...src.related_campaigns,
      ]
        .join(' ')
        .toLowerCase()
        .includes(normalizedQuery)
    );
  }, [normalizedQuery]);

  const filteredCitations = useMemo(() => {
    if (!normalizedQuery) return CURATED_FLIGHT_NTRS_CITATIONS;
    return CURATED_FLIGHT_NTRS_CITATIONS.filter((item) =>
      [
        item.title,
        item.campaign_group,
        item.document_identifier,
        item.organization,
        item.summary,
        item.key_metrics,
        item.canonical_url,
      ]
        .join(' ')
        .toLowerCase()
        .includes(normalizedQuery)
    );
  }, [normalizedQuery]);

  if (!isOpen) return null;

  const showResources = viewMode === 'all' || viewMode === 'sources';
  const showCitations = viewMode === 'all' || viewMode === 'citations';
  const noMatches =
    (!showResources || filteredResources.length === 0) &&
    (!showCitations || filteredCitations.length === 0);

  return (
    <div
      className="pyros-sources-overlay"
      role="dialog"
      aria-modal="true"
      aria-labelledby="nasa-sources-modal-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="pyros-sources-card">
        <div className="pyros-sources-header">
          <div>
            <span className="pyros-sources-eyebrow">
              PROJECT DATA VALIDATION · {NASA_OFFICIAL_RESOURCES.length} OFFICIAL NASA SOURCES ·{' '}
              {CURATED_FLIGHT_NTRS_CITATIONS.length} FLIGHT CITATIONS
            </span>
            <h2 id="nasa-sources-modal-title" className="pyros-sources-title">
              NASA Dataset Links &amp; Official Sources
            </h2>
          </div>
          <button
            ref={closeBtnRef}
            type="button"
            className="pyros-sources-close"
            onClick={onClose}
            aria-label="Close NASA sources modal"
          >
            ×
          </button>
        </div>

        <div className="pyros-sources-toolbar">
          <div className="pyros-sources-tabs" role="tablist" aria-label="Filter source lists">
            <button
              type="button"
              role="tab"
              aria-selected={viewMode === 'all'}
              className={`pyros-sources-tab ${viewMode === 'all' ? 'active' : ''}`}
              onClick={() => setViewMode('all')}
            >
              All ({NASA_OFFICIAL_RESOURCES.length + CURATED_FLIGHT_NTRS_CITATIONS.length})
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={viewMode === 'sources'}
              className={`pyros-sources-tab ${viewMode === 'sources' ? 'active' : ''}`}
              onClick={() => setViewMode('sources')}
            >
              NASA Portals &amp; Standards ({NASA_OFFICIAL_RESOURCES.length})
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={viewMode === 'citations'}
              className={`pyros-sources-tab ${viewMode === 'citations' ? 'active' : ''}`}
              onClick={() => setViewMode('citations')}
            >
              Flight Citations ({CURATED_FLIGHT_NTRS_CITATIONS.length})
            </button>
          </div>

          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search PSI, NTRS, Saffire, 6001B, Spinoff..."
            aria-label="Search NASA datasets and sources"
            className="pyros-sources-search"
          />
        </div>

        <div className="pyros-sources-body">
          {noMatches && (
            <div className="pyros-sources-empty">
              No NASA datasets or sources match &ldquo;{query}&rdquo;.
            </div>
          )}

          {showResources && filteredResources.length > 0 && (
            <section aria-label="Official NASA data sources and standards">
              <div className="pyros-sources-section-head">
                <h3>Official NASA Repositories, Standards &amp; Flight Pages</h3>
                <span className="pyros-sources-section-count">
                  {filteredResources.length} of {NASA_OFFICIAL_RESOURCES.length} shown
                </span>
              </div>

              <div className="pyros-sources-grid">
                {filteredResources.map((src) => (
                  <article key={src.citation_id} className="pyros-source-item">
                    <div className="pyros-source-top">
                      <span className="pyros-source-badge">
                        SOURCE {String(src.source_number).padStart(2, '0')} · {src.category}
                      </span>
                      <span className="pyros-source-doc">{src.document_identifier}</span>
                    </div>

                    <h4 className="pyros-source-title">{src.title}</h4>

                    <p className="pyros-source-meta">
                      <strong>Used in Pyros:</strong> {src.used_for_in_pyros}
                    </p>

                    <p className="pyros-source-claim">{src.supported_claim}</p>

                    <div className="pyros-source-links">
                      <a
                        href={src.canonical_url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="pyros-source-link"
                      >
                        Open {src.short_label} ↗
                      </a>

                      {src.alternate_urls?.map((alt) => (
                        <a
                          key={alt.url}
                          href={alt.url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="pyros-source-link secondary"
                        >
                          {alt.label} ↗
                        </a>
                      ))}

                      {src.spinoff_links?.map((sp) => (
                        <a
                          key={sp.spinoff_id}
                          href={sp.url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="pyros-source-link secondary"
                        >
                          {sp.title} ↗
                        </a>
                      ))}
                    </div>
                  </article>
                ))}
              </div>
            </section>
          )}

          {showCitations && filteredCitations.length > 0 && (
            <section aria-label="NASA NTRS and PSI flight investigation citations">
              <div className="pyros-sources-section-head">
                <h3>Flight Investigation Datasets &amp; NTRS Papers</h3>
                <span className="pyros-sources-section-count">
                  {filteredCitations.length} of {CURATED_FLIGHT_NTRS_CITATIONS.length} shown
                </span>
              </div>

              <div className="pyros-sources-grid">
                {filteredCitations.map((item) => (
                  <article key={item.id} className="pyros-source-item">
                    <div className="pyros-source-top">
                      <span className="pyros-source-badge">{item.campaign_group}</span>
                      <span className="pyros-source-doc">{item.document_identifier}</span>
                    </div>

                    <h4 className="pyros-source-title">{item.title}</h4>

                    <p className="pyros-source-meta">{item.summary}</p>

                    <p className="pyros-source-claim">
                      <strong>Dataset Scope:</strong> {item.key_metrics}
                    </p>

                    <div className="pyros-source-links">
                      <a
                        href={item.canonical_url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="pyros-source-link"
                      >
                        Open Primary Record ↗
                      </a>
                      {item.alternate_url && (
                        <a
                          href={item.alternate_url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="pyros-source-link secondary"
                        >
                          Alternate NASA Link ↗
                        </a>
                      )}
                    </div>
                  </article>
                ))}
              </div>
            </section>
          )}
        </div>

        <div className="pyros-sources-footer">
          <div className="pyros-sources-footer-links">
            <Link
              href="/oxygen-map?tab=sources#nasa-sources"
              className="pyros-sources-action"
              onClick={onClose}
            >
              Interactive Evidence Map →
            </Link>
            <Link
              href="/oxygen-map?tab=std6001#std6001-divergence"
              className="pyros-sources-action"
              onClick={onClose}
            >
              NASA-STD-6001B Matrix →
            </Link>
            {onOpenArchive && (
              <button
                type="button"
                className="pyros-sources-action"
                onClick={() => {
                  onClose();
                  onOpenArchive();
                }}
              >
                Explore 22 Flight Datasets
              </button>
            )}
          </div>

          <button type="button" className="pyros-sources-done" onClick={onClose}>
            Close
          </button>
        </div>
      </div>
    </div>
  );
}
