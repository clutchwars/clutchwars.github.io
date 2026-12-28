export type Rarity = 'common' | 'uncommon' | 'rare' | 'epic' | 'legendary' | 'mythic';

export type DifficultyId = 'chill' | 'normal' | 'chaos';

export type HeroId = 'teal_polo_duo' | 'yellow_dress' | 'mikasa_sprinter' | 'rocket_hero' | 'scooter_queen';

export type ArcanaId = 'no_milk' | 'static_season' | 'proof_by_vibes' | 'baner_downhill' | 'art_sketchbook' | 'ghop_echo';

export type UnionId = 'rescue_bouquet' | 'meow_missile' | 'fourier_harmony';

export type ItemTag = 'CLUTCH' | 'MATH' | 'PUNE' | 'ART' | 'FESTIVE';

export type ChallengeId = 'clean_dev' | 'fever_100' | 'win_inverse' | 'double_evo' | 'pillar_wrecker' | 'level_31';

export type EvolutionId =
  | 'collar_storm'
  | 'garba_vortex'
  | 'zero_supernova'
  | 'monsoon_tesla'
  | 'concert_drop'
  | 'final_verdict'
  | 'lotus_bloom'
  | 'laadla_quake'
  | 'missile_barrage'
  | 'compass_eclipse'
  | 'horn_symphony'
  | 'chalk_meteor'
  | 'sine_resonance';

export interface EvolutionDef {
  id: EvolutionId;
  weaponId: WeaponId;
  tomeId: TomeId;
  minWeaponLevel: number;
  name: string;
  shortTag: string;
  icon: string;
  cutout?: string;
  color: string;
  accent: string;
  effectText: string;
  lore: string;
}

export interface LevelUpRoll {
  kind: 'single' | 'double' | 'triple';
  picksAllowed: number;
  picksRemaining: number;
  reels: [string, string, string];
  settled: boolean;
}

export type MapId = 'bhs' | 'fc_road' | 'phoenix_mall' | 'osho_garden' | 'streets_of_europe';

export type WeaponId =
  | 'chafa_clutch'
  | 'static_arc'
  | 'cyclic_ring'
  | 'compass_orbit'
  | 'red_pen_slash'
  | 'auto_horn'
  | 'chalk_barrage'
  | 'sine_wave_chalk'
  | 'headphones_bass'
  | 'dandiya_twirl'
  | 'lotus_lure'
  | 'laadla_stick'
  | 'superman_rocket';

export type TomeId =
  | 'modulo'
  | 'tome_induction'
  | 'qed'
  | 'clutch_grip'
  | 'topology'
  | 'fc_attendance'
  | 'bhs_stroll'
  | 'tome_bell';

export type RelicId =
  | 'teal_polo'
  | 'flower_clutch'
  | 'lesson_plan'
  | 'fake_real_receipt'
  | 'cold_hands_glove'
  | 'gold_star_sticker'
  | 'maskawala_hc'
  | 'eigen_arrow'
  | 'strict_teacher_glare'
  | 'int_max_key'
  | 'stickered_phone'
  | 'dec31_confetti'
  | 'mikasa_scarf'
  | 'home_tiffin'
  | 'sticky_notes'
  | 'retro_scooter'
  | 'superman_mode'
  | 'mandala_blessing'
  | 'krishna_flute'
  | 'hanuman_resolve'
  | 'floral_vase';

export type EnemyId =
  | 'fraud_real'
  | 'fraud_decimal'
  | 'imaginary_i'
  | 'eps_delta'
  | 'missed_homework'
  | 'talking_backbench'
  | 'late_assignment'
  | 'fc_auto'
  | 'matrix_bracket'
  | 'pop_quiz'
  | 'bhs_cone'
  | 'plain_milk'
  | 'macaque_bandit';

export type BossId = 'dev' | 'viral' | 'false_infinity' | 'lantern_baron' | 'exam_boss' | 'midnight_clock';

export type ShrineKind = 'charge' | 'greed' | 'curse' | 'anvil' | 'hot_choc';

export type GameMode = 'title' | 'playing' | 'levelup' | 'chest' | 'anvil' | 'arcana' | 'paused' | 'gameover' | 'victory';

export interface Vec2 {
  x: number;
  y: number;
}

export interface WeaponDef {
  id: WeaponId;
  name: string;
  shortTag: string;
  rarity: Rarity;
  lore: string;
  icon: string;
  cutout?: string;
  baseDamage: number;
  baseCooldown: number;
  baseRange: number;
  baseCount: number;
  knockback: number;
  wraps?: boolean;
  electric?: boolean;
  color: string;
  accent: string;
}

export interface TomeDef {
  id: TomeId;
  name: string;
  subtitle: string;
  lore: string;
  icon: string;
  color: string;
  effectText: string;
}

export interface RelicDef {
  id: RelicId;
  name: string;
  rarity: Rarity;
  lore: string;
  effectText: string;
  icon: string;
  cutout?: string;
  color: string;
}

export interface EnemyDef {
  id: EnemyId;
  name: string;
  lore: string;
  hp: number;
  speed: number;
  damage: number;
  radius: number;
  xp: number;
  coins: number;
  color: string;
  accent: string;
  symbol: string;
  behavior: 'chase' | 'blink' | 'drone' | 'swarmer' | 'bomber' | 'zigzag' | 'charger' | 'tank' | 'glider' | 'barricade';
  isFraud?: boolean;
  splitTo?: EnemyId;
  minTime: number;
  weight: number;
}

export interface BossDef {
  id: BossId;
  name: string;
  title: string;
  lore: string;
  hp: number;
  speed: number;
  damage: number;
  radius: number;
  color: string;
  accent: string;
  symbol: string;
  altarLabel: string;
  roasts: string[];
}

export interface MapDef {
  id: MapId;
  name: string;
  tagline: string;
  unlockHint: string;
  bgPrimary: string;
  bgSecondary: string;
  gridLine: string;
  accent: string;
  accentSoft: string;
  propColor: string;
  shadowColor: string;
  enemyPool: EnemyId[];
  bossId: BossId;
  feature: 'fairy_pads' | 'chalk_autos' | 'static_marble' | 'nali_bamboo' | 'europe_lanterns';
  thumbnail?: string;
  musicKey: number;
  unlockedByDefault?: boolean;
}

export interface UpgradeChoice {
  kind: 'weapon' | 'tome' | 'relic' | 'heal' | 'evolution' | 'union' | 'limit_break';
  id: string;
  name: string;
  subtitle: string;
  icon: string;
  cutout?: string;
  rarity: Rarity;
  levelAfter?: number;
  isNew?: boolean;
  color: string;
  effectLine: string;
  evoHint?: string;
  evoId?: EvolutionId;
  unionId?: UnionId;
}

export interface MetaUpgradeDef {
  id: 'hp' | 'speed' | 'damage' | 'xp' | 'luck' | 'static' | 'jump' | 'magnet';
  name: string;
  icon: string;
  desc: string;
  maxLevel: number;
  baseCost: number;
  costStep: number;
  perLevelLabel: string;
}

export interface VaultLetterDef {
  id: string;
  title: string;
  conditionLabel: string;
  icon: string;
  polaroid?: string;
  body: string;
  check: (save: SaveData) => boolean;
}

export interface RunModifiers {
  hurry: boolean;
  hyper: boolean;
  inverse: boolean;
}

export interface RunSummary {
  mapId: MapId;
  loopNumber: number;
  timeSec: number;
  level: number;
  kills: number;
  coinsEarned: number;
  maxCombo: number;
  bossesKilled: BossId[];
  devBeaten: boolean;
  synergyTriggered: boolean;
  intMaxUsed: boolean;
  wrapsCount: number;
  bonksCount: number;
  victory: boolean;
  difficulty?: DifficultyId;
  evolutions?: EvolutionId[];
  modifiers?: RunModifiers;
  damageByWeapon?: Partial<Record<WeaponId, number>>;
  damageDone: number;
  weapons: Array<{ id: WeaponId; level: number }>;
  tomes: Array<{ id: TomeId; level: number }>;
  relics: Array<{ id: RelicId; stacks: number }>;
  dateIso: string;
}

export interface SaveData {
  version: number;
  coins: number;
  totalRuns: number;
  totalKills: number;
  totalBonks: number;
  totalWraps: number;
  bestTimeSec: number;
  bestLevel: number;
  bestLoop: number;
  bestKills: number;
  devDefeated: number;
  bossesDefeated: BossId[];
  mapsWon: MapId[];
  synergyUnlocked: boolean;
  intMaxTriggered: boolean;
  hitLevel31: boolean;
  cursedRunSurvived: boolean;
  discoveredWeapons: WeaponId[];
  discoveredTomes: TomeId[];
  discoveredRelics: RelicId[];
  discoveredEnemies: EnemyId[];
  discoveredBosses: BossId[];
  metaLevels: Record<MetaUpgradeDef['id'], number>;
  openedLetters: string[];
  muted: boolean;
  musicEnabled: boolean;
  difficulty: DifficultyId;
  discoveredEvolutions: EvolutionId[];
  devRoastsCustom: string[];
  viralRoastsCustom: string[];
  mapBestLevel: Partial<Record<MapId, number>>;
  mapBestTimeSec: Partial<Record<MapId, number>>;
  history: RunSummary[];
  bestLoopEver: number;
  highestCombo: number;
  redeemedCodes: string[];
  modifiers: RunModifiers;
  selectedHero: HeroId;
  completedChallenges: ChallengeId[];
  liteFx: boolean;
  reducedMotion: boolean;
  leftyControls: boolean;
  hapticsEnabled: boolean;
  finaleSeen: boolean;
}

export interface OwnedWeapon {
  id: WeaponId;
  level: number;
  timer: number;
  phase: number;
  evolved?: boolean;
  evolvedId?: EvolutionId;
  evolvedName?: string;
  limitBreak?: number;
  unionId?: UnionId;
}

export interface OwnedTome {
  id: TomeId;
  level: number;
}

export interface PlayerState {
  x: number;
  y: number;
  z: number;
  groundZ: number;
  vx: number;
  vy: number;
  vz: number;
  facingX: number;
  facingY: number;
  radius: number;
  hp: number;
  maxHp: number;
  xp: number;
  xpNeed: number;
  level: number;
  coins: number;
  kills: number;
  bonks: number;
  wraps: number;
  invulnTimer: number;
  dashTimer: number;
  dashCooldown: number;
  dashDirX: number;
  dashDirY: number;
  slamming: boolean;
  slamCooldown: number;
  jumpCooldown: number;
  jumpPadFatigue: number;
  jumpBuffer: number;
  coyoteTimer: number;
  staticCharge: number; // 0..100
  ultCharge: number; // 0..100 (APEX SLAM)
  ultActiveAir: boolean;
  highGround: boolean;
  squash: number; // >1 stretch, <1 squash
  flashTimer: number;
  weapons: OwnedWeapon[];
  tomes: OwnedTome[];
  relics: Partial<Record<RelicId, number>>;
  hasHoldMyHand: boolean;
  intMaxAvailable: boolean;
  intMaxFlash: number;
  storedCapDmg: number;
  handholdTimer: number;
  confettiTimer: number;
  timer555Acc: number;
  hotChocSpeedTimer: number;
  tiffinHealTimer: number;
  fluteTimer: number;
  supermanTimer: number;
  happyMistTimer: number;
  scooterDashTimer: number;
  killSpeedTimer: number;
  rerolls: number;
  banishes: number;
  locks: number;
  speedBoost: number;
  bhopStacks: number;
  bhopTimer: number;
  arcanas: ArcanaId[];
  hasFullBelly: boolean;
  floralVaseTimer: number;
  activeSets: ItemTag[];
  midnightCrown: boolean;
}

export interface EnemyEntity {
  uid: number;
  id: EnemyId;
  x: number;
  y: number;
  z: number;
  groundZ: number;
  vx: number;
  vy: number;
  vz: number;
  hp: number;
  maxHp: number;
  radius: number;
  speed: number;
  damage: number;
  xp: number;
  coins: number;
  flash: number;
  latchedTimer: number;
  stunTimer: number;
  stateTimer: number;
  chargeDirX: number;
  chargeDirY: number;
  charging: boolean;
  telegraph: number;
  phase: number;
  elite: boolean;
  splitDone: boolean;
  climbing?: boolean;
  climbTargetZ?: number;
  stackHostUid?: number;
  stackLevel?: number;
  fallSpin?: number;
  cliffFallDrop?: number;
  riderCount?: number;
}

export interface BossEntity {
  uid: number;
  id: BossId;
  x: number;
  y: number;
  z: number;
  groundZ: number;
  vx: number;
  vy: number;
  vz?: number;
  climbing?: boolean;
  hp: number;
  maxHp: number;
  radius: number;
  shielded: boolean;
  shieldAltarsLeft: number;
  attackTimer: number;
  attackKind: number;
  flash: number;
  speechText: string;
  speechTimer: number;
  phase: number;
  spawnTime: number;
  clockSecLeft: number; // Used by Midnight Clock
  summonTimer: number;
  dashTimer: number;
  dashDirX: number;
  dashDirY: number;
}

export interface ProjectileEntity {
  uid: number;
  weaponId: WeaponId;
  fromEnemy?: boolean;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  radius: number;
  damage: number;
  life: number;
  maxLife: number;
  pierce: number;
  wrapsLeft: number;
  maxWraps: number;
  knockback: number;
  color: string;
  accent: string;
  label?: string;
  cutout?: string;
  latch?: boolean;
  hitIds: Set<number>;
  rot: number;
  rotSpeed: number;
  arcGravity?: number;
  aoeRadius?: number;
  waveAmp?: number;
  homing?: number;
  pullVortex?: boolean;
  isCrit?: boolean;
  evolved?: boolean;
  wrapExplode?: boolean;
}

export interface PickupEntity {
  uid: number;
  kind: 'xp' | 'coin' | 'heart' | 'chest' | 'magnet';
  x: number;
  y: number;
  z: number;
  vz: number;
  value: number;
  color: string;
  bob: number;
  magnetized: boolean;
}

export interface ShrineEntity {
  uid: number;
  kind: ShrineKind | 'tiffin_pod' | 'boss_portal';
  x: number;
  y: number;
  radius: number;
  progress: number; // 0..1 for charge / boss altar
  used: boolean;
  active: boolean;
  label: string;
  color: string;
  bob: number;
  isBossAltar?: boolean;
  bossUid?: number;
}

export type PlatformStyle =
  | 'cafe_awning'
  | 'glass_atrium'
  | 'brick_veranda'
  | 'bamboo_deck'
  | 'bridge'
  | 'step_tower'
  | 'stone_plaza'
  | 'sky_terrace';

export type PlatformShape =
  | 'rect'
  | 'octagon'
  | 'circle'
  | 'organic_slab'
  | 'arch_bridge'
  | 'pagoda_eaves'
  | 'diamond';

export type PlatformTexture =
  | 'moss_stone'
  | 'wood_planks'
  | 'terracotta_brick'
  | 'cobble_paver'
  | 'veined_marble'
  | 'roof_tiles'
  | 'pastel_concrete'
  | 'glass_grid';

export interface PlatformEntity {
  uid: number;
  x: number;
  y: number;
  w: number;
  h: number;
  height: number; // 2.5D top elevation (e.g., 38, 52, 102, 152)
  baseZ?: number; // Resting base elevation (0 for ground, 50 for 2nd story, 100 for 3rd story!)
  tier?: 1 | 2 | 3;
  style?: PlatformStyle;
  shape?: PlatformShape;
  texture?: PlatformTexture;
  rampSide: 'south' | 'west' | 'east' | 'none';
  rampFromZ?: number; // Stair bottom elevation (defaults to baseZ ?? 0)
  rampOffsetX?: number; // Horizontal shift for south stairs
  rampWidth?: number; // Optional custom stair width
  rampLen?: number; // Optional custom stair length (defaults to 46)
  topColor: string;
  sideColor: string;
  trimColor: string;
  awningColor?: string;
  label?: string;
}

export interface PillarEntity {
  uid: number;
  x: number;
  y: number;
  radius: number;
  height: number;
  hp: number;
  maxHp: number;
  flash: number;
  wobble: number;
  color: string;
  capColor: string;
  accentColor: string;
  state: 'standing' | 'falling' | 'broken';
  fallTimer: number;
  fallDuration: number;
  fallAngle: number;
  fallLength: number;
  fadeTimer: number;
}

export interface ZoneProp {
  uid: number;
  kind: 'jump_pad' | 'static_rug' | 'chalk_fog' | 'obstacle' | 'escalator' | 'speed_breaker' | 'nali_mist' | 'bamboo_pillar' | 'lantern_glow' | 'zebra_strip';
  x: number;
  y: number;
  w: number;
  h: number;
  radius: number;
  dirX?: number;
  dirY?: number;
  color: string;
  cooldown?: number;
  maxCooldown?: number;
}

export interface TelegraphZone {
  uid: number;
  kind: 'circle' | 'line' | 'ring' | 'puddle';
  x: number;
  y: number;
  x2?: number;
  y2?: number;
  z?: number;
  radius: number;
  timer: number;
  duration: number;
  damage: number;
  color: string;
  friendly?: boolean;
  tickTimer?: number;
}

export interface LightningArc {
  points: Vec2[];
  z?: number;
  life: number;
  maxLife: number;
  color: string;
  width: number;
}

export interface Particle {
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  size: number;
  color: string;
  life: number;
  maxLife: number;
  shape: 'dot' | 'star' | 'square' | 'ring' | 'confetti' | 'heart' | 'symbol';
  text?: string;
  rot: number;
  rotSpeed: number;
  gravity?: number;
}

export interface FloatingText {
  x: number;
  y: number;
  z: number;
  vy: number;
  text: string;
  color: string;
  size: number;
  life: number;
  maxLife: number;
  isCrit?: boolean;
}

export interface InputState {
  moveX: number;
  moveY: number;
  jumpPressed: boolean;
  jumpHeld: boolean;
  dashPressed: boolean;
  ultPressed?: boolean;
}

export interface HudToast {
  text: string;
  color: string;
  timer: number;
  duration: number;
  icon?: string;
  cutout?: string;
}

export interface ChestReward {
  kind: 'relic' | 'weapon' | 'coins' | 'heal';
  name: string;
  icon: string;
  cutout?: string;
  rarity: Rarity;
  desc: string;
  color: string;
  isJackpot?: boolean;
  jackpotBonusCoins?: number;
  slotCount?: 1 | 3 | 5;
  bonusDrops?: Array<{ icon: string; name: string; color: string; cutout?: string; valueText: string }>;
  reelItems?: Array<{ name: string; icon: string; cutout?: string; color: string; rarity: Rarity }>;
}
