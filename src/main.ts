import { SynthAudio } from './audio/synth';
import { ATTRACT_LEVEL, buildArcadeWave, pickArcadeUpgrades } from './content/arcade';
import { CAMPAIGN_LEVELS } from './content/campaign';
import { SpringGrid } from './engine/grid';
import {
  commitCurrentLoopAsEcho,
  computeCampaignRank,
  createSimState,
  getPlayerOperative,
  stepSim,
} from './engine/sim';
import { t } from './i18n';
import { ParticleSystem } from './render/particles';
import { NeonRenderer } from './render/renderer';
import {
  DEFAULT_UPGRADE_STATS,
  FIXED_DT,
  MAX_ARCADE_ECHOES,
  TIMELINE_COLORS,
} from './types';
import type {
  InputFrame,
  Lang,
  RankGrade,
  RecordedEcho,
  SaveData,
  SimState,
  UpgradeDef,
  UpgradeStats,
} from './types';
import {
  createPresetCrossfire,
  createPresetMirrorVault,
  LevelEditor,
} from './ui/editor';
import type { EditorTool } from './ui/editor';
import {
  renderCampaignSelect,
  renderDeadModal,
  renderGameplayShell,
  renderMainMenu,
  renderUpgradeModal,
  renderVictoryModal,
  updateGameplayHudDynamic,
} from './ui/hud';

const SAVE_KEY = 'chrono_protocol_save_v1';

const RANK_ORDER: Record<RankGrade, number> = {
  B: 1,
  A: 2,
  S: 3,
  'S+': 4,
};

function loadSave(): SaveData {
  try {
    const raw = localStorage.getItem(SAVE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<SaveData>;
      return {
        lang: parsed.lang === 'en' ? 'en' : 'ru',
        campaignRanks: parsed.campaignRanks ?? {},
        campaignBestEchoes: parsed.campaignBestEchoes ?? {},
        arcadeBestCycle: parsed.arcadeBestCycle ?? 0,
        arcadeBestScore: parsed.arcadeBestScore ?? 0,
        muted: Boolean(parsed.muted),
        customLevelJson: parsed.customLevelJson,
      };
    }
  } catch {
    // ignore storage errors
  }
  return {
    lang: 'ru',
    campaignRanks: {},
    campaignBestEchoes: {},
    arcadeBestCycle: 0,
    arcadeBestScore: 0,
    muted: false,
  };
}

function persistSave(data: SaveData): void {
  try {
    localStorage.setItem(SAVE_KEY, JSON.stringify(data));
  } catch {
    // ignore quota/private mode errors
  }
}

type AppScreen = 'menu' | 'campaign_select' | 'playing' | 'editor';

class GameApp {
  private canvas: HTMLCanvasElement;
  private uiRoot: HTMLElement;
  private renderer: NeonRenderer;
  private grid = new SpringGrid();
  private particles = new ParticleSystem();
  private audio: SynthAudio;
  private save: SaveData;
  private editor: LevelEditor;

  private screen: AppScreen = 'menu';
  private sim: SimState;
  private isEditorPlaytest = false;
  private currentOpIdx = 0;

  // Arcade meta-state
  private arcadeSeed = 133742;
  private arcadeCycle = 1;
  private arcadeScore = 0;
  private arcadeEchoes: RecordedEcho[] = [];
  private arcadeStats: UpgradeStats = { ...DEFAULT_UPGRADE_STATS };
  private upgradeChoices: UpgradeDef[] | null = null;
  private pendingModalShown = false;

  // Timing & feel
  private lastRaf = 0;
  private accumulator = 0;
  private hitStop = 0;
  private attractTimer = 0;

  // Input state (layout-independent KeyboardEvent.code)
  private keys = new Set<string>();
  private mouseWorldX = 600;
  private mouseWorldY = 375;
  private mouseLeft = false;
  private mouseRight = false;
  private dashQueued = false;

  constructor() {
    const canvas = document.getElementById('game-canvas') as HTMLCanvasElement | null;
    const uiRoot = document.getElementById('ui-root');
    if (!canvas || !uiRoot) throw new Error('Missing canvas or ui-root');
    this.canvas = canvas;
    this.uiRoot = uiRoot;

    this.save = loadSave();
    this.audio = new SynthAudio(this.save.muted);
    this.renderer = new NeonRenderer(canvas);
    this.editor = new LevelEditor(this.save.customLevelJson);

    this.sim = this.createAttractState();

    this.renderer.resize();
    window.addEventListener('resize', () => this.renderer.resize());
    this.bindInputs();
    this.bindUiClicks();
    this.renderScreenUI();

    this.lastRaf = performance.now();
    requestAnimationFrame((ts) => this.loop(ts));
  }

  private createAttractState(): SimState {
    // Autonomous neon battle behind the title screen!
    const demoEchoes: RecordedEcho[] = [0, 1, 2].map((i) => ({
      id: i + 1,
      colorIndex: i,
      stats: { ...DEFAULT_UPGRADE_STATS, extraBounces: 2 },
      frames: Array.from({ length: 720 }, (_, tick) => {
        const a = tick * 0.032 + i * ((Math.PI * 2) / 3);
        const r = 210 + Math.sin(tick * 0.05 + i) * 65;
        const tx = 600 + Math.cos(a) * r;
        const ty = 375 + Math.sin(a) * r * 0.72;
        return {
          mx: Math.cos(a + Math.PI * 0.5),
          my: Math.sin(a + Math.PI * 0.5),
          aimX: i % 2 === 0 ? 140 : 1060,
          aimY: 375 + Math.sin(tick * 0.07 + i) * 260,
          fire: tick % 18 === i * 5,
          dash: tick % 160 === i * 50,
          shield: tick % 120 > 85 && Math.hypot(tx - 600, ty - 375) > 150,
        };
      }),
    }));
    return createSimState(ATTRACT_LEVEL, demoEchoes, 'attract');
  }

  private bindInputs(): void {
    window.addEventListener('keydown', (e) => {
      this.audio.unlock();
      if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code)) {
        e.preventDefault();
      }
      if (e.target instanceof HTMLTextAreaElement || e.target instanceof HTMLInputElement) {
        return;
      }

      if (!this.keys.has(e.code)) {
        if (e.code === 'ShiftLeft' || e.code === 'ShiftRight' || e.code === 'KeyL') {
          this.dashQueued = true;
        }
        if (this.screen === 'playing' && !this.upgradeChoices) {
          if (e.code === 'Space' || e.code === 'KeyE') {
            this.handleRewindAction();
          } else if (e.code === 'KeyZ' || e.code === 'Backspace') {
            this.handleUndoEcho();
          } else if (e.code === 'KeyR') {
            this.handleResetLevel();
          } else if (e.code === 'Escape') {
            if (this.isEditorPlaytest) this.returnToEditor();
            else this.openCampaignSelectOrMenu();
          }
        } else if (this.screen === 'editor' && e.code === 'Escape') {
          if (this.editor.jsonModalOpen) {
            this.editor.jsonModalOpen = false;
            this.renderScreenUI();
          } else {
            this.goToMenu();
          }
        }
      }
      this.keys.add(e.code);
      if (['KeyW', 'KeyA', 'KeyS', 'KeyD', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.code)) {
        this.renderer.cancelRewind();
      }
    });

    window.addEventListener('keyup', (e) => {
      this.keys.delete(e.code);
    });

    window.addEventListener('blur', () => {
      this.keys.clear();
      this.mouseLeft = false;
      this.mouseRight = false;
    });

    this.canvas.addEventListener('contextmenu', (e) => {
      e.preventDefault();
    });

    window.addEventListener('mousemove', (e) => {
      const w = this.renderer.screenToWorld(e.clientX, e.clientY);
      this.mouseWorldX = w.x;
      this.mouseWorldY = w.y;
      if (this.screen === 'editor' && !this.editor.jsonModalOpen) {
        this.editor.onPointerMove(w.x, w.y);
      }
    });

    this.canvas.addEventListener('mousedown', (e) => {
      this.audio.unlock();
      const w = this.renderer.screenToWorld(e.clientX, e.clientY);
      this.mouseWorldX = w.x;
      this.mouseWorldY = w.y;
      if (this.screen === 'editor' && !this.editor.jsonModalOpen) {
        const changed = this.editor.onPointerDown(w.x, w.y, e.button);
        if (changed) this.refreshEditorPreview();
        return;
      }
      if (this.screen === 'playing') {
        this.renderer.cancelRewind();
        if (e.button === 0) this.mouseLeft = true;
        if (e.button === 2) this.mouseRight = true;
      }
    });

    window.addEventListener('mouseup', (e) => {
      if (e.button === 0) this.mouseLeft = false;
      if (e.button === 2) this.mouseRight = false;
      if (this.screen === 'editor' && !this.editor.jsonModalOpen) {
        const w = this.renderer.screenToWorld(e.clientX, e.clientY);
        const changed = this.editor.onPointerUp(w.x, w.y);
        if (changed) this.refreshEditorPreview();
      }
    });
  }

  private bindUiClicks(): void {
    this.uiRoot.addEventListener('click', (e) => {
      this.audio.unlock();
      const el = (e.target as HTMLElement).closest('button');
      if (!el) return;

      const editorTool = el.getAttribute('data-editor-tool') as EditorTool | null;
      if (editorTool) {
        this.editor.tool = editorTool;
        this.renderScreenUI();
        return;
      }
      const editorCh = el.getAttribute('data-editor-ch') as 'A' | 'B' | 'C' | 'D' | null;
      if (editorCh) {
        this.editor.channel = editorCh;
        this.renderScreenUI();
        return;
      }

      const action = el.getAttribute('data-action');
      if (!action) return;

      switch (action) {
        case 'toggle-lang':
          this.save.lang = this.save.lang === 'ru' ? 'en' : 'ru';
          persistSave(this.save);
          this.renderScreenUI();
          this.syncModalIfNeeded();
          break;
        case 'toggle-mute':
          this.save.muted = !this.save.muted;
          this.audio.setMuted(this.save.muted);
          persistSave(this.save);
          this.renderScreenUI();
          this.syncModalIfNeeded();
          break;
        case 'menu':
          this.goToMenu();
          break;
        case 'open-campaign':
          this.screen = 'campaign_select';
          this.renderScreenUI();
          break;
        case 'select-op': {
          const idx = Number(el.getAttribute('data-index') ?? '0');
          this.startCampaignOp(idx);
          break;
        }
        case 'start-arcade':
          this.startArcadeRun();
          break;
        case 'open-editor':
          this.openEditor();
          break;
        case 'rewind':
          this.handleRewindAction();
          break;
        case 'undo-echo':
          this.handleUndoEcho();
          break;
        case 'reset':
          this.handleResetLevel();
          break;
        case 'next-op':
          if (this.currentOpIdx + 1 < CAMPAIGN_LEVELS.length) {
            this.startCampaignOp(this.currentOpIdx + 1);
          } else {
            this.screen = 'campaign_select';
            this.renderScreenUI();
          }
          break;
        case 'pick-upgrade': {
          const idx = Number(el.getAttribute('data-index') ?? '0');
          if (this.upgradeChoices && this.upgradeChoices[idx]) {
            this.applyUpgradeAndAdvanceArcade(this.upgradeChoices[idx]);
          }
          break;
        }
        case 'back-to-editor':
          this.returnToEditor();
          break;
        case 'editor-playtest':
          this.saveEditorJson();
          this.isEditorPlaytest = true;
          this.screen = 'playing';
          this.grid.reset();
          this.particles.clear();
          this.sim = createSimState(this.editor.level, [], 'editor');
          this.pendingModalShown = false;
          this.renderScreenUI();
          break;
        case 'editor-preset-1':
          this.editor.level = createPresetMirrorVault();
          this.refreshEditorPreview();
          break;
        case 'editor-preset-2':
          this.editor.level = createPresetCrossfire();
          this.refreshEditorPreview();
          break;
        case 'editor-clear':
          this.editor.clearLevel();
          this.refreshEditorPreview();
          break;
        case 'editor-reqplates':
          this.editor.requiredPlates = this.editor.requiredPlates === 1 ? 2 : 1;
          this.renderScreenUI();
          break;
        case 'editor-invert':
          this.editor.inverted = !this.editor.inverted;
          this.renderScreenUI();
          break;
        case 'editor-snap':
          this.editor.snapGrid = !this.editor.snapGrid;
          this.renderScreenUI();
          break;
        case 'editor-json':
          this.editor.jsonStatus = '';
          this.editor.jsonModalOpen = true;
          this.renderScreenUI();
          break;
        case 'editor-json-close':
          this.editor.jsonModalOpen = false;
          this.renderScreenUI();
          break;
        case 'editor-json-copy': {
          const area = document.getElementById('editor-json-area') as HTMLTextAreaElement | null;
          if (area) {
            navigator.clipboard?.writeText(area.value).catch(() => {});
            area.select();
          }
          this.editor.jsonStatus = t(this.save.lang).editorCopied;
          this.renderScreenUI();
          break;
        }
        case 'editor-json-load': {
          const area = document.getElementById('editor-json-area') as HTMLTextAreaElement | null;
          if (!area) break;
          const parsed = this.editor.validateJson(area.value);
          if (!parsed) {
            this.editor.jsonStatus = t(this.save.lang).editorInvalidJson;
            this.renderScreenUI();
          } else {
            this.editor.level = parsed;
            this.editor.jsonStatus = t(this.save.lang).editorLoaded;
            this.editor.jsonModalOpen = false;
            this.refreshEditorPreview();
            this.renderScreenUI();
          }
          break;
        }
      }
    });
  }

  private saveEditorJson(): void {
    this.save.customLevelJson = this.editor.exportJson();
    persistSave(this.save);
  }

  private refreshEditorPreview(): void {
    this.saveEditorJson();
    this.sim = createSimState(this.editor.level, [], 'editor');
  }

  private openCampaignSelectOrMenu(): void {
    if (this.sim.mode === 'campaign') {
      this.screen = 'campaign_select';
      this.renderScreenUI();
    } else {
      this.goToMenu();
    }
  }

  private goToMenu(): void {
    this.screen = 'menu';
    this.isEditorPlaytest = false;
    this.upgradeChoices = null;
    this.pendingModalShown = false;
    this.grid.reset();
    this.particles.clear();
    this.sim = this.createAttractState();
    this.audio.setTimelineCount(1);
    this.renderScreenUI();
  }

  private openEditor(): void {
    this.screen = 'editor';
    this.isEditorPlaytest = false;
    this.upgradeChoices = null;
    this.pendingModalShown = false;
    this.grid.reset();
    this.particles.clear();
    this.sim = createSimState(this.editor.level, [], 'editor');
    this.renderScreenUI();
  }

  private returnToEditor(): void {
    this.openEditor();
  }

  private startCampaignOp(index: number): void {
    this.currentOpIdx = Math.max(0, Math.min(CAMPAIGN_LEVELS.length - 1, index));
    this.isEditorPlaytest = false;
    this.upgradeChoices = null;
    this.pendingModalShown = false;
    this.screen = 'playing';
    this.dashQueued = false;
    this.grid.reset();
    this.particles.clear();
    this.sim = createSimState(CAMPAIGN_LEVELS[this.currentOpIdx], [], 'campaign');
    this.audio.setTimelineCount(1);
    this.renderScreenUI();
  }

  private startArcadeRun(): void {
    this.isEditorPlaytest = false;
    this.arcadeSeed = (Date.now() & 0xffffffff) >>> 0;
    this.arcadeCycle = 1;
    this.arcadeScore = 0;
    this.arcadeEchoes = [];
    this.arcadeStats = { ...DEFAULT_UPGRADE_STATS };
    this.upgradeChoices = null;
    this.pendingModalShown = false;
    this.screen = 'playing';
    this.grid.reset();
    this.particles.clear();
    const level = buildArcadeWave(this.arcadeCycle, this.arcadeSeed);
    this.sim = createSimState(level, this.arcadeEchoes, 'arcade', this.arcadeStats);
    this.audio.setTimelineCount(1);
    this.renderScreenUI();
  }

  private applyUpgradeAndAdvanceArcade(u: UpgradeDef): void {
    this.arcadeStats = u.apply(this.arcadeStats);
    this.arcadeCycle++;
    this.upgradeChoices = null;
    this.pendingModalShown = false;
    const ghosts = this.sim.operatives.map((op) => ({
      color: TIMELINE_COLORS[op.colorIndex % TIMELINE_COLORS.length],
      trail: [...op.trail, { x: op.x, y: op.y }],
    }));
    const level = buildArcadeWave(this.arcadeCycle, this.arcadeSeed);
    this.sim = createSimState(level, this.arcadeEchoes, 'arcade', this.arcadeStats);
    this.sim.score = this.arcadeScore;
    this.renderer.triggerRewind(ghosts);
    this.grid.applyRadialImpulse(600, 375, 700, -180);
    this.audio.playRewind();
    this.audio.setTimelineCount(Math.min(4, this.arcadeEchoes.length + 1));
    this.renderScreenUI();
  }

  private handleRewindAction(): void {
    if (this.screen !== 'playing' || this.upgradeChoices) return;
    if (this.sim.mode === 'arcade') {
      if (this.sim.status === 'failed') {
        this.startArcadeRun();
      }
      return;
    }
    if (this.sim.status === 'victory') return;

    const ghosts = this.sim.operatives.map((op) => ({
      color: TIMELINE_COLORS[op.colorIndex % TIMELINE_COLORS.length],
      trail: [...op.trail, { x: op.x, y: op.y }],
    }));
    const newEcho = commitCurrentLoopAsEcho(this.sim);
    const echoes = [...this.sim.echoes, newEcho];
    const totalElapsed = this.sim.totalElapsedTicks;

    this.sim = createSimState(this.sim.level, echoes, this.sim.mode, this.sim.playerStats, totalElapsed);
    this.dashQueued = false;
    this.pendingModalShown = false;
    this.clearModalSlot();
    this.renderer.triggerRewind(ghosts);
    this.grid.applyRadialImpulse(600, 375, 700, -190);
    this.audio.playRewind();
    this.audio.setTimelineCount(echoes.length + 1);
  }

  private handleUndoEcho(): void {
    if (this.screen !== 'playing' || this.sim.mode === 'arcade') return;
    if (this.sim.echoes.length === 0) {
      this.handleResetLevel();
      return;
    }
    const echoes = this.sim.echoes.slice(0, -1);
    this.sim = createSimState(this.sim.level, echoes, this.sim.mode, this.sim.playerStats, this.sim.totalElapsedTicks);
    this.pendingModalShown = false;
    this.clearModalSlot();
    this.audio.playRewind();
    this.audio.setTimelineCount(echoes.length + 1);
  }

  private handleResetLevel(): void {
    if (this.screen !== 'playing') return;
    if (this.sim.mode === 'arcade') {
      this.startArcadeRun();
      return;
    }
    this.sim = createSimState(this.sim.level, [], this.sim.mode);
    this.dashQueued = false;
    this.pendingModalShown = false;
    this.clearModalSlot();
    this.grid.reset();
    this.particles.clear();
    this.audio.setTimelineCount(1);
  }

  private samplePlayerInput(): InputFrame {
    let mx = 0;
    let my = 0;
    if (this.keys.has('KeyA') || this.keys.has('ArrowLeft')) mx -= 1;
    if (this.keys.has('KeyD') || this.keys.has('ArrowRight')) mx += 1;
    if (this.keys.has('KeyW') || this.keys.has('ArrowUp')) my -= 1;
    if (this.keys.has('KeyS') || this.keys.has('ArrowDown')) my += 1;

    const dash = this.dashQueued;
    this.dashQueued = false;

    const fire =
      this.mouseLeft || this.keys.has('KeyJ') || this.keys.has('KeyF');
    const shield =
      this.mouseRight || this.keys.has('KeyQ') || this.keys.has('KeyK');

    return {
      mx,
      my,
      aimX: this.mouseWorldX,
      aimY: this.mouseWorldY,
      fire,
      dash,
      shield,
    };
  }

  private consumeSimEvents(): void {
    const dict = t(this.save.lang);
    for (const ev of this.sim.simEvents) {
      switch (ev.kind) {
        case 'fire':
          this.particles.burst(ev.x, ev.y, 4, ev.color ?? '#00e5ff', 50, 140, 0.16, 2.5);
          if (this.screen === 'playing') this.audio.playFire(ev.timelineId !== undefined);
          break;
        case 'bounce':
          this.particles.burst(ev.x, ev.y, 9, ev.color ?? '#a855f7', 80, 220, 0.3, 3);
          this.particles.ring(ev.x, ev.y, 34, '#a855f7', 0.25, 2.5);
          if (this.screen === 'playing') this.audio.playBounce(ev.value ?? 0);
          break;
        case 'shield_block':
          this.particles.burst(ev.x, ev.y, 3, ev.color ?? '#00e5ff', 70, 170, 0.2, 2.5);
          if (this.screen === 'playing') this.audio.playShieldBlock();
          break;
        case 'shield_reflect':
          this.particles.burst(ev.x, ev.y, 16, '#ffffff', 120, 320, 0.4, 3.5);
          this.particles.ring(ev.x, ev.y, 58, ev.color ?? '#00e5ff', 0.34, 4);
          this.particles.callout(dict.calloutReflect, ev.x, ev.y - 24, '#00e5ff', 0.9);
          this.grid.applyRadialImpulse(ev.x, ev.y, 160, 120);
          this.renderer.addShake(0.32);
          if (this.screen === 'playing') this.audio.playShieldReflect();
          break;
        case 'dash':
          this.particles.burst(ev.x, ev.y, 10, ev.color ?? '#00e5ff', 80, 200, 0.32, 3);
          this.grid.applyRadialImpulse(ev.x, ev.y, 120, 90);
          if (this.screen === 'playing') this.audio.playDash();
          break;
        case 'emp':
          this.particles.ring(ev.x, ev.y, ev.value ?? 130, ev.color ?? '#00e5ff', 0.4, 4);
          this.grid.applyRadialImpulse(ev.x, ev.y, ev.value ?? 130, 180);
          if (ev.value && ev.value >= 120 && this.screen === 'playing') {
            this.particles.callout(dict.calloutEmp, ev.x, ev.y - 24, '#00ff9d', 0.85);
          }
          break;
        case 'plate_on':
          this.particles.ring(ev.x, ev.y, 56, '#00e5ff', 0.35, 3);
          if (this.screen === 'playing') this.audio.playPlateOn();
          break;
        case 'armor_block':
          this.particles.burst(ev.x, ev.y, 7, '#ffb800', 80, 210, 0.25, 2.5);
          this.particles.callout(dict.calloutArmor, ev.x, ev.y - 18, '#ffb800', 0.65);
          if (this.screen === 'playing') this.audio.playArmorBlock();
          break;
        case 'core_hit':
          this.particles.burst(ev.x, ev.y, 10, ev.color ?? '#00ff9d', 90, 260, 0.35, 3);
          this.renderer.addShake(0.22);
          if (this.screen === 'playing') this.audio.playCoreHit();
          break;
        case 'sync_need_more':
          this.particles.callout(dict.calloutNeedSync, ev.x, ev.y, '#ffb800', 1.15);
          break;
        case 'chrono_shatter':
          this.particles.burst(ev.x, ev.y, 44, ev.color ?? '#ff2a85', 140, 420, 0.72, 4.5);
          this.particles.ring(ev.x, ev.y, 140, ev.color ?? '#ff2a85', 0.55, 6);
          this.particles.ring(ev.x, ev.y, 85, '#ffffff', 0.38, 3);
          this.particles.callout(dict.calloutSync, ev.x, ev.y - 34, '#ff2a85', 1.35);
          this.grid.applyRadialImpulse(ev.x, ev.y, 320, 320);
          this.renderer.addShake(0.7);
          this.hitStop = 0.045;
          if (this.screen === 'playing') this.audio.playChronoShatter();
          break;
        case 'turret_kill':
        case 'drone_kill':
          this.particles.burst(ev.x, ev.y, 26, '#ff6b35', 100, 320, 0.55, 3.8);
          this.particles.ring(ev.x, ev.y, 70, '#ffb800', 0.38, 4);
          this.grid.applyRadialImpulse(ev.x, ev.y, 170, 150);
          this.renderer.addShake(0.35);
          if (this.screen === 'playing') this.audio.playCoreHit();
          break;
        case 'chain_shock':
          if (ev.x2 !== undefined && ev.y2 !== undefined) {
            this.particles.arc(ev.x, ev.y, ev.x2, ev.y2, '#a855f7');
          }
          break;
        case 'timeline_shift':
          this.particles.ring(ev.x, ev.y, 110, '#00ff9d', 0.65, 4);
          this.particles.callout(dict.calloutShift, ev.x, ev.y - 34, '#00ff9d', 1.5);
          if (this.screen === 'playing') this.audio.playTimelineShift();
          break;
        case 'operative_death':
          this.particles.burst(ev.x, ev.y, 32, ev.color ?? '#ff2a55', 110, 340, 0.6, 3.8);
          this.particles.ring(ev.x, ev.y, 90, '#ff2a55', 0.45, 4);
          this.renderer.addShake(0.55);
          if (this.screen === 'playing') this.audio.playDeath();
          break;
        case 'operative_hit':
          this.particles.burst(ev.x, ev.y, 14, '#ff4d6d', 100, 260, 0.4, 3.2);
          this.renderer.addShake(0.4);
          if (this.screen === 'playing') this.audio.playCoreHit();
          break;
        case 'bolt_wall':
          this.particles.burst(ev.x, ev.y, 5, ev.color ?? '#00e5ff', 40, 120, 0.18, 2);
          break;
        case 'victory':
          if (this.screen === 'playing') this.audio.playVictory();
          break;
      }
    }
  }

  private clearModalSlot(): void {
    const slot = document.getElementById('hud-modal-slot');
    if (slot) slot.innerHTML = '';
  }

  private syncModalIfNeeded(): void {
    if (this.screen !== 'playing') return;
    const slot = document.getElementById('hud-modal-slot');
    if (!slot) return;
    if (this.upgradeChoices) {
      slot.innerHTML = renderUpgradeModal(this.save.lang, this.upgradeChoices, this.arcadeCycle);
      return;
    }
    if (this.sim.status === 'victory' && this.sim.mode !== 'arcade') {
      const rank = computeCampaignRank(
        this.sim.level,
        this.sim.echoes.length,
        this.sim.totalElapsedTicks,
      );
      slot.innerHTML = renderVictoryModal(
        this.save.lang,
        rank,
        this.sim.echoes.length,
        this.sim.totalElapsedTicks,
        this.currentOpIdx + 1 < CAMPAIGN_LEVELS.length,
        this.isEditorPlaytest,
      );
    } else if (this.sim.status === 'failed') {
      slot.innerHTML = renderDeadModal(
        this.save.lang,
        this.sim.mode === 'arcade',
        this.arcadeScore,
        this.arcadeCycle,
      );
    }
  }

  private handleEndOfTickStatus(): void {
    if (this.screen !== 'playing' || this.pendingModalShown) return;

    if (this.sim.status === 'victory') {
      if (this.sim.mode === 'arcade') {
        this.arcadeScore = this.sim.score + this.arcadeCycle * 250;
        const newEcho = commitCurrentLoopAsEcho(this.sim);
        this.arcadeEchoes = [...this.arcadeEchoes, newEcho];
        if (this.arcadeEchoes.length > MAX_ARCADE_ECHOES) {
          this.arcadeEchoes = this.arcadeEchoes.slice(-MAX_ARCADE_ECHOES);
        }
        if (this.arcadeCycle > this.save.arcadeBestCycle) {
          this.save.arcadeBestCycle = this.arcadeCycle;
        }
        if (this.arcadeScore > this.save.arcadeBestScore) {
          this.save.arcadeBestScore = this.arcadeScore;
        }
        persistSave(this.save);
        this.upgradeChoices = pickArcadeUpgrades(this.arcadeCycle, this.arcadeSeed);
        this.pendingModalShown = true;
        this.syncModalIfNeeded();
      } else {
        const rank = computeCampaignRank(
          this.sim.level,
          this.sim.echoes.length,
          this.sim.totalElapsedTicks,
        );
        if (this.sim.mode === 'campaign') {
          const prevRank = this.save.campaignRanks[this.sim.level.id];
          if (!prevRank || RANK_ORDER[rank] > RANK_ORDER[prevRank]) {
            this.save.campaignRanks[this.sim.level.id] = rank;
          }
          const prevEcho = this.save.campaignBestEchoes[this.sim.level.id];
          if (prevEcho === undefined || this.sim.echoes.length < prevEcho) {
            this.save.campaignBestEchoes[this.sim.level.id] = this.sim.echoes.length;
          }
          persistSave(this.save);
        }
        this.pendingModalShown = true;
        this.syncModalIfNeeded();
      }
    } else if (this.sim.status === 'failed') {
      if (
        this.sim.failReason === 'time_up' &&
        (this.sim.mode === 'campaign' || this.sim.mode === 'editor')
      ) {
        // UX rule: automatically commit alive recording at timer expiry and rewind!
        this.particles.callout(
          t(this.save.lang).calloutAutoLoop,
          600,
          340,
          '#00e5ff',
          1.2,
        );
        this.handleRewindAction();
        return;
      }
      if (this.sim.mode === 'arcade') {
        this.arcadeScore = Math.max(this.arcadeScore, this.sim.score);
        if (this.arcadeScore > this.save.arcadeBestScore) {
          this.save.arcadeBestScore = this.arcadeScore;
        }
        if (this.arcadeCycle > this.save.arcadeBestCycle) {
          this.save.arcadeBestCycle = this.arcadeCycle;
        }
        persistSave(this.save);
      }
      this.pendingModalShown = true;
      this.syncModalIfNeeded();
    }
  }

  private renderScreenUI(): void {
    const lang: Lang = this.save.lang;
    const muted = this.save.muted;
    if (this.screen === 'menu') {
      this.uiRoot.innerHTML = renderMainMenu(lang, muted);
    } else if (this.screen === 'campaign_select') {
      this.uiRoot.innerHTML = renderCampaignSelect(lang, muted, CAMPAIGN_LEVELS, this.save);
    } else if (this.screen === 'editor') {
      this.uiRoot.innerHTML = this.editor.renderUI(lang, muted);
    } else if (this.screen === 'playing') {
      this.uiRoot.innerHTML = renderGameplayShell(
        lang,
        muted,
        this.sim,
        this.arcadeCycle,
        this.save,
        this.isEditorPlaytest,
      );
      updateGameplayHudDynamic(this.sim, this.arcadeCycle);
      this.syncModalIfNeeded();
    }
  }

  private loop(now: number): void {
    const rawDt = Math.min(0.05, Math.max(0, (now - this.lastRaf) / 1000));
    this.lastRaf = now;

    if (this.hitStop > 0) {
      this.hitStop -= rawDt;
    } else {
      this.accumulator += rawDt;
      while (this.accumulator >= FIXED_DT) {
        this.accumulator -= FIXED_DT;
        if (this.screen === 'menu' || this.screen === 'campaign_select') {
          this.attractTimer += FIXED_DT;
          const tNow = this.sim.tick;
          const pInput: InputFrame = {
            mx: Math.cos(tNow * 0.028),
            my: Math.sin(tNow * 0.028),
            aimX: tNow % 240 < 120 ? 140 : 1060,
            aimY: 375 + Math.sin(tNow * 0.06) * 200,
            fire: tNow % 20 === 0,
            dash: tNow % 175 === 0,
            shield: false,
          };
          stepSim(this.sim, pInput);
          this.consumeSimEvents();
          if (this.sim.status !== 'playing' || this.attractTimer > 11.5) {
            this.attractTimer = 0;
            this.sim = this.createAttractState();
          }
        } else if (this.screen === 'playing' && !this.upgradeChoices && this.sim.status === 'playing') {
          const input = this.samplePlayerInput();
          stepSim(this.sim, input);
          this.consumeSimEvents();
          this.handleEndOfTickStatus();
          // Keep player trail crisp
          void getPlayerOperative(this.sim);
        }
        this.grid.step(FIXED_DT);
        this.particles.step(FIXED_DT);
      }
    }

    if (this.screen === 'playing') {
      updateGameplayHudDynamic(this.sim, this.arcadeCycle);
    }

    this.renderer.render(this.sim, this.grid, this.particles, rawDt, {
      isMenuAttract: this.screen === 'menu' || this.screen === 'campaign_select',
      editorOverlay:
        this.screen === 'editor'
          ? (ctx) => this.editor.drawOverlay(ctx)
          : undefined,
    });

    requestAnimationFrame((ts) => this.loop(ts));
  }
}

window.addEventListener('DOMContentLoaded', () => {
  new GameApp();
});
