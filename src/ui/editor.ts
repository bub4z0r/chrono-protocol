import { t } from '../i18n';
import { ARENA_H, ARENA_W, CHANNEL_COLORS } from '../types';
import type { ChannelId, Lang, LevelDef } from '../types';
import { escHtml, renderCornerControls } from './hud';

export type EditorTool =
  | 'spawn'
  | 'wall'
  | 'mirror_slash'
  | 'mirror_back'
  | 'mirror_h'
  | 'mirror_v'
  | 'plate'
  | 'gate_h'
  | 'gate_v'
  | 'laser_u'
  | 'laser_d'
  | 'laser_l'
  | 'laser_r'
  | 'turret'
  | 'armored'
  | 'core'
  | 'sync'
  | 'erase';

export function createPresetMirrorVault(): LevelDef {
  return {
    id: 'custom-mirror-vault',
    title: { ru: 'Зеркальный сейф', en: 'Mirror Vault' },
    subtitle: { ru: 'Пользовательская арена', en: 'Custom Arena' },
    hint: {
      ru: 'Используйте зеркала по краям, чтобы поразить синхронное ядро из двух линий!',
      en: 'Use the side mirrors to crossfire the Sync Core from two timelines!',
    },
    maxSeconds: 16,
    parEchoes: 1,
    parTotalTicks: 900,
    spawn: { x: 200, y: 375 },
    walls: [
      { x: 520, y: 200, w: 40, h: 350 },
    ],
    mirrors: [
      { id: 'em-1', x1: 720, y1: 60, x2: 820, y2: 160 },
      { id: 'em-2', x1: 720, y1: 690, x2: 820, y2: 590 },
      { id: 'em-3', x1: 1020, y1: 160, x2: 1120, y2: 260 },
    ],
    plates: [],
    gates: [],
    lasers: [],
    turrets: [
      { id: 'et-1', x: 960, y: 375, armored: false, initialAngle: Math.PI, fireIntervalTicks: 52 },
    ],
    cores: [{ id: 'ec-1', x: 770, y: 375, kind: 'sync', hp: 1, requiredTimelines: 2 }],
  };
}

export function createPresetCrossfire(): LevelDef {
  return {
    id: 'custom-crossfire',
    title: { ru: 'Перекрёстный огонь', en: 'Crossfire Arena' },
    subtitle: { ru: 'Пользовательская арена', en: 'Custom Arena' },
    hint: {
      ru: 'Удержите плиту A и отразите выстрел турели, чтобы открыть шлюз.',
      en: 'Hold plate A and deflect turret fire to breach the gate.',
    },
    maxSeconds: 16,
    parEchoes: 2,
    parTotalTicks: 1400,
    spawn: { x: 160, y: 375 },
    walls: [
      { x: 600, y: 0, w: 32, h: 290 },
      { x: 600, y: 460, w: 32, h: 290 },
    ],
    mirrors: [
      { id: 'cf-m1', x1: 360, y1: 120, x2: 460, y2: 220 },
    ],
    plates: [{ id: 'cf-p1', x: 380, y: 580, radius: 28, channel: 'A' }],
    gates: [{ id: 'cf-g1', x: 600, y: 290, w: 32, h: 170, channel: 'A' }],
    lasers: [{ id: 'cf-l1', x: 590, y: 495, dx: -1, dy: 0 }],
    turrets: [
      { id: 'cf-t1', x: 880, y: 220, armored: true, initialAngle: Math.PI, fireIntervalTicks: 48, hp: 2 },
    ],
    cores: [{ id: 'cf-c1', x: 1000, y: 375, kind: 'normal', hp: 2 }],
  };
}

export class LevelEditor {
  level: LevelDef;
  tool: EditorTool = 'wall';
  channel: ChannelId = 'A';
  requiredPlates = 1;
  inverted = false;
  snapGrid = true;
  jsonModalOpen = false;
  jsonStatus = '';

  private dragStart: { x: number; y: number } | null = null;
  private dragCur: { x: number; y: number } | null = null;
  private uid = 100;

  constructor(initialJson?: string) {
    if (initialJson) {
      const parsed = this.validateJson(initialJson);
      this.level = parsed ?? createPresetMirrorVault();
    } else {
      this.level = createPresetMirrorVault();
    }
  }

  private nextId(prefix: string): string {
    return `${prefix}-${Date.now().toString(36)}-${this.uid++}`;
  }

  private snap(v: number): number {
    if (!this.snapGrid) return Math.round(v);
    return Math.round(v / 20) * 20;
  }

  validateJson(raw: string): LevelDef | null {
    try {
      const obj = JSON.parse(raw) as Partial<LevelDef>;
      if (!obj || typeof obj !== 'object') return null;
      if (!obj.spawn || typeof obj.spawn.x !== 'number' || typeof obj.spawn.y !== 'number') return null;
      if (!Array.isArray(obj.walls) || !Array.isArray(obj.cores)) return null;
      return {
        id: typeof obj.id === 'string' ? obj.id : 'custom-level',
        title: obj.title && obj.title.ru && obj.title.en ? obj.title : { ru: 'Своя операция', en: 'Custom Operation' },
        subtitle: obj.subtitle && obj.subtitle.ru && obj.subtitle.en ? obj.subtitle : { ru: 'Конструктор', en: 'Level Studio' },
        hint: obj.hint && obj.hint.ru && obj.hint.en ? obj.hint : { ru: 'Уничтожьте все ядра.', en: 'Destroy all cores.' },
        maxSeconds: typeof obj.maxSeconds === 'number' ? Math.max(6, Math.min(60, obj.maxSeconds)) : 16,
        parEchoes: typeof obj.parEchoes === 'number' ? Math.max(0, Math.min(8, obj.parEchoes)) : 1,
        parTotalTicks: typeof obj.parTotalTicks === 'number' ? obj.parTotalTicks : 1200,
        spawn: {
          x: Math.max(30, Math.min(ARENA_W - 30, obj.spawn.x)),
          y: Math.max(30, Math.min(ARENA_H - 30, obj.spawn.y)),
        },
        walls: Array.isArray(obj.walls) ? obj.walls : [],
        mirrors: Array.isArray(obj.mirrors) ? obj.mirrors : [],
        plates: Array.isArray(obj.plates) ? obj.plates : [],
        gates: Array.isArray(obj.gates) ? obj.gates : [],
        lasers: Array.isArray(obj.lasers) ? obj.lasers : [],
        turrets: Array.isArray(obj.turrets) ? obj.turrets : [],
        cores: obj.cores.length > 0 ? obj.cores : [{ id: this.nextId('core'), x: 960, y: 375, kind: 'normal', hp: 1 }],
      };
    } catch {
      return null;
    }
  }

  exportJson(): string {
    return JSON.stringify(this.level, null, 2);
  }

  clearLevel(): void {
    this.level = {
      id: this.nextId('custom'),
      title: { ru: 'Новая арена', en: 'New Arena' },
      subtitle: { ru: 'Конструктор', en: 'Level Studio' },
      hint: { ru: 'Создайте свой уровень и нажмите ▶ ТЕСТ.', en: 'Build your arena and hit ▶ TEST.' },
      maxSeconds: 16,
      parEchoes: 1,
      parTotalTicks: 1000,
      spawn: { x: 180, y: 375 },
      walls: [],
      mirrors: [],
      plates: [],
      gates: [],
      lasers: [],
      turrets: [],
      cores: [{ id: this.nextId('core'), x: 980, y: 375, kind: 'normal', hp: 1 }],
    };
  }

  onPointerDown(wx: number, wy: number, button: number): boolean {
    if (wx < 0 || wx > ARENA_W || wy < 0 || wy > ARENA_H) return false;
    if (button === 2) {
      return this.eraseAt(wx, wy);
    }
    const x = this.snap(wx);
    const y = this.snap(wy);

    if (this.tool === 'wall') {
      this.dragStart = { x, y };
      this.dragCur = { x, y };
      return false;
    }
    if (this.tool === 'erase') return this.eraseAt(wx, wy);
    if (this.tool === 'spawn') {
      this.level.spawn = { x, y };
      return true;
    }
    if (this.tool === 'mirror_slash') {
      this.level.mirrors.push({ id: this.nextId('m'), x1: x - 45, y1: y + 45, x2: x + 45, y2: y - 45 });
      return true;
    }
    if (this.tool === 'mirror_back') {
      this.level.mirrors.push({ id: this.nextId('m'), x1: x - 45, y1: y - 45, x2: x + 45, y2: y + 45 });
      return true;
    }
    if (this.tool === 'mirror_h') {
      this.level.mirrors.push({ id: this.nextId('m'), x1: x - 55, y1: y, x2: x + 55, y2: y });
      return true;
    }
    if (this.tool === 'mirror_v') {
      this.level.mirrors.push({ id: this.nextId('m'), x1: x, y1: y - 55, x2: x, y2: y + 55 });
      return true;
    }
    if (this.tool === 'plate') {
      this.level.plates.push({ id: this.nextId('p'), x, y, radius: 28, channel: this.channel });
      return true;
    }
    if (this.tool === 'gate_h') {
      this.level.gates.push({
        id: this.nextId('g'),
        x: x - 70,
        y: y - 16,
        w: 140,
        h: 32,
        channel: this.channel,
        requiredPlates: this.requiredPlates,
        inverted: this.inverted,
      });
      return true;
    }
    if (this.tool === 'gate_v') {
      this.level.gates.push({
        id: this.nextId('g'),
        x: x - 16,
        y: y - 70,
        w: 32,
        h: 140,
        channel: this.channel,
        requiredPlates: this.requiredPlates,
        inverted: this.inverted,
      });
      return true;
    }
    if (this.tool === 'laser_u') {
      this.level.lasers.push({ id: this.nextId('l'), x, y, dx: 0, dy: -1 });
      return true;
    }
    if (this.tool === 'laser_d') {
      this.level.lasers.push({ id: this.nextId('l'), x, y, dx: 0, dy: 1 });
      return true;
    }
    if (this.tool === 'laser_l') {
      this.level.lasers.push({ id: this.nextId('l'), x, y, dx: -1, dy: 0 });
      return true;
    }
    if (this.tool === 'laser_r') {
      this.level.lasers.push({ id: this.nextId('l'), x, y, dx: 1, dy: 0 });
      return true;
    }
    if (this.tool === 'turret') {
      this.level.turrets.push({ id: this.nextId('t'), x, y, armored: false, initialAngle: Math.PI, fireIntervalTicks: 48 });
      return true;
    }
    if (this.tool === 'armored') {
      this.level.turrets.push({ id: this.nextId('t'), x, y, armored: true, initialAngle: Math.PI, fireIntervalTicks: 48, hp: 2 });
      return true;
    }
    if (this.tool === 'core') {
      this.level.cores.push({ id: this.nextId('c'), x, y, kind: 'normal', hp: 1 });
      return true;
    }
    if (this.tool === 'sync') {
      this.level.cores.push({ id: this.nextId('c'), x, y, kind: 'sync', hp: 1, requiredTimelines: 2 });
      return true;
    }
    return false;
  }

  onPointerMove(wx: number, wy: number): void {
    if (this.dragStart) {
      this.dragCur = { x: this.snap(wx), y: this.snap(wy) };
    }
  }

  onPointerUp(wx: number, wy: number): boolean {
    if (!this.dragStart) return false;
    const endX = this.snap(wx);
    const endY = this.snap(wy);
    const x = Math.min(this.dragStart.x, endX);
    const y = Math.min(this.dragStart.y, endY);
    const w = Math.max(20, Math.abs(endX - this.dragStart.x));
    const h = Math.max(20, Math.abs(endY - this.dragStart.y));
    this.dragStart = null;
    this.dragCur = null;
    this.level.walls.push({ x, y, w, h });
    return true;
  }

  private eraseAt(wx: number, wy: number): boolean {
    const pickDist = 30;
    const rmCircle = <T extends { x: number; y: number }>(arr: T[]): boolean => {
      for (let i = arr.length - 1; i >= 0; i--) {
        if (Math.hypot(arr[i].x - wx, arr[i].y - wy) < pickDist) {
          arr.splice(i, 1);
          return true;
        }
      }
      return false;
    };

    if (rmCircle(this.level.cores)) {
      if (this.level.cores.length === 0) {
        this.level.cores.push({ id: this.nextId('c'), x: 980, y: 375, kind: 'normal', hp: 1 });
      }
      return true;
    }
    if (rmCircle(this.level.turrets)) return true;
    if (rmCircle(this.level.plates)) return true;
    if (rmCircle(this.level.lasers)) return true;

    for (let i = this.level.mirrors.length - 1; i >= 0; i--) {
      const m = this.level.mirrors[i];
      const mx = (m.x1 + m.x2) * 0.5;
      const my = (m.y1 + m.y2) * 0.5;
      if (Math.hypot(mx - wx, my - wy) < 42) {
        this.level.mirrors.splice(i, 1);
        return true;
      }
    }
    for (let i = this.level.gates.length - 1; i >= 0; i--) {
      const g = this.level.gates[i];
      if (wx >= g.x - 6 && wx <= g.x + g.w + 6 && wy >= g.y - 6 && wy <= g.y + g.h + 6) {
        this.level.gates.splice(i, 1);
        return true;
      }
    }
    for (let i = this.level.walls.length - 1; i >= 0; i--) {
      const w = this.level.walls[i];
      if (wx >= w.x && wx <= w.x + w.w && wy >= w.y && wy <= w.y + w.h) {
        this.level.walls.splice(i, 1);
        return true;
      }
    }
    return false;
  }

  drawOverlay(ctx: CanvasRenderingContext2D): void {
    if (this.snapGrid) {
      ctx.save();
      ctx.strokeStyle = 'rgba(255,255,255,0.04)';
      ctx.lineWidth = 1;
      for (let x = 20; x < ARENA_W; x += 40) {
        ctx.beginPath();
        ctx.moveTo(x, 0);
        ctx.lineTo(x, ARENA_H);
        ctx.stroke();
      }
      for (let y = 20; y < ARENA_H; y += 40) {
        ctx.beginPath();
        ctx.moveTo(0, y);
        ctx.lineTo(ARENA_W, y);
        ctx.stroke();
      }
      ctx.restore();
    }

    if (this.dragStart && this.dragCur) {
      const x = Math.min(this.dragStart.x, this.dragCur.x);
      const y = Math.min(this.dragStart.y, this.dragCur.y);
      const w = Math.max(20, Math.abs(this.dragCur.x - this.dragStart.x));
      const h = Math.max(20, Math.abs(this.dragCur.y - this.dragStart.y));
      ctx.save();
      ctx.fillStyle = 'rgba(0, 229, 255, 0.25)';
      ctx.strokeStyle = '#00e5ff';
      ctx.lineWidth = 2;
      ctx.fillRect(x, y, w, h);
      ctx.strokeRect(x, y, w, h);
      ctx.restore();
    }
  }

  renderUI(lang: Lang, muted: boolean): string {
    const dict = t(lang);
    const tools: { id: EditorTool; label: string }[] = [
      { id: 'spawn', label: dict.editorToolSpawn },
      { id: 'wall', label: dict.editorToolWall },
      { id: 'mirror_slash', label: dict.editorToolMirrorSlash },
      { id: 'mirror_back', label: dict.editorToolMirrorBack },
      { id: 'mirror_h', label: dict.editorToolMirrorH },
      { id: 'mirror_v', label: dict.editorToolMirrorV },
      { id: 'plate', label: dict.editorToolPlate },
      { id: 'gate_h', label: dict.editorToolGateH },
      { id: 'gate_v', label: dict.editorToolGateV },
      { id: 'laser_u', label: dict.editorToolLaserU },
      { id: 'laser_d', label: dict.editorToolLaserD },
      { id: 'laser_l', label: dict.editorToolLaserL },
      { id: 'laser_r', label: dict.editorToolLaserR },
      { id: 'turret', label: dict.editorToolTurret },
      { id: 'armored', label: dict.editorToolArmored },
      { id: 'core', label: dict.editorToolCore },
      { id: 'sync', label: dict.editorToolSync },
      { id: 'erase', label: dict.editorToolErase },
    ];

    const toolButtons = tools
      .map(
        (tl) =>
          `<button class="btn btn-sm ${this.tool === tl.id ? 'btn-active' : ''}" data-editor-tool="${tl.id}">${escHtml(tl.label)}</button>`,
      )
      .join('');

    const channels: ChannelId[] = ['A', 'B', 'C', 'D'];
    const chButtons = channels
      .map(
        (ch) =>
          `<button class="btn btn-sm ${this.channel === ch ? 'btn-active' : ''}" style="color:${CHANNEL_COLORS[ch]}" data-editor-ch="${ch}">${ch}</button>`,
      )
      .join('');

    return `
      ${renderCornerControls(lang, muted, true)}
      <div class="editor-bar interactive">
        <strong style="font-family:var(--mono);font-size:12px;color:var(--cyan);margin-right:6px">${escHtml(dict.editorTitle)}</strong>
        <button class="btn btn-sm btn-primary" data-action="editor-playtest">${escHtml(dict.editorPlaytest)}</button>
        <button class="btn btn-sm" data-action="editor-preset-1">${escHtml(dict.presetMirrorVault)}</button>
        <button class="btn btn-sm" data-action="editor-preset-2">${escHtml(dict.presetCrossfire)}</button>
        <button class="btn btn-sm" data-action="editor-json">${escHtml(dict.editorJson)}</button>
        <button class="btn btn-sm" data-action="editor-clear">${escHtml(dict.editorClear)}</button>
        <span style="width:1px;height:18px;background:rgba(255,255,255,0.16);margin:0 4px"></span>
        <span style="font-family:var(--mono);font-size:10px;color:var(--muted)">${escHtml(dict.editorChannel)}:</span>
        ${chButtons}
        <button class="btn btn-sm ${this.requiredPlates === 2 ? 'btn-active' : ''}" data-action="editor-reqplates">${escHtml(dict.editorReqPlates)}: ${this.requiredPlates}</button>
        <button class="btn btn-sm ${this.inverted ? 'btn-active' : ''}" data-action="editor-invert">${escHtml(dict.editorInverted)}</button>
        <button class="btn btn-sm ${this.snapGrid ? 'btn-active' : ''}" data-action="editor-snap">${escHtml(dict.editorSnap)}</button>
      </div>
      <div class="editor-tools-bottom interactive">
        ${toolButtons}
        <span style="width:100%;text-align:center;font-family:var(--mono);font-size:10px;color:var(--muted)">${escHtml(dict.editorHint)}</span>
      </div>
      ${
        this.jsonModalOpen
          ? `
            <div class="modal-backdrop interactive">
              <div class="modal-box" style="width:min(680px,95vw);text-align:left">
                <h2 class="modal-title" style="color:var(--cyan);font-size:18px">${escHtml(dict.editorJsonTitle)}</h2>
                <textarea class="json-textarea" id="editor-json-area">${escHtml(this.exportJson())}</textarea>
                <div class="status-toast" id="editor-json-status">${escHtml(this.jsonStatus)}</div>
                <div class="modal-actions" style="justify-content:flex-end">
                  <button class="btn btn-sm" data-action="editor-json-copy">${escHtml(dict.editorCopy)}</button>
                  <button class="btn btn-sm btn-primary" data-action="editor-json-load">${escHtml(dict.editorLoad)}</button>
                  <button class="btn btn-sm" data-action="editor-json-close">${escHtml(dict.close)}</button>
                </div>
              </div>
            </div>
          `
          : ''
      }
    `;
  }
}
