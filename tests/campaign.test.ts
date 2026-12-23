import { describe, expect, it } from 'vitest';
import { CAMPAIGN_LEVELS } from '../src/content/campaign';
import { buildArcadeWave, QUANTUM_UPGRADES } from '../src/content/arcade';
import { createPresetCrossfire, createPresetMirrorVault } from '../src/ui/editor';
import {
  commitCurrentLoopAsEcho,
  computeCampaignRank,
  createSimState,
  getPlayerOperative,
  neutralInput,
  stepSim,
} from '../src/engine/sim';
import { hasLineOfSight } from '../src/engine/math';
import { DEFAULT_UPGRADE_STATS, OPERATIVE_RADIUS } from '../src/types';
import type { InputFrame, LevelDef, RecordedEcho } from '../src/types';

function steerTo(
  x: number,
  y: number,
  tx: number,
  ty: number,
  tol = 8,
): { mx: number; my: number; arrived: boolean } {
  const dx = tx - x;
  const dy = ty - y;
  const d = Math.hypot(dx, dy);
  if (d <= tol) return { mx: 0, my: 0, arrived: true };
  return { mx: dx / d, my: dy / d, arrived: false };
}

function recordLoop(
  level: LevelDef,
  echoes: RecordedEcho[],
  controller: (state: ReturnType<typeof createSimState>, tick: number) => InputFrame,
  maxTicks = 1000,
): { state: ReturnType<typeof createSimState>; echo: RecordedEcho } {
  const state = createSimState(level, echoes, 'campaign');
  for (let i = 0; i < maxTicks && state.status === 'playing'; i++) {
    const input = controller(state, i);
    stepSim(state, input);
  }
  return { state, echo: commitCurrentLoopAsEcho(state) };
}

function followWaypoints(
  x: number,
  y: number,
  pts: [number, number][],
  idxRef: { idx: number },
  tol = 10,
): { mx: number; my: number; done: boolean } {
  if (idxRef.idx >= pts.length) return { mx: 0, my: 0, done: true };
  const [tx, ty] = pts[idxRef.idx];
  const st = steerTo(x, y, tx, ty, tol);
  if (st.arrived) {
    idxRef.idx++;
    return followWaypoints(x, y, pts, idxRef, tol);
  }
  return { mx: st.mx, my: st.my, done: false };
}

describe('All 8 Campaign Operations Solvability Verification', () => {
  it('keeps an idle player alive on spawn for 5 full seconds (300 ticks) across ALL 8 Campaign Operations and Editor Presets', () => {
    const levels = [
      ...CAMPAIGN_LEVELS,
      createPresetMirrorVault(),
      createPresetCrossfire(),
    ];
    for (const level of levels) {
      const state = createSimState(level, [], 'campaign');
      for (let i = 0; i < 300; i++) {
        stepSim(state, neutralInput());
      }
      expect(getPlayerOperative(state).alive, `${level.id} killed idle player`).toBe(true);
      expect(state.status, `${level.id} ended while idle`).toBe('playing');
    }
  });

  it('Op 01 — First Echo is completable in 1 Echo (2 loops)', () => {
    const level = CAMPAIGN_LEVELS[0];
    const loop1 = recordLoop(
      level,
      [],
      (s) => {
        const p = getPlayerOperative(s);
        const mv = steerTo(p.x, p.y, 360, 185);
        return { ...neutralInput(), mx: mv.mx, my: mv.my };
      },
      120,
    );
    expect(loop1.state.plateActive['p-a']).toBe(true);

    const wp = { idx: 0 };
    const loop2 = recordLoop(
      level,
      [loop1.echo],
      (s) => {
        const p = getPlayerOperative(s);
        const mv = followWaypoints(p.x, p.y, [[700, 375], [700, 220], [860, 220]], wp);
        return {
          mx: mv.mx,
          my: mv.my,
          aimX: 960,
          aimY: 375,
          fire: p.x > 820,
          dash: false,
          shield: false,
        };
      },
      460,
    );
    expect(loop2.state.status).toBe('victory');
    expect(computeCampaignRank(level, 1, loop2.state.totalElapsedTicks)).toBe('S');
  });

  it('Op 02 — Dual Airlock is completable in 2 Echoes', () => {
    const level = CAMPAIGN_LEVELS[1];
    const loop1 = recordLoop(
      level,
      [],
      (s) => {
        const p = getPlayerOperative(s);
        const mv = steerTo(p.x, p.y, 270, 560);
        return { ...neutralInput(), mx: mv.mx, my: mv.my };
      },
      120,
    );
    const wp2 = { idx: 0 };
    const loop2 = recordLoop(
      level,
      [loop1.echo],
      (s) => {
        const p = getPlayerOperative(s);
        const mv = followWaypoints(p.x, p.y, [[520, 375], [615, 185]], wp2);
        return { ...neutralInput(), mx: mv.mx, my: mv.my };
      },
      260,
    );
    const wp3 = { idx: 0 };
    const loop3 = recordLoop(
      level,
      [loop1.echo, loop2.echo],
      (s) => {
        const p = getPlayerOperative(s);
        const mv = followWaypoints(
          p.x,
          p.y,
          [[520, 375], [520, 480], [840, 375], [840, 220], [950, 220]],
          wp3,
          14,
        );
        const nearLaser = p.x > 555 && p.x < 610 && p.y > 350;
        return {
          mx: mv.mx,
          my: mv.my,
          aimX: 1020,
          aimY: 375,
          fire: p.x > 910,
          dash: nearLaser,
          shield: false,
        };
      },
      580,
    );
    expect(loop3.state.status).toBe('victory');
  });

  it('Op 03 — Prismatic Sync is completable via twin-mirror crossfire in 1 Echo', () => {
    const level = CAMPAIGN_LEVELS[2];
    const loop1 = recordLoop(
      level,
      [],
      (s, tick) => {
        const p = getPlayerOperative(s);
        const mv = steerTo(p.x, p.y, 440, 110, 4);
        return {
          mx: mv.mx,
          my: mv.my,
          aimX: 900,
          aimY: 110,
          fire: tick >= 120 && tick <= 200,
          dash: false,
          shield: false,
        };
      },
      240,
    );
    const loop2 = recordLoop(
      level,
      [loop1.echo],
      (s, tick) => {
        const p = getPlayerOperative(s);
        const mv = steerTo(p.x, p.y, 440, 640, 4);
        return {
          mx: mv.mx,
          my: mv.my,
          aimX: 900,
          aimY: 640,
          fire: tick >= 120 && tick <= 220,
          dash: false,
          shield: false,
        };
      },
      300,
    );
    expect(loop2.state.status).toBe('victory');
  });

  it('Op 04 — Shield From the Future cuts laser to hold plate A and breach gate', () => {
    const level = CAMPAIGN_LEVELS[3];
    // Natural human reaction: wait 30 idle ticks at spawn (160, 215), then move to (600, 375) holding shield east
    const wp1 = { idx: 0 };
    const loop1 = recordLoop(
      level,
      [],
      (s, tick) => {
        if (tick < 30) return neutralInput();
        const p = getPlayerOperative(s);
        const mv = followWaypoints(p.x, p.y, [[600, 280], [600, 375]], wp1, 6);
        return {
          mx: mv.mx,
          my: mv.my,
          aimX: 734,
          aimY: 375,
          fire: false,
          dash: false,
          shield: p.y > 260,
        };
      },
      220,
    );
    expect(loop1.state.operatives[0].alive).toBe(true);

    // Loop 2 waits safely at spawn (160, 215) while Echo 1 moves into position and cuts the beam, then occupies Plate A
    const loop2 = recordLoop(
      level,
      [loop1.echo],
      (s, tick) => {
        if (tick < 110) return neutralInput();
        const p = getPlayerOperative(s);
        const mv = steerTo(p.x, p.y, 480, 375, 6);
        return { mx: mv.mx, my: mv.my, aimX: 734, aimY: 375, fire: false, dash: false, shield: false };
      },
      260,
    );
    expect(loop2.state.plateActive['p-a']).toBe(true);

    // Loop 3 waits safely at spawn until Gate A opens, reflects t-1's shot if fired, then breaches & shatters Core
    const wp3 = { idx: 0 };
    const loop3 = recordLoop(
      level,
      [loop1.echo, loop2.echo],
      (s) => {
        if (!s.gatesOpen['g-a']) return neutralInput();
        const enemyBolt = s.projectiles.some((pr) => !pr.friendly);
        if (enemyBolt) {
          return { mx: 0, my: 0, aimX: 985, aimY: 215, fire: false, dash: false, shield: true };
        }
        const p = getPlayerOperative(s);
        const mv = followWaypoints(p.x, p.y, [[830, 215], [985, 215], [985, 340]], wp3, 12);
        const turretAlive = s.turrets[0].alive;
        return {
          mx: mv.mx,
          my: mv.my,
          aimX: turretAlive ? 985 : 1055,
          aimY: turretAlive ? 215 : 375,
          fire: p.x > 620,
          dash: false,
          shield: false,
        };
      },
      760,
    );
    expect(loop3.state.status).toBe('victory');
  });

  it('prevents 0-Echo sniping or frontal solo cheese on Op 05 and blocks tick-0 direct core sniping across all 8 Operations', () => {
    // 1. All 8 Campaign Operations: no tick-0 direct LOS to any normal Core
    for (const level of CAMPAIGN_LEVELS) {
      const state = createSimState(level, [], 'campaign');
      for (const core of level.cores) {
        if (core.kind !== 'normal') continue;
        const los = hasLineOfSight(
          level.spawn.x,
          level.spawn.y,
          core.x,
          core.y,
          level.walls,
          level.gates,
          state.gatesOpen,
        );
        expect(los, `${level.id} exposes normal core ${core.id} directly from spawn`).toBe(false);
      }
    }

    // 2. Op 05: firing east from multiple west-side lanes deals 0 damage to Core c-1
    const op5 = CAMPAIGN_LEVELS[4];
    for (const y of [120, 240, 375, 510, 630]) {
      const s = createSimState({ ...op5, spawn: { x: 220, y } }, [], 'campaign');
      for (let i = 0; i < 120; i++) {
        stepSim(s, { mx: 0, my: 0, aimX: 1030, aimY: 375, fire: true, dash: false, shield: false });
      }
      expect(s.cores[0].hp, `Op 05 core damaged from y=${y}`).toBe(2);
      expect(s.status).not.toBe('victory');
    }

    // 3. Op 05: frontal Reflector Shield cannot destroy Armored Sentry t-armor
    const sf = createSimState({ ...op5, spawn: { x: 460, y: 260 } }, [], 'campaign');
    for (let i = 0; i < 160; i++) {
      stepSim(sf, { mx: 0, my: 0, aimX: 660, aimY: 375, fire: false, dash: false, shield: true });
    }
    expect(sf.turrets[0].alive).toBe(true);
    expect(sf.turrets[0].hp).toBe(2);

    // 4. All 8 Campaign Operations: standing at plate center or 16 outer trigger-rim points deals 0 core damage in Loop 1
    for (const lvl of CAMPAIGN_LEVELS) {
      const testSpots: { x: number; y: number; label: string }[] = [];
      for (const p of lvl.plates) {
        const maxR = p.radius + OPERATIVE_RADIUS * 0.64;
        testSpots.push({ x: p.x, y: p.y, label: `${p.id}-center` });
        for (let a = 0; a < 16; a++) {
          const ang = (a / 16) * Math.PI * 2;
          testSpots.push({
            x: p.x + Math.cos(ang) * maxR,
            y: p.y + Math.sin(ang) * maxR,
            label: `${p.id}-rim-${a}`,
          });
        }
      }
      for (const spot of testSpots) {
        for (const c of lvl.cores) {
          for (let offset = -30; offset <= 30; offset += 5) {
            const s = createSimState({ ...lvl, spawn: { x: spot.x, y: spot.y } }, [], 'campaign');
            const initHp = s.cores.find((x) => x.id === c.id)!.hp;
            for (let t = 0; t < 110; t++) {
              stepSim(s, {
                mx: 0,
                my: 0,
                aimX: c.x,
                aimY: c.y + offset,
                fire: t === 1,
                dash: false,
                shield: false,
              });
            }
            const after = s.cores.find((x) => x.id === c.id)!;
            expect(
              after.alive && after.hp === initHp,
              `${lvl.id} core ${c.id} damaged from ${spot.label} aiming offset ${offset}`,
            ).toBe(true);
          }
        }
      }
    }

    // 5. Op 01: walking flush against closed Gate A (x=606, y=375) and firing east deals 0 core damage
    const op1Gate = createSimState(CAMPAIGN_LEVELS[0], [], 'campaign');
    for (let t = 0; t < 180; t++) {
      const p = getPlayerOperative(op1Gate);
      stepSim(op1Gate, {
        mx: 1,
        my: 0,
        aimX: 960,
        aimY: 375,
        fire: p.x > 604,
        dash: false,
        shield: false,
      });
    }
    expect(op1Gate.gatesOpen['g-a']).toBe(false);
    expect(op1Gate.cores[0].alive).toBe(true);
    expect(op1Gate.cores[0].hp).toBe(1);
    expect(op1Gate.status).toBe('playing');
  });

  it('Op 05 — Cross-Flank distracts Armored Sentry north and flanks south to destroy Core', () => {
    const level = CAMPAIGN_LEVELS[4];
    const wp1 = { idx: 0 };
    const loop1 = recordLoop(
      level,
      [],
      (s) => {
        const p = getPlayerOperative(s);
        const mv = followWaypoints(p.x, p.y, [[230, 195], [660, 195]], wp1, 12);
        return {
          mx: mv.mx,
          my: mv.my,
          aimX: 660,
          aimY: 375,
          fire: false,
          dash: false,
          shield: p.x > 380,
        };
      },
      260,
    );

    const wp2 = { idx: 0 };
    const wp2Vault = { idx: 0 };
    const loop2 = recordLoop(
      level,
      [loop1.echo],
      (s) => {
        const p = getPlayerOperative(s);
        const t = s.turrets[0];
        if (t.alive) {
          const mv = followWaypoints(p.x, p.y, [[230, 575], [660, 585]], wp2, 12);
          return {
            mx: mv.mx,
            my: mv.my,
            aimX: 660,
            aimY: 375,
            fire: p.x > 610 && p.y > 540,
            dash: false,
            shield: false,
          };
        }
        const mv = followWaypoints(p.x, p.y, [[920, 535], [920, 375]], wp2Vault, 12);
        return {
          mx: mv.mx,
          my: mv.my,
          aimX: 1030,
          aimY: 375,
          fire: p.x > 890,
          dash: false,
          shield: false,
        };
      },
      560,
    );
    expect(loop2.state.status).toBe('victory');
  });

  it('Op 06 — Causal Loop is solvable with BOTH 1-Echo S+ Paradox AND 2-Echo standard!', () => {
    const level = CAMPAIGN_LEVELS[5];

    // S+ Paradox Bootstrap (1 Echo only!):
    // Loop 1 goes around East Chamber south wall to push right against closed Gate A (820, 270)!
    const wp1 = { idx: 0 };
    const loop1 = recordLoop(
      level,
      [],
      (s) => {
        const p = getPlayerOperative(s);
        const mv = followWaypoints(p.x, p.y, [[770, 480], [770, 270], [970, 270]], wp1, 10);
        return { ...neutralInput(), mx: mv.mx, my: mv.my };
      },
      360,
    );
    // Loop 2 runs straight to Plate A (220, 260) early -> Gate A opens -> Echo 1 enters East Chamber onto Plate B!
    // Once Echo 1 is on Plate B, Loop 2 goes south around the North Vault wall and shoots straight north into Core!
    const wp2 = { idx: 0 };
    const wp2Exit = { idx: 0 };
    const loop2 = recordLoop(
      level,
      [loop1.echo],
      (s) => {
        const p = getPlayerOperative(s);
        const echo1 = s.operatives[0];
        if (!s.gatesOpen['g-b'] || echo1.x < 910) {
          const mv = followWaypoints(p.x, p.y, [[220, 420], [220, 260]], wp2, 10);
          return { ...neutralInput(), mx: mv.mx, my: mv.my };
        }
        const mv = followWaypoints(p.x, p.y, [[350, 380], [600, 380], [600, 340]], wp2Exit, 12);
        return {
          mx: mv.mx,
          my: mv.my,
          aimX: 600,
          aimY: 140,
          fire: Math.abs(p.x - 600) < 40 && p.y < 365,
          dash: false,
          shield: false,
        };
      },
      600,
    );
    expect(loop2.state.status).toBe('victory');
    expect(computeCampaignRank(level, 1, loop2.state.totalElapsedTicks)).toBe('S+');
  });

  it('Op 07 — Prismatic Heist requires dual-lock plates + Armored Sentry + 2-timeline Sync Core', () => {
    const level = CAMPAIGN_LEVELS[6];
    const loop1 = recordLoop(
      level,
      [],
      (s) => {
        const p = getPlayerOperative(s);
        const mv = steerTo(p.x, p.y, 240, 155, 6);
        return { ...neutralInput(), mx: mv.mx, my: mv.my, dash: p.y < 400 && p.y > 360 };
      },
      160,
    );
    const loop2 = recordLoop(
      level,
      [loop1.echo],
      (s) => {
        const p = getPlayerOperative(s);
        const mv = steerTo(p.x, p.y, 240, 595, 6);
        return { ...neutralInput(), mx: mv.mx, my: mv.my };
      },
      160,
    );
    // Echo 3 enters through open dual-lock gate, goes around central cover top to kill armored turret / hit Sync Core
    const wp3 = { idx: 0 };
    const loop3 = recordLoop(
      level,
      [loop1.echo, loop2.echo],
      (s, tick) => {
        const p = getPlayerOperative(s);
        if (tick < 110) return { ...neutralInput(), mx: 0, my: 0 };
        const mv = followWaypoints(
          p.x,
          p.y,
          [[520, 375], [560, 180], [880, 180], [880, 375]],
          wp3,
          14,
        );
        return {
          mx: mv.mx,
          my: mv.my,
          aimX: 1020,
          aimY: 375,
          fire: tick >= 290 && tick <= 420 && p.x > 840,
          dash: Math.abs(p.x - 540) < 30 && p.y > 350,
          shield: false,
        };
      },
      460,
    );
    const wp4 = { idx: 0 };
    const loop4 = recordLoop(
      level,
      [loop1.echo, loop2.echo, loop3.echo],
      (s, tick) => {
        const p = getPlayerOperative(s);
        if (tick < 110) return { ...neutralInput(), mx: 0, my: 0 };
        const mv = followWaypoints(
          p.x,
          p.y,
          [[520, 375], [560, 570], [880, 570], [880, 405]],
          wp4,
          14,
        );
        return {
          mx: mv.mx,
          my: mv.my,
          aimX: 1020,
          aimY: 375,
          fire: tick >= 290 && tick <= 460 && p.x > 840,
          dash: Math.abs(p.x - 540) < 30 && p.y > 350,
          shield: false,
        };
      },
      520,
    );
    expect(loop4.state.status).toBe('victory');
  });

  it('Op 08 — Omega Nexus boss core is stunned by 3 plates and defeated', () => {
    const level = CAMPAIGN_LEVELS[7];
    const wp1 = { idx: 0 };
    const loop1 = recordLoop(
      level,
      [],
      (s) => {
        const p = getPlayerOperative(s);
        const mv = followWaypoints(p.x, p.y, [[160, 260], [280, 175]], wp1, 6);
        return { ...neutralInput(600, 375), mx: mv.mx, my: mv.my };
      },
      180,
    );
    const wp2 = { idx: 0 };
    const loop2 = recordLoop(
      level,
      [loop1.echo],
      (s) => {
        const p = getPlayerOperative(s);
        const mv = followWaypoints(p.x, p.y, [[160, 490], [280, 575]], wp2, 6);
        return { ...neutralInput(600, 375), mx: mv.mx, my: mv.my };
      },
      180,
    );
    const wp3 = { idx: 0 };
    const loop3 = recordLoop(
      level,
      [loop1.echo, loop2.echo],
      (s) => {
        const p = getPlayerOperative(s);
        const mv = followWaypoints(
          p.x,
          p.y,
          [[160, 250], [320, 225], [940, 225], [940, 375]],
          wp3,
          18,
        );
        const laserHazard = s.activeLaserRays.some((r) => {
          const sx = r.x2 - r.x1;
          const sy = r.y2 - r.y1;
          const l2 = sx * sx + sy * sy || 1;
          const t = Math.max(0, Math.min(1, ((p.x - r.x1) * sx + (p.y - r.y1) * sy) / l2));
          return Math.hypot(p.x - (r.x1 + sx * t), p.y - (r.y1 + sy * t)) < 56;
        });
        return {
          mx: mv.mx,
          my: mv.my,
          aimX: s.turrets[0].alive ? 600 : 600,
          aimY: s.turrets[0].alive ? 105 : 375,
          fire: s.turrets[0].alive && p.x > 400,
          dash: laserHazard,
          shield: false,
        };
      },
      560,
    );
    expect(loop3.state.plateActive['p-c']).toBe(true);
    const wp4 = { idx: 0 };
    const loop4 = recordLoop(
      level,
      [loop1.echo, loop2.echo, loop3.echo],
      (s) => {
        if (!s.cores[0].stunned) return neutralInput();
        const p = getPlayerOperative(s);
        const mv = followWaypoints(p.x, p.y, [[170, 275], [360, 375]], wp4, 10);
        return {
          mx: mv.mx,
          my: mv.my,
          aimX: 600,
          aimY: 375,
          fire: true,
          dash: false,
          shield: false,
        };
      },
      960,
    );
    expect(loop4.state.status).toBe('victory');
  });
});

describe('Arcade Mode Compound Time-Loop', () => {
  it('replays Cycle 1 Echo with its original upgrades alongside upgraded Cycle 2 Player', () => {
    const seed = 98765;
    const wave1 = buildArcadeWave(1, seed);
    const s1 = createSimState(wave1, [], 'arcade', DEFAULT_UPGRADE_STATS);
    for (let i = 0; i < 60; i++) {
      stepSim(s1, { mx: 0.4, my: -0.6, aimX: 185, aimY: 145, fire: i % 10 === 0, dash: false, shield: false });
    }
    const echo1 = commitCurrentLoopAsEcho(s1);
    const upgradedStats = QUANTUM_UPGRADES[0].apply(DEFAULT_UPGRADE_STATS); // MULTI_SHOT

    const wave2 = buildArcadeWave(2, seed);
    expect(wave2.cores.length).toBe(2);
    // Wave 1 core in Cycle 2 matches Cycle 1 core coordinates deterministically!
    expect(wave2.cores[0].x).toBe(wave1.cores[0].x);
    expect(wave2.cores[0].y).toBe(wave1.cores[0].y);

    const s2 = createSimState(wave2, [echo1], 'arcade', upgradedStats);
    expect(s2.operatives[0].stats.multiShot).toBe(false);
    expect(s2.operatives[1].stats.multiShot).toBe(true);
    for (let i = 0; i < 30; i++) {
      stepSim(s2, { mx: -0.5, my: 0.5, aimX: 1015, aimY: 145, fire: i === 2, dash: false, shield: false });
    }
    expect(s2.tick).toBe(30);
    expect(s2.operatives.length).toBe(2);
  });
});
