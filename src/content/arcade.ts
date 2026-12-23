import { mulberry32 } from '../engine/math';
import type { CoreDef, DroneSpawnDef, LevelDef, TurretDef, UpgradeDef } from '../types';

export const QUANTUM_UPGRADES: UpgradeDef[] = [
  {
    id: 'MULTI_SHOT',
    icon: '⋔',
    accent: '#00e5ff',
    name: { ru: 'Тройной Импульс', en: 'Tri-Split Pulse' },
    desc: {
      ru: 'Выстрел разделяется на 3 веерных плазменных заряда.',
      en: 'Fires a tight 3-bolt plasma spread every shot.',
    },
    apply: (s) => ({ ...s, multiShot: true }),
  },
  {
    id: 'PRISM_BOUNCE',
    icon: '◈',
    accent: '#a855f7',
    name: { ru: 'Квантовая Призма', en: 'Prism Overcharge' },
    desc: {
      ru: '+2 рикошета от зеркал и +1 к урону каждого заряда.',
      en: '+2 mirror ricochets and +1 bolt damage.',
    },
    apply: (s) => ({ ...s, extraBounces: s.extraBounces + 2, boltDamage: s.boltDamage + 1 }),
  },
  {
    id: 'WIDE_REFLECTOR',
    icon: '◐',
    accent: '#ffb800',
    name: { ru: 'Широкий Отражатель', en: 'Wide Reflector' },
    desc: {
      ru: 'Щит расширяется до 160° и усиливает отражённые снаряды.',
      en: 'Expands shield arc to 160° and supercharges deflected shots.',
    },
    apply: (s) => ({ ...s, wideShield: true }),
  },
  {
    id: 'EMP_DASH',
    icon: '⚡',
    accent: '#00ff9d',
    name: { ru: 'ЭМИ-Рывок', en: 'EMP Phase Dash' },
    desc: {
      ru: 'Рывок оглушает турели и дронов в радиусе 130px на 1.5с.',
      en: 'Dashing stuns turrets and drones within 130px for 1.5s.',
    },
    apply: (s) => ({ ...s, empDash: true }),
  },
  {
    id: 'CHRONO_HASTE',
    icon: '»',
    accent: '#ff2a85',
    name: { ru: 'Ускорение Времени', en: 'Chrono Haste' },
    desc: {
      ru: '+18% к скорости бега и +22% к скорострельности.',
      en: '+18% movement speed and +22% fire rate.',
    },
    apply: (s) => ({
      ...s,
      moveSpeedMult: Number((s.moveSpeedMult * 1.18).toFixed(3)),
      fireCooldownMult: Number((s.fireCooldownMult * 0.78).toFixed(3)),
    }),
  },
  {
    id: 'CHAIN_ARC',
    icon: '⌁',
    accent: '#38bdf8',
    name: { ru: 'Цепной Разряд', en: 'Chain Lightning' },
    desc: {
      ru: 'Попадания перебрасывают дугу (1 урона) на ближайшего врага.',
      en: 'Hits arc 1 bonus damage to the nearest enemy within 160px.',
    },
    apply: (s) => ({ ...s, chainShock: true }),
  },
];

export function pickArcadeUpgrades(cycleIndex: number, seed: number): UpgradeDef[] {
  const rng = mulberry32(seed ^ (cycleIndex * 2654435761));
  const pool = [...QUANTUM_UPGRADES];
  for (let i = pool.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    const tmp = pool[i];
    pool[i] = pool[j];
    pool[j] = tmp;
  }
  return pool.slice(0, 3);
}

const RIFT_CORE_SLOTS: { x: number; y: number }[] = [
  { x: 185, y: 145 },
  { x: 1015, y: 145 },
  { x: 185, y: 605 },
  { x: 1015, y: 605 },
  { x: 600, y: 110 },
  { x: 600, y: 640 },
  { x: 120, y: 375 },
  { x: 1080, y: 375 },
];

const TURRET_SLOTS: { x: number; y: number; angle: number }[] = [
  { x: 350, y: 110, angle: Math.PI * 0.35 },
  { x: 850, y: 110, angle: Math.PI * 0.65 },
  { x: 350, y: 640, angle: -Math.PI * 0.35 },
  { x: 850, y: 640, angle: -Math.PI * 0.65 },
  { x: 105, y: 260, angle: 0 },
  { x: 1095, y: 490, angle: Math.PI },
];

export function buildArcadeWave(cycleIndex: number, seed: number): LevelDef {
  const cores: CoreDef[] = [];
  const turrets: TurretDef[] = [];
  const droneSpawns: DroneSpawnDef[] = [];

  for (let k = 1; k <= cycleIndex; k++) {
    const rng = mulberry32((seed + k * 7919) >>> 0);
    const slot = RIFT_CORE_SLOTS[(k - 1 + Math.floor(rng() * 3)) % RIFT_CORE_SLOTS.length];
    const isSync = k >= 3 && k % 3 === 0;
    cores.push({
      id: `rift-core-${k}`,
      x: slot.x,
      y: slot.y,
      kind: isSync ? 'sync' : 'normal',
      hp: isSync ? 1 : Math.min(4, 1 + Math.floor(k / 2)),
      requiredTimelines: 2,
      spawnTick: (k - 1) * 32,
    });

    if (k <= TURRET_SLOTS.length && (k % 2 === 0 || k === 1)) {
      const ts = TURRET_SLOTS[(k - 1) % TURRET_SLOTS.length];
      turrets.push({
        id: `rift-turret-${k}`,
        x: ts.x,
        y: ts.y,
        armored: k >= 4 && k % 2 === 0,
        initialAngle: ts.angle,
        fireIntervalTicks: Math.max(38, 68 - k * 4),
        sniper: k >= 5 && k % 3 === 1,
        hp: k >= 4 ? 3 : 2,
      });
    }

    const droneCount = Math.min(3, 1 + Math.floor(k / 2));
    for (let d = 0; d < droneCount; d++) {
      const edge = Math.floor(rng() * 4);
      let dx = 60;
      let dy = 60;
      if (edge === 0) {
        dx = 120 + rng() * 960;
        dy = 44;
      } else if (edge === 1) {
        dx = 120 + rng() * 960;
        dy = 706;
      } else if (edge === 2) {
        dx = 44;
        dy = 100 + rng() * 550;
      } else {
        dx = 1156;
        dy = 100 + rng() * 550;
      }
      droneSpawns.push({
        id: `rift-drone-${k}-${d}`,
        x: Math.round(dx),
        y: Math.round(dy),
        spawnTick: (k - 1) * 36 + d * 48 + 30,
        hp: 1 + (k >= 5 ? 1 : 0),
        speed: 105 + Math.min(80, k * 10),
        shooter: k >= 3 && d === 0,
      });
    }
  }

  return {
    id: `arcade-${cycleIndex}`,
    title: {
      ru: `Квантовая Осада · Цикл ${cycleIndex}`,
      en: `Quantum Siege · Cycle ${cycleIndex}`,
    },
    subtitle: {
      ru: 'Каждая новая петля усиливает армию Эхо',
      en: 'Every loop compounds your Echo army',
    },
    hint: {
      ru: 'Уничтожьте все ядра разлома, чтобы забрать квантовую модернизацию и перейти в следующий цикл.',
      en: 'Shatter all Rift Cores to claim a Quantum Upgrade and compound into the next cycle.',
    },
    maxSeconds: 18,
    parEchoes: Math.max(1, cycleIndex - 1),
    parTotalTicks: cycleIndex * 900,
    spawn: { x: 600, y: 375 },
    walls: [
      { x: 390, y: 245, w: 48, h: 48 },
      { x: 762, y: 245, w: 48, h: 48 },
      { x: 390, y: 457, w: 48, h: 48 },
      { x: 762, y: 457, w: 48, h: 48 },
    ],
    mirrors: [
      { id: 'arc-nw', x1: 235, y1: 110, x2: 315, y2: 190 },
      { id: 'arc-ne', x1: 965, y1: 110, x2: 885, y2: 190 },
      { id: 'arc-sw', x1: 235, y1: 640, x2: 315, y2: 560 },
      { id: 'arc-se', x1: 965, y1: 640, x2: 885, y2: 560 },
    ],
    plates: [],
    gates: [],
    lasers: [],
    turrets,
    cores,
    droneSpawns,
  };
}

export const ATTRACT_LEVEL: LevelDef = {
  id: 'attract-arena',
  title: { ru: 'ПРОТОКОЛ ХРОНО', en: 'CHRONO PROTOCOL' },
  subtitle: { ru: '', en: '' },
  hint: { ru: '', en: '' },
  maxSeconds: 14,
  parEchoes: 1,
  parTotalTicks: 600,
  spawn: { x: 600, y: 375 },
  walls: [
    { x: 380, y: 245, w: 46, h: 46 },
    { x: 774, y: 245, w: 46, h: 46 },
    { x: 380, y: 459, w: 46, h: 46 },
    { x: 774, y: 459, w: 46, h: 46 },
  ],
  mirrors: [
    { id: 'at-1', x1: 160, y1: 130, x2: 260, y2: 230 },
    { id: 'at-2', x1: 1040, y1: 130, x2: 940, y2: 230 },
    { id: 'at-3', x1: 160, y1: 620, x2: 260, y2: 520 },
    { id: 'at-4', x1: 1040, y1: 620, x2: 940, y2: 520 },
  ],
  plates: [{ id: 'at-p', x: 600, y: 120, radius: 28, channel: 'A' }],
  gates: [],
  lasers: [],
  turrets: [
    { id: 'at-t1', x: 140, y: 375, armored: false, initialAngle: 0, fireIntervalTicks: 54 },
    { id: 'at-t2', x: 1060, y: 375, armored: false, initialAngle: Math.PI, fireIntervalTicks: 54 },
  ],
  cores: [
    { id: 'at-c1', x: 600, y: 120, kind: 'sync', hp: 999, requiredTimelines: 9 },
    { id: 'at-c2', x: 600, y: 630, kind: 'sync', hp: 999, requiredTimelines: 9 },
  ],
};
