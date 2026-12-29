import { t } from '../i18n';
import type {
  Lang,
  LevelDef,
  RankGrade,
  SaveData,
  SimState,
  UpgradeDef,
} from '../types';
import { TIMELINE_COLORS } from '../types';
import { getPlayerOperative } from '../engine/sim';

export interface HudCallbacks {
  onToggleLang: () => void;
  onToggleMute: () => void;
  onOpenCampaign: () => void;
  onStartArcade: () => void;
  onOpenEditor: () => void;
  onSelectOperation: (index: number) => void;
  onBackToMenu: () => void;
  onRewind: () => void;
  onUndoEcho: () => void;
  onReset: () => void;
  onNextOperation: () => void;
  onPickUpgrade: (u: UpgradeDef) => void;
  onReturnToEditor: () => void;
  onTogglePause: () => void;
}

export function escHtml(s: string): string {
  return s
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function rankClass(rank: RankGrade): string {
  if (rank === 'S+') return 'rank-Splus';
  if (rank === 'S') return 'rank-S';
  if (rank === 'A') return 'rank-A';
  return 'rank-B';
}

export function renderCornerControls(
  lang: Lang,
  muted: boolean,
  showMenuBtn: boolean,
): string {
  const dict = t(lang);
  return `
    <div class="corner-controls interactive">
      <button class="btn btn-sm" data-action="toggle-lang">${lang === 'ru' ? 'EN' : 'RU'}</button>
      <button class="btn btn-sm" data-action="toggle-mute">${muted ? '🔇' : '🔊'} ${muted ? dict.audioOff : dict.audioOn}</button>
      ${showMenuBtn ? `<button class="btn btn-sm" data-action="menu">⌂</button>` : ''}
    </div>
  `;
}

export function renderMainMenu(lang: Lang, muted: boolean): string {
  const dict = t(lang);
  return `
    ${renderCornerControls(lang, muted, false)}
    <div class="menu-overlay interactive">
      <div class="title-badge">v1.0 // DETERMINISTIC 60HZ TEMPORAL ENGINE</div>
      <h1 class="main-title">${escHtml(dict.gameTitle)}</h1>
      <div class="main-tagline">${escHtml(dict.gameTagline)}</div>
      <div class="menu-actions">
        <button class="btn btn-primary" data-action="open-campaign">${escHtml(dict.playCampaign)}</button>
        <button class="btn btn-accent" data-action="start-arcade">${escHtml(dict.playArcade)}</button>
        <button class="btn" data-action="open-editor">${escHtml(dict.openEditor)}</button>
      </div>
      <div class="menu-footer-keys">${escHtml(dict.controlsHint)}</div>
    </div>
  `;
}

export function renderCampaignSelect(
  lang: Lang,
  muted: boolean,
  levels: LevelDef[],
  save: SaveData,
): string {
  const dict = t(lang);
  const cards = levels
    .map((lvl, idx) => {
      const rank = save.campaignRanks[lvl.id];
      const best = save.campaignBestEchoes[lvl.id];
      return `
        <button class="op-card" data-action="select-op" data-index="${idx}">
          <div class="op-card-top">
            <span class="op-card-name">${escHtml(lvl.title[lang])}</span>
            ${rank ? `<span class="rank-badge ${rankClass(rank)}">${rank}</span>` : `<span style="font-size:10px;color:#64748b;font-family:var(--mono)">${dict.notCleared}</span>`}
          </div>
          <div class="op-card-sub">${escHtml(lvl.subtitle[lang])}</div>
          <div class="op-card-meta">
            <span>${dict.parLabel}: ${lvl.parEchoes} ${dict.parEchoShort}</span>
            <span>${best !== undefined ? `${dict.bestLabel}: ${best}` : `${lvl.maxSeconds}s`}</span>
          </div>
        </button>
      `;
    })
    .join('');

  return `
    ${renderCornerControls(lang, muted, false)}
    <div class="modal-backdrop interactive">
      <div class="panel-card">
        <div class="panel-header">
          <h2 class="panel-title">${escHtml(dict.operationsTitle)}</h2>
          <button class="btn btn-sm" data-action="menu">← ${escHtml(dict.back)}</button>
        </div>
        <div class="ops-grid">${cards}</div>
      </div>
    </div>
  `;
}

export function renderGameplayShell(
  lang: Lang,
  muted: boolean,
  state: SimState,
  arcadeCycle: number,
  save: SaveData,
  isEditorPlaytest: boolean,
): string {
  const dict = t(lang);
  const isArcade = state.mode === 'arcade';
  return `
    ${renderCornerControls(lang, muted, true)}
    <div class="hud-top interactive" id="hud-top">
      <div class="hud-stat">
        <span class="hud-stat-label">${isArcade ? dict.cycleLabel : dict.loopLabel}</span>
        <span class="hud-stat-val" id="hud-loop">${isArcade ? arcadeCycle : state.echoes.length + 1}</span>
      </div>
      <div class="hud-stat">
        <span class="hud-stat-label">${dict.echoesLabel}</span>
        <span class="hud-stat-val" id="hud-echoes">${state.echoes.length}${isArcade ? '' : ` / ${state.level.parEchoes}`}</span>
      </div>
      <div class="hud-stat">
        <span class="hud-stat-label">${isArcade ? dict.scoreLabel : dict.coresLabel}</span>
        <span class="hud-stat-val" id="hud-objective">0</span>
      </div>
      ${
        isArcade
          ? `<div class="hud-stat">
              <span class="hud-stat-label">${dict.bestLabel}</span>
              <span class="hud-stat-val">${save.arcadeBestScore}</span>
            </div>`
          : ''
      }
      <div class="scrubber-wrap">
        <div class="scrubber-head">
          <span id="hud-title">${escHtml(state.level.title[lang])}</span>
          <span id="hud-timer">${state.level.maxSeconds.toFixed(1)}s</span>
        </div>
        <div class="scrubber-bar" id="hud-scrubber">
          <div class="scrubber-fill" id="hud-scrubber-fill"></div>
          <div id="hud-scrubber-markers"></div>
          <div class="scrubber-head-track" id="hud-scrubber-head"><div class="scrubber-head-dot"></div></div>
        </div>
      </div>
    </div>

    <div class="hud-bottom interactive">
      <div class="hud-hint" id="hud-hint">
        ${isEditorPlaytest ? `<strong style="color:var(--amber)">${escHtml(dict.autoTestNote)}</strong> · ` : `<strong style="color:var(--cyan)">${escHtml(dict.hintPrefix)}</strong> `}${escHtml(state.level.hint[lang] || dict.controlsHint)}
      </div>
      <div class="hud-abilities">
        ${
          isArcade
            ? `<div class="meter-pill"><div class="hp-pips" id="hud-hp-pips"></div></div>`
            : ''
        }
        <div class="meter-pill">
          <span>${dict.shieldLabel}</span>
          <div class="meter-track"><div class="meter-fill" id="hud-shield-bar" style="background:var(--cyan)"></div></div>
        </div>
        <div class="meter-pill">
          <span>${dict.dashLabel}</span>
          <div class="meter-track"><div class="meter-fill" id="hud-dash-bar" style="background:var(--emerald)"></div></div>
        </div>
        ${isEditorPlaytest ? `<button class="btn btn-sm btn-active" data-action="back-to-editor">${escHtml(dict.editorBackToEdit)}</button>` : ''}
        <button class="btn btn-sm btn-primary" data-action="rewind">↺ ${escHtml(dict.rewindLabel)} [Space]</button>
        <button class="btn btn-sm" data-action="undo-echo">↶ [Z]</button>
        <button class="btn btn-sm" data-action="reset">⟲ [R]</button>
      </div>
    </div>
    <div id="hud-modal-slot"></div>
  `;
}

interface HudDynamicCache {
  topEl: HTMLElement | null;
  loopEl: HTMLElement | null;
  echoesEl: HTMLElement | null;
  objEl: HTMLElement | null;
  timerEl: HTMLElement | null;
  fillEl: HTMLElement | null;
  headEl: HTMLElement | null;
  markersEl: HTMLElement | null;
  shieldEl: HTMLElement | null;
  dashEl: HTMLElement | null;
  hpEl: HTMLElement | null;
  lastLoop: string;
  lastEchoes: string;
  lastObj: string;
  lastTimer: string;
  lastPctKey: number;
  lastEventsRef: SimState['timelineEvents'] | null;
  lastEventsLen: number;
  lastShieldKey: number;
  lastDashKey: number;
  lastHp: number;
  lastMaxHp: number;
}

let hudCache: HudDynamicCache | null = null;

function getHudCache(): HudDynamicCache | null {
  if (hudCache && hudCache.topEl?.isConnected) {
    return hudCache;
  }
  const topEl = document.getElementById('hud-top');
  if (!topEl) {
    hudCache = null;
    return null;
  }
  hudCache = {
    topEl,
    loopEl: document.getElementById('hud-loop'),
    echoesEl: document.getElementById('hud-echoes'),
    objEl: document.getElementById('hud-objective'),
    timerEl: document.getElementById('hud-timer'),
    fillEl: document.getElementById('hud-scrubber-fill'),
    headEl: document.getElementById('hud-scrubber-head'),
    markersEl: document.getElementById('hud-scrubber-markers'),
    shieldEl: document.getElementById('hud-shield-bar'),
    dashEl: document.getElementById('hud-dash-bar'),
    hpEl: document.getElementById('hud-hp-pips'),
    lastLoop: '',
    lastEchoes: '',
    lastObj: '',
    lastTimer: '',
    lastPctKey: -1,
    lastEventsRef: null,
    lastEventsLen: -1,
    lastShieldKey: -1,
    lastDashKey: -1,
    lastHp: -1,
    lastMaxHp: -1,
  };
  return hudCache;
}

export function updateGameplayHudDynamic(state: SimState, arcadeCycle: number): void {
  const c = getHudCache();
  if (!c) return;
  const player = getPlayerOperative(state);

  const loopText = String(state.mode === 'arcade' ? arcadeCycle : state.echoes.length + 1);
  if (c.loopEl && loopText !== c.lastLoop) {
    c.loopEl.textContent = loopText;
    c.lastLoop = loopText;
  }

  const echoesText =
    state.mode === 'arcade'
      ? String(state.echoes.length)
      : `${state.echoes.length} / ${state.level.parEchoes}`;
  if (c.echoesEl && echoesText !== c.lastEchoes) {
    c.echoesEl.textContent = echoesText;
    c.lastEchoes = echoesText;
  }

  let objText: string;
  if (state.mode === 'arcade') {
    objText = String(state.score);
  } else {
    let alive = 0;
    for (let i = 0; i < state.cores.length; i++) {
      if (state.cores[i].alive) alive++;
    }
    objText = `${state.cores.length - alive}/${state.cores.length}`;
  }
  if (c.objEl && objText !== c.lastObj) {
    c.objEl.textContent = objText;
    c.lastObj = objText;
  }

  const remSec = Math.max(0, (state.maxTicks - state.tick) / 60);
  const timerText = `${remSec.toFixed(1)}s`;
  if (c.timerEl && timerText !== c.lastTimer) {
    c.timerEl.textContent = timerText;
    c.lastTimer = timerText;
  }

  const frac = Math.min(1, state.tick / Math.max(1, state.maxTicks));
  const pctKey = Math.round(frac * 1000);
  if (pctKey !== c.lastPctKey) {
    c.lastPctKey = pctKey;
    const scaleStr = (pctKey / 1000).toFixed(4);
    const pctStr = (pctKey / 10).toFixed(2);
    if (c.fillEl) c.fillEl.style.transform = `scaleX(${scaleStr})`;
    if (c.headEl) c.headEl.style.transform = `translateX(${pctStr}%)`;
  }

  if (
    c.markersEl &&
    (c.lastEventsRef !== state.timelineEvents || c.lastEventsLen !== state.timelineEvents.length)
  ) {
    c.lastEventsRef = state.timelineEvents;
    c.lastEventsLen = state.timelineEvents.length;
    let html = '';
    const maxTicks = Math.max(1, state.maxTicks);
    for (const ev of state.timelineEvents) {
      const mpct = Math.min(99.5, (ev.tick / maxTicks) * 100);
      const col = TIMELINE_COLORS[(Math.max(1, ev.timelineId) - 1) % TIMELINE_COLORS.length];
      html += `<span class="scrubber-marker" style="left:${mpct.toFixed(2)}%;background:${col};color:${col}"></span>`;
    }
    c.markersEl.innerHTML = html;
  }

  const shieldKey = Math.round((player.shieldEnergy / Math.max(1, player.maxShieldEnergy)) * 200);
  if (c.shieldEl && shieldKey !== c.lastShieldKey) {
    c.lastShieldKey = shieldKey;
    c.shieldEl.style.transform = `scaleX(${(shieldKey / 200).toFixed(3)})`;
  }

  const dashKey =
    player.dashCooldown <= 0 ? 200 : Math.max(0, Math.round((1 - player.dashCooldown / 90) * 200));
  if (c.dashEl && dashKey !== c.lastDashKey) {
    c.lastDashKey = dashKey;
    c.dashEl.style.transform = `scaleX(${(dashKey / 200).toFixed(3)})`;
  }

  if (c.hpEl && (player.hp !== c.lastHp || player.maxHp !== c.lastMaxHp)) {
    c.lastHp = player.hp;
    c.lastMaxHp = player.maxHp;
    let pips = '';
    for (let i = 0; i < player.maxHp; i++) {
      pips += `<span class="hp-pip ${i < player.hp ? '' : 'empty'}"></span>`;
    }
    c.hpEl.innerHTML = pips;
  }
}

export function renderVictoryModal(
  lang: Lang,
  rank: RankGrade,
  echoesUsed: number,
  totalTicks: number,
  hasNext: boolean,
  isEditorPlaytest: boolean,
): string {
  const dict = t(lang);
  const sec = (totalTicks / 60).toFixed(1);
  return `
    <div class="modal-backdrop interactive">
      <div class="modal-box">
        <div class="title-badge" style="color:var(--emerald)">${escHtml(dict.victorySub)}</div>
        <h2 class="modal-title" style="color:var(--emerald)">${escHtml(dict.victoryTitle)}</h2>
        <div class="modal-stats">
          <div class="modal-stat-item">
            <span>${escHtml(dict.rankLabel)}</span>
            <span class="rank-badge ${rankClass(rank)}" style="font-size:24px;padding:4px 12px">${rank}</span>
          </div>
          <div class="modal-stat-item">
            <span>${escHtml(dict.loopsUsed)}</span>
            <span>${echoesUsed + 1}</span>
          </div>
          <div class="modal-stat-item">
            <span>${escHtml(dict.totalTime)}</span>
            <span>${sec}s</span>
          </div>
        </div>
        <div class="modal-actions">
          ${
            isEditorPlaytest
              ? `<button class="btn btn-primary" data-action="back-to-editor">${escHtml(dict.editorBackToEdit)}</button>`
              : hasNext
                ? `<button class="btn btn-primary" data-action="next-op">${escHtml(dict.nextOp)} →</button>`
                : `<button class="btn btn-primary" data-action="open-campaign">${escHtml(dict.campaignComplete)}</button>`
          }
          <button class="btn" data-action="reset">${escHtml(dict.replayOp)}</button>
          <button class="btn" data-action="menu">${escHtml(dict.toMenu)}</button>
        </div>
      </div>
    </div>
  `;
}

export function renderDeadModal(lang: Lang, isArcade: boolean, score: number, cycle: number): string {
  const dict = t(lang);
  if (isArcade) {
    return `
      <div class="modal-backdrop interactive">
        <div class="modal-box danger">
          <h2 class="modal-title" style="color:var(--magenta)">${escHtml(dict.arcadeOverTitle)}</h2>
          <p class="modal-sub">${escHtml(dict.arcadeOverSub)}</p>
          <div class="modal-stats">
            <div class="modal-stat-item"><span>${escHtml(dict.cycleLabel)}</span><span>${cycle}</span></div>
            <div class="modal-stat-item"><span>${escHtml(dict.scoreLabel)}</span><span>${score}</span></div>
          </div>
          <div class="modal-actions">
            <button class="btn btn-accent" data-action="start-arcade">${escHtml(dict.retryArcade)}</button>
            <button class="btn" data-action="menu">${escHtml(dict.toMenu)}</button>
          </div>
        </div>
      </div>
    `;
  }
  return `
    <div class="modal-backdrop interactive">
      <div class="modal-box danger">
        <h2 class="modal-title" style="color:var(--magenta)">${escHtml(dict.deadTitle)}</h2>
        <p class="modal-sub">${escHtml(dict.deadSub)}</p>
        <div class="modal-actions">
          <button class="btn btn-primary" data-action="rewind">${escHtml(dict.retryLoop)}</button>
          <button class="btn" data-action="undo-echo">${escHtml(dict.undoEcho)}</button>
          <button class="btn" data-action="reset">${escHtml(dict.restartOp)}</button>
        </div>
      </div>
    </div>
  `;
}

export function renderUpgradeModal(lang: Lang, choices: UpgradeDef[], cycle: number): string {
  const dict = t(lang);
  const cards = choices
    .map(
      (u, idx) => `
        <button class="upgrade-card" data-action="pick-upgrade" data-index="${idx}" style="border-color:${u.accent}66">
          <div class="upgrade-icon" style="color:${u.accent}">${u.icon}</div>
          <div class="upgrade-name" style="color:${u.accent}">${escHtml(u.name[lang])}</div>
          <div class="upgrade-desc">${escHtml(u.desc[lang])}</div>
        </button>
      `,
    )
    .join('');

  return `
    <div class="modal-backdrop interactive">
      <div class="modal-box" style="width:min(700px,95vw)">
        <div class="title-badge" style="color:var(--emerald)">${escHtml(dict.arcadeWaveIntro)} · ${cycle + 1}</div>
        <h2 class="modal-title" style="color:var(--cyan)">${escHtml(dict.arcadeUpgradeTitle)}</h2>
        <p class="modal-sub">${escHtml(dict.arcadeUpgradeSub)}</p>
        <div class="upgrade-grid">${cards}</div>
      </div>
    </div>
  `;
}
