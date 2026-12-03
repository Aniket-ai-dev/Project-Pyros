'use client';

import React, { useEffect, useState } from 'react';
import type { EvidenceAnalysisResult } from '@/lib/oxygenEvidenceMap';

interface EvidenceAIAssistantProps {
  isOpen: boolean;
  onClose: () => void;
  analysis: EvidenceAnalysisResult;
  onAsk: (question: string) => Promise<{
    answer: string;
    sources: string[];
    mode: string;
    verdict: string;
    limitations: string[];
    isOnline?: boolean;
  }>;
}

const EXAMPLE_QUESTIONS = [
  'What experimental evidence exists for fire safety at these oxygen and pressure conditions?',
  'Have solid materials been tested under these conditions?',
  "What does NASA's FLEX research tell us about microgravity combustion?",
  'Which experiments are closest to the selected conditions?',
  'What evidence gaps exist for lunar habitats?',
];

export default function EvidenceAIAssistant({
  isOpen,
  onClose,
  analysis,
  onAsk,
}: EvidenceAIAssistantProps) {
  const [question, setQuestion] = useState(
    `What experimental evidence exists for fire safety at ${analysis.target.o2_pct.toFixed(0)}% oxygen and ${analysis.target.pressure_psi.toFixed(1)} psi?`
  );
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [response, setResponse] = useState<{
    answer: string;
    sources: string[];
    mode: string;
    verdict: string;
    limitations: string[];
    isOnline?: boolean;
  } | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    setQuestion(
      analysis.target.preset_label
        ? `What experimental evidence exists for ${analysis.target.preset_label} conditions (${analysis.target.o2_pct.toFixed(0)}% O₂, ${analysis.target.pressure_psi.toFixed(1)} psi)?`
        : `What experimental evidence exists for ${analysis.target.o2_pct.toFixed(0)}% O₂ at ${analysis.target.pressure_atm.toFixed(2)} atm (${analysis.target.pressure_psi.toFixed(1)} psi)?`
    );
  }, [
    isOpen,
    analysis.target.o2_pct,
    analysis.target.pressure_atm,
    analysis.target.pressure_psi,
    analysis.target.preset_label,
  ]);

  useEffect(() => {
    if (!isOpen) return;
    const onEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onEsc);
    return () => window.removeEventListener('keydown', onEsc);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const submitQuestion = async (qText: string) => {
    const trimmed = qText.trim();
    if (!trimmed) return;
    setQuestion(trimmed);
    setLoading(true);
    setError(null);
    try {
      const res = await onAsk(trimmed);
      setResponse(res);
    } catch (err: any) {
      setError(err?.message || 'Unable to evaluate scientific query.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="oxmap-ai-overlay" role="dialog" aria-modal="true" aria-label="Evidence Map AI Research Assistant">
      <div className="oxmap-ai-modal">
        <div className="hud-terminal-notch" aria-hidden="true" />
        <div className="oxmap-ai-head">
          <div>
            <span className="oxmap-ai-kicker">EVIDENCE-GROUNDED RESEARCH ASSISTANT</span>
            <h3>Ask AI About Selected Atmosphere Conditions</h3>
          </div>
          <button type="button" className="oxmap-ai-close" onClick={onClose} aria-label="Close AI assistant">
            ×
          </button>
        </div>

        {/* Exact Condition Context Strip */}
        <div className="oxmap-ai-context">
          <span>
            <strong>Target:</strong> {analysis.target.o2_pct.toFixed(1)}% O₂ ·{' '}
            {analysis.target.pressure_atm.toFixed(3)} atm ({analysis.target.pressure_psi.toFixed(1)} psi /{' '}
            {analysis.target.pressure_kpa.toFixed(1)} kPa) · {analysis.target.gravity_g.toFixed(3)}g
          </span>
          {analysis.target.preset_label && (
            <span>
              <strong>Preset:</strong> {analysis.target.preset_label}
            </span>
          )}
          <span>
            <strong>Classification:</strong> {analysis.verdict.classification}
          </span>
          <span>
            <strong>Runs in Box:</strong> {analysis.verdict.executed_in_box_count} (exact{' '}
            {analysis.verdict.exact_matches_count}) · <strong>Planned:</strong>{' '}
            {analysis.verdict.planned_in_box_count}
          </span>
        </div>

        {/* Example Prompts */}
        <div className="oxmap-ai-chips">
          {EXAMPLE_QUESTIONS.map((q) => (
            <button
              key={q}
              type="button"
              className="oxmap-ai-chip"
              onClick={() => submitQuestion(q)}
              disabled={loading}
            >
              {q}
            </button>
          ))}
        </div>

        {/* Question Form */}
        <form
          className="oxmap-ai-form"
          onSubmit={(e) => {
            e.preventDefault();
            submitQuestion(question);
          }}
        >
          <input
            type="text"
            className="oxmap-ai-input"
            value={question}
            onChange={(e) => setQuestion(e.target.value)}
            placeholder="Ask about experimental coverage, solid materials, nearest tests, or gaps..."
            aria-label="Research question"
          />
          <button type="submit" className="oxmap-ai-submit" disabled={loading || !question.trim()}>
            {loading ? 'Analyzing...' : 'Ask AI'}
          </button>
        </form>

        {/* Response Output */}
        <div className="oxmap-ai-body">
          {loading && (
            <div className="oxmap-ai-status">
              Retrieving matching NASA PSI flight conditions, nearest neighbors, and evidence limitations...
            </div>
          )}

          {error && <div className="oxmap-ai-error">{error}</div>}

          {!loading && !error && response && (
            <div className="oxmap-ai-answer-wrap">
              <div className="oxmap-ai-meta-row">
                <span className="oxmap-ai-mode-badge">
                  {response.mode === 'llm_grounded'
                    ? 'LIVE LLM + VERIFIED PSI RECORDS'
                    : 'DETERMINISTIC GROUNDED SYNTHESIS'}
                </span>
                {response.sources.length > 0 && (
                  <span className="oxmap-ai-sources">
                    Citations: {response.sources.join(', ')}
                  </span>
                )}
              </div>
              <pre className="oxmap-ai-answer-pre">{response.answer}</pre>
            </div>
          )}

          {!loading && !error && !response && (
            <div className="oxmap-ai-placeholder">
              Select a prompt above or submit your question. Answers are constrained strictly to verified NASA PSI records retrieved for the active crosshair and tolerance box.
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
