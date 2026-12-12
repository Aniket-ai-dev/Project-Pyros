'use client';

import React, { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { useOptionalGuide } from '../guide/GuideProvider';
import SupersonicLaunchLoader from '../views/SupersonicLaunchLoader';
import MissionHeader, { type BackendHealthStatus } from './MissionHeader';
import NasaSourcesModal from './NasaSourcesModal';
import EnvironmentStatistics from './EnvironmentStatistics';
import EnvironmentSelector from './EnvironmentSelector';
import SelectedEnvironmentPanel from './SelectedEnvironmentPanel';
import { DEFAULT_ENV_ID, ENVIRONMENTS, type EnvironmentSpec } from './environmentData';
import './home-terminal.css';

interface HomeDashboardProps {
  fontClassName?: string;
}

interface DataServiceLike {
  checkHealth: () => Promise<boolean>;
}

interface ExplorerLike {
  open: () => Promise<void> | void;
  closeAll?: () => void;
  destroy?: () => void;
}

interface AuditLike {
  open: () => Promise<void> | void;
  close?: () => void;
}

export default function HomeDashboard({ fontClassName = '' }: HomeDashboardProps) {
  const router = useRouter();
  const guide = useOptionalGuide();
  const [selectedId, setSelectedId] = useState<EnvironmentSpec['id']>(DEFAULT_ENV_ID);
  const [backendStatus, setBackendStatus] = useState<BackendHealthStatus>('checking');
  const [showIntro, setShowIntro] = useState(true);
  const [sourcesOpen, setSourcesOpen] = useState(false);

  const dataServiceRef = useRef<DataServiceLike | null>(null);
  const explorerRef = useRef<ExplorerLike | null>(null);
  const auditRef = useRef<AuditLike | null>(null);
  const initPromiseRef = useRef<Promise<void> | null>(null);

  const activeEnv = ENVIRONMENTS.find((env) => env.id === selectedId) || ENVIRONMENTS[0];

  useLayoutEffect(() => {
    try {
      if (window.sessionStorage.getItem('pyros_intro_seen') === '1') {
        setShowIntro(false);
      }
    } catch {
      // Ignore sessionStorage restrictions
    }
  }, []);

  const setOnboardingBlocked = guide?.setOnboardingBlocked;
  useLayoutEffect(() => {
    setOnboardingBlocked?.(showIntro);
    return () => {
      setOnboardingBlocked?.(false);
    };
  }, [setOnboardingBlocked, showIntro]);

  const handleIntroComplete = useCallback(() => {
    try {
      window.sessionStorage.setItem('pyros_intro_seen', '1');
    } catch {
      // Ignore sessionStorage restrictions
    }
    setShowIntro(false);
  }, []);

  useEffect(() => {
    let mounted = true;

    const initServices = async () => {
      try {
        const [{ NASADataService }, { InvestigationExplorer, queuePendingStationLaunch }, { CriteriaAuditModal }] =
          await Promise.all([
            import('../../services/NASADataService.js'),
            import('../../ui/InvestigationExplorer.js'),
            import('../../ui/CriteriaAuditModal.js'),
          ]);

        if (!mounted) return;

        const dataService = new NASADataService();
        dataServiceRef.current = dataService;
        explorerRef.current = new InvestigationExplorer(dataService, null, null, null, {
          supportsDocking: false,
          onLaunchInStation: (simConfig: { investigationId: string; rowIndex: number }) => {
            queuePendingStationLaunch(simConfig);
            explorerRef.current?.closeAll?.();
            router.push('/station');
          },
        });
        auditRef.current = new CriteriaAuditModal(dataService);

        const online = await dataService.checkHealth();
        if (mounted) {
          setBackendStatus(online ? 'online' : 'fallback');
        }
      } catch {
        if (mounted) {
          setBackendStatus('fallback');
        }
      }
    };

    initPromiseRef.current = initServices();

    return () => {
      mounted = false;
      try {
        explorerRef.current?.destroy?.();
      } catch {
        // Ignore cleanup errors during route change
      }
      try {
        auditRef.current?.close?.();
      } catch {
        // Ignore cleanup errors during route change
      }
      ['nasa-explorer-modal', 'nasa-detail-modal', 'criteria-audit-modal'].forEach((id) => {
        document.getElementById(id)?.remove();
      });
    };
  }, []);

  const handleRecheckBackend = useCallback(async () => {
    setBackendStatus('checking');
    if (initPromiseRef.current) {
      await initPromiseRef.current;
    }
    try {
      const online = await dataServiceRef.current?.checkHealth();
      setBackendStatus(online ? 'online' : 'fallback');
    } catch {
      setBackendStatus('fallback');
    }
  }, []);

  const handleOpenArchive = useCallback(async () => {
    if (initPromiseRef.current && !explorerRef.current) {
      await initPromiseRef.current;
    }
    await explorerRef.current?.open();
  }, []);

  const handleOpenScienceMissions = useCallback(async () => {
    if (initPromiseRef.current && !auditRef.current) {
      await initPromiseRef.current;
    }
    await auditRef.current?.open();
  }, []);

  // Optional 1-5 environment selection hotkeys when no modal/input has focus
  useEffect(() => {
    const handleGlobalKey = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
      if (e.metaKey || e.ctrlKey || e.altKey) return;

      const explorerOpen = !document
        .getElementById('nasa-explorer-modal')
        ?.classList.contains('hidden');
      const auditOpen = !document
        .getElementById('criteria-audit-modal')
        ?.classList.contains('hidden');
      const guideOpen = Boolean(
        document.getElementById('pyros-guide-hub') ||
          document.getElementById('pyros-spotlight-tour'),
      );
      if (explorerOpen || auditOpen || sourcesOpen || guideOpen) return;

      const idx = parseInt(e.key, 10) - 1;
      if (idx >= 0 && idx < ENVIRONMENTS.length) {
        setSelectedId(ENVIRONMENTS[idx].id);
      }
    };

    window.addEventListener('keydown', handleGlobalKey);
    return () => window.removeEventListener('keydown', handleGlobalKey);
  }, [sourcesOpen]);

  return (
    <>
      {showIntro && (
        <SupersonicLaunchLoader isVisible={showIntro} onComplete={handleIntroComplete} />
      )}

      <div className={`pyros-terminal-root ${fontClassName}`.trim()}>
        <div className="pyros-terminal-paper-grain" aria-hidden="true" />

        <div className="pyros-terminal-frame">
          <MissionHeader
            backendStatus={backendStatus}
            onRecheckBackend={handleRecheckBackend}
            onOpenScienceMissions={handleOpenScienceMissions}
            onOpenSources={() => setSourcesOpen(true)}
          />

          <main className="term-main">
            <EnvironmentStatistics />

            <section className="term-dashboard-grid" aria-label="Simulation control dashboard">
              <EnvironmentSelector
                environments={ENVIRONMENTS}
                selectedId={activeEnv.id}
                onSelect={setSelectedId}
              />

              <SelectedEnvironmentPanel
                env={activeEnv}
                onOpenArchive={handleOpenArchive}
              />
            </section>
          </main>
        </div>
      </div>

      <NasaSourcesModal
        isOpen={sourcesOpen}
        onClose={() => setSourcesOpen(false)}
        onOpenArchive={handleOpenArchive}
      />
    </>
  );
}
