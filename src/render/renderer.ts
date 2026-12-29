import {
  ARENA_H,
  ARENA_W,
  CHANNEL_COLORS,
  OPERATIVE_RADIUS,
  SHIELD_RADIUS,
  SYNC_WINDOW_TICKS,
  TIMELINE_COLORS,
} from '../types';
import type { LevelDef, SimState } from '../types';
import { getPlayerOperative, getShieldHalfSpan } from '../engine/sim';
import { traceAimPreview } from '../engine/math';
import type { SpringGrid } from '../engine/grid';
import type { ParticleSystem } from './particles';

export interface RewindGhost {
  color: string;
  trail: { x: number; y: number }[];
}

// Cap backing-store pixel budget at 1440p (~3.69M px): keeps >2x supersampling
// over the 1200x750 arena while preventing 4K/5K HiDPI fill-rate collapse.
const MAX_RENDER_PIXELS = 2560 * 1440;
const GLOW_W = 320;
const GLOW_H = 200;

export class NeonRenderer {
  readonly canvas: HTMLCanvasElement;
  readonly ctx: CanvasRenderingContext2D;
  private glowCanvas: HTMLCanvasElement;
  private glowCtx: CanvasRenderingContext2D;
  private glowMidCanvas: HTMLCanvasElement;
  private glowMidCtx: CanvasRenderingContext2D;
  private glowSmallCanvas: HTMLCanvasElement;
  private glowSmallCtx: CanvasRenderingContext2D;
  private bgCanvas: HTMLCanvasElement;
  private bgCtx: CanvasRenderingContext2D;
  private vigCanvas: HTMLCanvasElement;
  private vigCtx: CanvasRenderingContext2D;
  private cssW = 1;
  private cssH = 1;
  private scaleX = 1;
  private scaleY = 1;
  private lastRawDpr = 1;
  private canvasLeft = 0;
  private canvasTop = 0;
  private viewScale = 1;
  private offsetX = 0;
  private offsetY = 0;
  private shake = 0;
  private time = 0;
  private rewindAnim = 0;
  private rewindGhosts: RewindGhost[] = [];

  constructor(canvas: HTMLCanvasElement) {
    this.canvas = canvas;
    const ctx = canvas.getContext('2d', { alpha: false });
    if (!ctx) throw new Error('2D context unavailable');
    this.ctx = ctx;

    this.glowCanvas = document.createElement('canvas');
    this.glowCanvas.width = GLOW_W;
    this.glowCanvas.height = GLOW_H;
    const gctx = this.glowCanvas.getContext('2d');
    if (!gctx) throw new Error('Glow 2D context unavailable');
    this.glowCtx = gctx;

    this.glowMidCanvas = document.createElement('canvas');
    this.glowMidCanvas.width = GLOW_W >> 1;
    this.glowMidCanvas.height = GLOW_H >> 1;
    const mctx = this.glowMidCanvas.getContext('2d');
    if (!mctx) throw new Error('Glow mid 2D context unavailable');
    mctx.imageSmoothingEnabled = true;
    this.glowMidCtx = mctx;

    this.glowSmallCanvas = document.createElement('canvas');
    this.glowSmallCanvas.width = GLOW_W >> 2;
    this.glowSmallCanvas.height = GLOW_H >> 2;
    const sctx = this.glowSmallCanvas.getContext('2d');
    if (!sctx) throw new Error('Glow small 2D context unavailable');
    sctx.imageSmoothingEnabled = true;
    this.glowSmallCtx = sctx;

    this.bgCanvas = document.createElement('canvas');
    this.bgCanvas.width = 256;
    this.bgCanvas.height = 144;
    const bctx = this.bgCanvas.getContext('2d', { alpha: false });
    if (!bctx) throw new Error('Background 2D context unavailable');
    this.bgCtx = bctx;

    this.vigCanvas = document.createElement('canvas');
    this.vigCanvas.width = 256;
    this.vigCanvas.height = 144;
    const vctx = this.vigCanvas.getContext('2d');
    if (!vctx) throw new Error('Vignette 2D context unavailable');
    this.vigCtx = vctx;
  }

  resize(): void {
    const rawDpr = window.devicePixelRatio || 1;
    this.lastRawDpr = rawDpr;
    const dpr = Math.min(rawDpr, 2);
    const cw = Math.max(1, window.innerWidth);
    const ch = Math.max(1, window.innerHeight);
    const desiredPixels = cw * dpr * ch * dpr;
    const budgetScale =
      desiredPixels > MAX_RENDER_PIXELS ? Math.sqrt(MAX_RENDER_PIXELS / desiredPixels) : 1;

    this.cssW = cw;
    this.cssH = ch;
    const renderScale = dpr * budgetScale;

    this.canvas.width = Math.max(1, Math.round(cw * renderScale));
    this.canvas.height = Math.max(1, Math.round(ch * renderScale));
    this.scaleX = this.canvas.width / cw;
    this.scaleY = this.canvas.height / ch;
    this.canvas.style.width = `${cw}px`;
    this.canvas.style.height = `${ch}px`;

    const rect = this.canvas.getBoundingClientRect();
    this.canvasLeft = rect.left;
    this.canvasTop = rect.top;

    const padX = 24;
    const padTop = 76;
    const padBottom = 60;
    const availW = Math.max(320, cw - padX * 2);
    const availH = Math.max(200, ch - padTop - padBottom);
    this.viewScale = Math.min(availW / ARENA_W, availH / ARENA_H);
    this.offsetX = (cw - ARENA_W * this.viewScale) * 0.5;
    this.offsetY = padTop + (availH - ARENA_H * this.viewScale) * 0.5;

    this.rebuildBackdropCaches();
  }

  private rebuildBackdropCaches(): void {
    const aspect = Math.max(0.4, Math.min(4, this.cssW / Math.max(1, this.cssH)));
    const bw = 256;
    const bh = Math.max(64, Math.round(bw / aspect));
    if (this.bgCanvas.width !== bw || this.bgCanvas.height !== bh) {
      this.bgCanvas.width = bw;
      this.bgCanvas.height = bh;
      this.vigCanvas.width = bw;
      this.vigCanvas.height = bh;
    }

    const scale = Math.min(bw / this.cssW, bh / this.cssH);

    const bctx = this.bgCtx;
    bctx.setTransform(1, 0, 0, 1, 0, 0);
    const bgGrad = bctx.createRadialGradient(
      bw * 0.5,
      bh * 0.45,
      80 * scale,
      bw * 0.5,
      bh * 0.5,
      Math.max(bw, bh) * 0.72,
    );
    bgGrad.addColorStop(0, '#0c1328');
    bgGrad.addColorStop(1, '#04060d');
    bctx.fillStyle = bgGrad;
    bctx.fillRect(0, 0, bw, bh);

    const vctx = this.vigCtx;
    vctx.setTransform(1, 0, 0, 1, 0, 0);
    vctx.clearRect(0, 0, bw, bh);
    const vig = vctx.createRadialGradient(
      bw * 0.5,
      bh * 0.5,
      Math.min(bw, bh) * 0.35,
      bw * 0.5,
      bh * 0.5,
      Math.max(bw, bh) * 0.75,
    );
    vig.addColorStop(0, 'rgba(0,0,0,0)');
    vig.addColorStop(1, 'rgba(2,4,10,0.45)');
    vctx.fillStyle = vig;
    vctx.fillRect(0, 0, bw, bh);
  }

  screenToWorld(clientX: number, clientY: number): { x: number; y: number } {
    const sx = clientX - this.canvasLeft;
    const sy = clientY - this.canvasTop;
    return {
      x: (sx - this.offsetX) / this.viewScale,
      y: (sy - this.offsetY) / this.viewScale,
    };
  }

  addShake(amount: number): void {
    this.shake = Math.min(1.4, this.shake + amount);
  }

  triggerRewind(ghosts: RewindGhost[]): void {
    this.rewindAnim = 1;
    this.rewindGhosts = ghosts;
  }

  cancelRewind(): void {
    this.rewindAnim = 0;
    this.rewindGhosts = [];
  }

  render(
    state: SimState,
    grid: SpringGrid,
    particles: ParticleSystem,
    dt: number,
    options?: {
      isMenuAttract?: boolean;
      editorOverlay?: (ctx: CanvasRenderingContext2D) => void;
    },
  ): void {
    this.time += dt;
    this.shake = Math.max(0, this.shake - dt * 3.1);
    if (this.rewindAnim > 0) {
      this.rewindAnim = Math.max(0, this.rewindAnim - dt / 0.45);
    }

    const rawDpr = window.devicePixelRatio || 1;
    if (rawDpr !== this.lastRawDpr) {
      this.resize();
    }

    const cw = this.cssW;
    const ch = this.cssH;
    const ctx = this.ctx;
    const gctx = this.glowCtx;

    ctx.setTransform(this.scaleX, 0, 0, this.scaleY, 0, 0);
    // Blit pre-rendered deep obsidian-navy radial background
    ctx.drawImage(this.bgCanvas, 0, 0, cw, ch);

    // Shake transform
    const shakeMag = this.shake * this.shake * 14;
    const sx = (Math.random() - 0.5) * 2 * shakeMag;
    const sy = (Math.random() - 0.5) * 2 * shakeMag;

    ctx.save();
    ctx.translate(this.offsetX + sx, this.offsetY + sy);
    ctx.scale(this.viewScale, this.viewScale);

    // Prepare low-res glow canvas (320x200 exact 8:5 aspect)
    gctx.setTransform(1, 0, 0, 1, 0, 0);
    gctx.globalAlpha = 1;
    gctx.globalCompositeOperation = 'source-over';
    gctx.clearRect(0, 0, GLOW_W, GLOW_H);
    gctx.setTransform(GLOW_W / ARENA_W, 0, 0, GLOW_H / ARENA_H, 0, 0);

    // Opaque arena floor slab (avoids 6M+ pixel alpha blending over static background)
    ctx.fillStyle = '#060a16';
    ctx.fillRect(0, 0, ARENA_W, ARENA_H);

    // Reactive Spring Grid
    this.drawGrid(ctx, grid);

    // Floor Circuit Traces linking Plates -> Gates / Boss
    this.drawCircuits(ctx, gctx, state);

    // Spawn pad
    this.drawSpawnPad(ctx, state.level);

    // Pressure plates
    this.drawPlates(ctx, gctx, state);

    // Aim ricochet preview (only active player, not in attract/editor)
    if (!options?.isMenuAttract && !options?.editorOverlay && state.status === 'playing') {
      this.drawAimPreview(ctx, state);
    }

    // Walls
    this.drawWalls(ctx, state.level);

    // Gates
    this.drawGates(ctx, gctx, state);

    // Mirrors
    this.drawMirrors(ctx, gctx, state.level);

    // Continuous Lasers
    this.drawLasers(ctx, gctx, state);

    // Cores (normal, sync, boss)
    this.drawCores(ctx, gctx, state);

    // Turrets & Drones
    this.drawTurrets(ctx, gctx, state);
    this.drawDrones(ctx, gctx, state);

    // Operatives (Echoes + Player)
    this.drawOperatives(ctx, gctx, state);

    // Projectiles
    this.drawProjectiles(ctx, gctx, state);

    // Particles, Rings, Lightning Arcs
    this.drawEffects(ctx, gctx, particles);

    // Rewind trailing ghost ribbons
    if (this.rewindAnim > 0) {
      this.drawRewindGhosts(ctx, gctx);
    }

    // Editor overlay (if editing)
    if (options?.editorOverlay) {
      options.editorOverlay(ctx);
    }

    // Arena outer border
    ctx.strokeStyle = 'rgba(0, 229, 255, 0.45)';
    ctx.lineWidth = 2.5;
    ctx.strokeRect(0, 0, ARENA_W, ARENA_H);
    gctx.strokeStyle = 'rgba(0, 229, 255, 0.35)';
    gctx.lineWidth = 6;
    gctx.strokeRect(0, 0, ARENA_W, ARENA_H);

    // Multi-scale Kawase-style bilinear bloom entirely on tiny offscreen canvases
    // (eliminates ctx.filter = 'blur(5px)' on the full-resolution 4K main canvas)
    this.compositeBloom(ctx);

    // Floating combat callouts (crisp on top of glow)
    this.drawCallouts(ctx, particles);

    ctx.restore();

    // Screen-space VHS / Chromatic Rewind Scrub overlay
    if (this.rewindAnim > 0) {
      this.drawRewindOverlay(ctx, cw, ch);
    }

    // Subtle cached vignette
    ctx.drawImage(this.vigCanvas, 0, 0, cw, ch);
  }

  private compositeBloom(ctx: CanvasRenderingContext2D): void {
    const mw = this.glowMidCanvas.width;
    const mh = this.glowMidCanvas.height;
    const sw = this.glowSmallCanvas.width;
    const sh = this.glowSmallCanvas.height;

    const mctx = this.glowMidCtx;
    mctx.globalCompositeOperation = 'source-over';
    mctx.globalAlpha = 1;
    mctx.clearRect(0, 0, mw, mh);
    mctx.globalCompositeOperation = 'lighter';
    mctx.globalAlpha = 0.25;
    const d1 = 0.75;
    mctx.drawImage(this.glowCanvas, -d1, -d1, mw, mh);
    mctx.drawImage(this.glowCanvas, d1, -d1, mw, mh);
    mctx.drawImage(this.glowCanvas, -d1, d1, mw, mh);
    mctx.drawImage(this.glowCanvas, d1, d1, mw, mh);

    const sctx = this.glowSmallCtx;
    sctx.globalCompositeOperation = 'source-over';
    sctx.globalAlpha = 1;
    sctx.clearRect(0, 0, sw, sh);
    sctx.globalCompositeOperation = 'lighter';
    sctx.globalAlpha = 0.25;
    const d2 = 0.75;
    sctx.drawImage(this.glowMidCanvas, -d2, -d2, sw, sh);
    sctx.drawImage(this.glowMidCanvas, d2, -d2, sw, sh);
    sctx.drawImage(this.glowMidCanvas, -d2, d2, sw, sh);
    sctx.drawImage(this.glowMidCanvas, d2, d2, sw, sh);

    // Combine wide soft halo into mid buffer so the main canvas only composites once
    mctx.globalCompositeOperation = 'lighter';
    mctx.globalAlpha = 0.55;
    mctx.drawImage(this.glowSmallCanvas, 0, 0, mw, mh);

    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.globalAlpha = 0.72;
    ctx.drawImage(this.glowMidCanvas, 0, 0, ARENA_W, ARENA_H);
    ctx.restore();
  }

  private drawGrid(ctx: CanvasRenderingContext2D, grid: SpringGrid): void {
    ctx.beginPath();
    ctx.strokeStyle = 'rgba(0, 229, 255, 0.11)';
    ctx.lineWidth = 1;
    for (let r = 0; r < grid.rows; r++) {
      const start = r * grid.cols;
      ctx.moveTo(grid.x[start], grid.y[start]);
      for (let c = 1; c < grid.cols; c++) {
        const i = start + c;
        ctx.lineTo(grid.x[i], grid.y[i]);
      }
    }
    for (let c = 0; c < grid.cols; c++) {
      ctx.moveTo(grid.x[c], grid.y[c]);
      for (let r = 1; r < grid.rows; r++) {
        const i = r * grid.cols + c;
        ctx.lineTo(grid.x[i], grid.y[i]);
      }
    }
    ctx.stroke();
  }

  private drawCircuits(
    ctx: CanvasRenderingContext2D,
    gctx: CanvasRenderingContext2D,
    state: SimState,
  ): void {
    const dashOffset = -(this.time * 48) % 24;
    for (const plate of state.level.plates) {
      const color = CHANNEL_COLORS[plate.channel];
      const active = Boolean(state.plateActive[plate.id]);

      const targets: { x: number; y: number }[] = [];
      for (const g of state.level.gates) {
        if (!g.turretLock && g.channel === plate.channel) {
          targets.push({ x: g.x + g.w * 0.5, y: g.y + g.h * 0.5 });
        }
      }
      for (const c of state.level.cores) {
        if (c.kind === 'boss' && (c.bossChannels ?? ['A', 'B', 'C']).includes(plate.channel)) {
          targets.push({ x: c.x, y: c.y });
        }
      }

      for (const tgt of targets) {
        const midX = (plate.x + tgt.x) * 0.5;
        ctx.save();
        ctx.beginPath();
        ctx.moveTo(plate.x, plate.y);
        ctx.lineTo(midX, plate.y);
        ctx.lineTo(midX, tgt.y);
        ctx.lineTo(tgt.x, tgt.y);
        ctx.strokeStyle = active ? color : `${color}35`;
        ctx.lineWidth = active ? 2.5 : 1.5;
        ctx.setLineDash(active ? [12, 12] : [6, 10]);
        ctx.lineDashOffset = active ? dashOffset : 0;
        ctx.stroke();
        ctx.restore();

        if (active) {
          gctx.beginPath();
          gctx.moveTo(plate.x, plate.y);
          gctx.lineTo(midX, plate.y);
          gctx.lineTo(midX, tgt.y);
          gctx.lineTo(tgt.x, tgt.y);
          gctx.strokeStyle = color;
          gctx.lineWidth = 4;
          gctx.stroke();
        }
      }
    }

    // Turret-lock circuit lines connecting each turret to locked gates
    for (const g of state.level.gates) {
      if (!g.turretLock) continue;
      const open = Boolean(state.gatesOpen[g.id]);
      const gx = g.x + g.w * 0.5;
      const gy = g.y + g.h * 0.5;
      const wireColor = open ? '#00ff9d' : '#ff3b6b';
      for (const turret of state.turrets) {
        const midX = (turret.x + gx) * 0.5;
        ctx.save();
        ctx.beginPath();
        ctx.moveTo(turret.x, turret.y);
        ctx.lineTo(midX, turret.y);
        ctx.lineTo(midX, gy);
        ctx.lineTo(gx, gy);
        ctx.strokeStyle = open ? wireColor : `${wireColor}44`;
        ctx.lineWidth = open ? 2.5 : 1.5;
        ctx.setLineDash(open ? [12, 12] : [6, 10]);
        ctx.lineDashOffset = open ? dashOffset : 0;
        ctx.stroke();
        ctx.restore();

        if (open) {
          gctx.beginPath();
          gctx.moveTo(turret.x, turret.y);
          gctx.lineTo(midX, turret.y);
          gctx.lineTo(midX, gy);
          gctx.lineTo(gx, gy);
          gctx.strokeStyle = wireColor;
          gctx.lineWidth = 4;
          gctx.stroke();
        }
      }
    }
  }

  private drawSpawnPad(ctx: CanvasRenderingContext2D, level: LevelDef): void {
    const { x, y } = level.spawn;
    const pulse = 0.8 + Math.sin(this.time * 3.5) * 0.2;
    ctx.save();
    ctx.strokeStyle = `rgba(0, 229, 255, ${0.42 * pulse})`;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(x, y, 22, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([5, 5]);
    ctx.beginPath();
    ctx.arc(x, y, 30, this.time * 0.6, this.time * 0.6 + Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }

  private drawPlates(
    ctx: CanvasRenderingContext2D,
    gctx: CanvasRenderingContext2D,
    state: SimState,
  ): void {
    for (const p of state.level.plates) {
      const color = CHANNEL_COLORS[p.channel];
      const active = Boolean(state.plateActive[p.id]);
      ctx.save();
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.radius, 0, Math.PI * 2);
      ctx.fillStyle = active ? `${color}48` : `${color}16`;
      ctx.fill();
      ctx.lineWidth = active ? 3.5 : 2;
      ctx.strokeStyle = active ? '#ffffff' : color;
      ctx.stroke();

      ctx.beginPath();
      ctx.arc(p.x, p.y, p.radius - 7, 0, Math.PI * 2);
      ctx.strokeStyle = color;
      ctx.lineWidth = 1.5;
      ctx.stroke();

      ctx.fillStyle = active ? '#ffffff' : color;
      ctx.font = '700 14px ui-monospace, SFMono-Regular, monospace';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(p.channel, p.x, p.y);
      ctx.restore();

      if (active) {
        gctx.beginPath();
        gctx.arc(p.x, p.y, p.radius + 3, 0, Math.PI * 2);
        gctx.strokeStyle = color;
        gctx.lineWidth = 8;
        gctx.stroke();
      }
    }
  }

  private drawWalls(ctx: CanvasRenderingContext2D, level: LevelDef): void {
    for (const w of level.walls) {
      ctx.fillStyle = '#121b33';
      ctx.fillRect(w.x, w.y, w.w, w.h);
      ctx.fillStyle = 'rgba(255,255,255,0.03)';
      ctx.fillRect(w.x + 2, w.y + 2, Math.max(0, w.w - 4), 4);
      ctx.strokeStyle = '#334e7c';
      ctx.lineWidth = 2;
      ctx.strokeRect(w.x, w.y, w.w, w.h);
    }
  }

  private drawGates(
    ctx: CanvasRenderingContext2D,
    gctx: CanvasRenderingContext2D,
    state: SimState,
  ): void {
    for (const g of state.level.gates) {
      const open = Boolean(state.gatesOpen[g.id]);
      const color = g.turretLock
        ? open
          ? '#00ff9d'
          : '#ff3b6b'
        : CHANNEL_COLORS[g.channel];
      const req = g.requiredPlates ?? 1;
      const cur = state.channelCounts[g.channel];

      if (open) {
        ctx.save();
        ctx.strokeStyle = `${color}55`;
        ctx.setLineDash([4, 6]);
        ctx.lineWidth = 2;
        ctx.strokeRect(g.x + 2, g.y + 2, g.w - 4, g.h - 4);
        ctx.restore();
      } else {
        ctx.fillStyle = `${color}38`;
        ctx.fillRect(g.x, g.y, g.w, g.h);
        ctx.strokeStyle = color;
        ctx.lineWidth = 3;
        ctx.strokeRect(g.x + 1, g.y + 1, g.w - 2, g.h - 2);

        gctx.fillStyle = `${color}88`;
        gctx.fillRect(g.x, g.y, g.w, g.h);

        // Label showing channel and plate count (e.g. "A" or "A 1/2") or turret lock ("⌖")
        const label = g.turretLock ? '⌖' : req > 1 ? `${g.channel} ${Math.min(cur, req)}/${req}` : g.channel;
        ctx.fillStyle = '#ffffff';
        ctx.font = '700 12px ui-monospace, SFMono-Regular, monospace';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(label, g.x + g.w * 0.5, g.y + g.h * 0.5);
      }
    }
  }

  private drawMirrors(
    ctx: CanvasRenderingContext2D,
    gctx: CanvasRenderingContext2D,
    level: LevelDef,
  ): void {
    for (const m of level.mirrors) {
      ctx.save();
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(m.x1, m.y1);
      ctx.lineTo(m.x2, m.y2);
      ctx.strokeStyle = '#7dd3fc';
      ctx.lineWidth = 8;
      ctx.stroke();

      ctx.beginPath();
      ctx.moveTo(m.x1, m.y1);
      ctx.lineTo(m.x2, m.y2);
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 3;
      ctx.stroke();

      // End crystal caps
      for (const [ex, ey] of [
        [m.x1, m.y1],
        [m.x2, m.y2],
      ]) {
        ctx.beginPath();
        ctx.arc(ex, ey, 5.5, 0, Math.PI * 2);
        ctx.fillStyle = '#a855f7';
        ctx.fill();
      }
      ctx.restore();

      gctx.beginPath();
      gctx.moveTo(m.x1, m.y1);
      gctx.lineTo(m.x2, m.y2);
      gctx.strokeStyle = '#38bdf8';
      gctx.lineWidth = 10;
      gctx.stroke();
    }
  }

  private drawLasers(
    ctx: CanvasRenderingContext2D,
    gctx: CanvasRenderingContext2D,
    state: SimState,
  ): void {
    // Draw emitter housings
    for (const l of state.level.lasers) {
      ctx.beginPath();
      ctx.arc(l.x, l.y, 9, 0, Math.PI * 2);
      ctx.fillStyle = '#2d0a18';
      ctx.fill();
      ctx.strokeStyle = '#ff2a55';
      ctx.lineWidth = 2.5;
      ctx.stroke();
    }

    const flicker = 0.85 + Math.sin(this.time * 38) * 0.15;
    for (const ray of state.activeLaserRays) {
      const color = ray.source === 'boss' ? '#ffb800' : '#ff2a55';
      ctx.save();
      ctx.beginPath();
      ctx.moveTo(ray.x1, ray.y1);
      ctx.lineTo(ray.x2, ray.y2);
      ctx.strokeStyle = color;
      ctx.lineWidth = 6 * flicker;
      ctx.globalAlpha = 0.45;
      ctx.stroke();

      ctx.beginPath();
      ctx.moveTo(ray.x1, ray.y1);
      ctx.lineTo(ray.x2, ray.y2);
      ctx.strokeStyle = '#fff1f2';
      ctx.lineWidth = 2;
      ctx.globalAlpha = 0.95;
      ctx.stroke();

      if (ray.blockedByShield) {
        ctx.beginPath();
        ctx.arc(ray.x2, ray.y2, 7 + Math.sin(this.time * 30) * 2, 0, Math.PI * 2);
        ctx.fillStyle = '#e0faff';
        ctx.fill();
      }
      ctx.restore();

      gctx.beginPath();
      gctx.moveTo(ray.x1, ray.y1);
      gctx.lineTo(ray.x2, ray.y2);
      gctx.strokeStyle = color;
      gctx.lineWidth = 9;
      gctx.stroke();
    }
  }

  private drawAimPreview(ctx: CanvasRenderingContext2D, state: SimState): void {
    const p = getPlayerOperative(state);
    if (!p.alive || p.shieldActive) return;
    const dx = Math.cos(p.aimAngle);
    const dy = Math.sin(p.aimAngle);
    const segs = traceAimPreview(
      p.x,
      p.y,
      dx,
      dy,
      900,
      1 + p.stats.extraBounces,
      ARENA_W,
      ARENA_H,
      state.level.walls,
      state.level.gates,
      state.gatesOpen,
      state.level.mirrors,
    );

    ctx.save();
    ctx.setLineDash([6, 8]);
    ctx.lineDashOffset = -(this.time * 40) % 14;
    for (let i = 0; i < segs.length; i++) {
      const seg = segs[i];
      let x1 = seg.x1;
      let y1 = seg.y1;
      if (i === 0) {
        const sdx = seg.x2 - seg.x1;
        const sdy = seg.y2 - seg.y1;
        const segLen = Math.hypot(sdx, sdy);
        if (segLen <= 16) continue;
        const trim = Math.min(16, segLen);
        x1 = seg.x1 + (sdx / segLen) * trim;
        y1 = seg.y1 + (sdy / segLen) * trim;
      }
      ctx.beginPath();
      ctx.moveTo(x1, y1);
      ctx.lineTo(seg.x2, seg.y2);
      ctx.strokeStyle = seg.bounced ? 'rgba(168, 85, 247, 0.72)' : 'rgba(0, 229, 255, 0.25)';
      ctx.lineWidth = seg.bounced ? 2 : 1.3;
      ctx.stroke();
    }
    ctx.restore();
  }

  private drawCores(
    ctx: CanvasRenderingContext2D,
    gctx: CanvasRenderingContext2D,
    state: SimState,
  ): void {
    for (const c of state.cores) {
      if (!c.alive) continue;
      if (!c.spawned) {
        const pct = c.spawnTick > 0 ? Math.min(1, state.tick / c.spawnTick) : 1;
        ctx.save();
        ctx.strokeStyle = 'rgba(0, 255, 157, 0.35)';
        ctx.setLineDash([4, 6]);
        ctx.beginPath();
        ctx.arc(c.x, c.y, 18 + (1 - pct) * 20, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
        continue;
      }

      const pulse = 1 + Math.sin(this.time * 6) * 0.08;
      if (c.kind === 'boss') {
        this.drawBossCore(ctx, gctx, c, pulse);
        continue;
      }

      const isSync = c.kind === 'sync';
      const baseColor = c.hitFlash > 0 ? '#ffffff' : isSync ? '#ff2a85' : '#00ff9d';
      const r = 22 * pulse;

      ctx.save();
      ctx.translate(c.x, c.y);

      // Outer rotating diamond/hexagon ring
      ctx.save();
      ctx.rotate(this.time * (isSync ? -1.4 : 1.1));
      ctx.beginPath();
      const sides = isSync ? 4 : 6;
      for (let i = 0; i < sides; i++) {
        const a = (i / sides) * Math.PI * 2;
        const px = Math.cos(a) * (r + 5);
        const py = Math.sin(a) * (r + 5);
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.closePath();
      ctx.strokeStyle = baseColor;
      ctx.lineWidth = 2.5;
      ctx.stroke();
      ctx.restore();

      // Sync core resonance arcs & countdown
      if (isSync) {
        const unique = Array.from(new Set(c.recentHits.map((h) => h.timelineId)));
        for (let i = 0; i < c.requiredTimelines; i++) {
          const span = (Math.PI * 2) / c.requiredTimelines - 0.35;
          const start = i * ((Math.PI * 2) / c.requiredTimelines) + 0.175;
          ctx.beginPath();
          ctx.arc(0, 0, 32, start, start + span);
          if (i < unique.length) {
            ctx.strokeStyle = '#00e5ff';
            ctx.lineWidth = 5;
          } else {
            ctx.strokeStyle = 'rgba(255,42,133,0.35)';
            ctx.lineWidth = 3;
          }
          ctx.stroke();
        }
        if (c.recentHits.length > 0) {
          const newest = Math.max(...c.recentHits.map((h) => h.tick));
          const frac = Math.max(0, 1 - (state.tick - newest) / SYNC_WINDOW_TICKS);
          ctx.beginPath();
          ctx.arc(0, 0, 38, -Math.PI * 0.5, -Math.PI * 0.5 + frac * Math.PI * 2);
          ctx.strokeStyle = '#ffb800';
          ctx.lineWidth = 2.5;
          ctx.stroke();
        }
      }

      // Inner crystal
      ctx.beginPath();
      ctx.arc(0, 0, r * 0.65, 0, Math.PI * 2);
      ctx.fillStyle = baseColor;
      ctx.fill();
      ctx.beginPath();
      ctx.arc(0, 0, r * 0.32, 0, Math.PI * 2);
      ctx.fillStyle = '#ffffff';
      ctx.fill();

      // Label / HP pips
      ctx.fillStyle = '#ffffff';
      ctx.font = '700 10px ui-monospace, SFMono-Regular, monospace';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      if (isSync) {
        ctx.fillText(`×${c.requiredTimelines}`, 0, 46);
      } else if (c.maxHp > 1) {
        const w = 36;
        ctx.fillStyle = 'rgba(0,0,0,0.6)';
        ctx.fillRect(-w * 0.5, 32, w, 5);
        ctx.fillStyle = baseColor;
        ctx.fillRect(-w * 0.5, 32, w * (c.hp / c.maxHp), 5);
      }
      ctx.restore();

      gctx.beginPath();
      gctx.arc(c.x, c.y, r + 4, 0, Math.PI * 2);
      gctx.fillStyle = `${baseColor}b0`;
      gctx.fill();
    }
  }

  private drawBossCore(
    ctx: CanvasRenderingContext2D,
    gctx: CanvasRenderingContext2D,
    c: SimState['cores'][number],
    pulse: number,
  ): void {
    const color = c.hitFlash > 0 ? '#ffffff' : c.stunned ? '#00ff9d' : c.shieldDown ? '#ffb800' : '#ff2a85';
    ctx.save();
    ctx.translate(c.x, c.y);

    // Outer Quantum Aegis when < 2 plates active
    if (!c.shieldDown) {
      ctx.beginPath();
      ctx.arc(0, 0, 56, 0, Math.PI * 2);
      ctx.strokeStyle = 'rgba(0, 229, 255, 0.85)';
      ctx.lineWidth = 6;
      ctx.stroke();
      ctx.fillStyle = 'rgba(0, 229, 255, 0.14)';
      ctx.fill();
      gctx.beginPath();
      gctx.arc(c.x, c.y, 56, 0, Math.PI * 2);
      gctx.strokeStyle = '#00e5ff';
      gctx.lineWidth = 9;
      gctx.stroke();
    } else if (!c.stunned) {
      // Two rotating 90-deg armor arcs
      for (const offset of [0, Math.PI]) {
        ctx.beginPath();
        ctx.arc(0, 0, 48, c.shieldAngle + offset - 0.78, c.shieldAngle + offset + 0.78);
        ctx.strokeStyle = '#ffb800';
        ctx.lineWidth = 8;
        ctx.stroke();
      }
    }

    // Main octagonal boss reactor
    ctx.beginPath();
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2 + this.time * (c.stunned ? 0.2 : 0.9);
      const px = Math.cos(a) * 32 * pulse;
      const py = Math.sin(a) * 32 * pulse;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
    ctx.fillStyle = color;
    ctx.fill();
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 2.5;
    ctx.stroke();

    // Inner core pupil
    ctx.beginPath();
    ctx.arc(0, 0, 12, 0, Math.PI * 2);
    ctx.fillStyle = '#ffffff';
    ctx.fill();

    // Boss HP bar
    const bw = 92;
    ctx.fillStyle = 'rgba(0,0,0,0.72)';
    ctx.fillRect(-bw * 0.5, -72, bw, 8);
    ctx.fillStyle = color;
    ctx.fillRect(-bw * 0.5 + 1, -71, (bw - 2) * (c.hp / c.maxHp), 6);
    ctx.restore();

    gctx.beginPath();
    gctx.arc(c.x, c.y, 38, 0, Math.PI * 2);
    gctx.fillStyle = `${color}aa`;
    gctx.fill();
  }

  private drawTurrets(
    ctx: CanvasRenderingContext2D,
    gctx: CanvasRenderingContext2D,
    state: SimState,
  ): void {
    for (const t of state.turrets) {
      if (!t.alive) continue;
      ctx.save();
      ctx.translate(t.x, t.y);

      const stunned = t.stunTicks > 0;
      const color = t.hitFlash > 0 ? '#ffffff' : stunned ? '#38bdf8' : t.sniper ? '#ffea00' : '#ff3b6b';

      // Base ring
      ctx.beginPath();
      ctx.arc(0, 0, 20, 0, Math.PI * 2);
      ctx.fillStyle = '#181020';
      ctx.fill();
      ctx.strokeStyle = color;
      ctx.lineWidth = 2;
      ctx.stroke();

      ctx.rotate(t.angle);

      // Barrel with recoil
      const rx = -t.recoil;
      ctx.fillStyle = color;
      ctx.fillRect(rx + 6, -5, 19, 10);

      // Charge telegraph glow
      if (t.chargeTicks > 10 && !stunned) {
        const pct = t.chargeTicks / t.fireIntervalTicks;
        ctx.beginPath();
        ctx.arc(rx + 25, 0, 3 + pct * 6, 0, Math.PI * 2);
        ctx.fillStyle = `rgba(255, 255, 255, ${pct})`;
        ctx.fill();
      }

      if (t.armored) {
        // Thick frontal armor crescent (166 deg)
        ctx.beginPath();
        ctx.arc(0, 0, 23, -1.45, 1.45);
        ctx.strokeStyle = '#ffb800';
        ctx.lineWidth = 6;
        ctx.stroke();
        // Glowing exposed rear weakpoint reactor!
        ctx.beginPath();
        ctx.arc(-16, 0, 7, 0, Math.PI * 2);
        ctx.fillStyle = '#ff6b00';
        ctx.fill();
        ctx.beginPath();
        ctx.arc(-16, 0, 3.5, 0, Math.PI * 2);
        ctx.fillStyle = '#fff7ed';
        ctx.fill();
      }

      ctx.restore();

      if (stunned) {
        ctx.strokeStyle = '#38bdf8';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(t.x, t.y, 26, this.time * 8, this.time * 8 + Math.PI * 1.4);
        ctx.stroke();
      }

      gctx.beginPath();
      gctx.arc(t.x, t.y, 18, 0, Math.PI * 2);
      gctx.fillStyle = `${color}77`;
      gctx.fill();
    }
  }

  private drawDrones(
    ctx: CanvasRenderingContext2D,
    gctx: CanvasRenderingContext2D,
    state: SimState,
  ): void {
    for (const d of state.drones) {
      if (!d.alive || !d.spawned) continue;
      const color = d.hitFlash > 0 ? '#ffffff' : d.stunTicks > 0 ? '#38bdf8' : d.shooter ? '#ff6b35' : '#ff2a85';
      const ang = Math.atan2(d.vy, d.vx);
      ctx.save();
      ctx.translate(d.x, d.y);
      ctx.rotate(ang);
      ctx.beginPath();
      ctx.moveTo(15, 0);
      ctx.lineTo(-10, -10);
      ctx.lineTo(-5, 0);
      ctx.lineTo(-10, 10);
      ctx.closePath();
      ctx.fillStyle = color;
      ctx.fill();
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 1.5;
      ctx.stroke();
      ctx.restore();

      gctx.beginPath();
      gctx.arc(d.x, d.y, 12, 0, Math.PI * 2);
      gctx.fillStyle = `${color}77`;
      gctx.fill();
    }
  }

  private drawOperatives(
    ctx: CanvasRenderingContext2D,
    gctx: CanvasRenderingContext2D,
    state: SimState,
  ): void {
    for (const op of state.operatives) {
      if (!op.alive) continue;
      const baseColor = TIMELINE_COLORS[op.colorIndex % TIMELINE_COLORS.length];
      const alpha = op.isEcho ? 0.8 : 1;
      const blinking = op.invulnTicks > 0 && Math.floor(op.invulnTicks / 4) % 2 === 0;

      // Trail ribbon
      if (op.trail.length > 1) {
        ctx.save();
        ctx.beginPath();
        ctx.moveTo(op.trail[0].x, op.trail[0].y);
        for (let i = 1; i < op.trail.length; i++) {
          ctx.lineTo(op.trail[i].x, op.trail[i].y);
        }
        ctx.lineTo(op.x, op.y);
        ctx.strokeStyle = `${baseColor}${op.isEcho ? '44' : '66'}`;
        ctx.lineWidth = op.dashTicks > 0 ? 12 : 4;
        ctx.lineCap = 'round';
        ctx.stroke();
        ctx.restore();
      }

      if (blinking) continue;

      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.translate(op.x, op.y);

      // Anchor ring when Echo finished recording & is holding position
      if (op.anchored) {
        ctx.strokeStyle = '#ffb800';
        ctx.lineWidth = 2;
        ctx.setLineDash([4, 4]);
        ctx.beginPath();
        ctx.arc(0, 0, OPERATIVE_RADIUS + 8, this.time * 1.2, this.time * 1.2 + Math.PI * 2);
        ctx.stroke();
        ctx.setLineDash([]);
      }

      // Active Reflector Shield arc
      if (op.shieldActive) {
        const halfSpan = getShieldHalfSpan(op.stats);
        ctx.beginPath();
        ctx.arc(0, 0, SHIELD_RADIUS, op.aimAngle - halfSpan, op.aimAngle + halfSpan);
        ctx.strokeStyle = op.stats.wideShield ? '#ffb800' : '#00f5ff';
        ctx.lineWidth = 6;
        ctx.lineCap = 'round';
        ctx.stroke();

        ctx.beginPath();
        ctx.arc(0, 0, SHIELD_RADIUS, op.aimAngle - halfSpan, op.aimAngle + halfSpan);
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 2;
        ctx.stroke();

        gctx.beginPath();
        gctx.arc(op.x, op.y, SHIELD_RADIUS, op.aimAngle - halfSpan, op.aimAngle + halfSpan);
        gctx.strokeStyle = op.stats.wideShield ? '#ffb800' : '#00f5ff';
        gctx.lineWidth = 10;
        gctx.stroke();
      }

      // Body triangle / chevron pointing at aimAngle
      ctx.save();
      ctx.rotate(op.aimAngle);
      ctx.beginPath();
      ctx.moveTo(OPERATIVE_RADIUS + 4, 0);
      ctx.lineTo(-OPERATIVE_RADIUS + 2, -OPERATIVE_RADIUS + 2);
      ctx.lineTo(-OPERATIVE_RADIUS + 7, 0);
      ctx.lineTo(-OPERATIVE_RADIUS + 2, OPERATIVE_RADIUS - 2);
      ctx.closePath();
      ctx.fillStyle = op.isEcho ? `${baseColor}45` : baseColor;
      ctx.fill();
      ctx.strokeStyle = op.isEcho ? baseColor : '#ffffff';
      ctx.lineWidth = op.isEcho ? 2.5 : 3;
      ctx.stroke();

      // Core dot
      ctx.beginPath();
      ctx.arc(0, 0, 4.5, 0, Math.PI * 2);
      ctx.fillStyle = '#ffffff';
      ctx.fill();
      ctx.restore();

      // Small timeline ID tag
      ctx.font = '700 10px ui-monospace, SFMono-Regular, monospace';
      ctx.textAlign = 'center';
      ctx.fillStyle = op.isEcho ? baseColor : '#e0faff';
      ctx.fillText(op.anchored ? `#${op.timelineId} ⚓` : `#${op.timelineId}`, 0, -24);

      // Tiny shield energy bar beneath operative when depleted
      if (op.shieldEnergy < op.maxShieldEnergy - 2) {
        const bw = 26;
        ctx.fillStyle = 'rgba(0,0,0,0.6)';
        ctx.fillRect(-bw * 0.5, 20, bw, 3);
        ctx.fillStyle = '#00e5ff';
        ctx.fillRect(-bw * 0.5, 20, bw * (op.shieldEnergy / op.maxShieldEnergy), 3);
      }

      ctx.restore();

      gctx.beginPath();
      gctx.arc(op.x, op.y, OPERATIVE_RADIUS + (op.dashTicks > 0 ? 8 : 2), 0, Math.PI * 2);
      gctx.fillStyle = `${baseColor}${op.isEcho ? '66' : 'aa'}`;
      gctx.fill();
    }
  }

  private drawProjectiles(
    ctx: CanvasRenderingContext2D,
    gctx: CanvasRenderingContext2D,
    state: SimState,
  ): void {
    for (const p of state.projectiles) {
      const len = Math.hypot(p.vx, p.vy) || 1;
      const tailX = p.x - (p.vx / len) * (p.reflected ? 22 : 13);
      const tailY = p.y - (p.vy / len) * (p.reflected ? 22 : 13);

      ctx.save();
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(tailX, tailY);
      ctx.lineTo(p.x, p.y);
      ctx.strokeStyle = p.color;
      ctx.lineWidth = p.radius * 1.4;
      ctx.stroke();

      ctx.beginPath();
      ctx.arc(p.x, p.y, p.radius * 0.72, 0, Math.PI * 2);
      ctx.fillStyle = '#ffffff';
      ctx.fill();
      ctx.restore();

      gctx.beginPath();
      gctx.arc(p.x, p.y, p.radius + 4, 0, Math.PI * 2);
      gctx.fillStyle = p.color;
      gctx.fill();
    }
  }

  private drawEffects(
    ctx: CanvasRenderingContext2D,
    gctx: CanvasRenderingContext2D,
    particles: ParticleSystem,
  ): void {
    for (const r of particles.rings) {
      const alpha = Math.max(0, r.life / r.maxLife);
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.beginPath();
      ctx.arc(r.x, r.y, r.r, 0, Math.PI * 2);
      ctx.strokeStyle = r.color;
      ctx.lineWidth = r.lineWidth * alpha + 0.5;
      ctx.stroke();
      ctx.restore();
    }

    for (const a of particles.arcs) {
      const alpha = Math.max(0, a.life / a.maxLife);
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.strokeStyle = a.color;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(a.x1, a.y1);
      const mx = (a.x1 + a.x2) * 0.5 + (Math.random() - 0.5) * 28;
      const my = (a.y1 + a.y2) * 0.5 + (Math.random() - 0.5) * 28;
      ctx.lineTo(mx, my);
      ctx.lineTo(a.x2, a.y2);
      ctx.stroke();
      ctx.restore();
    }

    for (const p of particles.particles) {
      const alpha = Math.max(0, p.life / p.maxLife);
      ctx.fillStyle = p.color;
      ctx.globalAlpha = alpha;
      ctx.fillRect(p.x - p.size * 0.5, p.y - p.size * 0.5, p.size, p.size);
      gctx.fillStyle = p.color;
      gctx.globalAlpha = alpha * 0.7;
      gctx.fillRect(p.x - p.size, p.y - p.size, p.size * 2, p.size * 2);
    }
    ctx.globalAlpha = 1;
    gctx.globalAlpha = 1;
  }

  private drawRewindGhosts(ctx: CanvasRenderingContext2D, gctx: CanvasRenderingContext2D): void {
    const progress = this.rewindAnim;
    for (const g of this.rewindGhosts) {
      if (g.trail.length < 2) continue;
      const idx = Math.min(g.trail.length - 1, Math.floor(progress * (g.trail.length - 1)));
      const pt = g.trail[idx];
      ctx.save();
      ctx.globalAlpha = progress * 0.85;
      ctx.strokeStyle = g.color;
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(g.trail[0].x, g.trail[0].y);
      for (let i = 1; i <= idx; i++) {
        ctx.lineTo(g.trail[i].x, g.trail[i].y);
      }
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(pt.x, pt.y, 12, 0, Math.PI * 2);
      ctx.fillStyle = '#ffffff';
      ctx.fill();
      ctx.restore();

      gctx.beginPath();
      gctx.arc(pt.x, pt.y, 16, 0, Math.PI * 2);
      gctx.fillStyle = g.color;
      gctx.fill();
    }
  }

  private drawCallouts(ctx: CanvasRenderingContext2D, particles: ParticleSystem): void {
    for (const c of particles.callouts) {
      const alpha = Math.min(1, (c.life / c.maxLife) * 1.4);
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.font = '800 15px ui-monospace, SFMono-Regular, monospace';
      ctx.textAlign = 'center';
      ctx.lineWidth = 4;
      ctx.strokeStyle = 'rgba(4, 6, 14, 0.9)';
      ctx.strokeText(c.text, c.x, c.y);
      ctx.fillStyle = c.color;
      ctx.fillText(c.text, c.x, c.y);
      ctx.restore();
    }
  }

  private drawRewindOverlay(ctx: CanvasRenderingContext2D, cw: number, ch: number): void {
    const a = this.rewindAnim;
    ctx.save();
    // Cyan/magenta chromatic flash
    ctx.fillStyle = `rgba(0, 229, 255, ${a * 0.14})`;
    ctx.fillRect(0, 0, cw, ch);

    // VHS reverse scanlines
    ctx.fillStyle = `rgba(255, 42, 133, ${a * 0.18})`;
    for (let i = 0; i < 6; i++) {
      const y = ((this.time * 900 + i * (ch / 6)) % ch);
      ctx.fillRect(0, y, cw, 3 + a * 6);
    }

    // Center rewind glyph
    ctx.font = '900 32px ui-monospace, SFMono-Regular, monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = `rgba(255, 42, 133, ${a * 0.7})`;
    ctx.fillText('«« REWIND', cw * 0.5 - a * 5, ch * 0.5);
    ctx.fillStyle = `rgba(0, 229, 255, ${a * 0.9})`;
    ctx.fillText('«« REWIND', cw * 0.5 + a * 5, ch * 0.5);
    ctx.restore();
  }
}
