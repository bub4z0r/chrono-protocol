import type { LevelDef } from '../types';

export const CAMPAIGN_LEVELS: LevelDef[] = [
  // OP 01: First Echo — teach recording + pressure plate + rewind
  {
    id: 'op-01',
    title: { ru: '01 · Первый Отголосок', en: '01 · First Echo' },
    subtitle: { ru: 'Удержите плиту в прошлой линии', en: 'Hold the plate from a past loop' },
    hint: {
      ru: 'Встаньте на плиту A, нажмите [Пробел] для новой петли, затем пройдите в открывшийся шлюз.',
      en: 'Step onto plate A, press [Space] to rewind a new loop, then dash through the open gate.',
    },
    maxSeconds: 15,
    parEchoes: 1,
    parTotalTicks: 750,
    spawn: { x: 180, y: 375 },
    walls: [
      { x: 620, y: 0, w: 32, h: 300 },
      { x: 620, y: 450, w: 32, h: 300 },
      { x: 765, y: 275, w: 30, h: 200 },
    ],
    mirrors: [],
    plates: [{ id: 'p-a', x: 360, y: 185, radius: 30, channel: 'A' }],
    gates: [{ id: 'g-a', x: 620, y: 300, w: 32, h: 150, channel: 'A' }],
    lasers: [],
    turrets: [],
    cores: [{ id: 'c-1', x: 960, y: 375, kind: 'normal', hp: 1 }],
  },

  // OP 02: Dual Airlock — chain 2 echoes + hazard laser dash
  {
    id: 'op-02',
    title: { ru: '02 · Двойной Шлюз', en: '02 · Dual Airlock' },
    subtitle: { ru: 'Две камеры и лазерный барьер', en: 'Two airlocks and a laser sweep' },
    hint: {
      ru: 'Эхо #1 держит плиту A. Эхо #2 проходит к плите B. В третьей линии пересеките оба шлюза и используйте [Shift] против лазера.',
      en: 'Echo #1 holds plate A. Echo #2 reaches plate B. Loop 3 crosses both gates; [Shift] dashes through lasers.',
    },
    maxSeconds: 16,
    parEchoes: 2,
    parTotalTicks: 1400,
    spawn: { x: 120, y: 375 },
    walls: [
      { x: 430, y: 0, w: 30, h: 300 },
      { x: 430, y: 450, w: 30, h: 300 },
      { x: 780, y: 0, w: 30, h: 300 },
      { x: 780, y: 450, w: 30, h: 300 },
      { x: 885, y: 275, w: 28, h: 200 },
    ],
    mirrors: [],
    plates: [
      { id: 'p-a', x: 270, y: 560, radius: 28, channel: 'A' },
      { id: 'p-b', x: 615, y: 185, radius: 28, channel: 'B' },
    ],
    gates: [
      { id: 'g-a', x: 430, y: 300, w: 30, h: 150, channel: 'A' },
      { id: 'g-b', x: 780, y: 300, w: 30, h: 150, channel: 'B' },
    ],
    lasers: [{ id: 'l-1', x: 615, y: 360, dx: 0, dy: 1 }],
    turrets: [],
    cores: [{ id: 'c-1', x: 1020, y: 375, kind: 'normal', hp: 1 }],
  },

  // OP 03: Prismatic Sync — twin mirror crossfire into a Sync Core
  {
    id: 'op-03',
    title: { ru: '03 · Призматический Синхрон', en: '03 · Prismatic Sync' },
    subtitle: { ru: 'Синхронный рикошет из двух линий', en: 'Synchronized twin-mirror crossfire' },
    hint: {
      ru: 'Стреляйте строго на восток через верхнюю бойницу (y=110) — запомните тайминг, отмотайте [Пробел] и ударьте одновременно через нижнюю бойницу (y=640).',
      en: 'Fire straight east through the top slit, press [Space], then fire through the bottom slit at the exact same moment.',
    },
    maxSeconds: 15,
    parEchoes: 1,
    parTotalTicks: 700,
    spawn: { x: 200, y: 375 },
    walls: [
      { x: 550, y: 0, w: 40, h: 100 },
      { x: 550, y: 120, w: 40, h: 510 },
      { x: 550, y: 650, w: 40, h: 100 },
    ],
    mirrors: [
      // Top mirror '\': incoming (1, 0) reflects straight south (0, 1) to (770, 375)
      { id: 'm-top', x1: 725, y1: 65, x2: 815, y2: 155 },
      // Bottom mirror '/': incoming (1, 0) reflects straight north (0, -1) to (770, 375)
      { id: 'm-bot', x1: 725, y1: 685, x2: 815, y2: 595 },
    ],
    plates: [],
    gates: [],
    lasers: [],
    turrets: [],
    cores: [{ id: 'c-sync', x: 770, y: 375, kind: 'sync', hp: 1, requiredTimelines: 2 }],
  },

  // OP 04: Shield From the Future — block continuous laser so past/future holds plate
  {
    id: 'op-04',
    title: { ru: '04 · Щит из Будущего', en: '04 · Shield From the Future' },
    subtitle: { ru: 'Перекройте лазер отражателем', en: 'Cut a beam with the Reflector Shield' },
    hint: {
      ru: 'Встаньте правее плиты A с поднятым щитом [ПКМ / Q] на излучатель и нажмите [Пробел] — Эхо перекроет лазер. Во 2-й петле займите плиту A, в 3-й — атакуйте через открытый шлюз.',
      en: 'Stand right of plate A holding [RMB / Q] shield toward the emitter and press [Space] — your Echo will cut the beam. Loop 2 holds plate A; Loop 3 breaches the open gate.',
    },
    maxSeconds: 16,
    parEchoes: 2,
    parTotalTicks: 1500,
    spawn: { x: 160, y: 215 },
    walls: [
      { x: 320, y: 345, w: 28, h: 60 },
      { x: 740, y: 0, w: 32, h: 140 },
      { x: 740, y: 290, w: 32, h: 460 },
      { x: 910, y: 250, w: 30, h: 180 },
    ],
    mirrors: [],
    plates: [{ id: 'p-a', x: 480, y: 375, radius: 28, channel: 'A' }],
    gates: [{ id: 'g-a', x: 740, y: 140, w: 32, h: 150, channel: 'A' }],
    lasers: [{ id: 'l-beam', x: 734, y: 375, dx: -1, dy: 0 }],
    turrets: [
      {
        id: 't-1',
        x: 985,
        y: 215,
        armored: false,
        initialAngle: Math.PI,
        fireIntervalTicks: 46,
      },
    ],
    cores: [{ id: 'c-1', x: 1055, y: 375, kind: 'normal', hp: 1 }],
  },

  // OP 05: Cross-Flank — decoy Armored Sentry turret with Echo while flanking its rear
  {
    id: 'op-05',
    title: { ru: '05 · Перекрёстный Фланг', en: '05 · Cross-Flank' },
    subtitle: { ru: 'Отвлеките бронетурель и ударьте в тыл', en: 'Bait the Armored Sentry and strike its rear' },
    hint: {
      ru: 'Шлюзы сейфа заблокированы бронетурелью (⌖), а её лобовой щит (166°) непробиваем даже для отражений. Отвлеките её Эхом #1 с севера со щитом и расстреляйте реактор в спине с юга!',
      en: 'The vault gates are locked by the Armored Sentry (⌖), and its 166° front shield blocks even reflected fire. Distract it from the north with Echo #1 and flank south into its rear reactor!',
    },
    maxSeconds: 16,
    parEchoes: 1,
    parTotalTicks: 900,
    spawn: { x: 150, y: 375 },
    walls: [
      { x: 280, y: 305, w: 36, h: 140 },
      { x: 450, y: 359, w: 175, h: 32 },
      { x: 695, y: 359, w: 155, h: 32 },
      { x: 850, y: 0, w: 32, h: 150 },
      { x: 850, y: 280, w: 32, h: 190 },
      { x: 850, y: 600, w: 32, h: 150 },
    ],
    mirrors: [],
    plates: [],
    gates: [
      { id: 'g-north', x: 850, y: 150, w: 32, h: 130, channel: 'A', turretLock: true },
      { id: 'g-south', x: 850, y: 470, w: 32, h: 130, channel: 'A', turretLock: true },
    ],
    lasers: [],
    turrets: [
      {
        id: 't-armor',
        x: 660,
        y: 375,
        armored: true,
        initialAngle: Math.PI,
        fireIntervalTicks: 46,
        hp: 2,
      },
    ],
    cores: [{ id: 'c-1', x: 1030, y: 375, kind: 'normal', hp: 2 }],
  },

  // OP 06: Causal Loop — 2-Echo standard OR 1-Echo S+ Paradox Bootstrap!
  {
    id: 'op-06',
    title: { ru: '06 · Петля Причинности', en: '06 · Causal Loop' },
    subtitle: { ru: 'Классика (2 Эхо) или парадокс (1 Эхо)', en: 'Standard (2 Echoes) or Bootstrap Paradox (1 Echo)' },
    hint: {
      ru: 'Парадокс S+: в петле #1 бегите к закрытому шлюзу A и жмите вправо. В петле #2 быстро встаньте на плиту A — Эхо пройдёт внутрь на плиту B и откроет вам северный сейф!',
      en: 'S+ Paradox: Loop 1 walks into closed gate A pushing right. Loop 2 hits plate A early so Echo slips onto plate B, unlocking the north vault!',
    },
    maxSeconds: 16,
    parEchoes: 2,
    parTotalTicks: 1500,
    spawn: { x: 600, y: 630 },
    walls: [
      // West alcove hint pillar
      { x: 60, y: 60, w: 30, h: 360 },
      // East chamber sealing Plate B behind Gate A (east inner wall stops bootstrap overshoot!)
      { x: 820, y: 0, w: 30, h: 210 },
      { x: 820, y: 330, w: 30, h: 120 },
      { x: 820, y: 420, w: 225, h: 30 },
      { x: 1015, y: 0, w: 30, h: 450 },
      // North vault sealing Core behind Gate B
      { x: 450, y: 0, w: 30, h: 300 },
      { x: 720, y: 0, w: 30, h: 300 },
      { x: 450, y: 280, w: 80, h: 30 },
      { x: 670, y: 280, w: 80, h: 30 },
    ],
    mirrors: [],
    plates: [
      { id: 'p-a', x: 220, y: 260, radius: 30, channel: 'A' },
      { id: 'p-b', x: 970, y: 270, radius: 32, channel: 'B' },
    ],
    gates: [
      { id: 'g-a', x: 820, y: 210, w: 30, h: 120, channel: 'A' },
      { id: 'g-b', x: 530, y: 280, w: 140, h: 30, channel: 'B' },
    ],
    lasers: [],
    turrets: [],
    cores: [{ id: 'c-1', x: 600, y: 140, kind: 'normal', hp: 2 }],
  },

  // OP 07: Prismatic Heist — Dual-plate Gate + Armored Turret + Sync Core
  {
    id: 'op-07',
    title: { ru: '07 · Призматическое Ограбление', en: '07 · Prismatic Heist' },
    subtitle: { ru: 'Двойной замок и синхронное ядро', en: 'Dual-lock gate and Sync Core vault' },
    hint: {
      ru: 'Шлюз A требует 2 плиты одновременно! Пересеките лазер рывком [Shift]. После открытия шлюза две линии должны поразить синхронное ядро вместе.',
      en: 'Gate A requires BOTH plates held! Dash across the laser with [Shift]. Inside, two timelines must strike the Sync Core together.',
    },
    maxSeconds: 18,
    parEchoes: 3,
    parTotalTicks: 2400,
    spawn: { x: 120, y: 375 },
    walls: [
      { x: 420, y: 0, w: 32, h: 300 },
      { x: 420, y: 450, w: 32, h: 300 },
      { x: 680, y: 270, w: 34, h: 210 },
    ],
    mirrors: [
      { id: 'm-1', x1: 940, y1: 120, x2: 1030, y2: 210 },
      { id: 'm-2', x1: 940, y1: 630, x2: 1030, y2: 540 },
    ],
    plates: [
      { id: 'p-a1', x: 240, y: 155, radius: 28, channel: 'A' },
      { id: 'p-a2', x: 240, y: 595, radius: 28, channel: 'A' },
    ],
    gates: [{ id: 'g-a', x: 420, y: 300, w: 32, h: 150, channel: 'A', requiredPlates: 2 }],
    lasers: [{ id: 'l-mid', x: 414, y: 280, dx: -1, dy: 0 }],
    turrets: [
      {
        id: 't-1',
        x: 790,
        y: 375,
        armored: true,
        initialAngle: Math.PI,
        fireIntervalTicks: 50,
        hp: 2,
      },
    ],
    cores: [{ id: 'c-sync', x: 1020, y: 375, kind: 'sync', hp: 1, requiredTimelines: 2 }],
  },

  // OP 08: Omega Nexus — 3-channel Boss Core finale
  {
    id: 'op-08',
    title: { ru: '08 · Нексус Омега', en: '08 · Omega Nexus' },
    subtitle: { ru: 'Финал: трёхфазное босс-ядро', en: 'Finale: 3-channel Boss Core' },
    hint: {
      ru: '2 активные плиты снимают внешний щит Омеги (открывая щели в броне). Все 3 плиты (A, B, C) полностью оглушают босса и отключают вращающиеся лазеры!',
      en: '2 active plates drop Omega’s outer Aegis (revealing rotating gaps). All 3 plates (A, B, C) completely stun it and disable its lasers!',
    },
    maxSeconds: 20,
    parEchoes: 3,
    parTotalTicks: 2600,
    spawn: { x: 130, y: 375 },
    walls: [
      { x: 205, y: 315, w: 26, h: 120 },
      { x: 410, y: 245, w: 60, h: 60 },
      { x: 410, y: 445, w: 60, h: 60 },
      { x: 360, y: 80, w: 28, h: 125 },
      { x: 360, y: 545, w: 28, h: 125 },
      { x: 810, y: 265, w: 36, h: 220 },
    ],
    mirrors: [
      { id: 'm-n', x1: 520, y1: 36, x2: 680, y2: 36 },
      { id: 'm-s', x1: 520, y1: 714, x2: 680, y2: 714 },
    ],
    plates: [
      { id: 'p-a', x: 280, y: 175, radius: 30, channel: 'A' },
      { id: 'p-b', x: 280, y: 575, radius: 30, channel: 'B' },
      { id: 'p-c', x: 940, y: 375, radius: 30, channel: 'C' },
    ],
    gates: [],
    lasers: [],
    turrets: [
      {
        id: 't-top',
        x: 600,
        y: 105,
        armored: false,
        initialAngle: Math.PI * 0.5,
        fireIntervalTicks: 60,
        hp: 2,
      },
      {
        id: 't-bot',
        x: 600,
        y: 645,
        armored: false,
        initialAngle: -Math.PI * 0.5,
        fireIntervalTicks: 60,
        hp: 2,
      },
    ],
    cores: [
      {
        id: 'boss-omega',
        x: 600,
        y: 375,
        kind: 'boss',
        hp: 10,
        bossChannels: ['A', 'B', 'C'],
      },
    ],
  },
];
