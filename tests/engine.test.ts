import { describe, expect, it } from 'vitest';
import {
  createSimState,
  commitCurrentLoopAsEcho,
  getPlayerOperative,
  neutralInput,
  stepSim,
} from '../src/engine/sim';
import { traceAimPreview } from '../src/engine/math';
import { ARENA_H, ARENA_W, DEFAULT_UPGRADE_STATS } from '../src/types';
import type { LevelDef, RecordedEcho } from '../src/types';

function moveToward(x: number, y: number, tx: number, ty: number): { mx: number; my: number } {
  const dx = tx - x;
  const dy = ty - y;
  const d = Math.hypot(dx, dy);
  if (d < 5) return { mx: 0, my: 0 };
  return { mx: dx / d, my: dy / d };
}

describe('Deterministic 60Hz Simulation Engine', () => {
  it('produces bit-for-bit identical states across repeated multi-echo simulations', () => {
    const level: LevelDef = {
      id: 'det-test',
      title: { ru: 'det', en: 'det' },
      subtitle: { ru: '', en: '' },
      hint: { ru: '', en: '' },
      maxSeconds: 10,
      parEchoes: 1,
      parTotalTicks: 600,
      spawn: { x: 200, y: 375 },
      walls: [{ x: 500, y: 200, w: 40, h: 350 }],
      mirrors: [{ id: 'm1', x1: 700, y1: 100, x2: 800, y2: 200 }],
      plates: [{ id: 'p1', x: 350, y: 375, radius: 28, channel: 'A' }],
      gates: [],
      lasers: [],
      turrets: [{ id: 't1', x: 960, y: 375, armored: false, initialAngle: Math.PI }],
      cores: [{ id: 'c1', x: 1080, y: 375, kind: 'normal', hp: 5 }],
    };

    const echo: RecordedEcho = {
      id: 1,
      colorIndex: 0,
      stats: { ...DEFAULT_UPGRADE_STATS },
      frames: Array.from({ length: 180 }, (_, i) => ({
        mx: Math.cos(i * 0.05),
        my: Math.sin(i * 0.05),
        aimX: 800,
        aimY: 200,
        fire: i % 15 === 0,
        dash: i === 40,
        shield: i > 80 && i < 120,
      })),
    };

    const runOnce = () => {
      const s = createSimState(level, [echo], 'campaign');
      for (let i = 0; i < 200; i++) {
        stepSim(s, {
          mx: i < 90 ? 0.8 : -0.4,
          my: i < 90 ? -0.5 : 0.6,
          aimX: 960,
          aimY: 375,
          fire: i % 18 === 0,
          dash: i === 55,
          shield: false,
        });
      }
      return s;
    };

    const a = runOnce();
    const b = runOnce();
    expect(a.operatives.map((o) => [o.x, o.y, o.alive, o.shieldEnergy])).toEqual(
      b.operatives.map((o) => [o.x, o.y, o.alive, o.shieldEnergy]),
    );
    expect(a.projectiles.map((p) => [p.x, p.y, p.vx, p.vy])).toEqual(
      b.projectiles.map((p) => [p.x, p.y, p.vx, p.vy]),
    );
    expect(a.turrets.map((t) => [t.angle, t.hp, t.alive])).toEqual(
      b.turrets.map((t) => [t.angle, t.hp, t.alive]),
    );
  });

  it('reflects projectiles double-sided off Prism Mirrors and traces aim preview', () => {
    const mirror = { id: 'm', x1: 725, y1: 65, x2: 815, y2: 155 };
    const segs = traceAimPreview(
      400,
      110,
      1,
      0,
      1000,
      1,
      ARENA_W,
      ARENA_H,
      [],
      [],
      {},
      [mirror],
    );
    expect(segs.length).toBe(2);
    expect(segs[0].x2).toBeCloseTo(770, 0);
    expect(segs[0].y2).toBeCloseTo(110, 0);
    expect(segs[1].bounced).toBe(true);
    // Reflected straight south along x = 770!
    expect(segs[1].x2).toBeCloseTo(770, 0);
    expect(segs[1].y2).toBeGreaterThan(300);

    // Opposite side shot moving west (-1, 0) reflects straight north (0, -1)!
    const segsBack = traceAimPreview(
      1000,
      110,
      -1,
      0,
      1000,
      1,
      ARENA_W,
      ARENA_H,
      [],
      [],
      {},
      [mirror],
    );
    expect(segsBack.length).toBe(2);
    expect(segsBack[1].x2).toBeCloseTo(770, 0);
    expect(segsBack[1].y2).toBeLessThan(50);
  });

  it('cuts continuous laser beams with Reflector Shield to protect another operative behind it', () => {
    const level: LevelDef = {
      id: 'shield-laser',
      title: { ru: '', en: '' },
      subtitle: { ru: '', en: '' },
      hint: { ru: '', en: '' },
      maxSeconds: 10,
      parEchoes: 1,
      parTotalTicks: 600,
      spawn: { x: 420, y: 375 },
      walls: [],
      mirrors: [],
      plates: [],
      gates: [],
      lasers: [{ id: 'l1', x: 750, y: 375, dx: -1, dy: 0 }],
      turrets: [],
      cores: [{ id: 'c1', x: 1000, y: 100, kind: 'normal', hp: 1 }],
    };

    // Echo walks slightly right to x=520 and holds Reflector Shield east
    const echo: RecordedEcho = {
      id: 1,
      colorIndex: 0,
      stats: { ...DEFAULT_UPGRADE_STATS },
      frames: Array.from({ length: 120 }, () => ({
        mx: 1,
        my: 0,
        aimX: 900,
        aimY: 375,
        fire: false,
        dash: false,
        shield: true,
      })),
    };

    const s = createSimState(level, [echo], 'campaign');
    for (let i = 0; i < 60; i++) {
      stepSim(s, neutralInput(900, 375));
    }
    expect(s.operatives[0].alive).toBe(true);
    expect(s.operatives[1].alive).toBe(true);
    expect(s.activeLaserRays.some((r) => r.blockedByShield)).toBe(true);
  });

  it('deflects enemy turret fire into unarmored turret while Armored Sentry blocks reflected frontal hits', () => {
    const baseLevel: LevelDef = {
      id: 'deflect-test',
      title: { ru: '', en: '' },
      subtitle: { ru: '', en: '' },
      hint: { ru: '', en: '' },
      maxSeconds: 10,
      parEchoes: 0,
      parTotalTicks: 600,
      spawn: { x: 350, y: 375 },
      walls: [],
      mirrors: [],
      plates: [],
      gates: [],
      lasers: [],
      turrets: [
        { id: 't-unarm', x: 650, y: 375, armored: false, initialAngle: Math.PI, fireIntervalTicks: 20, hp: 3 },
      ],
      cores: [{ id: 'c1', x: 1000, y: 375, kind: 'normal', hp: 1 }],
    };

    const s = createSimState(baseLevel, [], 'campaign');
    let reflected = false;
    for (let i = 0; i < 90; i++) {
      stepSim(s, { mx: 0, my: 0, aimX: 650, aimY: 375, fire: false, dash: false, shield: true });
      if (s.simEvents.some((e) => e.kind === 'shield_reflect')) reflected = true;
      if (!s.turrets[0].alive) break;
    }
    expect(reflected).toBe(true);
    expect(s.turrets[0].alive).toBe(false);

    // Armored Sentry must block even reflected shots from the front!
    const armoredLevel: LevelDef = {
      ...baseLevel,
      id: 'deflect-armored-test',
      turrets: [
        { id: 't-arm', x: 650, y: 375, armored: true, initialAngle: Math.PI, fireIntervalTicks: 20, hp: 3 },
      ],
    };
    const sa = createSimState(armoredLevel, [], 'campaign');
    let armorBlocked = false;
    for (let i = 0; i < 90; i++) {
      stepSim(sa, { mx: 0, my: 0, aimX: 650, aimY: 375, fire: false, dash: false, shield: true });
      if (sa.simEvents.some((e) => e.kind === 'armor_block')) armorBlocked = true;
    }
    expect(armorBlocked).toBe(true);
    expect(sa.turrets[0].alive).toBe(true);
    expect(sa.turrets[0].hp).toBe(3);
  });

  it('enforces Sync Resonance Core 2-timeline window while rejecting solo double hits', () => {
    const level: LevelDef = {
      id: 'sync-test',
      title: { ru: '', en: '' },
      subtitle: { ru: '', en: '' },
      hint: { ru: '', en: '' },
      maxSeconds: 10,
      parEchoes: 1,
      parTotalTicks: 600,
      spawn: { x: 300, y: 375 },
      walls: [],
      mirrors: [],
      plates: [],
      gates: [],
      lasers: [],
      turrets: [],
      cores: [{ id: 'cs', x: 600, y: 375, kind: 'sync', hp: 1, requiredTimelines: 2 }],
    };

    // Solo timeline shoots repeatedly -> must NOT shatter core
    const solo = createSimState(level, [], 'campaign');
    for (let i = 0; i < 80; i++) {
      stepSim(solo, { mx: 0, my: 0, aimX: 600, aimY: 375, fire: true, dash: false, shield: false });
    }
    expect(solo.cores[0].alive).toBe(true);
    expect(solo.status).toBe('playing');

    // Echo + Player both fire simultaneously -> shatters cleanly!
    const echo = commitCurrentLoopAsEcho(solo);
    const duo = createSimState(level, [echo], 'campaign');
    for (let i = 0; i < 60; i++) {
      stepSim(duo, { mx: 0, my: 0, aimX: 600, aimY: 375, fire: i === 2, dash: false, shield: false });
      if (duo.status === 'victory') break;
    }
    expect(duo.cores[0].alive).toBe(false);
    expect(duo.status).toBe('victory');
  });

  it('keeps Echo anchored on a Pressure Plate after its recording ends', () => {
    const level: LevelDef = {
      id: 'anchor-test',
      title: { ru: '', en: '' },
      subtitle: { ru: '', en: '' },
      hint: { ru: '', en: '' },
      maxSeconds: 10,
      parEchoes: 1,
      parTotalTicks: 600,
      spawn: { x: 200, y: 375 },
      walls: [],
      mirrors: [],
      plates: [{ id: 'pa', x: 320, y: 375, radius: 28, channel: 'A' }],
      gates: [{ id: 'ga', x: 600, y: 300, w: 32, h: 150, channel: 'A' }],
      lasers: [],
      turrets: [],
      cores: [{ id: 'c1', x: 900, y: 375, kind: 'normal', hp: 1 }],
    };

    const s1 = createSimState(level, [], 'campaign');
    for (let i = 0; i < 45; i++) {
      const p = getPlayerOperative(s1);
      const mv = moveToward(p.x, p.y, 320, 375);
      stepSim(s1, { ...neutralInput(), mx: mv.mx, my: mv.my });
    }
    const echo = commitCurrentLoopAsEcho(s1);
    const s2 = createSimState(level, [echo], 'campaign');
    for (let i = 0; i < 150; i++) {
      stepSim(s2, neutralInput());
    }
    expect(s2.operatives[0].anchored).toBe(true);
    expect(s2.plateActive['pa']).toBe(true);
    expect(s2.gatesOpen['ga']).toBe(true);
  });

  it('blocks point-blank shots and aim preview when pressed flush against a closed gate or thin wall', () => {
    const gateLevel: LevelDef = {
      id: 'point-blank-gate',
      title: { ru: '', en: '' },
      subtitle: { ru: '', en: '' },
      hint: { ru: '', en: '' },
      maxSeconds: 10,
      parEchoes: 1,
      parTotalTicks: 600,
      spawn: { x: 606, y: 375 },
      walls: [],
      mirrors: [],
      plates: [],
      gates: [{ id: 'ga', x: 620, y: 0, w: 32, h: 750, channel: 'A' }],
      lasers: [],
      turrets: [],
      cores: [{ id: 'c1', x: 900, y: 375, kind: 'normal', hp: 1 }],
    };

    const sg = createSimState(gateLevel, [], 'campaign');
    for (let i = 0; i < 40; i++) {
      stepSim(sg, { mx: 1, my: 0, aimX: 900, aimY: 375, fire: true, dash: false, shield: false });
      expect(sg.projectiles.every((p) => p.x < 620)).toBe(true);
    }
    expect(sg.cores[0].alive).toBe(true);
    expect(sg.cores[0].hp).toBe(1);

    const thinWallLevel: LevelDef = {
      ...gateLevel,
      id: 'point-blank-thin-wall',
      walls: [{ x: 620, y: 0, w: 6, h: 750 }],
      gates: [],
    };
    const sw = createSimState(thinWallLevel, [], 'campaign');
    for (let i = 0; i < 40; i++) {
      stepSim(sw, { mx: 1, my: 0, aimX: 900, aimY: 375, fire: true, dash: false, shield: false });
      expect(sw.projectiles.every((p) => p.x < 620)).toBe(true);
    }
    expect(sw.cores[0].alive).toBe(true);
    expect(sw.cores[0].hp).toBe(1);

    const segs = traceAimPreview(
      606,
      375,
      1,
      0,
      900,
      1,
      ARENA_W,
      ARENA_H,
      thinWallLevel.walls,
      [],
      {},
      [],
    );
    expect(segs.length).toBe(1);
    expect(segs[0].x2).toBeLessThanOrEqual(620);
  });
});
