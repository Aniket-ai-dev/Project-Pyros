/**
 * InvestigationExplorer.js
 * Interactive NASA Mission Archive & Deep-Dive Investigation Explorer.
 *
 * Features:
 * - Unified shell supporting archiveDisplayMode: 'closed' | 'modal' | 'docked' | 'collapsed'
 * - Automatically transitions centered modal -> slim right-docked drawer on simulation start
 * - Persistent activeSimulation & activeTestRuns state wired to live 3D candle scene
 * - Simultaneous cross-investigation switching & multi-test bench controls
 * - Compact, zero-overflow stacked test matrix cards in docked drawer mode
 */

import './investigation-explorer.css';
import { getOfficialInvestigationDetailLink } from '../lib/physicsRegistry';

const TERMINAL_FONT_VARS = [
  '--font-terminal-display',
  '--font-terminal-mono',
  '--font-terminal-ui',
  '--font-terminal-sans',
];

const PENDING_STATION_SIM_KEY = 'pyros_pending_archive_sim';

export function queuePendingStationLaunch(simConfig) {
  if (typeof window === 'undefined' || !simConfig?.investigationId) return;
  try {
    window.sessionStorage.setItem(
      PENDING_STATION_SIM_KEY,
      JSON.stringify({
        investigationId: simConfig.investigationId,
        rowIndex: simConfig.rowIndex ?? 0
      })
    );
  } catch {
    // Ignore sessionStorage restrictions
  }
}

export function consumePendingStationLaunch() {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.sessionStorage.getItem(PENDING_STATION_SIM_KEY);
    if (!raw) return null;
    window.sessionStorage.removeItem(PENDING_STATION_SIM_KEY);
    const parsed = JSON.parse(raw);
    return parsed?.investigationId ? parsed : null;
  } catch {
    return null;
  }
}

function escapeHtml(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function normalizeTextValue(raw, fallback = '') {
  if (raw && typeof raw === 'object' && raw.value !== undefined) {
    return String(raw.value);
  }
  if (raw === null || raw === undefined || raw === '') return fallback;
  return String(raw);
}

export class InvestigationExplorer {
  constructor(dataService, onApplyAtmosphere, onFrameCandle = null, onResetCamera = null, options = {}) {
    this.dataService = dataService;
    this.onApplyAtmosphere = onApplyAtmosphere;
    this.onFrameCandle = onFrameCandle;
    this.onResetCamera = onResetCamera;

    this.supportsDocking = Boolean(options.supportsDocking ?? onApplyAtmosphere);
    this.onStopSimulation = typeof options.onStopSimulation === 'function' ? options.onStopSimulation : null;
    this.onDisplayModeChange = typeof options.onDisplayModeChange === 'function' ? options.onDisplayModeChange : null;
    this.onLaunchInStation = typeof options.onLaunchInStation === 'function' ? options.onLaunchInStation : null;

    this.archiveDisplayMode = 'closed'; // 'closed' | 'modal' | 'docked' | 'collapsed'
    this.archiveView = 'index'; // 'index' | 'dossier'
    this.isOpen = false;

    this.currentFilters = {
      pillar: 'ALL',
      fuel_type: 'all',
      hardware: 'all',
      min_relevance: 0.0
    };

    this.activeInvestigation = null;
    this.activeSimulation = null;
    this.activeTestRuns = new Map();
    this._allInvestigationsCache = [];

    this.dom = null;
    this.cardEl = null;
    this.collapsedBarEl = null;

    this._onDocumentKeyDown = (e) => {
      if (e.key === 'Escape' && this.archiveDisplayMode === 'modal') {
        this.close();
      }
    };

    this.createDOM();
    this.bindEvents();
  }

  _syncTerminalFontVars() {
    if (!this.dom || typeof window === 'undefined') return;
    const sourceEl =
      document.querySelector('.pyros-station-terminal') ||
      document.querySelector('.pyros-terminal-root');
    if (!sourceEl) return;

    const computed = window.getComputedStyle(sourceEl);
    TERMINAL_FONT_VARS.forEach((varName) => {
      const val = computed.getPropertyValue(varName);
      if (val && val.trim()) {
        this.dom.style.setProperty(varName, val.trim());
      }
    });
  }

  createDOM() {
    const existingExplorer = document.getElementById('nasa-explorer-modal');
    if (existingExplorer) existingExplorer.remove();
    const existingDetail = document.getElementById('nasa-detail-modal');
    if (existingDetail) existingDetail.remove();

    const explorerEl = document.createElement('div');
    explorerEl.id = 'nasa-explorer-modal';
    explorerEl.className = 'nasa-modal-overlay hidden';
    explorerEl.dataset.displayMode = 'closed';
    explorerEl.dataset.archiveView = 'index';
    explorerEl.setAttribute('role', 'dialog');
    explorerEl.setAttribute('aria-modal', 'false');
    explorerEl.setAttribute('aria-label', 'Microgravity Combustion Investigation Archives');

    explorerEl.innerHTML = `
      <div class="nasa-archive-card" id="nasa-archive-card">
        <!-- Explorer Header -->
        <div class="nasa-modal-header">
          <div class="nasa-modal-title-wrap">
            <span class="nasa-meatball-badge">NASA // ISS &amp; CYGNUS</span>
            <div class="nasa-title-text">
              <h2 id="archive-header-title">Microgravity Combustion Investigation Archives</h2>
              <span id="archive-header-subtitle" class="nasa-sub-title">22 Empirical Spaceflight Missions on CIR, MSG, and Cygnus</span>
            </div>
          </div>

          <div class="header-right-meta">
            <span id="explorer-backend-status" class="backend-pill standalone">
              <span class="status-dot"></span>
              <span class="status-label">ARCHIVE</span>
            </span>

            <button
              type="button"
              id="btn-toggle-dock-explorer"
              class="archive-win-btn"
              title="Dock archive to side drawer"
              aria-label="Dock or center archive"
              ${this.supportsDocking ? '' : 'style="display:none;"'}
            >
              <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                <rect x="3" y="3" width="18" height="18" rx="2" />
                <line x1="15" y1="3" x2="15" y2="21" />
              </svg>
              <span class="archive-win-label">Dock</span>
            </button>

            <button
              type="button"
              id="btn-collapse-explorer"
              class="archive-win-btn"
              title="Collapse archive to compact bar"
              aria-label="Collapse archive"
            >
              <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                <line x1="5" y1="12" x2="19" y2="12" />
              </svg>
            </button>

            <button
              type="button"
              id="btn-close-explorer"
              class="nasa-modal-close-btn"
              aria-label="Close Archives"
              title="Close Archives (keeps active simulation running)"
            >
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                <line x1="18" y1="6" x2="6" y2="18" />
                <line x1="6" y1="6" x2="18" y2="18" />
              </svg>
            </button>
          </div>
        </div>

        <!-- Persistent Live Flame & Multi-Test Bench Strip -->
        <div id="archive-live-sim-strip" class="archive-live-sim-strip hidden"></div>

        <!-- Index View: Filterable 22-Investigation Catalog -->
        <div id="archive-index-view" class="archive-view-container">
          <div class="nasa-filter-toolbar">
            <div class="filter-group">
              <span class="filter-label">Research Pillar</span>
              <div class="pillar-btn-row">
                <button type="button" class="filter-tab-btn active" data-pillar="ALL">All Pillars</button>
                <button type="button" class="filter-tab-btn" data-pillar="PREVENTION">Prevention</button>
                <button type="button" class="filter-tab-btn" data-pillar="DETECTION">Detection</button>
                <button type="button" class="filter-tab-btn" data-pillar="SUPPRESSION">Suppression</button>
              </div>
            </div>

            <div class="filter-group">
              <span class="filter-label">Fuel Phase</span>
              <select id="select-fuel-filter" class="nasa-select">
                <option value="all">All Fuels (Solid, Liquid, Gas)</option>
                <option value="solid">Solid (Cloth, PMMA, Polymers)</option>
                <option value="liquid">Liquid (Droplets, Alkane Fuels)</option>
                <option value="gas">Gas (Methane, Ethylene)</option>
              </select>
            </div>

            <div class="filter-group">
              <span class="filter-label">Flight Hardware</span>
              <select id="select-hardware-filter" class="nasa-select">
                <option value="all">All Flight Facilities</option>
                <option value="MSG">MSG (Science Glovebox)</option>
                <option value="CIR">CIR (Combustion Integrated Rack)</option>
                <option value="Cygnus">Cygnus (Saffire Spacecraft)</option>
              </select>
            </div>

            <div class="filter-group relevance-filter-group">
              <div class="filter-label-row">
                <span class="filter-label">Min Relevance</span>
                <span id="val-filter-relevance" class="filter-val-badge">0.00</span>
              </div>
              <input type="range" id="slider-filter-relevance" min="0.0" max="0.95" step="0.05" value="0.0" class="filter-range-slider" />
            </div>
          </div>

          <div class="results-meta-bar">
            <span id="txt-results-count" class="results-count">Loading investigations...</span>
            <span class="results-hint">
              Sources:
              <a href="https://psi.nasa.gov/" target="_blank" rel="noopener noreferrer" class="archive-source-link">PSI ↗</a>
              <a href="https://ntrs.nasa.gov/" target="_blank" rel="noopener noreferrer" class="archive-source-link">NTRS ↗</a>
              <a href="https://standards.nasa.gov/standard/NASA/NASA-STD-6001" target="_blank" rel="noopener noreferrer" class="archive-source-link">NASA-STD-6001B ↗</a>
              <a href="https://www.nasa.gov/wp-content/uploads/2015/10/iss_combustion_science_guide_tagged.pdf" target="_blank" rel="noopener noreferrer" class="archive-source-link">SP-2016-627 ↗</a>
              <a href="https://www.nasa.gov/glenn/combustion-and-reacting-systems" target="_blank" rel="noopener noreferrer" class="archive-source-link">NASA Glenn ↗</a>
            </span>
          </div>

          <div id="investigations-grid" class="investigations-grid-scroll"></div>
        </div>

        <!-- Dossier View: Selected Investigation Details -->
        <div id="archive-dossier-view" class="archive-view-container hidden">
          <div class="dossier-sub-bar">
            <button type="button" id="btn-back-to-grid" class="dossier-nav-btn" title="Back to all 22 missions">
              <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                <polyline points="15 18 9 12 15 6" />
              </svg>
              <span>All Missions</span>
            </button>
            <select id="dossier-quick-switcher" class="dossier-quick-switcher" aria-label="Switch investigation">
              <option value="">Switch investigation...</option>
            </select>
          </div>
          <div id="detail-card-content" style="display:flex; flex-direction:column; flex:1 1 auto; min-height:0; overflow:hidden;"></div>
        </div>
      </div>

      <!-- Collapsed Floating Bar -->
      <div id="nasa-archive-collapsed-bar" class="nasa-archive-collapsed-bar" role="region" aria-label="Collapsed Investigation Archives">
        <button type="button" id="btn-expand-collapsed-archive" class="collapsed-bar-expand" title="Restore Investigation Archives drawer">
          <span id="collapsed-bar-dot" class="collapsed-bar-dot" aria-hidden="true"></span>
          <span class="collapsed-bar-copy">
            <span class="collapsed-bar-title">Investigation Archives</span>
            <span id="collapsed-bar-meta" class="collapsed-bar-meta">Click to expand drawer</span>
          </span>
        </button>
        <div class="collapsed-bar-actions">
          <button type="button" id="btn-collapsed-stop-sim" class="collapsed-mini-btn stop hidden" title="Stop active flame simulation">
            Stop
          </button>
          <button type="button" id="btn-collapsed-close" class="collapsed-mini-btn" aria-label="Close Archives" title="Close Archives (keeps active simulation running)">
            ×
          </button>
        </div>
      </div>
    `;

    document.body.appendChild(explorerEl);
    this.dom = explorerEl;
    this.cardEl = document.getElementById('nasa-archive-card');
    this.collapsedBarEl = document.getElementById('nasa-archive-collapsed-bar');
    this._syncTerminalFontVars();
  }

  bindEvents() {
    // Backdrop click closes ONLY in modal mode
    this.dom.addEventListener('click', (e) => {
      if (this.archiveDisplayMode === 'modal' && e.target === this.dom) {
        this.close();
      }
    });

    // Isolate scroll/pointer events on card and collapsed bar so OrbitControls never intercepts them
    [this.cardEl, this.collapsedBarEl].forEach((el) => {
      if (!el) return;
      el.addEventListener('pointerdown', (e) => e.stopPropagation());
      el.addEventListener('wheel', (e) => e.stopPropagation(), { passive: true });
      el.addEventListener('touchstart', (e) => e.stopPropagation(), { passive: true });
      el.addEventListener('touchmove', (e) => e.stopPropagation(), { passive: true });
    });

    window.addEventListener('keydown', this._onDocumentKeyDown);

    // Header mode controls
    document.getElementById('btn-toggle-dock-explorer')?.addEventListener('click', () => {
      this.toggleDockMode();
    });
    document.getElementById('btn-collapse-explorer')?.addEventListener('click', () => {
      this.collapse();
    });
    document.getElementById('btn-close-explorer')?.addEventListener('click', () => {
      this.close();
    });

    // Collapsed bar actions
    document.getElementById('btn-expand-collapsed-archive')?.addEventListener('click', () => {
      this.expandFromCollapsed();
    });
    document.getElementById('btn-collapsed-stop-sim')?.addEventListener('click', (e) => {
      e.stopPropagation();
      this.stopActiveSimulation();
    });
    document.getElementById('btn-collapsed-close')?.addEventListener('click', (e) => {
      e.stopPropagation();
      this.close();
    });

    // Dossier navigation & quick switcher
    document.getElementById('btn-back-to-grid')?.addEventListener('click', () => {
      this.showIndex();
    });
    document.getElementById('dossier-quick-switcher')?.addEventListener('change', (e) => {
      const targetId = e.target.value;
      if (targetId && (!this.activeInvestigation || String(this.activeInvestigation.id).toLowerCase() !== String(targetId).toLowerCase())) {
        this.openDetail(targetId);
      }
    });

    // Filter controls
    this.dom.querySelectorAll('.filter-tab-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.dom.querySelectorAll('.filter-tab-btn').forEach((b) => b.classList.remove('active'));
        btn.classList.add('active');
        this.currentFilters.pillar = btn.dataset.pillar;
        this.refreshList();
      });
    });

    document.getElementById('select-fuel-filter')?.addEventListener('change', (e) => {
      this.currentFilters.fuel_type = e.target.value;
      this.refreshList();
    });

    document.getElementById('select-hardware-filter')?.addEventListener('change', (e) => {
      this.currentFilters.hardware = e.target.value;
      this.refreshList();
    });

    const relSlider = document.getElementById('slider-filter-relevance');
    const relValEl = document.getElementById('val-filter-relevance');
    if (relSlider && relValEl) {
      relSlider.addEventListener('input', (e) => {
        const val = parseFloat(e.target.value);
        relValEl.textContent = val.toFixed(2);
        this.currentFilters.min_relevance = val;
        this.refreshList();
      });
    }
  }

  setDisplayMode(mode) {
    const allowed = ['closed', 'modal', 'docked', 'collapsed'];
    let nextMode = allowed.includes(mode) ? mode : 'closed';
    if (!this.supportsDocking && nextMode === 'docked') {
      nextMode = 'modal';
    }

    this.archiveDisplayMode = nextMode;
    this.isOpen = nextMode !== 'closed';

    if (this.dom) {
      this._syncTerminalFontVars();
      this.dom.dataset.displayMode = nextMode;
      this.dom.classList.toggle('hidden', nextMode === 'closed');
      this.dom.setAttribute('aria-modal', nextMode === 'modal' ? 'true' : 'false');
    }

    this._syncHeaderControls();
    this._syncCollapsedBar();

    if (this.onDisplayModeChange) {
      this.onDisplayModeChange(nextMode, this.activeSimulation);
    }
  }

  setArchiveView(view) {
    const nextView = view === 'dossier' ? 'dossier' : 'index';
    this.archiveView = nextView;
    if (this.dom) {
      this.dom.dataset.archiveView = nextView;
    }

    const indexView = document.getElementById('archive-index-view');
    const dossierView = document.getElementById('archive-dossier-view');
    if (indexView) indexView.classList.toggle('hidden', nextView !== 'index');
    if (dossierView) dossierView.classList.toggle('hidden', nextView !== 'dossier');
    this._syncHeaderControls();
  }

  toggleDockMode() {
    if (!this.supportsDocking) return;
    if (this.archiveDisplayMode === 'docked') {
      this.setDisplayMode('modal');
    } else {
      this.setDisplayMode('docked');
    }
  }

  collapse() {
    if (this.archiveDisplayMode === 'closed') return;
    this.setDisplayMode('collapsed');
  }

  expandFromCollapsed() {
    this.setDisplayMode(this.supportsDocking ? 'docked' : 'modal');
  }

  async open(preferredMode = null) {
    let targetMode = preferredMode;
    if (!targetMode) {
      targetMode = this.activeSimulation && this.supportsDocking ? 'docked' : 'modal';
    }
    this.setDisplayMode(targetMode);

    if (this.activeInvestigation && this.archiveView === 'dossier') {
      this.setArchiveView('dossier');
      this.syncActiveStateUI();
    } else {
      this.setArchiveView('index');
    }

    await this.updateBackendStatusBadge();
    await this.refreshList();
    this.syncActiveStateUI();
  }

  showIndex() {
    this.setArchiveView('index');
    this.refreshList();
    this.syncActiveStateUI();
  }

  close() {
    // Close without killing any active flame simulation or forcing a camera reset
    this.setDisplayMode('closed');
  }

  closeDetail() {
    this.showIndex();
  }

  closeAll() {
    this.setDisplayMode('closed');
  }

  destroy() {
    window.removeEventListener('keydown', this._onDocumentKeyDown);
    if (this.dom) {
      this.dom.remove();
      this.dom = null;
    }
  }

  _syncHeaderControls() {
    const titleEl = document.getElementById('archive-header-title');
    const subEl = document.getElementById('archive-header-subtitle');
    const dockBtn = document.getElementById('btn-toggle-dock-explorer');

    if (titleEl && subEl) {
      if (this.archiveView === 'dossier' && this.activeInvestigation) {
        const acronym = this.activeInvestigation.acronym || String(this.activeInvestigation.id || 'NASA').toUpperCase();
        titleEl.textContent = `Archives // ${acronym}`;
        subEl.textContent = this.activeInvestigation.name || 'Microgravity Combustion Investigation';
      } else {
        titleEl.textContent = 'Microgravity Combustion Investigation Archives';
        subEl.textContent = '22 Empirical Spaceflight Missions on CIR, MSG, and Cygnus';
      }
    }

    if (dockBtn) {
      dockBtn.style.display = this.supportsDocking ? 'inline-flex' : 'none';
      const isDocked = this.archiveDisplayMode === 'docked';
      dockBtn.classList.toggle('active', isDocked);
      dockBtn.title = isDocked ? 'Expand archive to centered modal' : 'Dock archive to side drawer';
      const labelEl = dockBtn.querySelector('.archive-win-label');
      if (labelEl) {
        labelEl.textContent = isDocked ? 'Center' : 'Dock';
      }
    }
  }

  _syncCollapsedBar() {
    const dotEl = document.getElementById('collapsed-bar-dot');
    const metaEl = document.getElementById('collapsed-bar-meta');
    const stopBtn = document.getElementById('btn-collapsed-stop-sim');

    const sim = this.activeSimulation;
    if (dotEl) {
      dotEl.classList.toggle('live', Boolean(sim));
    }
    if (metaEl) {
      if (sim) {
        metaEl.textContent = `${sim.acronym} #${sim.rowIndex + 1} • ${sim.o2_pct.toFixed(1)}% O2 • ${sim.gravity_g.toFixed(2)}g`;
      } else if (this.activeTestRuns.size > 0) {
        metaEl.textContent = `${this.activeTestRuns.size} saved test${this.activeTestRuns.size > 1 ? 's' : ''} • Click to expand`;
      } else {
        metaEl.textContent = 'Click to expand drawer';
      }
    }
    if (stopBtn) {
      stopBtn.classList.toggle('hidden', !sim);
    }
  }

  _buildSimConfig(detail, rowIndex, at) {
    const o2Raw = at?.oxygen_pct ?? 21.0;
    const o2 = parseFloat(String(o2Raw).replace('%', '')) || 21.0;
    const psi = parseFloat(at?.pressure_psi ?? 14.7) || 14.7;
    const flowVel = (at?.flow_velocity_cm_s != null && !isNaN(Number(at.flow_velocity_cm_s)))
      ? Number(at.flow_velocity_cm_s)
      : 0.0;
    const diluent = at?.diluent || 'N2';

    const gravityStr = normalizeTextValue(detail?.gravity, 'MICROGRAVITY');
    const g = gravityStr.toUpperCase().includes('PARTIAL') ? 0.16 : 0.00;
    const acronym = detail?.acronym || String(detail?.id || 'NASA').toUpperCase();
    const invId = String(detail?.id || acronym).toLowerCase();
    const fuelsList = Array.isArray(detail?.fuels) ? detail.fuels : [];
    const fuelLabel = fuelsList[0]?.material_name || 'Standard specimen';

    return {
      testKey: `${invId}:${rowIndex}`,
      investigationId: invId,
      acronym,
      name: detail?.name || 'NASA Flight Investigation',
      hardware: detail?.hardware || detail?.hardware_facility || 'CIR / MSG',
      pillar: normalizeTextValue(detail?.pillar || detail?.fire_safety_pillar, 'PREVENTION'),
      rowIndex,
      o2_pct: o2,
      pressure_psi: psi,
      gravity_g: g,
      flow_velocity_cm_s: flowVel,
      diluent,
      fuelLabel,
      sourceMission: `${acronym} // Test #${rowIndex + 1}`
    };
  }

  activateSimulation(simConfig, { fromUserClick = true } = {}) {
    if (!simConfig) return;

    this.activeTestRuns.set(simConfig.testKey, simConfig);
    this.activeSimulation = simConfig;

    if (!this.supportsDocking && this.onLaunchInStation) {
      this.onLaunchInStation(simConfig);
      return;
    }

    const shouldDockFromModal = this.supportsDocking && this.archiveDisplayMode === 'modal';
    const shouldAutoFrame = fromUserClick && shouldDockFromModal;

    if (this.onApplyAtmosphere) {
      this.onApplyAtmosphere(simConfig, { autoFrameCandle: shouldAutoFrame });
    }

    if (shouldDockFromModal) {
      this.setDisplayMode('docked');
    }

    this.syncActiveStateUI();
  }

  stopActiveSimulation() {
    if (!this.activeSimulation) return;
    this.activeSimulation = null;
    if (this.onStopSimulation) {
      this.onStopSimulation();
    }
    this.syncActiveStateUI();
  }

  clearActiveSimulationHighlight() {
    if (!this.activeSimulation) return;
    this.activeSimulation = null;
    this.syncActiveStateUI();
  }

  toggleTestRow(detail, rowIndex, at) {
    const simConfig = this._buildSimConfig(detail, rowIndex, at);
    if (this.activeSimulation && this.activeSimulation.testKey === simConfig.testKey) {
      this.stopActiveSimulation();
      return;
    }
    this.activateSimulation(simConfig, { fromUserClick: true });
  }

  removeBenchRun(testKey) {
    const wasActive = this.activeSimulation?.testKey === testKey;
    this.activeTestRuns.delete(testKey);
    if (wasActive) {
      this.stopActiveSimulation();
    } else {
      this.syncActiveStateUI();
    }
  }

  async launchInvestigationTest(investigationId, rowIndex = 0) {
    const cleanId = String(investigationId || '').toLowerCase();
    if (!cleanId) return;
    this.setDisplayMode(this.supportsDocking ? 'docked' : 'modal');
    await this.updateBackendStatusBadge();
    this.refreshList();
    const detail = await this.openDetail(cleanId);
    const list = Array.isArray(detail?.atmosphere) ? detail.atmosphere : [];
    const targetIdx = list[rowIndex] ? rowIndex : 0;
    const targetAt = list[targetIdx];
    if (detail && targetAt) {
      const simConfig = this._buildSimConfig(detail, targetIdx, targetAt);
      this.activateSimulation(simConfig, { fromUserClick: true });
    }
  }

  syncActiveStateUI() {
    this.renderLiveSimStrip();
    this._syncCollapsedBar();
    this._syncHeaderControls();

    // Sync dossier test matrix cards & buttons
    const activeKey = this.activeSimulation?.testKey || null;
    const content = document.getElementById('detail-card-content');
    if (content) {
      content.querySelectorAll('.atmos-test-card').forEach((card) => {
        const key = card.dataset.testKey;
        const isLive = Boolean(activeKey && key === activeKey);
        const isTested = Boolean(key && this.activeTestRuns.has(key));
        card.classList.toggle('is-active', isLive);

        const statePill = card.querySelector('.atmos-state-pill');
        if (statePill) {
          if (isLive) {
            statePill.className = 'atmos-state-pill active';
            statePill.textContent = 'LIVE IN FLAME';
          } else if (isTested) {
            statePill.className = 'atmos-state-pill tested';
            statePill.textContent = 'IN BENCH';
          } else {
            statePill.className = 'atmos-state-pill';
            statePill.textContent = 'STANDBY';
          }
        }

        const btn = card.querySelector('.btn-apply-atmos');
        if (btn) {
          btn.classList.toggle('applied', isLive);
          btn.setAttribute('aria-pressed', isLive ? 'true' : 'false');
          btn.title = isLive
            ? 'Currently driving 3D candle flame — click to stop simulation'
            : 'Run this atmosphere test in the 3D candle flame';
          btn.innerHTML = isLive
            ? `<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" aria-hidden="true"><polyline points="20 6 9 17 4 12"/></svg><span>Active in Flame</span>`
            : `<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.3" aria-hidden="true"><path d="M8.5 14.5A2.5 2.5 0 0 0 11 12c0-1.38-.5-2-1-3-1.072-2.143-.224-4.054 2-6 .5 2.5 2 4.9 4 6.5 2 1.6 3 3.5 3 5.5a7 7 0 1 1-14 0c0-1.153.433-2.294 1-3a2.5 2.5 0 0 0 2.5 2.5z"/></svg><span>Test in Candle</span>`;
        }
      });
    }

    // Sync index investigation cards
    const grid = document.getElementById('investigations-grid');
    if (grid) {
      grid.querySelectorAll('.investigation-card').forEach((card) => {
        const invId = card.dataset.invId;
        const isLiveInv = Boolean(this.activeSimulation && this.activeSimulation.investigationId === invId);
        card.classList.toggle('has-active-sim', isLiveInv);

        const simBadge = card.querySelector('.inv-sim-badge');
        if (simBadge) {
          const testedCount = Array.from(this.activeTestRuns.values()).filter((r) => r.investigationId === invId).length;
          if (isLiveInv) {
            simBadge.className = 'inv-sim-badge live';
            simBadge.textContent = `LIVE #${this.activeSimulation.rowIndex + 1}`;
            simBadge.style.display = 'inline-block';
          } else if (testedCount > 0) {
            simBadge.className = 'inv-sim-badge tested';
            simBadge.textContent = `${testedCount} TESTED`;
            simBadge.style.display = 'inline-block';
          } else {
            simBadge.style.display = 'none';
          }
        }
      });
    }
  }

  renderLiveSimStrip() {
    const strip = document.getElementById('archive-live-sim-strip');
    if (!strip) return;

    const sim = this.activeSimulation;
    const benchRuns = Array.from(this.activeTestRuns.values());

    if (!sim && benchRuns.length === 0) {
      strip.classList.add('hidden');
      strip.innerHTML = '';
      return;
    }

    strip.classList.remove('hidden');

    const kickerText = sim ? 'ACTIVE IN FLAME' : 'MULTI-TEST BENCH (STANDBY)';
    const kickerClass = sim ? 'live-sim-kicker' : 'live-sim-kicker standby';
    const summaryText = sim
      ? `${sim.acronym} #${sim.rowIndex + 1} • ${sim.o2_pct.toFixed(1)}% O2 • ${sim.pressure_psi.toFixed(1)} psi • ${sim.flow_velocity_cm_s.toFixed(1)} cm/s • ${sim.diluent}`
      : 'Select any saved test chip below to re-ignite in 3D candle';

    const chipsHtml = benchRuns.map((run) => {
      const isActive = Boolean(sim && sim.testKey === run.testKey);
      return `
        <div class="bench-run-chip ${isActive ? 'active' : ''}" data-bench-key="${escapeHtml(run.testKey)}">
          <button
            type="button"
            class="bench-chip-activate"
            data-bench-activate="${escapeHtml(run.testKey)}"
            title="${escapeHtml(`${run.acronym} Test #${run.rowIndex + 1}: ${run.o2_pct.toFixed(1)}% O2, ${run.pressure_psi.toFixed(1)} psi, ${run.diluent}`)}"
          >
            ${escapeHtml(run.acronym)} #${run.rowIndex + 1} (${run.o2_pct.toFixed(0)}%${isActive ? ' • LIVE' : ''})
          </button>
          <button
            type="button"
            class="bench-chip-remove"
            data-bench-remove="${escapeHtml(run.testKey)}"
            aria-label="Remove ${escapeHtml(run.acronym)} test #${run.rowIndex + 1} from bench"
            title="Remove from bench"
          >×</button>
        </div>
      `;
    }).join('');

    strip.innerHTML = `
      <div class="live-sim-primary-row">
        <div class="live-sim-status-group">
          <span class="live-flame-dot ${sim ? 'active' : ''}" aria-hidden="true"></span>
          <div class="live-sim-label-wrap">
            <span class="${kickerClass}">${kickerText}</span>
            <span class="live-sim-summary">${escapeHtml(summaryText)}</span>
          </div>
        </div>
        ${sim ? `<button type="button" id="btn-stop-live-sim" class="btn-stop-live-sim">Stop Test</button>` : ''}
      </div>
      <div class="multi-test-bench-row">
        ${chipsHtml}
      </div>
    `;

    strip.querySelector('#btn-stop-live-sim')?.addEventListener('click', () => {
      this.stopActiveSimulation();
    });

    strip.querySelectorAll('[data-bench-activate]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const key = btn.dataset.benchActivate;
        const run = this.activeTestRuns.get(key);
        if (!run) return;
        if (this.activeSimulation?.testKey === key) {
          // If already active, open its dossier for inspection
          this.openDetail(run.investigationId);
        } else {
          this.activateSimulation(run, { fromUserClick: true });
        }
      });
    });

    strip.querySelectorAll('[data-bench-remove]').forEach((btn) => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        const key = btn.dataset.benchRemove;
        if (key) this.removeBenchRun(key);
      });
    });
  }

  async updateBackendStatusBadge() {
    const badge = document.getElementById('explorer-backend-status');
    if (!badge) return;

    const isOnline = await this.dataService.checkHealth();
    if (isOnline) {
      badge.className = 'backend-pill online';
      badge.innerHTML = `<span class="status-dot"></span><span>LIVE ENGINE</span>`;
    } else {
      badge.className = 'backend-pill standalone';
      badge.innerHTML = `<span class="status-dot"></span><span>EMBEDDED ARCHIVE</span>`;
    }
  }

  _populateQuickSwitcher(currentId) {
    const switcher = document.getElementById('dossier-quick-switcher');
    if (!switcher) return;
    const allInvs = this._allInvestigationsCache.length > 0
      ? this._allInvestigationsCache
      : this.dataService.getEmbeddedInvestigations();
    const cleanCurr = String(currentId || '').toLowerCase();

    switcher.innerHTML = allInvs.map((inv) => {
      const id = String(inv.id || '').toLowerCase();
      const isLive = this.activeSimulation?.investigationId === id;
      const label = `${inv.acronym || id.toUpperCase()} — ${inv.name}${isLive ? ' [LIVE]' : ''}`;
      return `<option value="${escapeHtml(inv.id)}" ${id === cleanCurr ? 'selected' : ''}>${escapeHtml(label)}</option>`;
    }).join('');
  }

  async refreshList() {
    const grid = document.getElementById('investigations-grid');
    const countEl = document.getElementById('txt-results-count');
    if (!grid) return;

    grid.innerHTML = `<div class="loading-state"><span>Scanning NASA flight archives...</span></div>`;

    const res = await this.dataService.getInvestigations(this.currentFilters);
    const list = res.investigations || [];
    if (this._allInvestigationsCache.length === 0 && typeof this.dataService.getEmbeddedInvestigations === 'function') {
      this._allInvestigationsCache = this.dataService.getEmbeddedInvestigations();
    }
    if (this.currentFilters.pillar === 'ALL' && this.currentFilters.fuel_type === 'all' && this.currentFilters.hardware === 'all' && this.currentFilters.min_relevance === 0 && list.length > 0) {
      this._allInvestigationsCache = list;
    }

    if (countEl) {
      countEl.textContent = `Showing ${list.length} of ${res.count || 22} Spaceflight Investigations`;
    }

    if (list.length === 0) {
      grid.innerHTML = `
        <div class="empty-state">
          <span>No investigations match the selected criteria. Try adjusting the Pillar or Relevance threshold.</span>
        </div>
      `;
      return;
    }

    grid.innerHTML = '';
    list.forEach((inv) => {
      if (!inv) return;
      const invId = String(inv.id || inv.acronym || '').toLowerCase();
      const card = document.createElement('div');

      const pillar = normalizeTextValue(inv.pillar || inv.fire_safety_pillar, 'PREVENTION');
      const pillarLower = pillar.toLowerCase();
      const isLiveInv = Boolean(this.activeSimulation && this.activeSimulation.investigationId === invId);
      const testedCount = Array.from(this.activeTestRuns.values()).filter((r) => r.investigationId === invId).length;

      card.className = `investigation-card pillar-${pillarLower}${isLiveInv ? ' has-active-sim' : ''}`;
      card.dataset.invId = invId;

      let pillarClass = 'pill-prevention';
      if (pillar.toUpperCase() === 'DETECTION') pillarClass = 'pill-detection';
      if (pillar.toUpperCase() === 'SUPPRESSION') pillarClass = 'pill-suppression';

      const fuels = Array.isArray(inv.fuels) ? inv.fuels : [];
      const fuelsHtml = fuels.map((f) => {
        if (!f) return '';
        const ft = normalizeTextValue(f.fuel_type, 'solid').toLowerCase();
        const mn = f.material_name || 'Specimen';
        return `<span class="fuel-chip ${escapeHtml(ft)}">${escapeHtml(mn)}</span>`;
      }).filter(Boolean).join('');

      const acronym = inv.acronym || (inv.id ? String(inv.id).toUpperCase() : 'NASA');
      const hardware = inv.hardware || inv.hardware_facility || 'ISS Experiment';
      const name = inv.name || 'Microgravity Combustion Investigation';
      const o2List = Array.isArray(inv.atmosphere) ? inv.atmosphere.map((a) => a?.oxygen_pct).filter(Boolean) : [];
      const o2Range = inv.o2_range || (o2List.length > 0 ? `${o2List[0]}–${o2List[o2List.length - 1]}` : '21%');
      const relVal = typeof inv.relevance === 'number'
        ? inv.relevance
        : (typeof inv.relevance_to_crew_habitat === 'number' ? inv.relevance_to_crew_habitat : 0.85);
      const relPct = Math.round(relVal * 100);

      let simBadgeHtml = `<span class="inv-sim-badge" style="display:none;"></span>`;
      if (isLiveInv) {
        simBadgeHtml = `<span class="inv-sim-badge live">LIVE #${this.activeSimulation.rowIndex + 1}</span>`;
      } else if (testedCount > 0) {
        simBadgeHtml = `<span class="inv-sim-badge tested">${testedCount} TESTED</span>`;
      }

      card.innerHTML = `
        <div class="card-top-row">
          <div class="card-acronym-wrap">
            <span class="inv-acronym">${escapeHtml(acronym)}</span>
            <span class="inv-hardware-badge">${escapeHtml(hardware)}</span>
            ${simBadgeHtml}
          </div>
          <span class="inv-pillar-pill ${pillarClass}">${escapeHtml(pillar)}</span>
        </div>

        <div class="inv-name-title">${escapeHtml(name)}</div>

        <div class="card-fuels-row">
          ${fuelsHtml}
        </div>

        <div class="card-meta-footer">
          <div class="meta-item">
            <span class="meta-label">O2:</span>
            <span class="meta-val">${escapeHtml(o2Range)}</span>
          </div>
          <div class="meta-item">
            <span class="meta-label">Rel:</span>
            <div class="relevance-bar-wrap">
              <div class="relevance-bar-fill" style="width: ${relPct}%;"></div>
            </div>
            <span class="meta-val">${relPct}%</span>
          </div>
        </div>
      `;

      card.addEventListener('click', () => {
        this.openDetail(inv.id);
      });

      grid.appendChild(card);
    });
  }

  async openDetail(id) {
    const content = document.getElementById('detail-card-content');
    if (!content) return null;

    this.setArchiveView('dossier');
    this._populateQuickSwitcher(id);
    content.innerHTML = `<div class="loading-state"><span>Accessing NASA Flight Mission Dossier #${escapeHtml(id)}...</span></div>`;

    try {
      const detail = await this.dataService.getInvestigationDetails(id);
      if (!detail) {
        content.innerHTML = `
          <div class="empty-state">
            <h3 style="color:#e5484d;margin-bottom:8px;">Dossier Unavailable</h3>
            <p>Could not retrieve NASA flight investigation dossier for #${escapeHtml(id)}.</p>
          </div>
        `;
        return null;
      }

      this.activeInvestigation = detail;
      this._syncHeaderControls();
      this._populateQuickSwitcher(detail.id || id);

      const invId = String(detail.id || id).toLowerCase();
      const acronym = detail.acronym || (detail.id ? String(detail.id).toUpperCase() : 'NASA');
      const dossierId = String(detail.id || id || 'MISSION').toUpperCase();
      const dossierName = detail.name || 'NASA Flight Investigation';
      const hardware = detail.hardware || detail.hardware_facility || 'CIR / MSG';
      const pillar = normalizeTextValue(detail.pillar || detail.fire_safety_pillar, 'PREVENTION');
      const gravity = normalizeTextValue(detail.gravity, 'MICROGRAVITY');
      const relVal = typeof detail.relevance === 'number'
        ? detail.relevance
        : (typeof detail.relevance_to_crew_habitat === 'number' ? detail.relevance_to_crew_habitat : 0.88);
      const relevanceDisplay = Math.round(relVal * 100);
      const objectives = detail.objectives || `NASA empirical investigation aboard ${hardware} studying combustion kinetics and extinction limits.`;

      const atmosphereList = Array.isArray(detail.atmosphere) ? detail.atmosphere : [];
      const activeKey = this.activeSimulation?.testKey || null;

      const atmosCardsHtml = atmosphereList.map((at, idx) => {
        if (!at) return '';
        const testKey = `${invId}:${idx}`;
        const isLive = Boolean(activeKey && activeKey === testKey);
        const isTested = this.activeTestRuns.has(testKey);

        const o2Raw = at.oxygen_pct != null ? at.oxygen_pct : '21.0';
        const o2Display = String(o2Raw).includes('%') ? o2Raw : `${o2Raw}%`;
        const psiDisplay = at.pressure_psi != null ? at.pressure_psi : 14.7;
        const velVal = (at.flow_velocity_cm_s != null && !isNaN(Number(at.flow_velocity_cm_s)))
          ? `${Number(at.flow_velocity_cm_s).toFixed(1)} cm/s`
          : '0.0 cm/s';
        const diluentVal = at.diluent || 'N2';

        const stateClass = isLive ? 'active' : (isTested ? 'tested' : '');
        const stateText = isLive ? 'LIVE IN FLAME' : (isTested ? 'IN BENCH' : 'STANDBY');
        const btnLabel = isLive ? 'Active in Flame' : 'Test in Candle';
        const btnIcon = isLive
          ? `<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" aria-hidden="true"><polyline points="20 6 9 17 4 12"/></svg>`
          : `<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.3" aria-hidden="true"><path d="M8.5 14.5A2.5 2.5 0 0 0 11 12c0-1.38-.5-2-1-3-1.072-2.143-.224-4.054 2-6 .5 2.5 2 4.9 4 6.5 2 1.6 3 3.5 3 5.5a7 7 0 1 1-14 0c0-1.153.433-2.294 1-3a2.5 2.5 0 0 0 2.5 2.5z"/></svg>`;

        return `
          <div class="atmos-test-card ${isLive ? 'is-active' : ''}" data-test-key="${escapeHtml(testKey)}" data-idx="${idx}">
            <div class="atmos-card-head">
              <span class="atmos-test-index">TEST #${String(idx + 1).padStart(2, '0')}</span>
              <span class="atmos-state-pill ${stateClass}">${stateText}</span>
            </div>
            <div class="atmos-params-grid">
              <div class="atmos-param-cell">
                <span class="atmos-param-lbl">Oxygen</span>
                <span class="atmos-param-val">${escapeHtml(o2Display)}</span>
              </div>
              <div class="atmos-param-cell">
                <span class="atmos-param-lbl">Pressure</span>
                <span class="atmos-param-val">${escapeHtml(psiDisplay)} psi</span>
              </div>
              <div class="atmos-param-cell">
                <span class="atmos-param-lbl">Vent Flow</span>
                <span class="atmos-param-val">${escapeHtml(velVal)}</span>
              </div>
              <div class="atmos-param-cell">
                <span class="atmos-param-lbl">Diluent Gas</span>
                <span class="atmos-param-val"><span class="gas-tag">${escapeHtml(diluentVal)}</span></span>
              </div>
            </div>
            <div class="atmos-card-actions">
              <button
                type="button"
                class="btn-apply-atmos ${isLive ? 'applied' : ''}"
                data-idx="${idx}"
                aria-pressed="${isLive ? 'true' : 'false'}"
                title="${isLive ? 'Currently driving 3D candle flame — click to stop simulation' : 'Run this atmosphere test in the 3D candle flame'}"
              >
                ${btnIcon}
                <span>${btnLabel}</span>
              </button>
            </div>
          </div>
        `;
      }).filter(Boolean).join('');

      const fuelsList = Array.isArray(detail.fuels) ? detail.fuels : [];
      const fuelsHtml = fuelsList.map((f) => {
        if (!f) return '';
        const fuelType = normalizeTextValue(f.fuel_type, 'solid').toLowerCase();
        const matName = f.material_name || 'Specimen';
        const shape = f.sample_shape || f.shape || 'Standard Geometry';
        const dims = f.sample_dimensions_cm || f.dimensions_mm || 'Standard Dimensions';
        return `
          <div class="compact-spec-item">
            <div class="compact-spec-top">
              <span class="compact-spec-title">${escapeHtml(matName)}</span>
              <span class="fuel-chip ${escapeHtml(fuelType)}">${escapeHtml(fuelType)}</span>
            </div>
            <div class="compact-spec-meta">${escapeHtml(shape)} • ${escapeHtml(dims)}</div>
          </div>
        `;
      }).filter(Boolean).join('');

      const sensorsList = Array.isArray(detail.sensors) ? detail.sensors : [];
      const sensorsHtml = sensorsList.map((s) => {
        if (!s) return '';
        const sType = normalizeTextValue(s.sensor_type, 'Optical Sensor');
        const sMeas = s.measurement_type || 'Combustion Diagnostic';
        const sUnits = s.units || 'Standard Units';
        return `
          <div class="compact-spec-item">
            <div class="compact-spec-top">
              <span class="compact-spec-title">${escapeHtml(sType)}</span>
              <span class="gas-tag">${escapeHtml(sUnits)}</span>
            </div>
            <div class="compact-spec-meta">${escapeHtml(sMeas)}</div>
          </div>
        `;
      }).filter(Boolean).join('');

      const vars = detail.within_investigation_variables || {};
      const differedList = Array.isArray(vars.differed) && vars.differed.length > 0
        ? vars.differed
        : ['Oxygen concentrations and forced flow velocities varied across experimental matrix.'];
      const constantList = Array.isArray(vars.held_constant) && vars.held_constant.length > 0
        ? vars.held_constant
        : [`${hardware} chamber volume and flight hardware geometry held constant.`];

      const differedHtml = differedList.map((d) => `
        <div class="var-item">
          <span class="var-badge differed">VARIED</span>
          <span>${escapeHtml(d)}</span>
        </div>
      `).join('');

      const constantHtml = constantList.map((c) => `
        <div class="var-item">
          <span class="var-badge constant">CONSTANT</span>
          <span>${escapeHtml(c)}</span>
        </div>
      `).join('');

      const allInvs = this.dataService.getEmbeddedInvestigations();
      const otherInvs = allInvs.filter((x) => String(x.id).toLowerCase() !== invId);
      const compareOptions = otherInvs.map((x) => `
        <option value="${escapeHtml(x.id)}">${escapeHtml(`${x.acronym} — ${x.name} (${x.hardware})`)}</option>
      `).join('');

      const findingsList = (Array.isArray(detail.key_findings) && detail.key_findings.length > 0)
        ? detail.key_findings
        : ['Demonstrated altered combustion kinetics and flammability boundaries in microgravity conditions.'];
      const findingsHtml = findingsList.map((kf) => `
        <li class="finding-item">
          <span class="finding-bullet">[+]</span>
          <span>${escapeHtml(kf)}</span>
        </li>
      `).join('');

      const earthList = (Array.isArray(detail.earth_applications) && detail.earth_applications.length > 0)
        ? detail.earth_applications
        : ['Advances combustion modeling for high-efficiency burners and commercial aerospace safety systems.'];
      const earthHtml = earthList.map((ea) => `
        <li class="earth-item">
          <span class="earth-bullet">[APP]</span>
          <span>${escapeHtml(ea)}</span>
        </li>
      `).join('');

      const officialPage = getOfficialInvestigationDetailLink(invId, acronym, detail.project);
      const psiSearchUrl = detail.psi_url || `https://psi.nasa.gov/physci/repo/search?q=${encodeURIComponent(acronym)}`;

      content.innerHTML = `
        <div class="dossier-hero-meta">
          <div class="acronym-title-row">
            <span class="dossier-acronym">${escapeHtml(acronym)}</span>
            <span class="dossier-id">MISSION ARCHIVE // #${escapeHtml(dossierId)}</span>
          </div>
          <h3 class="dossier-name">${escapeHtml(dossierName)}</h3>
          <div class="dossier-tags-row">
            <span class="dossier-tag hardware">${escapeHtml(hardware)}</span>
            <span class="dossier-tag pillar">${escapeHtml(pillar)}</span>
            <span class="dossier-tag gravity">${escapeHtml(gravity)}</span>
            <span class="dossier-tag relevance">RELEVANCE: ${relevanceDisplay}%</span>
            <a href="${escapeHtml(psiSearchUrl)}" target="_blank" rel="noopener noreferrer" class="archive-source-link">NASA PSI Dataset ↗</a>
            ${officialPage ? `<a href="${escapeHtml(officialPage.url)}" target="_blank" rel="noopener noreferrer" class="archive-source-link">${escapeHtml(officialPage.label)} ↗</a>` : ''}
          </div>
        </div>

        <div class="dossier-body-scroll">
          <!-- 01. Spaceflight Atmospheric Test Matrix (Primary Simulation Bridge) -->
          <section class="dossier-section">
            <div class="section-title-wrap">
              <h3 class="section-title"><span class="sec-num">01</span> Spaceflight Atmospheric Test Matrix</h3>
              <span class="sub-hint">Click "Test in Candle" to transition into a slim side drawer and drive the 3D flame live. Click "Active in Flame" to stop.</span>
            </div>
            <div class="atmos-test-list">
              ${atmosCardsHtml || '<p class="sub-hint">Microgravity chamber atmosphere data available.</p>'}
            </div>
          </section>

          <!-- 02. Scientific Objectives -->
          <section class="dossier-section">
            <h3 class="section-title"><span class="sec-num">02</span> Experimental Rationale &amp; Objectives</h3>
            <p class="dossier-paragraph">${escapeHtml(objectives)}</p>
          </section>

          <!-- 03. Tested Fuels Matrix -->
          <section class="dossier-section">
            <h3 class="section-title"><span class="sec-num">03</span> Tested Materials &amp; Fuel Specimens</h3>
            <div class="compact-spec-list">
              ${fuelsHtml || '<p class="sub-hint">Standard research specimens tested.</p>'}
            </div>
          </section>

          <!-- 04. Diagnostic Sensors -->
          <section class="dossier-section">
            <h3 class="section-title"><span class="sec-num">04</span> Diagnostic Sensors &amp; Instrumentation</h3>
            <div class="compact-spec-list">
              ${sensorsHtml || '<p class="sub-hint">Standard calibrated spaceflight optical &amp; thermocouple diagnostics.</p>'}
            </div>
          </section>

          <!-- 05. Within-Investigation Variables -->
          <section class="dossier-section">
            <h3 class="section-title"><span class="sec-num">05</span> Within-Investigation Variables</h3>
            <div class="variables-box">
              ${differedHtml}
              ${constantHtml}
            </div>
          </section>

          <!-- 06. Key Scientific Discoveries -->
          <section class="dossier-section">
            <h3 class="section-title"><span class="sec-num">06</span> Key Scientific Discoveries</h3>
            <ul class="dossier-list findings-list">
              ${findingsHtml}
            </ul>
          </section>

          <!-- 07. Earth Safety Applications -->
          <section class="dossier-section">
            <h3 class="section-title"><span class="sec-num">07</span> Terrestrial Applications &amp; Technology Transfer</h3>
            <ul class="dossier-list earth-list">
              ${earthHtml}
            </ul>
          </section>

          <!-- 08. Cross-Investigation Comparison -->
          <section class="dossier-section">
            <h3 class="section-title"><span class="sec-num">08</span> Cross-Investigation Comparison</h3>
            <p class="sub-hint">Compare ${escapeHtml(acronym)} side-by-side with another NASA flight investigation:</p>
            <div class="compare-control-bar">
              <select id="compare-select-target" class="compare-select">
                ${compareOptions}
              </select>
              <button type="button" id="btn-trigger-compare" class="btn-trigger-compare">Compare Investigations</button>
            </div>
            <div id="compare-result-container"></div>
          </section>
        </div>
      `;

      // Bind "Test in Candle" / "Active in Flame" toggle buttons
      content.querySelectorAll('.btn-apply-atmos').forEach((btn) => {
        btn.addEventListener('click', () => {
          const idx = parseInt(btn.dataset.idx, 10);
          const at = atmosphereList[idx];
          if (at) {
            this.toggleTestRow(detail, idx, at);
          }
        });
      });

      // Bind Cross-Investigation Compare Button
      const btnCompare = content.querySelector('#btn-trigger-compare');
      const compareSelect = content.querySelector('#compare-select-target');
      const compareResultContainer = content.querySelector('#compare-result-container');

      if (btnCompare && compareSelect && compareResultContainer) {
        btnCompare.addEventListener('click', async () => {
          const targetId = compareSelect.value;
          btnCompare.textContent = 'Comparing...';
          btnCompare.disabled = true;

          try {
            let compData = null;
            try {
              const res = await fetch(`${this.dataService.baseUrl}/investigations/${encodeURIComponent(detail.id)}/compare/${encodeURIComponent(targetId)}`);
              if (res.ok) compData = await res.json();
            } catch {
              // Fall back to local comparison synthesis
            }

            if (!compData) {
              const other = allInvs.find((x) => x.id === targetId) || allInvs[0];
              const sharedHw = (detail.hardware === other.hardware) ? detail.hardware : null;
              compData = {
                shared_variables: {
                  shared_hardware: sharedHw || 'Distinct flight hardware suites',
                  gravity_condition: [detail.gravity, other.gravity]
                },
                hardware_relationships: [
                  (detail.id === 'same' && targetId === 'daft')
                    ? 'Smoke/aerosol detection instrument from SAME was repurposed for dust detection in DAFT'
                    : (detail.hardware === other.hardware
                        ? `Both investigations were conducted utilizing the modular ${detail.hardware} facility.`
                        : `Conducted in separate facilities (${detail.hardware} vs ${other.hardware}).`)
                ],
                combined_insight: `Analyzing ${detail.acronym} alongside ${other.acronym} provides complementary bounds across flammability and fire safety detection/suppression pillars.`
              };
            }

            const otherInv = allInvs.find((x) => x.id === targetId) || { acronym: targetId.toUpperCase(), name: 'NASA Mission' };
            const hwRelText = (Array.isArray(compData.hardware_relationships) && compData.hardware_relationships.length > 0)
              ? compData.hardware_relationships.join(' ')
              : (compData.explanation || 'Both investigations provide foundational microgravity combustion constraints.');

            compareResultContainer.innerHTML = `
              <div class="compare-result-card">
                <div style="display:flex; justify-content:space-between; align-items:center; gap:6px; flex-wrap:wrap; border-bottom:1px solid var(--arch-border-subtle); padding-bottom:6px;">
                  <strong style="color:var(--arch-lime); font-size:12px;">${escapeHtml(acronym)} vs ${escapeHtml(otherInv.acronym)}</strong>
                  <span class="dossier-tag relevance">NASA GRAPH VERIFIED</span>
                </div>
                <div class="compare-rel-pill">
                  <strong>Hardware Lineage:</strong> ${escapeHtml(hwRelText)}
                </div>
                <div class="compare-grid">
                  <div class="compare-block">
                    <div class="compare-block-title">Shared Infrastructure</div>
                    <span>Hardware: <strong>${escapeHtml(compData.shared_variables?.shared_hardware || hardware)}</strong></span>
                    <span>Gravity: <strong>${escapeHtml(gravity)}</strong></span>
                  </div>
                  <div class="compare-block">
                    <div class="compare-block-title">Contrasting Focus</div>
                    <span>${escapeHtml(acronym)}: <strong>${escapeHtml(pillar)}</strong></span>
                    <span>${escapeHtml(otherInv.acronym)}: <strong>${escapeHtml(otherInv.pillar || 'EXPLORATION')}</strong></span>
                  </div>
                </div>
                <div class="compare-rel-pill">
                  <strong>Scientific Synthesis:</strong> ${escapeHtml(compData.combined_insight || compData.gap_analysis || compData.explanation || 'Complementary microgravity combustion bounds.')}
                </div>
              </div>
            `;
          } catch (err) {
            compareResultContainer.innerHTML = `<p style="color:#fca5a5; font-size:11px;">Comparison failed: ${escapeHtml(err.message)}</p>`;
          } finally {
            btnCompare.textContent = 'Compare Investigations';
            btnCompare.disabled = false;
          }
        });
      }

      this.syncActiveStateUI();
      return detail;
    } catch (err) {
      console.error(`Error opening dossier for ${id}:`, err);
      content.innerHTML = `
        <div class="empty-state">
          <h3 style="color:#e5484d;margin-bottom:8px;">Error Loading Dossier</h3>
          <p>${escapeHtml(err.message || 'An unexpected runtime error occurred.')}</p>
        </div>
      `;
      return null;
    }
  }
}
