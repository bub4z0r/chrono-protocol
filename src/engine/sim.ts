import {
  ARENA_H,
  ARENA_W,
  BASE_MOVE_SPEED,
  BOLT_RADIUS,
  BOLT_SPEED,
  DASH_COOLDOWN_TICKS,
  DASH_DURATION_TICKS,
  DASH_SPEED,
  DEFAULT_UPGRADE_STATS,
  FIRE_COOLDOWN_TICKS,
  FIXED_DT,
  MAX_SHIELD_ENERGY,
  OPERATIVE_RADIUS,
  SHIELD_RADIUS,
  SHIELD_RECHARGE_DELAY,
  SHIELD_RECHARGE_RATE,
  SYNC_WINDOW_TICKS,
  TIMELINE_COLORS,
  TPS,
} from '../types';
import type {
  ChannelId,
  CoreState,
  DroneState,
  GameMode,
  InputFrame,
  LevelDef,
  OperativeState,
  Projectile,
  RankGrade,
  RecordedEcho,
  SimState,
  TurretState,
  UpgradeStats,
} from '../types';
import {
  angleDiff,
  clamp,
  dist,
  hasLineOfSight,
  normalize,
  pointToSegmentDistSq,
  rayAABBIntersect,
  rayArcIntersect,
  rayArenaBoundsIntersect,
  raySegmentIntersect,
  reflectVec,
  resolveCircleAABB,
  resolveCircleSegment,
} from './math';

export function cloneStats(stats: UpgradeStats): UpgradeStats {
  return { ...stats };
}

export function cloneFrame(f: InputFrame): InputFrame {
  return {
    mx: f.mx,
    my: f.my,
    aimX: f.aimX,
    aimY: f.aimY,
    fire: f.fire,
    dash: f.dash,
    shield: f.shield,
  };
}

export function neutralInput(aimX = ARENA_W * 0.5, aimY = ARENA_H * 0.5): InputFrame {
  return { mx: 0, my: 0, aimX, aimY, fire: false, dash: false, shield: false };
}

export function getShieldHalfSpan(stats: UpgradeStats): number {
  return stats.wideShield ? 1.4 : 1.05;
}

export function createSimState(
  level: LevelDef,
  echoes: RecordedEcho[],
  mode: GameMode,
  playerStats: UpgradeStats = DEFAULT_UPGRADE_STATS,
  totalElapsedTicks = 0,
): SimState {
  const maxHp = mode === 'arcade' ? 3 : 1;
  const operatives: OperativeState[] = [];

  for (let i = 0; i < echoes.length; i++) {
    const echo = echoes[i];
    const firstAim = echo.frames[0];
    const aimX = firstAim ? firstAim.aimX : level.spawn.x + 120;
    const aimY = firstAim ? firstAim.aimY : level.spawn.y;
    operatives.push({
      timelineId: echo.id,
      colorIndex: echo.colorIndex,
      isEcho: true,
      x: level.spawn.x,
      y: level.spawn.y,
      vx: 0,
      vy: 0,
      aimX,
      aimY,
      aimAngle: Math.atan2(aimY - level.spawn.y, aimX - level.spawn.x),
      alive: true,
      hp: maxHp,
      maxHp,
      invulnTicks: mode === 'arcade' ? 60 : 0,
      fireCooldown: 0,
      dashCooldown: 0,
      dashTicks: 0,
      dashDirX: 1,
      dashDirY: 0,
      shieldEnergy: MAX_SHIELD_ENERGY,
      maxShieldEnergy: MAX_SHIELD_ENERGY,
      shieldRechargeDelay: 0,
      shieldActive: false,
      anchored: false,
      stats: cloneStats(echo.stats),
      previousDeathTick: echo.previousDeathTick,
      shiftTriggered: false,
      trail: [],
    });
  }

  const playerId = echoes.length > 0 ? Math.max(...echoes.map((e) => e.id)) + 1 : 1;
  const playerColorIndex = echoes.length % TIMELINE_COLORS.length;
  operatives.push({
    timelineId: playerId,
    colorIndex: playerColorIndex,
    isEcho: false,
    x: level.spawn.x,
    y: level.spawn.y,
    vx: 0,
    vy: 0,
    aimX: level.spawn.x + 160,
    aimY: level.spawn.y,
    aimAngle: 0,
    alive: true,
    hp: maxHp,
    maxHp,
    invulnTicks: 0,
    fireCooldown: 0,
    dashCooldown: 0,
    dashTicks: 0,
    dashDirX: 1,
    dashDirY: 0,
    shieldEnergy: MAX_SHIELD_ENERGY,
    maxShieldEnergy: MAX_SHIELD_ENERGY,
    shieldRechargeDelay: 0,
    shieldActive: false,
    anchored: false,
    stats: cloneStats(playerStats),
    shiftTriggered: false,
    trail: [],
  });

  const turrets: TurretState[] = level.turrets.map((t) => ({
    id: t.id,
    x: t.x,
    y: t.y,
    armored: t.armored,
    angle: t.initialAngle,
    sniper: Boolean(t.sniper),
    fireIntervalTicks: t.fireIntervalTicks ?? (t.sniper ? 62 : t.armored ? 44 : 36),
    alive: true,
    hp: t.hp ?? (t.armored ? 3 : 2),
    maxHp: t.hp ?? (t.armored ? 3 : 2),
    targetId: null,
    chargeTicks: 0,
    stunTicks: 0,
    hitFlash: 0,
    recoil: 0,
  }));

  const drones: DroneState[] = (level.droneSpawns ?? []).map((d) => ({
    id: d.id,
    x: d.x,
    y: d.y,
    vx: 0,
    vy: 0,
    hp: d.hp,
    maxHp: d.hp,
    speed: d.speed,
    shooter: Boolean(d.shooter),
    stunTicks: 0,
    fireCooldown: 45,
    spawnTick: d.spawnTick,
    spawned: d.spawnTick <= 0,
    alive: true,
    hitFlash: 0,
  }));

  const cores: CoreState[] = level.cores.map((c) => ({
    id: c.id,
    x: c.x,
    y: c.y,
    kind: c.kind,
    hp: c.hp,
    maxHp: c.hp,
    requiredTimelines: c.requiredTimelines ?? 2,
    bossChannels: c.bossChannels ?? ['A', 'B', 'C'],
    alive: true,
    shieldAngle: 0,
    laserAngle: Math.PI * 0.25,
    shieldDown: c.kind !== 'boss',
    stunned: false,
    recentHits: [],
    hitFlash: 0,
    spawnTick: c.spawnTick ?? 0,
    spawned: (c.spawnTick ?? 0) <= 0,
  }));

  const plateActive: Record<string, boolean> = {};
  for (const p of level.plates) plateActive[p.id] = false;

  const gatesOpen: Record<string, boolean> = {};
  const initAllTurretsDown = turrets.length > 0 && turrets.every((t) => !t.alive);
  for (const g of level.gates) {
    if (g.turretLock) {
      gatesOpen[g.id] = g.inverted ? !initAllTurretsDown : initAllTurretsDown;
    } else {
      gatesOpen[g.id] = Boolean(g.inverted);
    }
  }

  const state: SimState = {
    mode,
    level,
    tick: 0,
    maxTicks: Math.round(level.maxSeconds * TPS),
    totalElapsedTicks,
    status: 'playing',
    nextProjectileId: 1,
    echoes,
    playerRecording: [],
    playerStats: cloneStats(playerStats),
    operatives,
    plateActive,
    gatesOpen,
    channelCounts: { A: 0, B: 0, C: 0, D: 0 },
    activeLaserRays: [],
    projectiles: [],
    turrets,
    drones,
    cores,
    timelineEvents: [],
    simEvents: [],
    score: 0,
  };

  // Compute initial plates, gates, and lasers for crisp frame 0 rendering
  updatePlatesAndGates(state, true);
  updateBossState(state, 0);
  updateLasers(state, false);
  return state;
}

export function getPlayerOperative(state: SimState): OperativeState {
  return state.operatives[state.operatives.length - 1];
}

export function commitCurrentLoopAsEcho(state: SimState): RecordedEcho {
  const player = getPlayerOperative(state);
  return {
    id: player.timelineId,
    colorIndex: player.colorIndex,
    frames: state.playerRecording.map(cloneFrame),
    stats: cloneStats(state.playerStats),
    previousDeathTick: !player.alive ? state.tick : undefined,
  };
}

export function computeCampaignRank(level: LevelDef, echoesUsed: number, totalTicks: number): RankGrade {
  if (echoesUsed < level.parEchoes) return 'S+';
  if (echoesUsed === level.parEchoes && totalTicks <= level.parTotalTicks) return 'S';
  if (echoesUsed <= level.parEchoes + 1) return 'A';
  return 'B';
}

function getEchoInput(echo: RecordedEcho, tick: number): { input: InputFrame; anchored: boolean } {
  if (echo.frames.length === 0) {
    return { input: neutralInput(), anchored: true };
  }
  if (tick < echo.frames.length) {
    return { input: echo.frames[tick], anchored: false };
  }
  const last = echo.frames[echo.frames.length - 1];
  return {
    input: {
      mx: 0,
      my: 0,
      aimX: last.aimX,
      aimY: last.aimY,
      fire: false,
      dash: false,
      shield: last.shield,
    },
    anchored: true,
  };
}

function spawnFriendlyBolts(state: SimState, op: OperativeState): void {
  const color = op.isEcho ? TIMELINE_COLORS[op.colorIndex % TIMELINE_COLORS.length] : '#e0faff';
  const angles = op.stats.multiShot ? [-0.14, 0, 0.14] : [0];
  const bounces = 1 + op.stats.extraBounces;
  for (const offset of angles) {
    const a = op.aimAngle + offset;
    const cos = Math.cos(a);
    const sin = Math.sin(a);
    const sx = op.x + cos * 6;
    const sy = op.y + sin * 6;
    state.projectiles.push({
      id: state.nextProjectileId++,
      friendly: true,
      timelineId: op.timelineId,
      x: sx,
      y: sy,
      prevX: sx,
      prevY: sy,
      vx: cos * BOLT_SPEED,
      vy: sin * BOLT_SPEED,
      radius: BOLT_RADIUS,
      damage: op.stats.boltDamage,
      bouncesLeft: bounces,
      life: 0,
      maxLife: 180,
      color,
      chainShock: op.stats.chainShock,
    });
  }
  op.fireCooldown = Math.max(5, Math.round(FIRE_COOLDOWN_TICKS * op.stats.fireCooldownMult));
  state.simEvents.push({ kind: 'fire', x: op.x, y: op.y, color, timelineId: op.timelineId });
}

function damageOperative(state: SimState, op: OperativeState, amount: number): void {
  if (!op.alive || op.invulnTicks > 0 || op.dashTicks > 0) return;
  op.hp -= amount;
  if (op.hp <= 0) {
    op.hp = 0;
    op.alive = false;
    op.shieldActive = false;
    state.simEvents.push({
      kind: 'operative_death',
      x: op.x,
      y: op.y,
      color: TIMELINE_COLORS[op.colorIndex % TIMELINE_COLORS.length],
      timelineId: op.timelineId,
    });
    state.timelineEvents.push({
      tick: state.tick,
      timelineId: op.timelineId,
      kind: 'death',
      label: `#${op.timelineId}`,
    });
    if (!op.isEcho) {
      state.status = 'failed';
      state.failReason = 'player_dead';
    }
  } else {
    op.invulnTicks = 35;
    state.simEvents.push({
      kind: 'operative_hit',
      x: op.x,
      y: op.y,
      color: '#ff4d6d',
      timelineId: op.timelineId,
    });
  }
}

function updatePlatesAndGates(state: SimState, silent: boolean): void {
  const counts: Record<ChannelId, number> = { A: 0, B: 0, C: 0, D: 0 };

  for (const plate of state.level.plates) {
    let pressed = false;
    const triggerR = plate.radius + OPERATIVE_RADIUS * 0.65;
    const triggerR2 = triggerR * triggerR;
    let triggerOp: OperativeState | null = null;
    for (const op of state.operatives) {
      if (!op.alive) continue;
      const dx = op.x - plate.x;
      const dy = op.y - plate.y;
      if (dx * dx + dy * dy <= triggerR2) {
        pressed = true;
        triggerOp = op;
        break;
      }
    }
    const wasPressed = state.plateActive[plate.id];
    state.plateActive[plate.id] = pressed;
    if (pressed) counts[plate.channel]++;

    if (!silent && pressed && !wasPressed) {
      state.simEvents.push({
        kind: 'plate_on',
        x: plate.x,
        y: plate.y,
        color: undefined,
        timelineId: triggerOp?.timelineId,
      });
      state.timelineEvents.push({
        tick: state.tick,
        timelineId: triggerOp?.timelineId ?? 1,
        kind: 'plate',
        label: plate.channel,
      });
    } else if (!silent && !pressed && wasPressed) {
      state.simEvents.push({ kind: 'plate_off', x: plate.x, y: plate.y });
    }
  }

  state.channelCounts = counts;
  const allTurretsDown = state.turrets.length > 0 && state.turrets.every((t) => !t.alive);
  for (const gate of state.level.gates) {
    if (gate.turretLock) {
      state.gatesOpen[gate.id] = gate.inverted ? !allTurretsDown : allTurretsDown;
      continue;
    }
    const req = gate.requiredPlates ?? 1;
    const active = counts[gate.channel] >= req;
    state.gatesOpen[gate.id] = gate.inverted ? !active : active;
  }
}

function updateBossState(state: SimState, dt: number): void {
  for (const core of state.cores) {
    if (!core.alive || core.kind !== 'boss' || !core.spawned) continue;
    let activeChannels = 0;
    for (const ch of core.bossChannels) {
      if (state.channelCounts[ch] > 0) activeChannels++;
    }
    core.shieldDown = activeChannels >= 2;
    core.stunned = activeChannels >= 3;
    if (!core.stunned) {
      core.shieldAngle += 0.9 * dt;
      core.laserAngle += 0.65 * dt;
    }
  }
}

function traceSingleLaser(
  state: SimState,
  ox: number,
  oy: number,
  dx: number,
  dy: number,
  source: 'emitter' | 'boss',
  applyDamage: boolean,
): void {
  let curX = ox;
  let curY = oy;
  const dn = normalize(dx, dy);
  let curDx = dn.x;
  let curDy = dn.y;
  let maxBounces = 3;

  for (let b = 0; b <= maxBounces; b++) {
    let bestT = 2200;
    let bestNx = 0;
    let bestNy = 0;
    let hitType: 'bound' | 'wall' | 'gate' | 'mirror' | 'shield' | 'none' = 'none';
    let shieldOp: OperativeState | null = null;

    const bHit = rayArenaBoundsIntersect(curX, curY, curDx, curDy, bestT, ARENA_W, ARENA_H);
    if (bHit) {
      bestT = bHit.t;
      bestNx = bHit.nx;
      bestNy = bHit.ny;
      hitType = 'bound';
    }

    for (const w of state.level.walls) {
      const h = rayAABBIntersect(curX, curY, curDx, curDy, bestT, w);
      if (h && h.t < bestT) {
        bestT = h.t;
        bestNx = h.nx;
        bestNy = h.ny;
        hitType = 'wall';
      }
    }

    for (const g of state.level.gates) {
      if (state.gatesOpen[g.id]) continue;
      const h = rayAABBIntersect(curX, curY, curDx, curDy, bestT, g);
      if (h && h.t < bestT) {
        bestT = h.t;
        bestNx = h.nx;
        bestNy = h.ny;
        hitType = 'gate';
      }
    }

    for (const m of state.level.mirrors) {
      const h = raySegmentIntersect(curX, curY, curDx, curDy, bestT, m.x1, m.y1, m.x2, m.y2);
      if (h && h.t < bestT) {
        bestT = h.t;
        bestNx = h.nx;
        bestNy = h.ny;
        hitType = 'mirror';
      }
    }

    for (const op of state.operatives) {
      if (!op.alive || !op.shieldActive) continue;
      const halfSpan = getShieldHalfSpan(op.stats);
      const h = rayArcIntersect(
        curX,
        curY,
        curDx,
        curDy,
        bestT,
        op.x,
        op.y,
        SHIELD_RADIUS,
        op.aimAngle,
        halfSpan,
      );
      if (h && h.t < bestT) {
        bestT = h.t;
        bestNx = h.nx;
        bestNy = h.ny;
        hitType = 'shield';
        shieldOp = op;
      }
    }

    const endX = curX + curDx * bestT;
    const endY = curY + curDy * bestT;

    state.activeLaserRays.push({
      x1: curX,
      y1: curY,
      x2: endX,
      y2: endY,
      blockedByShield: hitType === 'shield',
      source,
    });

    if (applyDamage) {
      if (hitType === 'shield' && shieldOp && state.tick % 4 === 0) {
        state.simEvents.push({
          kind: 'shield_block',
          x: endX,
          y: endY,
          color: TIMELINE_COLORS[shieldOp.colorIndex % TIMELINE_COLORS.length],
        });
      }

      const hitR = OPERATIVE_RADIUS - 3;
      const hitR2 = hitR * hitR;
      for (const op of state.operatives) {
        if (!op.alive || op.dashTicks > 0 || op.invulnTicks > 0) continue;
        // Operative whose shield stopped this ray is protected along its endpoint
        if (op === shieldOp && hitType === 'shield') continue;
        const c = pointToSegmentDistSq(op.x, op.y, curX, curY, endX, endY);
        if (c.d2 < hitR2) {
          // If operative's own shield faces the beam origin, still double-check arc safety
          if (op.shieldActive) {
            const angToOrigin = Math.atan2(curY - op.y, curX - op.x);
            if (Math.abs(angleDiff(angToOrigin, op.aimAngle)) <= getShieldHalfSpan(op.stats)) {
              continue;
            }
          }
          damageOperative(state, op, 1);
        }
      }
    }

    if (hitType !== 'mirror') break;
    const r = reflectVec(curDx, curDy, bestNx, bestNy);
    const rn = normalize(r.x, r.y);
    curDx = rn.x;
    curDy = rn.y;
    curX = endX + curDx * 1.2;
    curY = endY + curDy * 1.2;
  }
}

function updateLasers(state: SimState, applyDamage: boolean): void {
  state.activeLaserRays = [];
  for (const l of state.level.lasers) {
    if (l.activeChannel) {
      const chOn = state.channelCounts[l.activeChannel] > 0;
      const enabled = l.disableOnChannel ? !chOn : chOn;
      if (!enabled) continue;
    }
    traceSingleLaser(state, l.x, l.y, l.dx, l.dy, 'emitter', applyDamage);
  }

  for (const core of state.cores) {
    if (!core.alive || core.kind !== 'boss' || !core.spawned) continue;
    if (core.shieldDown && !core.stunned) {
      for (let i = 0; i < 2; i++) {
        const ang = core.laserAngle + i * Math.PI;
        const dx = Math.cos(ang);
        const dy = Math.sin(ang);
        traceSingleLaser(state, core.x + dx * 36, core.y + dy * 36, dx, dy, 'boss', applyDamage);
      }
    }
  }
}

function applyChainShock(state: SimState, fromX: number, fromY: number, skipId: string): void {
  let bestDist2 = 160 * 160;
  let targetTurret: TurretState | null = null;
  let targetDrone: DroneState | null = null;

  for (const t of state.turrets) {
    if (!t.alive || t.id === skipId) continue;
    const dx = t.x - fromX;
    const dy = t.y - fromY;
    const d2 = dx * dx + dy * dy;
    if (d2 < bestDist2) {
      bestDist2 = d2;
      targetTurret = t;
      targetDrone = null;
    }
  }
  for (const d of state.drones) {
    if (!d.alive || !d.spawned || d.id === skipId) continue;
    const dx = d.x - fromX;
    const dy = d.y - fromY;
    const d2 = dx * dx + dy * dy;
    if (d2 < bestDist2) {
      bestDist2 = d2;
      targetDrone = d;
      targetTurret = null;
    }
  }

  if (targetTurret) {
    targetTurret.hp -= 1;
    targetTurret.hitFlash = 8;
    state.simEvents.push({
      kind: 'chain_shock',
      x: fromX,
      y: fromY,
      x2: targetTurret.x,
      y2: targetTurret.y,
      color: '#a855f7',
    });
    if (targetTurret.hp <= 0) {
      targetTurret.alive = false;
      state.score += 150;
      state.simEvents.push({ kind: 'turret_kill', x: targetTurret.x, y: targetTurret.y });
      updatePlatesAndGates(state, true);
    }
  } else if (targetDrone) {
    targetDrone.hp -= 1;
    targetDrone.hitFlash = 8;
    state.simEvents.push({
      kind: 'chain_shock',
      x: fromX,
      y: fromY,
      x2: targetDrone.x,
      y2: targetDrone.y,
      color: '#a855f7',
    });
    if (targetDrone.hp <= 0) {
      targetDrone.alive = false;
      state.score += 80;
      state.simEvents.push({ kind: 'drone_kill', x: targetDrone.x, y: targetDrone.y });
    }
  }
}

function updateTurrets(state: SimState): void {
  for (const turret of state.turrets) {
    if (!turret.alive) continue;
    if (turret.hitFlash > 0) turret.hitFlash--;
    if (turret.recoil > 0) turret.recoil *= 0.8;
    if (turret.stunTicks > 0) {
      turret.stunTicks--;
      turret.chargeTicks = Math.max(0, turret.chargeTicks - 1);
      continue;
    }

    let bestOp: OperativeState | null = null;
    let bestD2 = Infinity;
    for (const op of state.operatives) {
      if (!op.alive) continue;
      if (
        !hasLineOfSight(
          turret.x,
          turret.y,
          op.x,
          op.y,
          state.level.walls,
          state.level.gates,
          state.gatesOpen,
        )
      ) {
        continue;
      }
      const dx = op.x - turret.x;
      const dy = op.y - turret.y;
      const d2 = dx * dx + dy * dy;
      if (d2 < bestD2) {
        bestD2 = d2;
        bestOp = op;
      }
    }

    if (!bestOp) {
      turret.targetId = null;
      turret.chargeTicks = Math.max(0, turret.chargeTicks - 1);
      continue;
    }

    turret.targetId = bestOp.timelineId;
    const desired = Math.atan2(bestOp.y - turret.y, bestOp.x - turret.x);
    const diff = angleDiff(desired, turret.angle);
    const turnRate = (turret.armored ? 2.4 : 4.0) * FIXED_DT;
    if (Math.abs(diff) <= turnRate) {
      turret.angle = desired;
    } else {
      turret.angle += Math.sign(diff) * turnRate;
    }

    if (Math.abs(diff) < 0.35) {
      turret.chargeTicks++;
      if (turret.chargeTicks >= turret.fireIntervalTicks) {
        turret.chargeTicks = 0;
        turret.recoil = 7;
        const cos = Math.cos(turret.angle);
        const sin = Math.sin(turret.angle);
        const speed = turret.sniper ? 760 : 420;
        state.projectiles.push({
          id: state.nextProjectileId++,
          friendly: false,
          timelineId: -1,
          x: turret.x + cos * 10,
          y: turret.y + sin * 10,
          prevX: turret.x + cos * 10,
          prevY: turret.y + sin * 10,
          vx: cos * speed,
          vy: sin * speed,
          radius: turret.sniper ? 6 : 5.5,
          damage: 1,
          bouncesLeft: 0,
          life: 0,
          maxLife: 240,
          color: turret.sniper ? '#ffea00' : '#ff3b6b',
        });
        state.simEvents.push({
          kind: 'fire',
          x: turret.x + cos * 20,
          y: turret.y + sin * 20,
          color: '#ff3b6b',
        });
      }
    } else {
      turret.chargeTicks = Math.max(0, turret.chargeTicks - 1);
    }
  }
}

function updateDrones(state: SimState): void {
  for (const drone of state.drones) {
    if (!drone.alive) continue;
    if (!drone.spawned) {
      if (state.tick >= drone.spawnTick) {
        drone.spawned = true;
        state.simEvents.push({ kind: 'emp', x: drone.x, y: drone.y, color: '#ff3b6b', value: 45 });
      } else {
        continue;
      }
    }
    if (drone.hitFlash > 0) drone.hitFlash--;
    if (drone.stunTicks > 0) {
      drone.stunTicks--;
      drone.vx *= 0.85;
      drone.vy *= 0.85;
      continue;
    }

    let bestOp: OperativeState | null = null;
    let bestD2 = Infinity;
    for (const op of state.operatives) {
      if (!op.alive) continue;
      const dx = op.x - drone.x;
      const dy = op.y - drone.y;
      const d2 = dx * dx + dy * dy;
      if (d2 < bestD2) {
        bestD2 = d2;
        bestOp = op;
      }
    }
    if (!bestOp) continue;

    const toOp = normalize(bestOp.x - drone.x, bestOp.y - drone.y);
    const desiredDist = drone.shooter ? 220 : 0;
    const moveFactor = Math.sqrt(bestD2) > desiredDist ? 1 : -0.35;
    drone.vx = toOp.x * drone.speed * moveFactor;
    drone.vy = toOp.y * drone.speed * moveFactor;
    drone.x = clamp(drone.x + drone.vx * FIXED_DT, 18, ARENA_W - 18);
    drone.y = clamp(drone.y + drone.vy * FIXED_DT, 18, ARENA_H - 18);

    for (const w of state.level.walls) {
      const r = resolveCircleAABB(drone.x, drone.y, 14, w);
      drone.x = r.x;
      drone.y = r.y;
    }
    for (const g of state.level.gates) {
      if (state.gatesOpen[g.id]) continue;
      const r = resolveCircleAABB(drone.x, drone.y, 14, g);
      drone.x = r.x;
      drone.y = r.y;
    }

    if (drone.shooter) {
      if (drone.fireCooldown > 0) drone.fireCooldown--;
      else if (
        hasLineOfSight(
          drone.x,
          drone.y,
          bestOp.x,
          bestOp.y,
          state.level.walls,
          state.level.gates,
          state.gatesOpen,
        )
      ) {
        drone.fireCooldown = 85;
        state.projectiles.push({
          id: state.nextProjectileId++,
          friendly: false,
          timelineId: -1,
          x: drone.x + toOp.x * 6,
          y: drone.y + toOp.y * 6,
          prevX: drone.x,
          prevY: drone.y,
          vx: toOp.x * 360,
          vy: toOp.y * 360,
          radius: 5,
          damage: 1,
          bouncesLeft: 0,
          life: 0,
          maxLife: 200,
          color: '#ff6b35',
        });
      }
    }

    // Contact damage
    if (bestD2 < (OPERATIVE_RADIUS + 13) * (OPERATIVE_RADIUS + 13)) {
      damageOperative(state, bestOp, 1);
    }
  }
}

function updateProjectiles(state: SimState): void {
  const subDt = FIXED_DT * 0.5;
  const surviving: Projectile[] = [];

  for (const p of state.projectiles) {
    p.life++;
    if (p.life > p.maxLife) continue;
    let alive = true;

    for (let step = 0; step < 2 && alive; step++) {
      p.prevX = p.x;
      p.prevY = p.y;
      const moveX = p.vx * subDt;
      const moveY = p.vy * subDt;
      const moveLen = Math.hypot(moveX, moveY);
      if (moveLen < 1e-6) break;
      const dirX = moveX / moveLen;
      const dirY = moveY / moveLen;

      // Mirror bounce check first along segment
      let bestMirrorT = moveLen + 0.01;
      let mirrorHit: { t: number; nx: number; ny: number } | null = null;
      for (const m of state.level.mirrors) {
        const h = raySegmentIntersect(p.x, p.y, dirX, dirY, moveLen, m.x1, m.y1, m.x2, m.y2);
        if (h && h.t < bestMirrorT) {
          bestMirrorT = h.t;
          mirrorHit = h;
        }
      }

      // Wall / closed gate check before mirror
      let blockedT = moveLen + 0.01;
      const bHit = rayArenaBoundsIntersect(p.x, p.y, dirX, dirY, moveLen, ARENA_W, ARENA_H);
      if (bHit && bHit.t < blockedT) blockedT = bHit.t;
      for (const w of state.level.walls) {
        const h = rayAABBIntersect(p.x, p.y, dirX, dirY, moveLen, w);
        if (h && h.t < blockedT) blockedT = h.t;
      }
      for (const g of state.level.gates) {
        if (state.gatesOpen[g.id]) continue;
        const h = rayAABBIntersect(p.x, p.y, dirX, dirY, moveLen, g);
        if (h && h.t < blockedT) blockedT = h.t;
      }

      if (mirrorHit && mirrorHit.t <= blockedT) {
        const hx = p.x + dirX * mirrorHit.t;
        const hy = p.y + dirY * mirrorHit.t;
        if (p.bouncesLeft > 0) {
          const r = reflectVec(p.vx, p.vy, mirrorHit.nx, mirrorHit.ny);
          p.vx = r.x;
          p.vy = r.y;
          const rn = normalize(p.vx, p.vy);
          const rem = Math.max(0.8, moveLen - mirrorHit.t);
          p.x = hx + rn.x * Math.max(1.2, rem * 0.3);
          p.y = hy + rn.y * Math.max(1.2, rem * 0.3);
          p.bouncesLeft--;
          state.simEvents.push({
            kind: 'bounce',
            x: hx,
            y: hy,
            color: p.color,
            value: p.bouncesLeft,
          });
        } else {
          state.simEvents.push({ kind: 'bolt_wall', x: hx, y: hy, color: p.color });
          alive = false;
          break;
        }
      } else if (blockedT <= moveLen) {
        const hx = p.x + dirX * blockedT;
        const hy = p.y + dirY * blockedT;
        state.simEvents.push({ kind: 'bolt_wall', x: hx, y: hy, color: p.color });
        alive = false;
        break;
      } else {
        p.x += moveX;
        p.y += moveY;
        let hitSolid = false;
        for (const w of state.level.walls) {
          if (resolveCircleAABB(p.x, p.y, 1.5, w).collided) {
            hitSolid = true;
            break;
          }
        }
        if (!hitSolid) {
          for (const g of state.level.gates) {
            if (state.gatesOpen[g.id]) continue;
            if (resolveCircleAABB(p.x, p.y, 1.5, g).collided) {
              hitSolid = true;
              break;
            }
          }
        }
        if (hitSolid) {
          state.simEvents.push({ kind: 'bolt_wall', x: p.x, y: p.y, color: p.color });
          alive = false;
          break;
        }
      }

      // Arena bounds safety
      if (p.x < 0 || p.x > ARENA_W || p.y < 0 || p.y > ARENA_H) {
        alive = false;
        break;
      }

      if (!p.friendly) {
        // Check active Reflector Shields -> DEFLECT!
        let deflected = false;
        for (const op of state.operatives) {
          if (!op.alive || !op.shieldActive) continue;
          const halfSpan = getShieldHalfSpan(op.stats);
          const d = dist(p.x, p.y, op.x, op.y);
          if (d <= SHIELD_RADIUS + p.radius + 5 && d >= 6) {
            const ang = Math.atan2(p.y - op.y, p.x - op.x);
            if (Math.abs(angleDiff(ang, op.aimAngle)) <= halfSpan) {
              const targetDir = normalize(op.aimX - op.x, op.aimY - op.y);
              p.friendly = true;
              p.reflected = true;
              p.timelineId = op.timelineId;
              p.vx = targetDir.x * 760;
              p.vy = targetDir.y * 760;
              p.x = op.x + targetDir.x * (SHIELD_RADIUS + 8);
              p.y = op.y + targetDir.y * (SHIELD_RADIUS + 8);
              p.damage = op.stats.wideShield ? 5 : 3;
              p.bouncesLeft = 1 + op.stats.extraBounces;
              p.color = '#ffffff';
              p.life = 0;
              state.score += 40;
              state.simEvents.push({
                kind: 'shield_reflect',
                x: p.x,
                y: p.y,
                color: TIMELINE_COLORS[op.colorIndex % TIMELINE_COLORS.length],
                timelineId: op.timelineId,
              });
              deflected = true;
              break;
            }
          }
        }
        if (deflected) continue;

        // Hit operatives
        for (const op of state.operatives) {
          if (!op.alive || op.dashTicks > 0 || op.invulnTicks > 0) continue;
          const r = OPERATIVE_RADIUS + p.radius - 1;
          const c = pointToSegmentDistSq(op.x, op.y, p.prevX, p.prevY, p.x, p.y);
          if (c.d2 <= r * r) {
            damageOperative(state, op, p.damage);
            alive = false;
            break;
          }
        }
      } else {
        // Boss shield / rotating armor check
        for (const core of state.cores) {
          if (!core.alive || !core.spawned || core.kind !== 'boss') continue;
          const d = dist(p.x, p.y, core.x, core.y);
          if (!core.shieldDown && d <= 54 + p.radius) {
            state.simEvents.push({ kind: 'armor_block', x: p.x, y: p.y, color: '#00e5ff' });
            alive = false;
            break;
          }
          if (core.shieldDown && !core.stunned && d <= 50 + p.radius && d >= 38 - p.radius) {
            const ang = Math.atan2(p.y - core.y, p.x - core.x);
            const hitArc1 = Math.abs(angleDiff(ang, core.shieldAngle)) < 0.78;
            const hitArc2 = Math.abs(angleDiff(ang, core.shieldAngle + Math.PI)) < 0.78;
            if (hitArc1 || hitArc2) {
              state.simEvents.push({ kind: 'armor_block', x: p.x, y: p.y, color: '#ffb800' });
              alive = false;
              break;
            }
          }
        }
        if (!alive) break;

        // Hit turrets
        for (const turret of state.turrets) {
          if (!turret.alive) continue;
          const r = 20 + p.radius;
          const dx = p.x - turret.x;
          const dy = p.y - turret.y;
          if (dx * dx + dy * dy <= r * r) {
            if (turret.armored) {
              const impactFromAngle = Math.atan2(p.prevY - turret.y, p.prevX - turret.x);
              if (Math.abs(angleDiff(impactFromAngle, turret.angle)) < 1.45) {
                state.simEvents.push({ kind: 'armor_block', x: p.x, y: p.y, color: '#ffb800' });
                alive = false;
                break;
              }
            }
            turret.hp -= p.damage;
            turret.hitFlash = 8;
            if (p.chainShock) applyChainShock(state, turret.x, turret.y, turret.id);
            if (turret.hp <= 0) {
              turret.alive = false;
              state.score += 150;
              state.simEvents.push({ kind: 'turret_kill', x: turret.x, y: turret.y });
              updatePlatesAndGates(state, true);
            } else {
              state.simEvents.push({ kind: 'core_hit', x: p.x, y: p.y, color: p.color });
            }
            alive = false;
            break;
          }
        }
        if (!alive) break;

        // Hit drones
        for (const drone of state.drones) {
          if (!drone.alive || !drone.spawned) continue;
          const r = 15 + p.radius;
          const dx = p.x - drone.x;
          const dy = p.y - drone.y;
          if (dx * dx + dy * dy <= r * r) {
            drone.hp -= p.damage;
            drone.hitFlash = 8;
            if (p.chainShock) applyChainShock(state, drone.x, drone.y, drone.id);
            if (drone.hp <= 0) {
              drone.alive = false;
              state.score += 80;
              state.simEvents.push({ kind: 'drone_kill', x: drone.x, y: drone.y });
            } else {
              state.simEvents.push({ kind: 'core_hit', x: p.x, y: p.y, color: p.color });
            }
            alive = false;
            break;
          }
        }
        if (!alive) break;

        // Hit cores
        for (const core of state.cores) {
          if (!core.alive || !core.spawned) continue;
          const coreR = core.kind === 'boss' ? 32 : 22;
          const r = coreR + p.radius;
          const dx = p.x - core.x;
          const dy = p.y - core.y;
          if (dx * dx + dy * dy <= r * r) {
            if (core.kind === 'sync') {
              // Prune expired hits
              core.recentHits = core.recentHits.filter(
                (h) => state.tick - h.tick <= SYNC_WINDOW_TICKS,
              );
              const existingSame = core.recentHits.find((h) => h.timelineId === p.timelineId);
              if (existingSame) {
                existingSame.tick = state.tick;
                state.simEvents.push({
                  kind: 'sync_need_more',
                  x: core.x,
                  y: core.y - 30,
                  color: '#ffb800',
                  timelineId: p.timelineId,
                });
              } else {
                core.recentHits.push({ timelineId: p.timelineId, tick: state.tick });
                state.timelineEvents.push({
                  tick: state.tick,
                  timelineId: p.timelineId,
                  kind: 'sync_hit',
                  label: 'SYNC',
                });
              }
              const uniqueTimelines = new Set(core.recentHits.map((h) => h.timelineId));
              core.hitFlash = 10;
              if (uniqueTimelines.size >= core.requiredTimelines) {
                core.alive = false;
                core.hp = 0;
                state.score += 500;
                state.simEvents.push({
                  kind: 'chrono_shatter',
                  x: core.x,
                  y: core.y,
                  color: '#ff2a85',
                });
                state.timelineEvents.push({
                  tick: state.tick,
                  timelineId: p.timelineId,
                  kind: 'core_kill',
                  label: '★',
                });
              } else {
                state.simEvents.push({
                  kind: 'core_hit',
                  x: core.x,
                  y: core.y,
                  color: p.color,
                  timelineId: p.timelineId,
                });
              }
            } else {
              // Normal or exposed Boss core
              core.hp -= p.damage;
              core.hitFlash = 10;
              if (core.hp <= 0) {
                core.alive = false;
                core.hp = 0;
                state.score += core.kind === 'boss' ? 1500 : 300;
                state.simEvents.push({
                  kind: 'chrono_shatter',
                  x: core.x,
                  y: core.y,
                  color: core.kind === 'boss' ? '#ffb800' : '#00ff9d',
                });
                state.timelineEvents.push({
                  tick: state.tick,
                  timelineId: p.timelineId,
                  kind: 'core_kill',
                  label: '★',
                });
              } else {
                state.simEvents.push({
                  kind: 'core_hit',
                  x: core.x,
                  y: core.y,
                  color: p.color,
                });
              }
            }
            alive = false;
            break;
          }
        }
      }
    }

    if (alive) surviving.push(p);
  }

  state.projectiles = surviving;
}

export function stepSim(state: SimState, playerInput: InputFrame): void {
  if (state.status !== 'playing') return;
  state.simEvents = [];

  // Record active player frame for future Echo replay
  const recorded = cloneFrame(playerInput);
  state.playerRecording.push(recorded);

  // Spawn delayed cores (Arcade wave progression)
  for (const core of state.cores) {
    if (!core.spawned && state.tick >= core.spawnTick) {
      core.spawned = true;
      state.simEvents.push({ kind: 'emp', x: core.x, y: core.y, color: '#00ff9d', value: 65 });
    }
    if (core.hitFlash > 0) core.hitFlash--;
    if (core.kind === 'sync' && core.recentHits.length > 0) {
      core.recentHits = core.recentHits.filter((h) => state.tick - h.tick <= SYNC_WINDOW_TICKS);
    }
  }

  // 1. Update operatives (Echoes + Player)
  for (let i = 0; i < state.operatives.length; i++) {
    const op = state.operatives[i];
    if (!op.alive) continue;

    // Causal Shift detection: echo survived past its previous death!
    if (
      op.isEcho &&
      !op.shiftTriggered &&
      op.previousDeathTick !== undefined &&
      state.tick > op.previousDeathTick
    ) {
      op.shiftTriggered = true;
      state.simEvents.push({
        kind: 'timeline_shift',
        x: op.x,
        y: op.y,
        color: '#00ff9d',
        timelineId: op.timelineId,
      });
      state.timelineEvents.push({
        tick: state.tick,
        timelineId: op.timelineId,
        kind: 'shift',
        label: 'SHIFT',
      });
    }

    let input: InputFrame;
    if (op.isEcho) {
      const echo = state.echoes[i];
      const fetched = getEchoInput(echo, state.tick);
      input = fetched.input;
      if (fetched.anchored && !op.anchored) {
        op.anchored = true;
        state.timelineEvents.push({
          tick: state.tick,
          timelineId: op.timelineId,
          kind: 'anchor',
          label: '⚓',
        });
      }
    } else {
      input = recorded;
    }

    if (op.invulnTicks > 0) op.invulnTicks--;
    if (op.fireCooldown > 0) op.fireCooldown--;
    if (op.dashCooldown > 0) op.dashCooldown--;

    op.aimX = input.aimX;
    op.aimY = input.aimY;
    if (Math.hypot(input.aimX - op.x, input.aimY - op.y) > 2) {
      op.aimAngle = Math.atan2(input.aimY - op.y, input.aimX - op.x);
    }

    // Dash trigger
    if (input.dash && op.dashCooldown <= 0 && op.dashTicks <= 0) {
      const moveLen = Math.hypot(input.mx, input.my);
      const dir =
        moveLen > 0.1
          ? normalize(input.mx, input.my)
          : { x: Math.cos(op.aimAngle), y: Math.sin(op.aimAngle), len: 1 };
      op.dashDirX = dir.x;
      op.dashDirY = dir.y;
      op.dashTicks = DASH_DURATION_TICKS;
      op.dashCooldown = DASH_COOLDOWN_TICKS;
      op.shieldActive = false;
      state.simEvents.push({
        kind: 'dash',
        x: op.x,
        y: op.y,
        color: TIMELINE_COLORS[op.colorIndex % TIMELINE_COLORS.length],
        timelineId: op.timelineId,
      });

      if (op.stats.empDash) {
        const empR2 = 130 * 130;
        for (const t of state.turrets) {
          if (!t.alive) continue;
          const dx = t.x - op.x;
          const dy = t.y - op.y;
          if (dx * dx + dy * dy <= empR2) t.stunTicks = 90;
        }
        for (const d of state.drones) {
          if (!d.alive || !d.spawned) continue;
          const dx = d.x - op.x;
          const dy = d.y - op.y;
          if (dx * dx + dy * dy <= empR2) d.stunTicks = 90;
        }
        state.simEvents.push({
          kind: 'emp',
          x: op.x,
          y: op.y,
          color: '#00e5ff',
          value: 130,
        });
      }
    }

    // Reflector shield
    if (op.anchored && input.shield) {
      op.shieldEnergy = Math.max(op.shieldEnergy, 10);
    }
    if (input.shield && op.dashTicks <= 0 && op.shieldEnergy > 1) {
      op.shieldActive = true;
      // Anchored echoes sustain their braced shield pose while the puzzle loop runs
      if (!op.anchored) {
        op.shieldEnergy = Math.max(0, op.shieldEnergy - 1);
      }
      op.shieldRechargeDelay = SHIELD_RECHARGE_DELAY;
    } else {
      op.shieldActive = false;
      if (op.shieldRechargeDelay > 0) {
        op.shieldRechargeDelay--;
      } else {
        op.shieldEnergy = Math.min(op.maxShieldEnergy, op.shieldEnergy + SHIELD_RECHARGE_RATE);
      }
    }

    // Velocity & movement
    if (op.dashTicks > 0) {
      op.vx = op.dashDirX * DASH_SPEED;
      op.vy = op.dashDirY * DASH_SPEED;
      op.dashTicks--;
    } else {
      const mLen = Math.hypot(input.mx, input.my);
      const speed = BASE_MOVE_SPEED * op.stats.moveSpeedMult * (op.shieldActive ? 0.78 : 1);
      if (mLen > 0.01) {
        const s = Math.min(1, mLen) / mLen;
        op.vx = input.mx * s * speed;
        op.vy = input.my * s * speed;
      } else {
        op.vx = 0;
        op.vy = 0;
      }
    }

    op.x = clamp(op.x + op.vx * FIXED_DT, OPERATIVE_RADIUS, ARENA_W - OPERATIVE_RADIUS);
    op.y = clamp(op.y + op.vy * FIXED_DT, OPERATIVE_RADIUS, ARENA_H - OPERATIVE_RADIUS);

    // 2 collision passes against walls, closed gates, and mirrors
    for (let pass = 0; pass < 2; pass++) {
      for (const w of state.level.walls) {
        const r = resolveCircleAABB(op.x, op.y, OPERATIVE_RADIUS, w);
        op.x = r.x;
        op.y = r.y;
      }
      for (const g of state.level.gates) {
        if (state.gatesOpen[g.id]) continue;
        const r = resolveCircleAABB(op.x, op.y, OPERATIVE_RADIUS, g);
        op.x = r.x;
        op.y = r.y;
      }
      for (const m of state.level.mirrors) {
        const r = resolveCircleSegment(op.x, op.y, OPERATIVE_RADIUS, m.x1, m.y1, m.x2, m.y2, 5);
        op.x = r.x;
        op.y = r.y;
      }
      for (const t of state.turrets) {
        if (!t.alive) continue;
        const dx = op.x - t.x;
        const dy = op.y - t.y;
        const d2 = dx * dx + dy * dy;
        const minD = OPERATIVE_RADIUS + 22;
        if (d2 < minD * minD) {
          const d = Math.sqrt(d2) || 0.001;
          op.x = t.x + (dx / d) * minD;
          op.y = t.y + (dy / d) * minD;
        }
      }
      op.x = clamp(op.x, OPERATIVE_RADIUS, ARENA_W - OPERATIVE_RADIUS);
      op.y = clamp(op.y, OPERATIVE_RADIUS, ARENA_H - OPERATIVE_RADIUS);
    }

    // Record short trail for visual ribbon & rewind scrub
    if (state.tick % 2 === 0) {
      op.trail.push({ x: op.x, y: op.y });
      if (op.trail.length > 26) op.trail.shift();
    }

    // Firing
    if (input.fire && !op.shieldActive && op.dashTicks <= 0 && op.fireCooldown <= 0) {
      spawnFriendlyBolts(state, op);
    }
  }

  // 2. Plates & Gates
  updatePlatesAndGates(state, false);

  // 3. Boss state & Continuous Lasers
  updateBossState(state, FIXED_DT);
  updateLasers(state, true);

  // 4. Turrets & Drones
  updateTurrets(state);
  updateDrones(state);

  // 5. Projectiles (sub-stepped)
  updateProjectiles(state);

  // 6. Victory Check
  const allCoresDestroyed =
    state.cores.length > 0 && state.cores.every((c) => !c.alive);
  if (allCoresDestroyed && state.status === 'playing') {
    state.status = 'victory';
    state.simEvents.push({
      kind: 'victory',
      x: ARENA_W * 0.5,
      y: ARENA_H * 0.5,
      color: '#00ff9d',
    });
  }

  // 7. Advance clock
  state.tick++;
  state.totalElapsedTicks++;

  if (state.status === 'playing' && state.tick >= state.maxTicks) {
    state.status = 'failed';
    state.failReason = 'time_up';
  }
}
