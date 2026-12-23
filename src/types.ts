export const ARENA_W = 1200;
export const ARENA_H = 750;
export const TPS = 60;
export const FIXED_DT = 1 / TPS;

export const OPERATIVE_RADIUS = 14;
export const BASE_MOVE_SPEED = 245;
export const DASH_SPEED = 560;
export const DASH_DURATION_TICKS = 14;
export const DASH_COOLDOWN_TICKS = 90;
export const FIRE_COOLDOWN_TICKS = 14;
export const BOLT_SPEED = 660;
export const BOLT_RADIUS = 5;
export const SHIELD_RADIUS = 26;
export const MAX_SHIELD_ENERGY = 240;
export const SHIELD_RECHARGE_DELAY = 20;
export const SHIELD_RECHARGE_RATE = 0.7;
export const SYNC_WINDOW_TICKS = 55;
export const MAX_ARCADE_ECHOES = 7;

export type Lang = 'ru' | 'en';
export type ChannelId = 'A' | 'B' | 'C' | 'D';
export type GameMode = 'campaign' | 'arcade' | 'editor' | 'attract';
export type RankGrade = 'S+' | 'S' | 'A' | 'B';

export interface LocalizedText {
  ru: string;
  en: string;
}

export interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface MirrorSeg {
  id: string;
  x1: number;
  y1: number;
  x2: number;
  y2: number;
}

export interface PlateDef {
  id: string;
  x: number;
  y: number;
  radius: number;
  channel: ChannelId;
}

export interface GateDef {
  id: string;
  x: number;
  y: number;
  w: number;
  h: number;
  channel: ChannelId;
  requiredPlates?: number;
  inverted?: boolean;
  turretLock?: boolean;
}

export interface LaserDef {
  id: string;
  x: number;
  y: number;
  dx: number;
  dy: number;
  activeChannel?: ChannelId;
  disableOnChannel?: boolean;
}

export interface TurretDef {
  id: string;
  x: number;
  y: number;
  armored: boolean;
  initialAngle: number;
  fireIntervalTicks?: number;
  sniper?: boolean;
  hp?: number;
}

export interface CoreDef {
  id: string;
  x: number;
  y: number;
  kind: 'normal' | 'sync' | 'boss';
  hp: number;
  requiredTimelines?: number;
  bossChannels?: ChannelId[];
  spawnTick?: number;
}

export interface DroneSpawnDef {
  id: string;
  x: number;
  y: number;
  spawnTick: number;
  hp: number;
  speed: number;
  shooter?: boolean;
}

export interface LevelDef {
  id: string;
  title: LocalizedText;
  subtitle: LocalizedText;
  hint: LocalizedText;
  maxSeconds: number;
  parEchoes: number;
  parTotalTicks: number;
  spawn: { x: number; y: number };
  walls: Rect[];
  mirrors: MirrorSeg[];
  plates: PlateDef[];
  gates: GateDef[];
  lasers: LaserDef[];
  turrets: TurretDef[];
  cores: CoreDef[];
  droneSpawns?: DroneSpawnDef[];
}

export interface InputFrame {
  mx: number;
  my: number;
  aimX: number;
  aimY: number;
  fire: boolean;
  dash: boolean;
  shield: boolean;
}

export interface UpgradeStats {
  moveSpeedMult: number;
  fireCooldownMult: number;
  extraBounces: number;
  boltDamage: number;
  multiShot: boolean;
  wideShield: boolean;
  empDash: boolean;
  chainShock: boolean;
}

export const DEFAULT_UPGRADE_STATS: UpgradeStats = {
  moveSpeedMult: 1,
  fireCooldownMult: 1,
  extraBounces: 0,
  boltDamage: 1,
  multiShot: false,
  wideShield: false,
  empDash: false,
  chainShock: false,
};

export interface RecordedEcho {
  id: number;
  colorIndex: number;
  frames: InputFrame[];
  stats: UpgradeStats;
  /** Last known tick this echo died in a previous simulation, for Causal Shift celebration. */
  previousDeathTick?: number;
}

export interface OperativeState {
  timelineId: number;
  colorIndex: number;
  isEcho: boolean;
  x: number;
  y: number;
  vx: number;
  vy: number;
  aimX: number;
  aimY: number;
  aimAngle: number;
  alive: boolean;
  hp: number;
  maxHp: number;
  invulnTicks: number;
  fireCooldown: number;
  dashCooldown: number;
  dashTicks: number;
  dashDirX: number;
  dashDirY: number;
  shieldEnergy: number;
  maxShieldEnergy: number;
  shieldRechargeDelay: number;
  shieldActive: boolean;
  anchored: boolean;
  stats: UpgradeStats;
  previousDeathTick?: number;
  shiftTriggered?: boolean;
  trail: { x: number; y: number }[];
}

export interface Projectile {
  id: number;
  friendly: boolean;
  timelineId: number;
  x: number;
  y: number;
  prevX: number;
  prevY: number;
  vx: number;
  vy: number;
  radius: number;
  damage: number;
  bouncesLeft: number;
  life: number;
  maxLife: number;
  color: string;
  reflected?: boolean;
  chainShock?: boolean;
}

export interface LaserSegment {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  blockedByShield?: boolean;
  source: 'emitter' | 'boss';
}

export interface TurretState {
  id: string;
  x: number;
  y: number;
  armored: boolean;
  angle: number;
  sniper: boolean;
  fireIntervalTicks: number;
  alive: boolean;
  hp: number;
  maxHp: number;
  targetId: number | null;
  chargeTicks: number;
  stunTicks: number;
  hitFlash: number;
  recoil: number;
}

export interface DroneState {
  id: string;
  x: number;
  y: number;
  vx: number;
  vy: number;
  hp: number;
  maxHp: number;
  speed: number;
  shooter: boolean;
  stunTicks: number;
  fireCooldown: number;
  spawnTick: number;
  spawned: boolean;
  alive: boolean;
  hitFlash: number;
}

export interface CoreHitStamp {
  timelineId: number;
  tick: number;
}

export interface CoreState {
  id: string;
  x: number;
  y: number;
  kind: 'normal' | 'sync' | 'boss';
  hp: number;
  maxHp: number;
  requiredTimelines: number;
  bossChannels: ChannelId[];
  alive: boolean;
  shieldAngle: number;
  laserAngle: number;
  shieldDown: boolean;
  stunned: boolean;
  recentHits: CoreHitStamp[];
  hitFlash: number;
  spawnTick: number;
  spawned: boolean;
}

export interface TimelineEvent {
  tick: number;
  timelineId: number;
  kind: 'plate' | 'sync_hit' | 'core_kill' | 'anchor' | 'shift' | 'death';
  label: string;
}

export type SimEventKind =
  | 'fire'
  | 'bounce'
  | 'shield_block'
  | 'shield_reflect'
  | 'dash'
  | 'emp'
  | 'plate_on'
  | 'plate_off'
  | 'armor_block'
  | 'core_hit'
  | 'sync_need_more'
  | 'chrono_shatter'
  | 'operative_hit'
  | 'operative_death'
  | 'turret_kill'
  | 'drone_kill'
  | 'chain_shock'
  | 'timeline_shift'
  | 'victory'
  | 'bolt_wall';

export interface SimEvent {
  kind: SimEventKind;
  x: number;
  y: number;
  x2?: number;
  y2?: number;
  color?: string;
  value?: number;
  timelineId?: number;
}

export interface SimState {
  mode: GameMode;
  level: LevelDef;
  tick: number;
  maxTicks: number;
  totalElapsedTicks: number;
  status: 'playing' | 'victory' | 'failed';
  failReason?: 'player_dead' | 'time_up';
  nextProjectileId: number;
  echoes: RecordedEcho[];
  playerRecording: InputFrame[];
  playerStats: UpgradeStats;
  operatives: OperativeState[];
  plateActive: Record<string, boolean>;
  gatesOpen: Record<string, boolean>;
  channelCounts: Record<ChannelId, number>;
  activeLaserRays: LaserSegment[];
  projectiles: Projectile[];
  turrets: TurretState[];
  drones: DroneState[];
  cores: CoreState[];
  timelineEvents: TimelineEvent[];
  simEvents: SimEvent[];
  score: number;
}

export const TIMELINE_COLORS: readonly string[] = [
  '#00e5ff', // 0: Cyan
  '#ff2a85', // 1: Magenta
  '#ffb800', // 2: Amber
  '#00ff9d', // 3: Emerald
  '#a855f7', // 4: Violet
  '#ff5e3a', // 5: Coral
  '#38bdf8', // 6: Sky
  '#facc15', // 7: Gold
];

export const CHANNEL_COLORS: Record<ChannelId, string> = {
  A: '#00e5ff',
  B: '#ffb800',
  C: '#ff2a85',
  D: '#00ff9d',
};

export interface SaveData {
  lang: Lang;
  campaignRanks: Record<string, RankGrade>;
  campaignBestEchoes: Record<string, number>;
  arcadeBestCycle: number;
  arcadeBestScore: number;
  muted: boolean;
  customLevelJson?: string;
}

export type UpgradeId =
  | 'MULTI_SHOT'
  | 'PRISM_BOUNCE'
  | 'WIDE_REFLECTOR'
  | 'EMP_DASH'
  | 'CHRONO_HASTE'
  | 'CHAIN_ARC';

export interface UpgradeDef {
  id: UpgradeId;
  icon: string;
  name: LocalizedText;
  desc: LocalizedText;
  accent: string;
  apply: (stats: UpgradeStats) => UpgradeStats;
}
