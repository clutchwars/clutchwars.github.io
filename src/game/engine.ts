import { BOSSES } from './data/bosses.ts';
import { ENEMIES } from './data/enemies.ts';
import { ARCANA_ORDER, ARCANAS, CHALLENGES, HEROES, ITEM_TAGS, SET_BONUSES, UNION_ORDER, UNIONS, type UnionDef } from './data/extras.ts';
import { MAP_ORDER, MAPS } from './data/maps.ts';
import { STICKY_NOTE_MESSAGES } from './data/meta.ts';
import { RELICS, RELIC_ORDER } from './data/relics.ts';
import { TOMES, TOME_ORDER } from './data/tomes.ts';
import { EVOLUTION_ORDER, EVOLUTIONS, WEAPONS, WEAPON_ORDER, getEvolutionByTome, getEvolutionByWeapon } from './data/weapons.ts';
import { SeededRng } from './rng.ts';
import type {
  ArcanaId,
  BossEntity,
  BossId,
  ChallengeId,
  ChestReward,
  DifficultyId,
  EnemyEntity,
  EnemyId,
  EvolutionDef,
  FloatingText,
  GameMode,
  HudToast,
  InputState,
  ItemTag,
  LevelUpRoll,
  LightningArc,
  MapId,
  Particle,
  PickupEntity,
  PillarEntity,
  PlatformEntity,
  PlayerState,
  ProjectileEntity,
  Rarity,
  RelicId,
  RunSummary,
  SaveData,
  ShrineEntity,
  ShrineKind,
  TelegraphZone,
  TomeId,
  UpgradeChoice,
  WeaponId,
  ZoneProp,
} from './types.ts';

export const WORLD_SIZE = 2400;
const HALF_WORLD = WORLD_SIZE / 2;
const GRAVITY = 1580;
const MAX_ENEMIES = 165;
const MAX_PARTICLES = 300;
const MAX_FLOATS = 64;
const MAX_GROUND_PICKUPS = 90;
const MAX_GROUND_CHESTS = 3;
const JUMP_PAD_COOLDOWN = 2.8;

export const DIFFICULTIES: Record<
  DifficultyId,
  { label: string; hp: number; dmg: number; speed: number; xp: number; coins: number }
> = {
  chill: { label: 'Cozy', hp: 0.62, dmg: 0.62, speed: 0.85, xp: 1.15, coins: 0.85 },
  normal: { label: 'Normal', hp: 1.0, dmg: 1.0, speed: 1.0, xp: 1.0, coins: 1.0 },
  chaos: { label: 'Chaos', hp: 1.55, dmg: 1.45, speed: 1.14, xp: 1.2, coins: 1.6 },
};

export const MAX_RELIC_STACKS: Record<RelicId, number> = {
  teal_polo: 2,
  flower_clutch: 3,
  mikasa_scarf: 2,
  retro_scooter: 2,
  home_tiffin: 3,
  sticky_notes: 4,
  superman_mode: 1,
  mandala_blessing: 3,
  krishna_flute: 2,
  hanuman_resolve: 2,
  floral_vase: 3,
  lesson_plan: 4,
  fake_real_receipt: 4,
  cold_hands_glove: 4,
  gold_star_sticker: 5,
  maskawala_hc: 4,
  eigen_arrow: 3,
  strict_teacher_glare: 4,
  int_max_key: 1,
  stickered_phone: 3,
  dec31_confetti: 2,
};

export interface EngineCallbacks {
  onModeChange?: (mode: GameMode) => void;
  onSound?: (kind:
    | 'jump'
    | 'bonk'
    | 'bonk_heavy'
    | 'dash'
    | 'snap'
    | 'zap'
    | 'wrap'
    | 'horn'
    | 'hit'
    | 'crit'
    | 'xp'
    | 'coin'
    | 'levelup'
    | 'chest'
    | 'boss'
    | 'hurt'
    | 'synergy'
    | 'plop'
    | 'clack'
    | 'bass'
    | 'scooter'
    | 'slot_tick'
    | 'reel_stop'
    | 'jackpot'
    | 'evolution', pitch?: number) => void;
  onDiscovery?: (kind: 'weapon' | 'tome' | 'relic' | 'enemy' | 'boss' | 'evolution', id: string) => void;
  onPersist?: () => void;
  onHaptic?: (ms: number) => void;
  onMapTransition?: (mapId: MapId) => void;
  onRunEnd?: (summary: RunSummary) => void;
}

function shortText(str: string, maxLen = 62): string {
  if (str.length <= maxLen) return str;
  const cut = str.slice(0, maxLen);
  const lastSpace = cut.lastIndexOf(' ');
  return `${lastSpace > 24 ? cut.slice(0, lastSpace) : cut}…`;
}

export class GameEngine {
  mode: GameMode = 'title';
  mapId: MapId = 'bhs';
  rng: SeededRng;
  save: SaveData;
  callbacks: EngineCallbacks;

  viewW = 390;
  viewH = 844;
  camX = 0;
  camY = 0;
  shake = 0;
  hitstop = 0;

  timeSec = 0;
  loopNumber = 0; // Dec 31 -> Jan 1 (mod 365 loops!)
  difficultyMult = 1;
  cursedLevel = 0;
  nextBossTime = 95;
  bossesSpawnedCount = 0;
  bossesKilled: BossId[] = [];
  spawnTimer = 0;
  eliteSpawnCooldown = 18;
  shrineSpawnTimer = 28;
  combo = 0;
  maxCombo = 0;
  comboTimer = 0;
  damageDone = 0;
  victoryTriggered = false;
  level31Celebrated = false;

  uidSeq = 1;
  player: PlayerState;
  enemies: EnemyEntity[] = [];
  bosses: BossEntity[] = [];
  projectiles: ProjectileEntity[] = [];
  pickups: PickupEntity[] = [];
  shrines: ShrineEntity[] = [];
  props: ZoneProp[] = [];
  platforms: PlatformEntity[] = [];
  pillars: PillarEntity[] = [];
  telegraphs: TelegraphZone[] = [];
  arcs: LightningArc[] = [];
  particles: Particle[] = [];
  floats: FloatingText[] = [];
  toasts: HudToast[] = [];
  pillarRespawnTimer = 28;
  cliffDrops = 0;
  pillarCrushes = 0;
  ultsCast = 0;
  ultLaunchStartZ = 0;
  private bonkStartZ = 0;

  currentChoices: UpgradeChoice[] = [];
  pickedChoiceIndices: number[] = [];
  levelUpRoll: LevelUpRoll | null = null;
  pendingChestReward: ChestReward | null = null;
  pendingUpgradeRarityBoost = 0;
  activeAnvilUid: number | null = null;
  anvilGraceTimer = 0;
  activeBossBannerTimer = 0;
  wrapPulseTimer = 0;
  screenFlash = 0;
  screenFlashColor = '#ffffff';
  onboardingTimer = 0;
  lastMinuteAnnounced = 0;
  chestsOpened = 0;
  elitesKilled = 0;
  queuedLevelUps = 0;
  queuedChests: boolean[] = [];
  intMaxUsedThisRun = false;
  banishedKeys = new Set<string>();
  lockedChoice: UpgradeChoice | null = null;
  damageByWeapon: Partial<Record<WeaponId, number>> = {};
  feverTier = 0;
  pendingArcanaChoices: ArcanaId[] = [];
  nextArcanaTime = 45;
  arcanasOffered = 0;
  nextEventIdx = 0;
  echoSlamTimer = 0;
  milkHitsTaken = 0;
  evolutionsThisRun = 0;
  private sepGrid = new Map<number, EnemyEntity[]>();
  private sepPool: EnemyEntity[][] = [];
  private sepUsedKeys: number[] = [];
  runBankedBaseline: {
    coinsEarned: number;
    kills: number;
    bonks: number;
    wraps: number;
    bossesKilledLen: number;
    damageDone: number;
  } | null = null;

  constructor(save: SaveData, callbacks: EngineCallbacks = {}, seed: number = Date.now()) {
    this.save = save;
    this.callbacks = callbacks;
    this.rng = new SeededRng(seed);
    this.player = this.createPlayer();
    this.generatePlatforms();
    this.spawnInitialShrines();
    this.generateProps();
    this.generatePillars();
  }

  setViewport(w: number, h: number): void {
    this.viewW = Math.max(280, w);
    this.viewH = Math.max(360, h);
  }

  startRun(mapId: MapId, seed: number = Date.now()): void {
    this.mapId = mapId;
    this.rng = new SeededRng(seed);
    this.timeSec = 0;
    this.loopNumber = 0;
    this.difficultyMult = 1;
    this.cursedLevel = 0;
    this.nextBossTime = 95;
    this.bossesSpawnedCount = 0;
    this.bossesKilled = [];
    this.spawnTimer = 0.2;
    this.eliteSpawnCooldown = 18;
    this.shrineSpawnTimer = 26;
    this.combo = 0;
    this.maxCombo = 0;
    this.comboTimer = 0;
    this.damageDone = 0;
    this.victoryTriggered = false;
    this.level31Celebrated = false;
    this.shake = 0;
    this.hitstop = 0;
    this.screenFlash = 0;
    this.activeBossBannerTimer = 0;
    this.wrapPulseTimer = 0;
    this.currentChoices = [];
    this.pickedChoiceIndices = [];
    this.levelUpRoll = null;
    this.pendingChestReward = null;
    this.pendingUpgradeRarityBoost = 0;
    this.activeAnvilUid = null;
    this.anvilGraceTimer = 0;
    this.onboardingTimer = this.save.totalRuns === 0 ? 7.5 : 4.5;
    this.lastMinuteAnnounced = 0;
    this.chestsOpened = 0;
    this.elitesKilled = 0;
    this.queuedLevelUps = 0;
    this.queuedChests = [];
    this.intMaxUsedThisRun = false;
    this.banishedKeys.clear();
    this.lockedChoice = null;
    this.damageByWeapon = {};
    this.feverTier = 0;
    this.pendingArcanaChoices = [];
    this.nextArcanaTime = 45;
    this.arcanasOffered = 0;
    this.nextEventIdx = 0;
    this.echoSlamTimer = 0;
    this.milkHitsTaken = 0;
    this.evolutionsThisRun = 0;
    this.runBankedBaseline = null;

    this.enemies = [];
    this.bosses = [];
    this.projectiles = [];
    this.pickups = [];
    this.shrines = [];
    this.props = [];
    this.platforms = [];
    this.pillars = [];
    this.telegraphs = [];
    this.arcs = [];
    this.particles = [];
    this.floats = [];
    this.toasts = [];
    this.pillarRespawnTimer = 28;
    this.cliffDrops = 0;
    this.pillarCrushes = 0;
    this.ultsCast = 0;
    this.ultLaunchStartZ = 0;
    this.bonkStartZ = 0;

    this.player = this.createPlayer();
    this.camX = this.player.x;
    this.camY = this.player.y;
    this.generatePlatforms();
    this.spawnInitialShrines();
    this.generateProps();
    this.generatePillars();
    this.spawnInitialWave();
    this.pushToast(`${MAPS[mapId].name} · Loop 0`, MAPS[mapId].accent, '✨');
    this.setMode('playing');
  }

  private createPlayer(): PlayerState {
    const ml = this.save.metaLevels;
    const hero = HEROES[this.save.selectedHero ?? 'teal_polo_duo'] ?? HEROES.teal_polo_duo;
    const maxHp = 120 + (ml.hp ?? 0) * 15 + (hero.hpBonus ?? 0);
    return {
      x: 0,
      y: 0,
      z: 0,
      groundZ: 0,
      vx: 0,
      vy: 0,
      vz: 0,
      facingX: 1,
      facingY: 0,
      radius: 17,
      hp: maxHp,
      maxHp,
      xp: 0,
      xpNeed: 22,
      level: 1,
      coins: 0,
      kills: 0,
      bonks: 0,
      wraps: 0,
      invulnTimer: 0,
      dashTimer: 0,
      dashCooldown: 0,
      dashDirX: 1,
      dashDirY: 0,
      slamming: false,
      slamCooldown: 0,
      jumpCooldown: 0,
      jumpPadFatigue: 0,
      jumpBuffer: 0,
      coyoteTimer: 0.1,
      staticCharge: 0,
      ultCharge: 35,
      ultActiveAir: false,
      highGround: false,
      squash: 1,
      flashTimer: 0,
      weapons: [{ id: (HEROES[this.save.selectedHero ?? 'teal_polo_duo'] ?? HEROES.teal_polo_duo).starterWeapon, level: 1, timer: 0.2, phase: 0 }],
      tomes: [],
      relics: {},
      hasHoldMyHand: false,
      intMaxAvailable: false,
      intMaxFlash: 0,
      storedCapDmg: 0,
      handholdTimer: 10,
      confettiTimer: 31,
      timer555Acc: 0,
      hotChocSpeedTimer: 0,
      tiffinHealTimer: 8,
      fluteTimer: 9,
      supermanTimer: 0,
      happyMistTimer: 0,
      scooterDashTimer: 0,
      killSpeedTimer: 0,
      rerolls: 2 + (this.save.modifiers?.inverse ? 1 : 0),
      banishes: 2 + (this.save.modifiers?.inverse ? 1 : 0),
      locks: 1,
      speedBoost: 1,
      bhopStacks: 0,
      bhopTimer: 0,
      arcanas: [],
      hasFullBelly: false,
      floralVaseTimer: 11,
      activeSets: [],
      midnightCrown: false,
    };
  }

  setMode(mode: GameMode): void {
    this.mode = mode;
    this.callbacks.onModeChange?.(mode);
  }

  private generatePlatforms(): void {
    const addPlat = (cfg: Omit<PlatformEntity, 'uid'>) => {
      this.platforms.push({ uid: this.uidSeq++, ...cfg });
    };
    const addJumpPad = (x: number, y: number, color = '#ffd166') => {
      this.props.push({
        uid: this.uidSeq++,
        kind: 'jump_pad',
        x,
        y,
        w: 62,
        h: 62,
        radius: 31,
        color,
        cooldown: 0,
      });
    };

    switch (this.mapId) {
      case 'bhs': {
        // ---- BALEWADI HIGH STREET: Elevated Metro Strip, Brewery Cafe & 3-Story Nightclub Tower ----
        // Starter 2-story Craft Brewery Cafe (east edge clear, Floor 2 perched cleanly northwest!)
        addPlat({
          x: 330, y: -45, w: 286, h: 146, height: 50, baseZ: 0, tier: 1, style: 'cafe_awning',
          shape: 'rect', texture: 'cobble_paver',
          rampSide: 'south', rampFromZ: 0, rampOffsetX: 68, rampWidth: 84,
          topColor: '#f4ebff', sideColor: '#9e84b8', trimColor: '#fff7ed', awningColor: '#ff7aa8', label: 'BREWERY DECK ▲',
        });
        addPlat({
          x: 274, y: -74, w: 144, h: 90, height: 100, baseZ: 50, tier: 2, style: 'sky_terrace',
          shape: 'octagon', texture: 'wood_planks',
          rampSide: 'south', rampFromZ: 50, rampOffsetX: 0, rampWidth: 64,
          topColor: '#fff3e6', sideColor: '#c988a5', trimColor: '#fde68a', awningColor: '#ff7aa8', label: 'ROOFTOP BAR ▲',
        });
        addJumpPad(142, 46, '#ffd166');

        // Northwest: Long Elevated Metro Station Platform + Ticketing Kiosk
        addPlat({
          x: -445, y: -275, w: 420, h: 88, height: 66, baseZ: 0, tier: 1, style: 'bridge',
          shape: 'arch_bridge', texture: 'pastel_concrete',
          rampSide: 'south', rampFromZ: 0, rampOffsetX: -120, rampWidth: 82,
          topColor: '#ede9fe', sideColor: '#7e5ea6', trimColor: '#ddd6fe', awningColor: '#a855f7', label: 'METRO LINE 3 ▲',
        });
        addPlat({
          x: -175, y: -275, w: 132, h: 108, height: 48, baseZ: 0, tier: 1, style: 'stone_plaza',
          shape: 'diamond', texture: 'pastel_concrete',
          rampSide: 'south', rampFromZ: 0, rampWidth: 70,
          topColor: '#faf5ff', sideColor: '#a78bfa', trimColor: '#fff7ed', label: 'CONCOURSE',
        });

        // Southeast: 3-Story Stepped Rooftop Nightclub Tower (0 -> 52 -> 104 -> 154!)
        addPlat({
          x: 470, y: 390, w: 330, h: 168, height: 52, baseZ: 0, tier: 1, style: 'stone_plaza',
          shape: 'rect', texture: 'cobble_paver',
          rampSide: 'south', rampFromZ: 0, rampOffsetX: -92, rampWidth: 88,
          topColor: '#f3e8ff', sideColor: '#8f72b0', trimColor: '#fff7ed', label: 'STREET LEVEL ▲',
        });
        addPlat({
          x: 520, y: 362, w: 214, h: 118, height: 104, baseZ: 52, tier: 2, style: 'cafe_awning',
          shape: 'pagoda_eaves', texture: 'roof_tiles',
          rampSide: 'south', rampFromZ: 52, rampOffsetX: -36, rampWidth: 70,
          topColor: '#fce7f3', sideColor: '#be6c9a', trimColor: '#fde68a', awningColor: '#f43f5e', label: '2F · LOUNGE',
        });
        addPlat({
          x: 572, y: 338, w: 126, h: 82, height: 154, baseZ: 104, tier: 3, style: 'step_tower',
          shape: 'circle', texture: 'veined_marble',
          rampSide: 'south', rampFromZ: 104, rampOffsetX: 0, rampWidth: 54, rampLen: 36,
          topColor: '#fffbeb', sideColor: '#9e84b8', trimColor: '#fbbf24', label: '3F · SKY CLUB ★',
        });

        // South Food-Stall Strip + Two Tiny Parkour Kiosks
        addPlat({
          x: -210, y: 465, w: 340, h: 98, height: 58, baseZ: 0, tier: 1, style: 'cafe_awning',
          shape: 'rect', texture: 'terracotta_brick',
          rampSide: 'south', rampFromZ: 0, rampWidth: 86,
          topColor: '#fff1f2', sideColor: '#b57b98', trimColor: '#fff7ed', awningColor: '#fb7185', label: 'FOOD STALL ROW ▲',
        });
        addPlat({
          x: -510, y: 420, w: 112, h: 86, height: 34, baseZ: 0, tier: 1, style: 'cafe_awning',
          shape: 'octagon', texture: 'wood_planks',
          rampSide: 'south', rampFromZ: 0, rampWidth: 56,
          topColor: '#fff7ed', sideColor: '#c08497', trimColor: '#fde68a', awningColor: '#f59e0b', label: 'BHS KIOSK',
        });
        addPlat({
          x: -60, y: -575, w: 116, h: 88, height: 38, baseZ: 0, tier: 1, style: 'sky_terrace',
          shape: 'diamond', texture: 'wood_planks',
          rampSide: 'south', rampFromZ: 0, rampWidth: 58,
          topColor: '#fef3c7', sideColor: '#b08968', trimColor: '#fde68a', label: 'POP-UP KIOSK',
        });
        break;
      }

      case 'osho_garden': {
        // ---- OSHO TEERTH PARK: Bamboo Footbridges, Stepping Stones & 3-Story Zen Pagoda ----
        // Southeast cozy raised wooden slab (leaves central lily-pad stream wide open!)
        addPlat({
          x: 310, y: 120, w: 230, h: 128, height: 46, baseZ: 0, tier: 1, style: 'bamboo_deck',
          shape: 'rect', texture: 'wood_planks',
          rampSide: 'south', rampFromZ: 0, rampWidth: 78,
          topColor: '#eef4d6', sideColor: '#7c9460', trimColor: '#fef9c3', awningColor: '#65a30d', label: 'BAMBOO DECK ▲',
        });
        addJumpPad(145, 132, '#84cc16');

        // Left & Right twin arched footbridges spanning the garden paths
        addPlat({
          x: -440, y: -35, w: 300, h: 82, height: 54, baseZ: 0, tier: 1, style: 'bridge',
          shape: 'arch_bridge', texture: 'wood_planks',
          rampSide: 'south', rampFromZ: 0, rampOffsetX: -70, rampWidth: 74,
          topColor: '#f5e4c3', sideColor: '#9c754d', trimColor: '#fef08a', awningColor: '#84cc16', label: 'STREAM BRIDGE ▲',
        });
        addPlat({
          x: 420, y: -195, w: 270, h: 78, height: 58, baseZ: 0, tier: 1, style: 'bridge',
          shape: 'arch_bridge', texture: 'wood_planks',
          rampSide: 'south', rampFromZ: 0, rampWidth: 72,
          topColor: '#f3e5c5', sideColor: '#94704c', trimColor: '#fef08a', awningColor: '#65a30d', label: 'LOTUS BRIDGE ▲',
        });

        // Northeast Grand 3-Story Bamboo Pagoda Sanctuary (0 -> 48 -> 98 -> 148!)
        addPlat({
          x: 480, y: -495, w: 336, h: 168, height: 48, baseZ: 0, tier: 1, style: 'stone_plaza',
          shape: 'organic_slab', texture: 'moss_stone',
          rampSide: 'south', rampFromZ: 0, rampOffsetX: -88, rampWidth: 88,
          topColor: '#e9f2d5', sideColor: '#6f8556', trimColor: '#fef9c3', label: 'STONE GARDEN ▲',
        });
        addPlat({
          x: 480, y: -522, w: 224, h: 120, height: 98, baseZ: 48, tier: 2, style: 'bamboo_deck',
          shape: 'pagoda_eaves', texture: 'roof_tiles',
          rampSide: 'south', rampFromZ: 48, rampOffsetX: -24, rampWidth: 64, rampLen: 40,
          topColor: '#f6e7c4', sideColor: '#9c754d', trimColor: '#fde68a', awningColor: '#65a30d', label: '2F · PAGODA',
        });
        addPlat({
          x: 480, y: -544, w: 128, h: 92, height: 148, baseZ: 98, tier: 3, style: 'step_tower',
          shape: 'octagon', texture: 'wood_planks',
          rampSide: 'south', rampFromZ: 98, rampOffsetX: 32, rampWidth: 48, rampLen: 28,
          topColor: '#fffbeb', sideColor: '#8d6c45', trimColor: '#fbbf24', label: '3F · SANCTUM ★',
        });

        // South Stepped Meditation Amphitheater (wide circular slab + octagon deck!)
        addPlat({
          x: -45, y: 495, w: 420, h: 132, height: 38, baseZ: 0, tier: 1, style: 'stone_plaza',
          shape: 'circle', texture: 'cobble_paver',
          rampSide: 'south', rampFromZ: 0, rampWidth: 96,
          topColor: '#ecf3d6', sideColor: '#788e5e', trimColor: '#fef9c3', label: 'AMPHITHEATER ▲',
        });
        addPlat({
          x: -145, y: 472, w: 132, h: 82, height: 78, baseZ: 38, tier: 2, style: 'bamboo_deck',
          shape: 'octagon', texture: 'moss_stone',
          rampSide: 'south', rampFromZ: 38, rampWidth: 56, rampLen: 34,
          topColor: '#f6e7c4', sideColor: '#9c754d', trimColor: '#fde68a', label: 'MEDITATION ▲',
        });

        // Organic Rounded Mossy Stepping Stones across the meadow (clear of MASKAWALA shrine)!
        for (const st of [
          { x: -425, y: 345, h: 32, lbl: 'STONE 1' },
          { x: -270, y: 405, h: 48, lbl: 'STONE 2' },
          { x: -105, y: 345, h: 36, lbl: 'STONE 3' },
        ]) {
          addPlat({
            x: st.x, y: st.y, w: 112, h: 88, height: st.h, baseZ: 0, tier: 1, style: 'stone_plaza',
            shape: 'organic_slab', texture: 'moss_stone',
            rampSide: 'none',
            topColor: '#eef4de', sideColor: '#7d8f70', trimColor: '#d9f99d', label: st.lbl,
          });
        }
        break;
      }

      case 'fc_road': {
        // ---- FC ROAD & CAMPUS: Open Boulevard, West 3-Story Clocktower, East Bookshop Row & South Skywalk ----
        // East Starter 2-Story Corner Bookshop & Cafe (keeps FC Road center wide open!)
        addPlat({
          x: 375, y: -15, w: 268, h: 162, height: 50, baseZ: 0, tier: 1, style: 'brick_veranda',
          shape: 'rect', texture: 'terracotta_brick',
          rampSide: 'south', rampFromZ: 0, rampOffsetX: -54, rampWidth: 80,
          topColor: '#faefe1', sideColor: '#b67d5b', trimColor: '#fffbeb', label: 'BOOKSHOP ROW ▲',
        });
        addPlat({
          x: 424, y: -48, w: 146, h: 98, height: 102, baseZ: 50, tier: 2, style: 'cafe_awning',
          shape: 'pagoda_eaves', texture: 'roof_tiles',
          rampSide: 'south', rampFromZ: 50, rampOffsetX: 0, rampWidth: 64,
          topColor: '#fff3e6', sideColor: '#9d6b53', trimColor: '#fde68a', awningColor: '#e15b64', label: 'BOOK LOFT ▲',
        });
        addJumpPad(195, 58, '#34d399');

        // East Side Short Juice/Chaat Kiosk joined below Bookshop Row
        addPlat({
          x: 410, y: 270, w: 132, h: 96, height: 38, baseZ: 0, tier: 1, style: 'cafe_awning',
          shape: 'octagon', texture: 'wood_planks',
          rampSide: 'south', rampFromZ: 0, rampWidth: 62,
          topColor: '#fef3c7', sideColor: '#c08462', trimColor: '#fffbeb', awningColor: '#f59e0b', label: 'CHAAT STALL',
        });

        // West Side: Long Brick College Veranda Arcade
        addPlat({
          x: -435, y: 145, w: 168, h: 310, height: 54, baseZ: 0, tier: 1, style: 'brick_veranda',
          shape: 'rect', texture: 'terracotta_brick',
          rampSide: 'south', rampFromZ: 0, rampWidth: 80,
          topColor: '#faefe1', sideColor: '#b67d5b', trimColor: '#fffbeb', label: 'WEST ARCADE ▲',
        });

        // Northwest: Hero 3-Story Gothic Campus Clocktower Library (0 -> 50 -> 102 -> 156!)
        addPlat({
          x: -475, y: -320, w: 344, h: 170, height: 50, baseZ: 0, tier: 1, style: 'brick_veranda',
          shape: 'rect', texture: 'cobble_paver',
          rampSide: 'south', rampFromZ: 0, rampOffsetX: 88, rampWidth: 86,
          topColor: '#f7e9d8', sideColor: '#a86f50', trimColor: '#fffbeb', label: 'CAMPUS QUAD ▲',
        });
        addPlat({
          x: -512, y: -348, w: 220, h: 122, height: 102, baseZ: 50, tier: 2, style: 'stone_plaza',
          shape: 'octagon', texture: 'terracotta_brick',
          rampSide: 'south', rampFromZ: 50, rampOffsetX: 38, rampWidth: 68,
          topColor: '#f3e5f5', sideColor: '#8d6452', trimColor: '#fde68a', label: '2F · LIBRARY',
        });
        addPlat({
          x: -548, y: -372, w: 126, h: 90, height: 156, baseZ: 102, tier: 3, style: 'step_tower',
          shape: 'circle', texture: 'moss_stone',
          rampSide: 'south', rampFromZ: 102, rampOffsetX: -22, rampWidth: 50, rampLen: 34,
          topColor: '#fffbeb', sideColor: '#9b5c42', trimColor: '#fbbf24', label: '3F · BELFRY ★',
        });

        // South: Wide Pedestrian Skywalk bridging BOTH sides of FC Road!
        addPlat({
          x: -280, y: 540, w: 150, h: 112, height: 48, baseZ: 0, tier: 1, style: 'brick_veranda',
          shape: 'diamond', texture: 'terracotta_brick',
          rampSide: 'south', rampFromZ: 0, rampWidth: 70,
          topColor: '#faefe1', sideColor: '#b67d5b', trimColor: '#fffbeb', label: 'WEST STAIR',
        });
        addPlat({
          x: 0, y: 540, w: 430, h: 82, height: 64, baseZ: 0, tier: 1, style: 'bridge',
          shape: 'arch_bridge', texture: 'pastel_concrete',
          rampSide: 'none',
          topColor: '#f7ebd9', sideColor: '#9d6b53', trimColor: '#fde68a', awningColor: '#1f9e7a', label: 'FC SKYWALK',
        });
        addPlat({
          x: 280, y: 540, w: 150, h: 112, height: 48, baseZ: 0, tier: 1, style: 'brick_veranda',
          shape: 'diamond', texture: 'terracotta_brick',
          rampSide: 'south', rampFromZ: 0, rampWidth: 70,
          topColor: '#faefe1', sideColor: '#b67d5b', trimColor: '#fffbeb', label: 'EAST STAIR',
        });
        break;
      }

      case 'streets_of_europe': {
        // ---- STREETS OF EUROPE: Symmetrical Fountain Courtyard, North Belltower & Corner Balconies ----
        // Central fountain stays 100% open & unobstructed!
        addPlat({
          x: 375, y: 0, w: 224, h: 184, height: 50, baseZ: 0, tier: 1, style: 'cafe_awning',
          shape: 'rect', texture: 'cobble_paver',
          rampSide: 'south', rampFromZ: 0, rampWidth: 78,
          topColor: '#fdf1e2', sideColor: '#bf7956', trimColor: '#fde68a', awningColor: '#f59e0b', label: 'EAST BALCONY ▲',
        });
        addPlat({
          x: 416, y: -32, w: 128, h: 98, height: 100, baseZ: 50, tier: 2, style: 'sky_terrace',
          shape: 'pagoda_eaves', texture: 'roof_tiles',
          rampSide: 'south', rampFromZ: 50, rampWidth: 58,
          topColor: '#fef3c7', sideColor: '#b45309', trimColor: '#fde68a', awningColor: '#f59e0b', label: 'TERRACE ▲',
        });
        addJumpPad(190, 40, '#fb7185');

        addPlat({
          x: -375, y: 0, w: 224, h: 184, height: 50, baseZ: 0, tier: 1, style: 'cafe_awning',
          shape: 'rect', texture: 'cobble_paver',
          rampSide: 'south', rampFromZ: 0, rampWidth: 78,
          topColor: '#fdf1e2', sideColor: '#bf7956', trimColor: '#fde68a', awningColor: '#fb7185', label: 'WEST BALCONY ▲',
        });
        addPlat({
          x: -416, y: -32, w: 128, h: 98, height: 100, baseZ: 50, tier: 2, style: 'sky_terrace',
          shape: 'pagoda_eaves', texture: 'roof_tiles',
          rampSide: 'south', rampFromZ: 50, rampWidth: 58,
          topColor: '#fef3c7', sideColor: '#b45309', trimColor: '#fde68a', awningColor: '#fb7185', label: 'LOGGIA ▲',
        });

        // North Centered 3-Story Italianate Belltower (Campanile!) straight north of the fountain
        addPlat({
          x: 0, y: -475, w: 344, h: 162, height: 50, baseZ: 0, tier: 1, style: 'stone_plaza',
          shape: 'circle', texture: 'cobble_paver',
          rampSide: 'south', rampFromZ: 0, rampOffsetX: -88, rampWidth: 88,
          topColor: '#fdf1e2', sideColor: '#b97856', trimColor: '#fde68a', label: 'PIAZZA BASE ▲',
        });
        addPlat({
          x: 0, y: -508, w: 214, h: 108, height: 100, baseZ: 50, tier: 2, style: 'brick_veranda',
          shape: 'octagon', texture: 'terracotta_brick',
          rampSide: 'south', rampFromZ: 50, rampOffsetX: 28, rampWidth: 60, rampLen: 38,
          topColor: '#fef3c7', sideColor: '#a8643a', trimColor: '#fde68a', label: '2F · GALLERY',
        });
        addPlat({
          x: 0, y: -528, w: 128, h: 84, height: 152, baseZ: 100, tier: 3, style: 'step_tower',
          shape: 'octagon', texture: 'roof_tiles',
          rampSide: 'south', rampFromZ: 100, rampOffsetX: -36, rampWidth: 46, rampLen: 26,
          topColor: '#fffbeb', sideColor: '#b45309', trimColor: '#fbbf24', label: '3F · BELLTOWER ★',
        });

        // South Grand Romanesque Archway Arcade Bridge
        addPlat({
          x: 0, y: 470, w: 460, h: 88, height: 60, baseZ: 0, tier: 1, style: 'bridge',
          shape: 'arch_bridge', texture: 'terracotta_brick',
          rampSide: 'south', rampFromZ: 0, rampWidth: 96,
          topColor: '#fdf1e2', sideColor: '#b45309', trimColor: '#fde68a', awningColor: '#f59e0b', label: 'ARCH ARCADE ▲',
        });

        // 4 Petite Circular Corner Flower Balconies symmetrically framing the square!
        for (const c of [
          { x: -535, y: -420 }, { x: 535, y: -420 },
          { x: -535, y: 430 }, { x: 535, y: 430 },
        ]) {
          addPlat({
            x: c.x, y: c.y, w: 126, h: 102, height: 64, baseZ: 0, tier: 1, style: 'sky_terrace',
            shape: 'circle', texture: 'cobble_paver',
            rampSide: 'south', rampFromZ: 0, rampWidth: 60,
            topColor: '#fff7ed', sideColor: '#c17d5a', trimColor: '#fde68a', label: 'BALCONY',
          });
        }
        break;
      }

      case 'phoenix_mall': {
        // ---- PHOENIX MARKETCITY: Symmetrical Glass Atrium, Cross-Catwalks & 3-Story Food Court Dome ----
        addPlat({
          x: 415, y: -15, w: 210, h: 250, height: 50, baseZ: 0, tier: 1, style: 'glass_atrium',
          shape: 'rect', texture: 'veined_marble',
          rampSide: 'south', rampFromZ: 0, rampWidth: 82,
          topColor: '#e7f8fa', sideColor: '#56939d', trimColor: '#fde68a', awningColor: '#06b6d4', label: 'EAST ATRIUM ▲',
        });
        addPlat({
          x: 425, y: -55, w: 146, h: 112, height: 102, baseZ: 50, tier: 2, style: 'glass_atrium',
          shape: 'diamond', texture: 'glass_grid',
          rampSide: 'south', rampFromZ: 50, rampWidth: 64,
          topColor: '#f8fafc', sideColor: '#64748b', trimColor: '#fde68a', label: 'MEZZANINE ▲',
        });
        addJumpPad(215, 25, '#fde047');

        addPlat({
          x: -415, y: -15, w: 210, h: 250, height: 50, baseZ: 0, tier: 1, style: 'glass_atrium',
          shape: 'rect', texture: 'veined_marble',
          rampSide: 'south', rampFromZ: 0, rampWidth: 82,
          topColor: '#e7f8fa', sideColor: '#56939d', trimColor: '#fde68a', awningColor: '#06b6d4', label: 'WEST ATRIUM ▲',
        });
        addPlat({
          x: -425, y: -55, w: 146, h: 112, height: 102, baseZ: 50, tier: 2, style: 'glass_atrium',
          shape: 'diamond', texture: 'glass_grid',
          rampSide: 'south', rampFromZ: 50, rampWidth: 64,
          topColor: '#f8fafc', sideColor: '#64748b', trimColor: '#fde68a', label: 'BOUTIQUE ▲',
        });

        // Twin Long Curved Glass Catwalk Skybridges North & South connecting West <-> East!
        addPlat({
          x: 0, y: -440, w: 480, h: 86, height: 64, baseZ: 0, tier: 1, style: 'bridge',
          shape: 'arch_bridge', texture: 'glass_grid',
          rampSide: 'south', rampFromZ: 0, rampWidth: 90,
          topColor: '#e0f2fe', sideColor: '#0e7490', trimColor: '#fde68a', awningColor: '#06b6d4', label: 'NORTH CATWALK ▲',
        });
        addPlat({
          x: 0, y: 455, w: 480, h: 86, height: 64, baseZ: 0, tier: 1, style: 'bridge',
          shape: 'arch_bridge', texture: 'glass_grid',
          rampSide: 'south', rampFromZ: 0, rampWidth: 90,
          topColor: '#e0f2fe', sideColor: '#0e7490', trimColor: '#fde68a', awningColor: '#06b6d4', label: 'SOUTH CATWALK ▲',
        });

        // Northeast 3-Story Food Court & Cinema Skylight Dome (0 -> 52 -> 104 -> 156!)
        addPlat({
          x: 470, y: -460, w: 320, h: 158, height: 52, baseZ: 0, tier: 1, style: 'glass_atrium',
          shape: 'circle', texture: 'veined_marble',
          rampSide: 'south', rampFromZ: 0, rampOffsetX: -84, rampWidth: 84,
          topColor: '#e7f8fa', sideColor: '#4c828c', trimColor: '#fde68a', label: 'FOOD COURT ▲',
        });
        addPlat({
          x: 505, y: -488, w: 210, h: 112, height: 104, baseZ: 52, tier: 2, style: 'glass_atrium',
          shape: 'octagon', texture: 'glass_grid',
          rampSide: 'south', rampFromZ: 52, rampOffsetX: -28, rampWidth: 66,
          topColor: '#f8fafc', sideColor: '#566d7e', trimColor: '#fde68a', label: '2F · CINEMA',
        });
        addPlat({
          x: 540, y: -512, w: 126, h: 90, height: 156, baseZ: 104, tier: 3, style: 'step_tower',
          shape: 'circle', texture: 'glass_grid',
          rampSide: 'south', rampFromZ: 104, rampOffsetX: 28, rampWidth: 50, rampLen: 30,
          topColor: '#fffbeb', sideColor: '#0e7490', trimColor: '#fbbf24', label: '3F · SKYLIGHT ★',
        });

        // Northwest Sleek Glass Elevator Lookout Tower
        addPlat({
          x: -490, y: -455, w: 170, h: 132, height: 84, baseZ: 0, tier: 2, style: 'step_tower',
          shape: 'diamond', texture: 'veined_marble',
          rampSide: 'south', rampFromZ: 0, rampWidth: 72,
          topColor: '#f0fdfa', sideColor: '#0e7490', trimColor: '#fbbf24', label: 'GLASS TOWER ▲',
        });
        break;
      }
    }
  }

  private generatePillars(): void {
    const theme: Record<MapId, { col: string; cap: string; acc: string }> = {
      bhs: { col: '#e9d5ff', cap: '#faf5ff', acc: '#a855f7' },
      osho_garden: { col: '#eab308', cap: '#fef08a', acc: '#65a30d' },
      fc_road: { col: '#f5d0b5', cap: '#fff7ed', acc: '#c2410c' },
      streets_of_europe: { col: '#fde68a', cap: '#fffbeb', acc: '#d97706' },
      phoenix_mall: { col: '#cffafe', cap: '#f0fdfa', acc: '#0e7490' },
    };
    const th = theme[this.mapId];
    const spawnPillar = (x: number, y: number): void => {
      const maxHp = Math.round(90 * Math.pow(this.difficultyMult, 0.45));
      this.pillars.push({
        uid: this.uidSeq++,
        x,
        y,
        radius: 23,
        height: 82,
        hp: maxHp,
        maxHp,
        flash: 0,
        wobble: 0,
        color: th.col,
        capColor: th.cap,
        accentColor: th.acc,
        state: 'standing',
        fallTimer: 0,
        fallDuration: 0.36,
        fallAngle: 0,
        fallLength: 152,
        fadeTimer: 0.65,
      });
    };

    // One juicy smashable pillar right near spawn!
    spawnPillar(-155, -80);

    for (let i = 0; i < 6; i++) {
      for (let attempt = 0; attempt < 26; attempt++) {
        const x = this.rng.range(-HALF_WORLD + 220, HALF_WORLD - 220);
        const y = this.rng.range(-HALF_WORLD + 220, HALF_WORLD - 220);
        if (Math.hypot(x, y) < 220) continue;
        if (this.platforms.some((pl) => Math.abs(x - pl.x) < pl.w / 2 + 54 && Math.abs(y - pl.y) < pl.h / 2 + 64)) continue;
        if (this.shrines.some((s) => Math.hypot(x - s.x, y - s.y) < s.radius + 64)) continue;
        if (this.props.some((pr) => pr.kind === 'jump_pad' && Math.hypot(x - pr.x, y - pr.y) < pr.radius + 48)) continue;
        if (this.pillars.some((pi) => Math.hypot(x - pi.x, y - pi.y) < 190)) continue;
        spawnPillar(x, y);
        break;
      }
    }
  }

  private isPointInsidePlatform(x: number, y: number, pl: PlatformEntity, pad = 0): boolean {
    const hw = pl.w / 2 + pad;
    const hh = pl.h / 2 + pad;
    const dx = Math.abs(x - pl.x);
    const dy = Math.abs(y - pl.y);
    if (dx > hw || dy > hh) return false;
    const shape = pl.shape ?? 'rect';
    if (shape === 'circle' || shape === 'organic_slab') {
      return (dx * dx) / (hw * hw) + (dy * dy) / (hh * hh) <= 1;
    }
    if (shape === 'diamond') {
      return dx / hw + dy / hh <= 1.04;
    }
    if (shape === 'octagon') {
      const c = 0.28;
      if (dx > hw * (1 - c) && dy > hh * (1 - c)) {
        return (dx - hw * (1 - c)) / (hw * c) + (dy - hh * (1 - c)) / (hh * c) <= 1;
      }
    }
    return true;
  }

  private isNearAnyRamp(x: number, y: number, pad = 0): boolean {
    for (const pl of this.platforms) {
      if (pl.rampSide === 'none') continue;
      const rampLen = pl.rampLen ?? 46;
      if (pl.rampSide === 'south') {
        const cx = pl.x + (pl.rampOffsetX ?? 0);
        const halfSpan = (pl.rampWidth ?? pl.w * 0.52) / 2 + pad;
        if (Math.abs(x - cx) <= halfSpan && y >= pl.y + pl.h / 2 - 4 - pad && y <= pl.y + pl.h / 2 + rampLen + pad) {
          return true;
        }
      } else if (pl.rampSide === 'west') {
        const halfSpan = pl.h * 0.3 + pad;
        if (Math.abs(y - pl.y) <= halfSpan && x <= pl.x - pl.w / 2 + 4 + pad && x >= pl.x - pl.w / 2 - rampLen - pad) {
          return true;
        }
      } else if (pl.rampSide === 'east') {
        const halfSpan = pl.h * 0.3 + pad;
        if (Math.abs(y - pl.y) <= halfSpan && x >= pl.x + pl.w / 2 - 4 - pad && x <= pl.x + pl.w / 2 + rampLen + pad) {
          return true;
        }
      }
    }
    return false;
  }

  private isClearOfTerrain(x: number, y: number, rad: number): boolean {
    if (this.platforms.some((pl) => this.isPointInsidePlatform(x, y, pl, rad + 18))) return false;
    if (this.isNearAnyRamp(x, y, rad + 12)) return false;
    if (this.shrines.some((s) => Math.hypot(x - s.x, y - s.y) < s.radius + rad + 18)) return false;
    return true;
  }

  getPlatformAt(x: number, y: number): PlatformEntity | null {
    let best: PlatformEntity | null = null;
    for (const pl of this.platforms) {
      if (this.isPointInsidePlatform(x, y, pl)) {
        if (!best || pl.height > best.height) best = pl;
      }
    }
    return best;
  }

  getRampHeightAt(x: number, y: number, pl: PlatformEntity): number | null {
    if (pl.rampSide === 'none') return null;
    const baseZ = pl.rampFromZ ?? pl.baseZ ?? 0;
    const deltaH = Math.max(1, pl.height - baseZ);
    const rampLen = pl.rampLen ?? 46;
    if (pl.rampSide === 'south') {
      const cx = pl.x + (pl.rampOffsetX ?? 0);
      const halfSpan = (pl.rampWidth ?? pl.w * 0.52) / 2;
      if (Math.abs(x - cx) <= halfSpan && y >= pl.y + pl.h / 2 - 4 && y <= pl.y + pl.h / 2 + rampLen) {
        const t = 1 - (y - (pl.y + pl.h / 2 - 4)) / (rampLen + 4);
        return baseZ + Math.max(0, Math.min(1, t)) * deltaH;
      }
    } else if (pl.rampSide === 'west') {
      const halfSpan = pl.h * 0.3;
      if (Math.abs(y - pl.y) <= halfSpan && x <= pl.x - pl.w / 2 + 4 && x >= pl.x - pl.w / 2 - rampLen) {
        const t = 1 - (pl.x - pl.w / 2 + 4 - x) / (rampLen + 4);
        return baseZ + Math.max(0, Math.min(1, t)) * deltaH;
      }
    } else if (pl.rampSide === 'east') {
      const halfSpan = pl.h * 0.3;
      if (Math.abs(y - pl.y) <= halfSpan && x >= pl.x + pl.w / 2 - 4 && x <= pl.x + pl.w / 2 + rampLen) {
        const t = 1 - (x - (pl.x + pl.w / 2 - 4)) / (rampLen + 4);
        return baseZ + Math.max(0, Math.min(1, t)) * deltaH;
      }
    }
    return null;
  }

  getGroundHeightAt(x: number, y: number): number {
    let h = 0;
    for (const pl of this.platforms) {
      if (this.isPointInsidePlatform(x, y, pl)) {
        if (pl.height > h) h = pl.height;
      } else {
        const rh = this.getRampHeightAt(x, y, pl);
        if (rh !== null && rh > h) h = rh;
      }
    }
    return h;
  }

  getHighGroundMult(targetZ: number): number {
    const diff = this.player.z - targetZ;
    if (diff >= 120) return 1.55; // 3rd-story penthouse / sky drop bonus!
    if (diff >= 34) return 1.35;
    return 1;
  }

  addUltCharge(amount: number): void {
    const p = this.player;
    const wasReady = p.ultCharge >= 100;
    p.ultCharge = Math.min(100, p.ultCharge + amount);
    if (!wasReady && p.ultCharge >= 100) {
      this.callbacks.onSound?.('levelup');
      this.pushToast('APEX SLAM READY! Press E / ULT! ⚡', '#f59e0b', '🌠');
    }
  }

  triggerUltimate(): boolean {
    const p = this.player;
    if (p.ultCharge < 100 || p.ultActiveAir || this.mode !== 'playing') return false;
    p.ultCharge = 0;
    p.ultActiveAir = true;
    p.slamming = false;
    p.invulnTimer = Math.max(p.invulnTimer, 1.85);
    this.ultLaunchStartZ = p.z;
    p.vz = this.getJumpVel() * 1.55;
    p.squash = 1.6;
    this.ultsCast += 1;
    this.shake = Math.max(this.shake, 7);
    this.callbacks.onSound?.('synergy');
    this.callbacks.onSound?.('jump');
    this.burstParticles(p.x, p.y, p.z + 10, '#fbbf24', 18, 'star', 240);
    this.addFloat(p.x, p.y, p.z + 42, 'SKY DROP!!', '#f59e0b', 20, true);
    this.pushToast('Steer mid-air · Space to fast-slam!', '#f59e0b', '🌠');
    return true;
  }

  private performApexSlam(): void {
    const p = this.player;
    const dropBonus = Math.min(0.45, Math.max(0, (this.ultLaunchStartZ + 180) / 560));
    const radius = 270 * (1 + dropBonus * 0.4) * this.getAreaMult();
    const dmg = 150 * this.getDamageMult() * (1 + dropBonus) * (this.getHero().ultMult ?? 1);
    p.ultActiveAir = false;
    this.callbacks.onHaptic?.(45);
    p.invulnTimer = Math.max(p.invulnTimer, 0.55);
    p.squash = 0.52;
    p.bonks += 1;

    this.shake = 18;
    this.hitstop = 0.085;
    this.screenFlash = 0.62;
    this.screenFlashColor = '#fef08a';
    this.callbacks.onSound?.('bonk_heavy');
    this.callbacks.onSound?.('zap');

    this.addParticle({ x: p.x, y: p.y, z: p.groundZ + 4, vx: 0, vy: 0, vz: 0, size: radius, color: '#f59e0b', life: 0.42, maxLife: 0.42, shape: 'ring', rot: 0, rotSpeed: 0 });
    this.addParticle({ x: p.x, y: p.y, z: p.groundZ + 6, vx: 0, vy: 0, vz: 0, size: radius * 0.68, color: '#ff4d8d', life: 0.34, maxLife: 0.34, shape: 'ring', rot: 0, rotSpeed: 0 });
    this.burstParticles(p.x, p.y, p.groundZ + 12, '#fde047', 30, 'confetti', 340);
    this.burstParticles(p.x, p.y, p.groundZ + 6, '#f472b6', 18, 'star', 260);
    this.addFloat(p.x, p.y, p.groundZ + 58, 'APEX SLAM!!', '#e11d48', 25, true);

    for (const e of this.enemies) {
      const d = Math.hypot(e.x - p.x, e.y - p.y);
      if (d <= radius + e.radius) {
        const dx = (e.x - p.x) / (d || 1);
        const dy = (e.y - p.y) / (d || 1);
        this.damageEnemy(e, dmg, dx, dy, 540 * this.getKnockbackMult(), true);
        e.stunTimer = Math.max(e.stunTimer, 0.9);
        e.vz = Math.max(e.vz, 220);
        this.toppleStackFrom(e.uid);
      }
    }
    for (const b of this.bosses) {
      const d = Math.hypot(b.x - p.x, b.y - p.y);
      if (d <= radius + b.radius) {
        this.damageBoss(b, dmg * 1.3, true);
      }
    }
    // Cascade shatter nearby destructible pillars so they fall into swarms!
    for (const pil of this.pillars) {
      if (pil.state === 'standing' && Math.hypot(pil.x - p.x, pil.y - p.y) <= radius * 0.95) {
        this.damagePillar(pil, pil.maxHp + 10, p.x, p.y);
      }
    }
  }

  damagePillar(pil: PillarEntity, dmg: number, fromX: number, fromY: number): void {
    if (pil.state !== 'standing') return;
    pil.hp -= dmg;
    pil.flash = 0.12;
    pil.wobble = 0.28;
    this.burstParticles(pil.x, pil.y, pil.height * 0.5, pil.capColor, 5, 'square', 110);
    if (pil.hp > 0) return;

    // Pick fall direction toward densest nearby enemy cluster!
    let bestAng = Math.atan2(pil.y - fromY, pil.x - fromX);
    let bestScore = 0;
    for (const e of this.enemies) {
      const d = Math.hypot(e.x - pil.x, e.y - pil.y);
      if (d < 220 && d > 12) {
        const ang = Math.atan2(e.y - pil.y, e.x - pil.x);
        const score = this.enemies.reduce((s, o) => {
          const od = Math.hypot(o.x - pil.x, o.y - pil.y);
          if (od > 200 || od < 8) return s;
          const da = Math.abs(Math.atan2(Math.sin(Math.atan2(o.y - pil.y, o.x - pil.x) - ang), Math.cos(Math.atan2(o.y - pil.y, o.x - pil.x) - ang)));
          return da < 0.65 ? s + 1 : s;
        }, 0);
        if (score > bestScore) {
          bestScore = score;
          bestAng = ang;
        }
      }
    }
    pil.state = 'falling';
    pil.fallTimer = pil.fallDuration;
    pil.fallAngle = bestAng;
    this.callbacks.onSound?.('clack');
    this.addFloat(pil.x, pil.y, pil.height + 10, 'TIMBER!!', '#d97706', 16, true);
  }

  private detonatePillarCrush(pil: PillarEntity): void {
    const dirX = Math.cos(pil.fallAngle);
    const dirY = Math.sin(pil.fallAngle);
    const len = pil.fallLength;
    const width = 48;
    const crushDmg = Math.round(215 * Math.pow(this.difficultyMult, 0.95));
    let crushed = 0;

    this.shake = Math.max(this.shake, 13);
    this.hitstop = Math.max(this.hitstop, 0.045);
    this.callbacks.onSound?.('bonk_heavy');

    for (let t = 0.25; t <= 1; t += 0.25) {
      const ix = pil.x + dirX * len * t;
      const iy = pil.y + dirY * len * t;
      this.burstParticles(ix, iy, 10, pil.color, 7, 'square', 190);
      this.addParticle({ x: ix, y: iy, z: 4, vx: 0, vy: 0, vz: 0, size: 52, color: pil.accentColor, life: 0.3, maxLife: 0.3, shape: 'ring', rot: 0, rotSpeed: 0 });
    }

    for (const e of this.enemies) {
      const rx = e.x - pil.x;
      const ry = e.y - pil.y;
      const proj = rx * dirX + ry * dirY;
      const perp = Math.abs(-rx * dirY + ry * dirX);
      if (proj >= -16 && proj <= len + e.radius && perp <= width + e.radius) {
        crushed += 1;
        this.damageEnemy(e, crushDmg, dirX, dirY, 420, true);
        e.stunTimer = Math.max(e.stunTimer, 1.1);
        e.vz = Math.max(e.vz, 175);
        this.toppleStackFrom(e.uid);
      }
    }
    for (const b of this.bosses) {
      const rx = b.x - pil.x;
      const ry = b.y - pil.y;
      const proj = rx * dirX + ry * dirY;
      const perp = Math.abs(-rx * dirY + ry * dirX);
      if (proj >= -16 && proj <= len + b.radius && perp <= width + b.radius) {
        this.damageBoss(b, crushDmg * 1.1, true);
      }
    }

    const tx = pil.x + dirX * len * 0.6;
    const ty = pil.y + dirY * len * 0.6;
    if (crushed > 0) {
      this.pillarCrushes += crushed;
      this.addUltCharge(Math.min(20, 6 + crushed * 3));
      this.addFloat(tx, ty, 38, `CRUSHED ×${crushed}!`, '#e11d48', 19, true);
      if (crushed >= 2) this.spawnPickup('coin', tx, ty, 6, '#facc15');
    } else {
      this.addFloat(tx, ty, 28, 'SMASH!', '#92400e', 14, false);
    }
  }

  private updatePillars(dt: number): void {
    const kept: PillarEntity[] = [];
    for (const pil of this.pillars) {
      pil.flash = Math.max(0, pil.flash - dt);
      pil.wobble = Math.max(0, pil.wobble - dt);
      if (pil.state === 'falling') {
        pil.fallTimer -= dt;
        if (pil.fallTimer <= 0) {
          pil.state = 'broken';
          pil.fadeTimer = 0.7;
          this.detonatePillarCrush(pil);
        }
      } else if (pil.state === 'broken') {
        pil.fadeTimer -= dt;
        if (pil.fadeTimer <= 0) continue;
      }
      kept.push(pil);
    }
    this.pillars = kept;

    // Replenish fresh pillars slowly during infinite runs so the arena stays interactive!
    const standing = this.pillars.filter((pi) => pi.state === 'standing').length;
    if (standing < 4) {
      this.pillarRespawnTimer -= dt;
      if (this.pillarRespawnTimer <= 0) {
        this.pillarRespawnTimer = 24;
        const theme: Record<MapId, { col: string; cap: string; acc: string }> = {
          bhs: { col: '#e9d5ff', cap: '#faf5ff', acc: '#a855f7' },
          osho_garden: { col: '#eab308', cap: '#fef08a', acc: '#65a30d' },
          fc_road: { col: '#f5d0b5', cap: '#fff7ed', acc: '#c2410c' },
          streets_of_europe: { col: '#fde68a', cap: '#fffbeb', acc: '#d97706' },
          phoenix_mall: { col: '#cffafe', cap: '#f0fdfa', acc: '#0e7490' },
        };
        const th = theme[this.mapId];
        for (let attempt = 0; attempt < 20; attempt++) {
          const x = this.rng.range(-HALF_WORLD + 240, HALF_WORLD - 240);
          const y = this.rng.range(-HALF_WORLD + 240, HALF_WORLD - 240);
          if (Math.hypot(x - this.player.x, y - this.player.y) < 340) continue;
          if (this.platforms.some((pl) => Math.abs(x - pl.x) < pl.w / 2 + 54 && Math.abs(y - pl.y) < pl.h / 2 + 54)) continue;
          if (this.shrines.some((s) => Math.hypot(x - s.x, y - s.y) < s.radius + 64)) continue;
          if (this.props.some((pr) => pr.kind === 'jump_pad' && Math.hypot(x - pr.x, y - pr.y) < pr.radius + 48)) continue;
          if (this.pillars.some((pi) => Math.hypot(x - pi.x, y - pi.y) < 170)) continue;
          const maxHp = Math.round(90 * Math.pow(this.difficultyMult, 0.45));
          this.pillars.push({
            uid: this.uidSeq++,
            x,
            y,
            radius: 23,
            height: 82,
            hp: maxHp,
            maxHp,
            flash: 0,
            wobble: 0,
            color: th.col,
            capColor: th.cap,
            accentColor: th.acc,
            state: 'standing',
            fallTimer: 0,
            fallDuration: 0.36,
            fallAngle: 0,
            fallLength: 152,
            fadeTimer: 0.65,
          });
          break;
        }
      }
    }
  }

  private toppleStackFrom(hostUid: number): void {
    let toppled = false;
    for (const e of this.enemies) {
      if (e.stackHostUid === hostUid) {
        const subHost = e.uid;
        e.stackHostUid = undefined;
        e.stackLevel = 0;
        e.vz = Math.max(e.vz, 210);
        e.vx += this.rng.range(-210, 210);
        e.vy += this.rng.range(-160, 160);
        e.fallSpin = this.rng.chance(0.5) ? 9 : -9;
        e.stunTimer = Math.max(e.stunTimer, 0.45);
        toppled = true;
        this.toppleStackFrom(subHost);
      }
    }
    if (toppled) {
      const host = this.enemies.find((x) => x.uid === hostUid);
      if (host) this.addFloat(host.x, host.y, host.z + 32, 'TOPPLE!', '#8b5cf6', 12, false);
    }
  }

  private generateProps(): void {
    const map = MAPS[this.mapId];
    const nearPads = [
      { x: 160, y: -120 },
      { x: -175, y: 150 },
      { x: 240, y: 210 },
    ];
    const padRad = map.feature === 'static_marble' || map.feature === 'nali_bamboo' ? 66 : 31;
    for (const p of nearPads) {
      if (!this.isClearOfTerrain(p.x, p.y, padRad)) continue;
      this.props.push({
        uid: this.uidSeq++,
        kind:
          map.feature === 'static_marble'
            ? 'static_rug'
            : map.feature === 'nali_bamboo'
            ? 'nali_mist'
            : map.feature === 'europe_lanterns'
            ? 'lantern_glow'
            : 'jump_pad',
        x: p.x,
        y: p.y,
        w: map.feature === 'static_marble' || map.feature === 'nali_bamboo' ? 140 : 62,
        h: map.feature === 'static_marble' || map.feature === 'nali_bamboo' ? 92 : 62,
        radius: padRad,
        color:
          map.feature === 'static_marble'
            ? '#1e8896'
            : map.feature === 'nali_bamboo'
            ? '#84cc16'
            : map.feature === 'europe_lanterns'
            ? '#f59e0b'
            : '#ffcf5c',
        cooldown: 0,
      });
    }

    const tryPlaceProp = (rad: number): { x: number; y: number } | null => {
      for (let attempt = 0; attempt < 36; attempt++) {
        const x = this.rng.range(-HALF_WORLD + 140, HALF_WORLD - 140);
        const y = this.rng.range(-HALF_WORLD + 140, HALF_WORLD - 140);
        if (Math.hypot(x, y) < 240) continue;
        if (!this.isClearOfTerrain(x, y, rad)) continue;
        if (this.props.some((ex) => Math.hypot(x - ex.x, y - ex.y) < ex.radius + rad + 28)) continue;
        return { x, y };
      }
      return null;
    };

    for (let i = 0; i < 36; i++) {
      if (map.feature === 'fairy_pads') {
        const r = this.rng.next();
        const rad = r < 0.42 ? 31 : r < 0.72 ? 46 : 28;
        const pos = tryPlaceProp(rad);
        if (!pos) continue;
        if (r < 0.42) {
          this.props.push({ uid: this.uidSeq++, kind: 'jump_pad', x: pos.x, y: pos.y, w: 62, h: 62, radius: rad, color: '#ffd166', cooldown: 0 });
        } else if (r < 0.72) {
          this.props.push({ uid: this.uidSeq++, kind: 'speed_breaker', x: pos.x, y: pos.y, w: 120, h: 26, radius: rad, color: '#f9a8d4' });
        } else {
          this.props.push({ uid: this.uidSeq++, kind: 'obstacle', x: pos.x, y: pos.y, w: 56, h: 56, radius: rad, color: '#c4b5fd' });
        }
      } else if (map.feature === 'nali_bamboo') {
        const r = this.rng.next();
        const rad = r < 0.36 ? 70 : r < 0.7 ? 24 : 31;
        const pos = tryPlaceProp(rad);
        if (!pos) continue;
        if (r < 0.36) {
          this.props.push({ uid: this.uidSeq++, kind: 'nali_mist', x: pos.x, y: pos.y, w: 150, h: 120, radius: rad, color: '#a3e635' });
        } else if (r < 0.7) {
          this.props.push({ uid: this.uidSeq++, kind: 'bamboo_pillar', x: pos.x, y: pos.y, w: 46, h: 46, radius: rad, color: '#facc15' });
        } else {
          this.props.push({ uid: this.uidSeq++, kind: 'jump_pad', x: pos.x, y: pos.y, w: 62, h: 62, radius: rad, color: '#84cc16', cooldown: 0 });
        }
      } else if (map.feature === 'europe_lanterns') {
        const r = this.rng.next();
        const rad = r < 0.45 ? 66 : r < 0.78 ? 31 : 27;
        const pos = tryPlaceProp(rad);
        if (!pos) continue;
        if (r < 0.45) {
          this.props.push({ uid: this.uidSeq++, kind: 'lantern_glow', x: pos.x, y: pos.y, w: 130, h: 130, radius: rad, color: '#fbbf24' });
        } else if (r < 0.78) {
          this.props.push({ uid: this.uidSeq++, kind: 'jump_pad', x: pos.x, y: pos.y, w: 62, h: 62, radius: rad, color: '#fb7185', cooldown: 0 });
        } else {
          this.props.push({ uid: this.uidSeq++, kind: 'obstacle', x: pos.x, y: pos.y, w: 54, h: 54, radius: rad, color: '#fcd34d' });
        }
      } else if (map.feature === 'chalk_autos') {
        const r = this.rng.next();
        const rad = r < 0.32 ? 70 : r < 0.56 ? 68 : r < 0.8 ? 31 : 26;
        const pos = tryPlaceProp(rad);
        if (!pos) continue;
        if (r < 0.32) {
          this.props.push({ uid: this.uidSeq++, kind: 'zebra_strip', x: pos.x, y: pos.y, w: 180, h: 74, radius: rad, color: '#e2e8f0' });
        } else if (r < 0.56) {
          this.props.push({ uid: this.uidSeq++, kind: 'chalk_fog', x: pos.x, y: pos.y, w: 150, h: 120, radius: rad, color: '#f8fafc' });
        } else if (r < 0.8) {
          this.props.push({ uid: this.uidSeq++, kind: 'jump_pad', x: pos.x, y: pos.y, w: 62, h: 62, radius: rad, color: '#34d399', cooldown: 0 });
        } else {
          this.props.push({ uid: this.uidSeq++, kind: 'obstacle', x: pos.x, y: pos.y, w: 64, h: 42, radius: rad, color: '#86efac' });
        }
      } else {
        const r = this.rng.next();
        const rad = r < 0.36 ? 65 : r < 0.68 ? 56 : 31;
        const pos = tryPlaceProp(rad);
        if (!pos) continue;
        if (r < 0.36) {
          this.props.push({ uid: this.uidSeq++, kind: 'static_rug', x: pos.x, y: pos.y, w: 150, h: 98, radius: rad, color: '#176670' });
        } else if (r < 0.68) {
          const ang = this.rng.pick([0, Math.PI / 2, Math.PI, -Math.PI / 2]);
          this.props.push({
            uid: this.uidSeq++,
            kind: 'escalator',
            x: pos.x,
            y: pos.y,
            w: 150,
            h: 58,
            radius: rad,
            dirX: Math.cos(ang),
            dirY: Math.sin(ang),
            color: '#67e8f9',
          });
        } else {
          this.props.push({ uid: this.uidSeq++, kind: 'jump_pad', x: pos.x, y: pos.y, w: 62, h: 62, radius: rad, color: '#fde047', cooldown: 0 });
        }
      }
    }
  }

  private spawnInitialShrines(): void {
    this.spawnShrineAt('charge', 180, -240);
    this.spawnShrineAt('greed', -215, -135);
    this.spawnShrineAt('hot_choc', -210, 290);
    this.spawnShrineAt('curse', 245, 295);
    this.spawnShrineAt('anvil', 0, -285);
  }

  private spawnShrineAt(kind: ShrineKind | 'tiffin_pod' | 'boss_portal', x: number, y: number, bossUid?: number, labelOverride?: string): ShrineEntity {
    const meta: Record<ShrineKind | 'tiffin_pod' | 'boss_portal', { label: string; color: string; radius: number }> = {
      charge: { label: 'CHARGE', color: '#f472b6', radius: 62 },
      greed: { label: 'GREED ×2', color: '#facc15', radius: 44 },
      curse: { label: 'DEV BELL', color: '#fb7185', radius: 44 },
      anvil: { label: 'ANVIL', color: '#38bdf8', radius: 44 },
      hot_choc: { label: 'MASKAWALA', color: '#9a3412', radius: 48 },
      tiffin_pod: { label: 'TIFFIN POD', color: '#2563eb', radius: 48 },
      boss_portal: { label: 'NEXT MAP ↗', color: '#8b5cf6', radius: 52 },
    };
    const m = meta[kind];
    const rad = bossUid ? 64 : m.radius;
    let sx = Math.max(-HALF_WORLD + 120, Math.min(HALF_WORLD - 120, x));
    let sy = Math.max(-HALF_WORLD + 120, Math.min(HALF_WORLD - 120, y));
    const isClear = (cx: number, cy: number) =>
      !this.platforms.some((pl) => this.isPointInsidePlatform(cx, cy, pl, rad + 18)) &&
      !this.isNearAnyRamp(cx, cy, rad + 12) &&
      !this.pillars.some((pi) => pi.state === 'standing' && Math.hypot(cx - pi.x, cy - pi.y) < pi.radius + rad + 16);
    if (!isClear(sx, sy)) {
      outer: for (let ring = 1; ring <= 6; ring++) {
        const dist = ring * 68;
        for (let k = 0; k < 12; k++) {
          const ang = (k / 12) * Math.PI * 2;
          const cx = Math.max(-HALF_WORLD + 120, Math.min(HALF_WORLD - 120, sx + Math.cos(ang) * dist));
          const cy = Math.max(-HALF_WORLD + 120, Math.min(HALF_WORLD - 120, sy + Math.sin(ang) * dist));
          if (isClear(cx, cy)) {
            sx = cx;
            sy = cy;
            break outer;
          }
        }
      }
    }
    const s: ShrineEntity = {
      uid: this.uidSeq++,
      kind,
      x: sx,
      y: sy,
      radius: rad,
      progress: 0,
      used: false,
      active: true,
      label: labelOverride ?? m.label,
      color: bossUid ? '#ff4d8d' : m.color,
      bob: this.rng.range(0, Math.PI * 2),
      isBossAltar: Boolean(bossUid),
      bossUid,
    };
    this.shrines.push(s);
    return s;
  }

  private spawnInitialWave(): void {
    for (let i = 0; i < 8; i++) {
      const ang = (i / 8) * Math.PI * 2;
      this.spawnEnemy(i % 3 === 0 ? 'fraud_real' : 'missed_homework', Math.cos(ang) * 290, Math.sin(ang) * 290);
    }
  }

  // ---- STAT HELPERS ----
  getTomeLevel(id: TomeId): number {
    return this.player.tomes.find((t) => t.id === id)?.level ?? 0;
  }
  getRelicStacks(id: RelicId): number {
    return this.player.relics[id] ?? 0;
  }
  private getHero() {
    return HEROES[this.save.selectedHero ?? 'teal_polo_duo'] ?? HEROES.teal_polo_duo;
  }
  hasArcana(id: ArcanaId): boolean {
    return this.player.arcanas.includes(id);
  }
  private getArtMult(): number {
    return this.hasArcana('art_sketchbook') ? 1.4 : 1;
  }
  private getChallengeCoinBonus(): number {
    return 1 + (this.save.completedChallenges?.length ?? 0) * 0.02;
  }
  private recomputeSets(): void {
    const counts: Record<ItemTag, number> = { CLUTCH: 0, MATH: 0, PUNE: 0, ART: 0, FESTIVE: 0 };
    for (const w of this.player.weapons) {
      for (const tag of ITEM_TAGS[w.id] ?? []) counts[tag] += 1;
    }
    for (const [id, st] of Object.entries(this.player.relics)) {
      if ((st ?? 0) <= 0) continue;
      for (const tag of ITEM_TAGS[id as RelicId] ?? []) counts[tag] += 1;
    }
    const prev = new Set(this.player.activeSets);
    const next: ItemTag[] = [];
    (Object.keys(counts) as ItemTag[]).forEach((tag) => {
      if (counts[tag] >= 3) {
        next.push(tag);
        if (!prev.has(tag)) {
          const sb = SET_BONUSES[tag];
          this.pushToast(`SET BONUS: ${sb.name} (${sb.effect})`, '#7c3aed', sb.icon);
          this.callbacks.onSound?.('synergy');
        }
      }
    });
    this.player.activeSets = next;
  }
  getDamageMult(): number {
    const ml = this.save.metaLevels;
    const mathSet = this.player.activeSets.includes('MATH') ? 1.18 : 1;
    return (
      (1 + (ml.damage ?? 0) * 0.08 + this.getRelicStacks('gold_star_sticker') * 0.14) *
      (this.player.happyMistTimer > 0 ? 1.15 : 1) *
      mathSet
    );
  }
  getAttackSpeedMult(): number {
    const fest = this.player.activeSets.includes('FESTIVE') ? 0.82 : 1;
    return Math.max(0.4, ((1 - this.getTomeLevel('tome_bell') * 0.08) / (1 + this.getTomeLevel('modulo') * 0.1)) * fest);
  }
  getAreaMult(): number {
    const artSet = this.player.activeSets.includes('ART') ? 0.18 : 0;
    const vase = this.getRelicStacks('floral_vase') > 0 ? 0.1 * this.getArtMult() : 0;
    return Math.min(1.8, 1 + this.getTomeLevel('topology') * 0.12 + artSet + vase);
  }
  getKnockbackMult(): number {
    const clutchSet = this.player.activeSets.includes('CLUTCH') ? 0.2 : 0;
    return 1 + this.getTomeLevel('clutch_grip') * 0.2 + this.getRelicStacks('strict_teacher_glare') * 0.4 + clutchSet;
  }
  getCritChance(): number {
    return Math.min(
      0.85,
      0.08 +
        this.getTomeLevel('qed') * 0.1 +
        this.getRelicStacks('flower_clutch') * 0.2 +
        this.getRelicStacks('mikasa_scarf') * 0.15 +
        (this.hasArcana('proof_by_vibes') ? 0.12 : 0) +
        (this.player.activeSets.includes('MATH') ? 0.15 : 0)
    );
  }
  getCritMult(): number {
    return 1.85 + this.getTomeLevel('qed') * 0.28;
  }
  getWrapBonus(): number {
    return 1 + this.getTomeLevel('modulo') + (this.hasArcana('proof_by_vibes') ? 2 : 0);
  }
  getLuck(): number {
    return (
      1 +
      (this.save.metaLevels.luck ?? 0) * 0.1 +
      this.getTomeLevel('fc_attendance') * 0.18 +
      (this.getHero().luckBonus ?? 0) +
      (this.player.activeSets.includes('FESTIVE') ? 0.15 : 0)
    );
  }
  getMagnetRadius(): number {
    return (
      86 *
      (1 +
        (this.save.metaLevels.magnet ?? 0) * 0.18 +
        this.getTomeLevel('clutch_grip') * 0.22 +
        this.getRelicStacks('stickered_phone') * 0.35)
    );
  }
  getMoveSpeed(): number {
    const p = this.player;
    const base = 225;
    const bhopStep = this.hasArcana('baner_downhill') ? 0.15 : 0.12;
    const mult = Math.min(
      2.1,
      (1 +
        (this.save.metaLevels.speed ?? 0) * 0.06 +
        this.getTomeLevel('bhs_stroll') * 0.1 +
        (p.hotChocSpeedTimer > 0 ? 0.35 : 0) +
        (p.happyMistTimer > 0 ? 0.18 : 0) +
        (p.killSpeedTimer > 0 ? 0.24 : 0) +
        (this.save.modifiers?.hyper ? 0.22 : 0) +
        (p.activeSets.includes('PUNE') ? 0.15 : 0) +
        p.bhopStacks * bhopStep) *
        (this.getHero().speedMult ?? 1)
    );
    return base * mult * p.speedBoost;
  }
  getJumpVel(): number {
    return 565 * (1 + (this.save.metaLevels.jump ?? 0) * 0.08 + this.getTomeLevel('bhs_stroll') * 0.12);
  }

  // ---- MAIN UPDATE STEP ----
  step(rawDt: number, input: InputState): void {
    const dt = Math.min(0.05, Math.max(0, rawDt));
    if (this.mode !== 'playing') return;

    // Drain any queued level-up / chest modals cleanly before advancing the next frame
    if (this.queuedLevelUps > 0) {
      this.queuedLevelUps -= 1;
      this.openLevelUpModal();
      return;
    }
    if (this.queuedChests.length > 0) {
      const isBoss = this.queuedChests.shift()!;
      this.openChest(isBoss);
      return;
    }

    if (this.hitstop > 0) {
      this.hitstop = Math.max(0, this.hitstop - dt);
      this.shake = Math.max(0, this.shake - dt * 18);
      return;
    }

    const hurryMult = this.save.modifiers?.hurry ? 1.75 : 1;
    this.timeSec += dt * hurryMult;
    this.shake = Math.max(0, this.shake - dt * 28);
    this.screenFlash = Math.max(0, this.screenFlash - dt * 2.8);
    this.activeBossBannerTimer = Math.max(0, this.activeBossBannerTimer - dt);
    this.wrapPulseTimer = Math.max(0, this.wrapPulseTimer - dt);
    this.anvilGraceTimer = Math.max(0, this.anvilGraceTimer - dt);
    this.onboardingTimer = Math.max(0, this.onboardingTimer - dt);

    if (this.comboTimer > 0) {
      this.comboTimer -= dt;
      if (this.comboTimer <= 0) {
        this.combo = 0;
        this.feverTier = 0;
      }
    }

    // Progressive scaling tied to time, player level, curse & loops (+ exponential minute escalation!)
    const levelPressure = Math.max(0, this.player.level - 1) * 0.16;
    this.difficultyMult = 1 + this.timeSec / 85 + levelPressure + this.cursedLevel * 0.24 + this.loopNumber * 0.7;

    const mins = Math.floor(this.timeSec / 60);
    if (mins >= 1 && mins > this.lastMinuteAnnounced) {
      this.lastMinuteAnnounced = mins;
      const msg =
        mins === 1
          ? 'MIN 1: Enemies faster & tougher! 🔥'
          : mins === 2
          ? 'MIN 2: Horde speed + HP surging! ⚡'
          : mins === 3
          ? 'MIN 3: OVERTIME! Watch out! 💀'
          : `MIN ${mins}: NIGHTMARE SWARM!! 🔥`;
      this.pushToast(msg, '#e11d48', '⚠');
      this.screenFlash = Math.max(this.screenFlash, 0.22);
      this.screenFlashColor = '#ffe4e6';
    }

    // Dynamic In-Run Mini-Events!
    const eventSchedule = [52, 95, 145, 195];
    if (this.nextEventIdx < eventSchedule.length && this.timeSec >= eventSchedule[this.nextEventIdx]!) {
      this.triggerMiniEvent(this.nextEventIdx);
      this.nextEventIdx += 1;
    }

    // Sticky-Note Arcanas (up to 3 rule-bending blessings per run!)
    if (this.arcanasOffered < 3 && this.timeSec >= this.nextArcanaTime && this.mode === 'playing') {
      this.arcanasOffered += 1;
      this.nextArcanaTime += this.arcanasOffered === 1 ? 75 : 95;
      this.openArcanaModal();
      return;
    }

    // Ghop Ghop Ghop echo slam follow-up!
    if (this.echoSlamTimer > 0) {
      this.echoSlamTimer -= dt;
      if (this.echoSlamTimer <= 0) {
        const p = this.player;
        const r = 135 * this.getAreaMult();
        this.addParticle({ x: p.x, y: p.y, z: p.groundZ + 4, vx: 0, vy: 0, vz: 0, size: r, color: '#d97706', life: 0.26, maxLife: 0.26, shape: 'ring', rot: 0, rotSpeed: 0 });
        this.callbacks.onSound?.('plop');
        for (const e of this.enemies) {
          if (Math.hypot(e.x - p.x, e.y - p.y) <= r + e.radius) {
            this.damageEnemy(e, 34 * this.getDamageMult(), 0, 0, 220, false);
            e.stunTimer = Math.max(e.stunTimer, 0.55);
          }
        }
      }
    }

    this.updatePlayer(dt, input);
    this.updateProps(dt);
    this.updatePillars(dt);
    this.updateShrines(dt);
    this.updateWeapons(dt);
    this.updateProjectiles(dt);
    this.updateWaveDirector(dt);
    this.updateEnemies(dt);
    this.updateBosses(dt);
    this.updateTelegraphs(dt);
    this.updatePickups(dt);
    this.updateFx(dt);
    this.updateCamera(dt);
    this.checkPassiveTimers(dt);
  }

  private updatePlayer(dt: number, input: InputState): void {
    const p = this.player;
    p.invulnTimer = Math.max(0, p.invulnTimer - dt);
    p.flashTimer = Math.max(0, p.flashTimer - dt);
    p.dashCooldown = Math.max(0, p.dashCooldown - dt);
    p.slamCooldown = Math.max(0, p.slamCooldown - dt);
    p.jumpCooldown = Math.max(0, p.jumpCooldown - dt);
    p.jumpPadFatigue = Math.max(0, p.jumpPadFatigue - dt);
    p.hotChocSpeedTimer = Math.max(0, p.hotChocSpeedTimer - dt);
    p.happyMistTimer = Math.max(0, p.happyMistTimer - dt);
    p.scooterDashTimer = Math.max(0, p.scooterDashTimer - dt);
    p.killSpeedTimer = Math.max(0, p.killSpeedTimer - dt);
    p.supermanTimer = Math.max(0, p.supermanTimer - dt);
    p.intMaxFlash = Math.max(0, p.intMaxFlash - dt);
    if (p.bhopTimer > 0) {
      p.bhopTimer -= dt;
      if (p.bhopTimer <= 0) p.bhopStacks = 0;
    }
    p.squash += (1 - p.squash) * Math.min(1, dt * 14);
    p.ultCharge = Math.min(100, p.ultCharge + dt * 1.9);

    if (p.z <= p.groundZ + 1) p.coyoteTimer = 0.12;
    else p.coyoteTimer = Math.max(0, p.coyoteTimer - dt);

    if (input.ultPressed) this.triggerUltimate();

    if (input.jumpPressed) p.jumpBuffer = 0.14;
    else p.jumpBuffer = Math.max(0, p.jumpBuffer - dt);

    const mx = input.moveX;
    const my = input.moveY;
    const mag = Math.hypot(mx, my);
    const nx = mag > 0.01 ? mx / mag : 0;
    const ny = mag > 0.01 ? my / mag : 0;
    if (mag > 0.08) {
      p.facingX = nx;
      p.facingY = ny;
    }

    // Dash!
    if (input.dashPressed && p.dashCooldown <= 0 && p.dashTimer <= 0) {
      p.dashTimer = 0.18;
      p.dashCooldown = Math.max(0.36, 0.85 - this.getTomeLevel('tome_bell') * 0.06) * (this.getHero().dashCdMult ?? 1);
      p.invulnTimer = Math.max(p.invulnTimer, 0.24);
      p.dashDirX = mag > 0.08 ? nx : p.facingX;
      p.dashDirY = mag > 0.08 ? ny : p.facingY;
      p.squash = 1.28;
      this.callbacks.onHaptic?.(14);
      if (this.getRelicStacks('retro_scooter') > 0 || this.getHero().startsWithScooter) {
        p.scooterDashTimer = 0.26;
        p.dashTimer = 0.24;
        this.callbacks.onSound?.('scooter');
        this.addFloat(p.x, p.y, 40, 'VROOM!', '#0d9488', 14, true);
      } else {
        this.callbacks.onSound?.('dash');
      }
      this.burstParticles(p.x, p.y, p.z + 10, '#fff0f6', 9, 'star', 140);
      if (this.getRelicStacks('flower_clutch') > 0) {
        this.fireClutchVolley(2 * this.getRelicStacks('flower_clutch'));
      }
      // Static Season Arcana: dashing zaps up to 5 nearby enemies!
      if (this.hasArcana('static_season')) {
        const targets = this.enemies.filter((e) => Math.hypot(e.x - p.x, e.y - p.y) < 280).slice(0, 5);
        for (const t of targets) {
          this.addArc(p.x, p.y, t.x, t.y, '#38bdf8', 3, p.z + 12);
          this.damageEnemy(t, 28 * this.getDamageMult(), 0, 0, 120, false);
        }
        if (targets.length > 0) this.callbacks.onSound?.('zap');
      }
    }

    // Jump / Ground-Slam BONK! (Slam has a cooldown so Space-spamming isn't OP)
    if (p.jumpBuffer > 0) {
      if (p.ultActiveAir) {
        // Fast-dive straight into APEX SLAM!
        p.vz = -1180;
        p.jumpBuffer = 0;
        p.squash = 1.5;
      } else if (p.coyoteTimer > 0 && p.z <= p.groundZ + 5 && p.jumpCooldown <= 0) {
        p.vz = this.getJumpVel() * (p.groundZ > 0 ? 1.08 : 1);
        this.bonkStartZ = p.z;
        p.coyoteTimer = 0;
        p.jumpBuffer = 0;
        p.slamming = false;
        p.squash = 1.32;
        if (p.bhopTimer > 0) {
          p.bhopStacks = Math.min(3, p.bhopStacks + 1);
          p.bhopTimer = 0.85;
          if (p.bhopStacks >= 2) this.addFloat(p.x, p.y, p.z + 36, `BHOP ×${p.bhopStacks}!`, '#10b981', 12, false);
        } else {
          p.bhopStacks = 1;
          p.bhopTimer = 0.85;
        }
        this.callbacks.onSound?.('jump');
        this.burstParticles(p.x, p.y, p.z + 2, '#fff7ed', 7, 'dot', 110);
      } else if (p.z > p.groundZ + 38 && !p.slamming && p.slamCooldown <= 0) {
        p.slamming = true;
        this.bonkStartZ = Math.max(this.bonkStartZ, p.z);
        p.vz = -940;
        p.jumpBuffer = 0;
        p.squash = 1.42;
      }
    }

    // Movement physics (Phoenix Mall marble gives playful extra slide!)
    const isMarble = MAPS[this.mapId].feature === 'static_marble';
    const accel = isMarble ? 6.5 : 13.5;
    const speed = this.getMoveSpeed();
    if (p.dashTimer > 0) {
      p.dashTimer -= dt;
      const scooterBoost = p.scooterDashTimer > 0 ? 1.22 : 1;
      p.vx = p.dashDirX * speed * 2.55 * scooterBoost;
      p.vy = p.dashDirY * speed * 2.55 * scooterBoost;
      // Hippie@ Turbo Scooter bowls through crowds during Dash!
      if (p.scooterDashTimer > 0) {
        for (const e of this.enemies) {
          const dd = Math.hypot(e.x - p.x, e.y - p.y);
          if (dd < p.radius + e.radius + 16) {
            this.damageEnemy(e, 28 * this.getDamageMult(), p.dashDirX, p.dashDirY, 440, false);
          }
        }
      }
      if (this.rng.chance(0.55)) {
        this.addParticle({
          x: p.x,
          y: p.y,
          z: p.z + 12,
          vx: 0,
          vy: 0,
          vz: 18,
          size: 13,
          color: this.getRelicStacks('teal_polo') > 0 ? '#5eead4' : '#f9a8d4',
          life: 0.22,
          maxLife: 0.22,
          shape: 'dot',
          rot: 0,
          rotSpeed: 0,
        });
      }
    } else {
      const tx = nx * speed;
      const ty = ny * speed;
      const blend = Math.min(1, dt * accel);
      p.vx += (tx - p.vx) * blend;
      p.vy += (ty - p.vy) * blend;
    }

    const oldX = p.x;
    const oldY = p.y;
    let nextX = Math.max(-HALF_WORLD + 40, Math.min(HALF_WORLD - 40, p.x + p.vx * dt));
    let nextY = Math.max(-HALF_WORLD + 40, Math.min(HALF_WORLD - 40, p.y + p.vy * dt));

    // Soft 2.5D multi-story cliff collision: walk smoothly floor-to-floor via stairs, or jump up!
    for (const pl of this.platforms) {
      const insideNext = this.isPointInsidePlatform(nextX, nextY, pl, p.radius * 0.4);
      const onRampNext = this.getRampHeightAt(nextX, nextY, pl) !== null;
      const onRampOld = this.getRampHeightAt(oldX, oldY, pl) !== null;
      if (insideNext && pl.height - p.z > 20 && !onRampNext && !onRampOld) {
        const dxL = Math.abs(nextX - (pl.x - pl.w / 2 - p.radius * 0.4));
        const dxR = Math.abs(nextX - (pl.x + pl.w / 2 + p.radius * 0.4));
        const dyT = Math.abs(nextY - (pl.y - pl.h / 2 - p.radius * 0.4));
        const dyB = Math.abs(nextY - (pl.y + pl.h / 2 + p.radius * 0.4));
        const minSide = Math.min(dxL, dxR, dyT, dyB);
        if (minSide === dxL) nextX = pl.x - pl.w / 2 - p.radius * 0.4;
        else if (minSide === dxR) nextX = pl.x + pl.w / 2 + p.radius * 0.4;
        else if (minSide === dyT) nextY = pl.y - pl.h / 2 - p.radius * 0.4;
        else nextY = pl.y + pl.h / 2 + p.radius * 0.4;
      }
    }

    p.x = nextX;
    p.y = nextY;
    p.groundZ = this.getGroundHeightAt(p.x, p.y);
    // Keep player snug on BOTH ascending and descending ramps instead of floating or sinking under stairs!
    if (p.vz <= 0 && !p.ultActiveAir && !p.slamming) {
      if (p.z > p.groundZ && p.z - p.groundZ <= 14) {
        p.z = p.groundZ;
      } else if (p.z < p.groundZ && p.groundZ - p.z <= 22) {
        p.z = p.groundZ;
      }
    }
    p.highGround = p.groundZ >= 42 || p.z >= 36;

    // Build static charge by moving (faster with Teal Polo, static rug & Dry December Air meta!)
    const moved = Math.hypot(p.x - oldX, p.y - oldY);
    if (moved > 0.2) {
      const staticMult =
        (1 + (this.save.metaLevels.static ?? 0) * 0.18 + this.getTomeLevel('tome_induction') * 0.22) *
        (this.getRelicStacks('teal_polo') > 0 ? 1.55 : 0.65);
      const onStaticRug = this.props.some(
        (pr) => pr.kind === 'static_rug' && Math.hypot(pr.x - p.x, pr.y - p.y) < pr.radius
      );
      p.staticCharge = Math.min(100, p.staticCharge + moved * 0.055 * staticMult * (onStaticRug ? 2.4 : 1));
    }

    // Z-axis gravity relative to 2.5D elevated terrain & Lesson Plan air charge
    if (p.ultActiveAir && p.vz < -150) {
      // Accelerate into cinematic slam dive after reaching apex!
      p.vz = Math.min(p.vz, -1120);
    }
    if (p.z > p.groundZ || p.vz > 0) {
      p.vz -= GRAVITY * dt;
      p.z += p.vz * dt;
      if (this.getRelicStacks('lesson_plan') > 0 && p.z > p.groundZ + 10) {
        p.storedCapDmg = Math.min(260 * this.getRelicStacks('lesson_plan'), p.storedCapDmg + dt * 130 * this.getRelicStacks('lesson_plan'));
      }
      if (p.z <= p.groundZ) {
        p.z = p.groundZ;
        const wasUlt = p.ultActiveAir;
        const wasHeavySlam = p.slamming;
        p.vz = 0;
        p.jumpCooldown = 0.28;
        if (wasUlt) {
          this.performApexSlam();
        } else if (wasHeavySlam) {
          p.slamCooldown = Math.max(
            1.6,
            2.8 - this.getTomeLevel('tome_bell') * 0.18 - this.getTomeLevel('bhs_stroll') * 0.12
          );
          this.performBonkSlam(true);
          p.slamming = false;
        } else if (p.staticCharge >= 100) {
          this.performBonkSlam(false);
        } else {
          // Normal hop landing stays a crisp dodge — no free spam shockwave nuke!
          p.squash = 0.85;
          p.storedCapDmg = 0;
          p.bhopTimer = Math.max(p.bhopTimer, 0.36);
          this.burstParticles(p.x, p.y, p.groundZ + 2, '#fff7ed', 4, 'dot', 75);
        }
      }
    }
  }

  private performBonkSlam(heavy: boolean): void {
    const p = this.player;
    p.squash = heavy ? 0.62 : 0.78;
    p.bonks += 1;
    const radBase = heavy ? 128 : 88;
    const dropBonus = Math.min(0.5, Math.max(0, (this.bonkStartZ - p.groundZ) / 170));
    const radius = radBase * this.getAreaMult() * (1 + dropBonus * 0.25 + this.getTomeLevel('bhs_stroll') * 0.18 + (this.save.metaLevels.jump ?? 0) * 0.06);
    const hanumanMult = 1 + this.getRelicStacks('hanuman_resolve') * 0.35 * this.getArtMult();
    const bhopSlamMult = this.hasArcana('baner_downhill') ? 1 + p.bhopStacks * 0.12 : 1;
    const dmg =
      ((heavy ? 30 : 12) *
        this.getDamageMult() *
        bhopSlamMult *
        (1 + dropBonus + this.getTomeLevel('bhs_stroll') * 0.22 + (this.save.metaLevels.jump ?? 0) * 0.12) +
        p.storedCapDmg) *
      hanumanMult;
    p.storedCapDmg = 0;
    this.bonkStartZ = p.groundZ;
    this.addUltCharge(heavy ? 5.5 : 2);
    if (this.hasArcana('ghop_echo')) this.echoSlamTimer = 0.38;
    if (heavy) this.callbacks.onHaptic?.(25);

    this.shake = Math.max(this.shake, heavy ? 11 : 5);
    if (heavy) this.hitstop = Math.max(this.hitstop, 0.04);
    this.callbacks.onSound?.(heavy ? 'bonk_heavy' : 'bonk');

    // Expanding shockwave ring
    this.addParticle({
      x: p.x,
      y: p.y,
      z: p.groundZ + 3,
      vx: 0,
      vy: 0,
      vz: 0,
      size: radius,
      color: heavy ? '#ff6f9c' : '#fde047',
      life: 0.28,
      maxLife: 0.28,
      shape: 'ring',
      rot: 0,
      rotSpeed: 0,
    });
    this.burstParticles(p.x, p.y, 4, heavy ? '#ffd452' : '#fbcfe8', heavy ? 16 : 9, 'star', 210);
    if (heavy) this.addFloat(p.x, p.y, 42, 'BONK!', '#ff4d8d', 22, true);

    for (const e of this.enemies) {
      const d = Math.hypot(e.x - p.x, e.y - p.y);
      if (d <= radius + e.radius) {
        this.damageEnemy(e, dmg, (e.x - p.x) / (d || 1), (e.y - p.y) / (d || 1), (heavy ? 330 : 190) * this.getKnockbackMult() * hanumanMult, false);
        e.stunTimer = Math.max(e.stunTimer, heavy ? 0.42 : 0.2);
        e.vz = Math.max(e.vz, heavy ? 175 : 100);
      }
    }
    for (const b of this.bosses) {
      const d = Math.hypot(b.x - p.x, b.y - p.y);
      if (d <= radius + b.radius) {
        this.damageBoss(b, dmg * 1.15, false);
      }
    }
    for (const pil of this.pillars) {
      if (pil.state === 'standing' && Math.hypot(pil.x - p.x, pil.y - p.y) <= radius + pil.radius) {
        this.damagePillar(pil, heavy ? dmg * 2.2 : dmg, p.x, p.y);
      }
    }

    // Superman Rocket-Lifting Hero Nova on Slam!
    if (heavy && this.getRelicStacks('superman_mode') > 0 && p.supermanTimer <= 0) {
      p.supermanTimer = 25;
      this.shake = Math.max(this.shake, 16);
      this.screenFlash = 0.55;
      this.screenFlashColor = '#fee2e2';
      this.callbacks.onSound?.('bonk_heavy');
      this.burstParticles(p.x, p.y, 18, '#ef4444', 28, 'confetti', 340);
      this.pushToast('SUPERMAN ROCKET NOVA! 🚀', '#ef4444', '🦸', './assets/cutouts/superman-rocket.jpg');
      for (const e of this.enemies) {
        if (Math.hypot(e.x - p.x, e.y - p.y) < 420) this.damageEnemy(e, 115 * this.getDamageMult(), 0, 0, 420, true);
      }
      for (const b of this.bosses) this.damageBoss(b, 130 * this.getDamageMult(), true);
    }

    // Teal Knit Polo 100% Static Shock Discharge!!
    if (p.staticCharge >= 100) {
      p.staticCharge = 0;
      const hasPolo = this.getRelicStacks('teal_polo') > 0;
      this.screenFlash = 0.5;
      this.screenFlashColor = '#a5f3fc';
      this.shake = Math.max(this.shake, 14);
      this.callbacks.onSound?.('zap');
      this.pushToast(hasPolo ? 'TEAL POLO DISCHARGE! ⚡' : 'STATIC ZAP! ⚡', '#16707c', '⚡', hasPolo ? './assets/cutouts/teal-polo-clutched.png' : undefined);
      if (hasPolo) {
        p.hp = Math.min(p.maxHp, p.hp + Math.round(p.maxHp * 0.05));
      }
      const zapDmg = (hasPolo ? 90 : 48) * this.getDamageMult();
      const targets = this.enemies.filter((e) => Math.hypot(e.x - p.x, e.y - p.y) < 480);
      for (const t of targets.slice(0, hasPolo ? 35 : 14)) {
        this.addArc(p.x, p.y, t.x, t.y, '#22d3ee', 3.5);
        this.damageEnemy(t, zapDmg, 0, 0, 140, true);
      }
      for (const b of this.bosses) {
        this.addArc(p.x, p.y, b.x, b.y, '#67e8f9', 5);
        this.damageBoss(b, zapDmg * 1.25, true);
      }
    }
  }

  private updateProps(dt: number): void {
    const p = this.player;
    for (const pr of this.props) {
      if (pr.cooldown && pr.cooldown > 0) pr.cooldown = Math.max(0, pr.cooldown - dt);
      const d = Math.hypot(p.x - pr.x, p.y - pr.y);
      if (pr.kind === 'jump_pad' && d < pr.radius + p.radius * 0.6 && p.z < p.groundZ + 16 && (!pr.cooldown || pr.cooldown <= 0)) {
        const bounceMult = p.jumpPadFatigue > 0 ? 0.94 : 1.48;
        p.vz = this.getJumpVel() * bounceMult;
        this.bonkStartZ = p.z;
        p.coyoteTimer = 0;
        p.squash = 1.45;
        pr.cooldown = JUMP_PAD_COOLDOWN;
        pr.maxCooldown = JUMP_PAD_COOLDOWN;
        p.jumpPadFatigue = 1.4;
        this.callbacks.onSound?.('jump');
        this.burstParticles(pr.x, pr.y, 4, pr.color, 12, 'star', 190);
        this.addFloat(pr.x, pr.y, 26, bounceMult > 1 ? 'BOING!' : 'HOP', '#d97706', 14, bounceMult > 1);
      } else if (pr.kind === 'escalator' && d < pr.radius && p.z < p.groundZ + 12) {
        p.vx += (pr.dirX ?? 1) * 560 * dt;
        p.vy += (pr.dirY ?? 0) * 560 * dt;
      } else if (pr.kind === 'speed_breaker' && d < pr.radius && p.z < p.groundZ + 8) {
        p.vx *= 1 - Math.min(0.4, dt * 3.5);
        p.vy *= 1 - Math.min(0.4, dt * 3.5);
      } else if (pr.kind === 'nali_mist' && d < pr.radius) {
        // Osho Garden meme: even in nali ki baas, STILL SMILING (+SPD & +DMG)!
        if (p.happyMistTimer <= 0.2) {
          this.addFloat(p.x, p.y, 44, 'STILL SMILING! :D', '#4d7c0f', 12, false);
        }
        p.happyMistTimer = 2.6;
      } else if (pr.kind === 'lantern_glow' && d < pr.radius) {
        // Streets of Europe Warmth Aura: cozy speed, static spark & soft healing!
        p.staticCharge = Math.min(100, p.staticCharge + dt * 14);
        p.killSpeedTimer = Math.max(p.killSpeedTimer, 0.35);
        if (!pr.cooldown || pr.cooldown <= 0) {
          pr.cooldown = 1.6;
          if (p.hp < p.maxHp) {
            p.hp = Math.min(p.maxHp, p.hp + 3);
            this.addFloat(p.x, p.y, 40, '+3 ✨', '#d97706', 11, false);
          }
          this.burstParticles(p.x, p.y, 16, '#fbbf24', 3, 'dot', 65);
        }
      } else if ((pr.kind === 'obstacle' || pr.kind === 'bamboo_pillar') && p.z < 26 && d < pr.radius + p.radius) {
        const pushX = (p.x - pr.x) / (d || 1);
        const pushY = (p.y - pr.y) / (d || 1);
        p.x = pr.x + pushX * (pr.radius + p.radius);
        p.y = pr.y + pushY * (pr.radius + p.radius);
      }
    }
    // Solid destructible pillars also nudge ground player cleanly around them
    for (const pil of this.pillars) {
      if (pil.state !== 'standing') continue;
      const d = Math.hypot(p.x - pil.x, p.y - pil.y);
      if (p.z < pil.height - 8 && d < pil.radius + p.radius) {
        const pushX = (p.x - pil.x) / (d || 1);
        const pushY = (p.y - pil.y) / (d || 1);
        p.x = pil.x + pushX * (pil.radius + p.radius);
        p.y = pil.y + pushY * (pil.radius + p.radius);
      }
    }
  }

  private updateShrines(dt: number): void {
    const p = this.player;
    for (const s of this.shrines) {
      if (this.mode !== 'playing') break;
      s.bob += dt * 2.8;
      if (s.used) continue;
      const shrineZ = this.getGroundHeightAt(s.x, s.y);
      const d = Math.hypot(p.x - s.x, p.y - s.y);
      const inside = d <= s.radius + p.radius * 0.65 && Math.abs(p.z - shrineZ) < 34;

      if (s.kind === 'charge') {
        if (inside) {
          const shrineSpeed =
            (1 + this.getRelicStacks('mandala_blessing') * 0.25 * this.getArtMult()) *
            (this.player.activeSets.includes('ART') ? 1.2 : 1);
          s.progress = Math.min(1, s.progress + (dt * shrineSpeed) / (s.isBossAltar ? 2.7 : 4.2));
          if (this.rng.chance(0.35)) {
            this.addParticle({
              x: s.x + this.rng.range(-s.radius, s.radius),
              y: s.y + this.rng.range(-s.radius, s.radius),
              z: 2,
              vx: 0,
              vy: 0,
              vz: 65,
              size: 5,
              color: s.color,
              life: 0.4,
              maxLife: 0.4,
              shape: 'dot',
              rot: 0,
              rotSpeed: 0,
            });
          }
          if (s.progress >= 1) {
            s.used = true;
            this.callbacks.onSound?.('chest');
            this.burstParticles(s.x, s.y, 14, s.color, 22, 'star', 240);
            if (s.isBossAltar && s.bossUid) {
              const boss = this.bosses.find((b) => b.uid === s.bossUid);
              if (boss) {
                boss.shieldAltarsLeft = Math.max(0, boss.shieldAltarsLeft - 1);
                if (boss.shieldAltarsLeft <= 0) {
                  boss.shielded = false;
                  boss.speechText =
                    boss.id === 'dev'
                      ? 'Hey!! Who muted me?!'
                      : boss.id === 'viral'
                      ? 'Wait cardio? Leg day cancelled?!'
                      : boss.id === 'lantern_baron'
                      ? 'Who dimmed my courtyard?!'
                      : 'NOOO MY SHIELD!!';
                  boss.speechTimer = 3.2;
                  this.shake = 12;
                  this.screenFlash = 0.4;
                  this.screenFlashColor = '#ffe4e6';
                  this.pushToast(`${BOSSES[boss.id].name}'s shield SHATTERED!`, '#ff4d8d', '💥');
                } else {
                  this.pushToast(`${s.label} Altar Done! (${boss.shieldAltarsLeft} left)`, s.color, '🔓');
                }
              }
            } else {
              this.pendingUpgradeRarityBoost = 0.45;
              this.enqueueLevelUp();
              this.pushToast('CHARGE SHRINE! Boosted Roll!', '#ec4899', '✨');
            }
          }
        } else {
          s.progress = Math.max(0, s.progress - dt * 0.12);
        }
      } else if (inside) {
        if (s.kind === 'greed') {
          s.used = true;
          this.cursedLevel += 1;
          p.coins += 22 + this.loopNumber * 10;
          this.spawnPickup('chest', s.x + 28, s.y + 10, 0, '#facc15');
          this.callbacks.onSound?.('coin');
          this.burstParticles(s.x, s.y, 12, '#fde047', 18, 'star', 210);
          this.pushToast('GREED ×2! Difficulty +15% · Chest Dropped!', '#ca8a04', '💎');
        } else if (s.kind === 'curse') {
          s.used = true;
          this.cursedLevel += 1;
          const activeIds = new Set(this.bosses.map((b) => b.id));
          const candidates: BossId[] = ['viral', 'false_infinity', 'lantern_baron', 'exam_boss', 'dev', 'midnight_clock'];
          const alt = candidates.find((id) => !activeIds.has(id)) ?? MAPS[this.mapId].bossId;
          this.spawnBoss(alt, true);
          this.pushToast(`DEV BELL RUNG! ${BOSSES[alt].name} arrived!`, '#e11d48', '🔔');
        } else if (s.kind === 'hot_choc') {
          s.used = true;
          const heal = Math.round(p.maxHp * 0.42 * (p.hasFullBelly ? 1.15 : 1));
          this.healPlayer(heal, '🍫');
          p.hotChocSpeedTimer = 7.5;
          this.callbacks.onSound?.('levelup');
          this.burstParticles(s.x, s.y, 12, '#fef3c7', 16, 'heart', 150);
          this.pushToast('Maskawala Hot Chocolate! +42% HP + Zoomies!', '#7c2d12', '🍫');
        } else if (s.kind === 'tiffin_pod') {
          s.used = true;
          const heal = Math.round(p.maxHp * 0.45 * (p.hasFullBelly ? 1.15 : 1));
          this.healPlayer(heal, '🍱');
          p.coins += 28;
          p.xp += Math.round(p.xpNeed * 0.4);
          this.callbacks.onSound?.('jackpot');
          this.burstParticles(s.x, s.y, 16, '#38bdf8', 24, 'confetti', 220);
          this.pushToast('TIFFIN DROP POD! +HP, +28 Coins & +XP!', '#2563eb', '🍱');
        } else if (s.kind === 'boss_portal') {
          s.used = true;
          this.transitionToNextMap();
          break;
        } else if (s.kind === 'anvil') {
          if (this.anvilGraceTimer <= 0) {
            if (p.coins >= 25) {
              this.activeAnvilUid = s.uid;
              this.setMode('anvil');
            } else {
              this.anvilGraceTimer = 1.6;
              this.addFloat(s.x, s.y, 32, 'Need 25 coins!', '#0284c7', 13, false);
            }
          }
        }
      }
    }

    this.shrines = this.shrines.filter((s) => !s.used);
    this.shrineSpawnTimer -= dt;
    if (this.shrineSpawnTimer <= 0 && this.shrines.filter((s) => !s.isBossAltar).length < 5) {
      this.shrineSpawnTimer = 34;
      const kinds: ShrineKind[] = ['charge', 'greed', 'hot_choc', 'anvil', 'curse'];
      const kind = this.rng.pick(kinds);
      const ang = this.rng.range(0, Math.PI * 2);
      const dist = this.rng.range(360, 680);
      this.spawnShrineAt(kind, p.x + Math.cos(ang) * dist, p.y + Math.sin(ang) * dist);
      this.pushToast(`New ${kind.toUpperCase()} shrine nearby!`, '#7c3aed', '📍');
    }
  }

  upgradeWeaponAtAnvil(weaponId: WeaponId): boolean {
    const owned = this.player.weapons.find((w) => w.id === weaponId);
    if (!owned || this.player.coins < 25) return false;
    this.player.coins -= 25;
    owned.level += 2;
    const s = this.shrines.find((sh) => sh.uid === this.activeAnvilUid);
    if (s) s.used = true;
    this.activeAnvilUid = null;
    this.anvilGraceTimer = 2.0;
    this.callbacks.onSound?.('chest');
    this.pushToast(`${WEAPONS[weaponId].name} +2 TIERS!`, '#0284c7', '🔨');
    this.setMode('playing');
    return true;
  }

  closeAnvil(): void {
    this.activeAnvilUid = null;
    this.anvilGraceTimer = 3.2;
    this.setMode('playing');
  }

  // ---- WEAPONS ----
  private updateWeapons(dt: number): void {
    const p = this.player;
    const atkMult = this.getAttackSpeedMult();
    for (const ow of p.weapons) {
      const def = WEAPONS[ow.id];
      ow.phase += dt * (2.6 + ow.level * 0.25);

      if (ow.id === 'compass_orbit') {
        // Continuous orbiting geometry compasses (evolves -> Golden Ratio Blade Ring!)
        const evolved = Boolean(ow.evolved);
        const lbMult = 1 + (ow.limitBreak ?? 0) * 0.18;
        const count = evolved ? 6 : def.baseCount + Math.floor(ow.level / 2);
        const orbitRad = def.baseRange * this.getAreaMult() + ow.level * 8 + (evolved ? 22 : 0);
        ow.timer -= dt;
        if (ow.timer <= 0) {
          ow.timer = Math.max(0.11, def.baseCooldown * atkMult * (evolved ? 0.78 : 1));
          const dmg = (def.baseDamage + (ow.level - 1) * 7) * this.getDamageMult() * (evolved ? 1.55 : 1) * lbMult;
          for (let i = 0; i < count; i++) {
            const ang = ow.phase * (evolved ? 1.45 : 1) + (i / count) * Math.PI * 2;
            const ix = p.x + Math.cos(ang) * orbitRad;
            const iy = p.y + Math.sin(ang) * orbitRad;
            for (const e of this.enemies) {
              if (Math.hypot(e.x - ix, e.y - iy) < (evolved ? 28 : 22) * this.getAreaMult() + e.radius) {
                this.damageEnemy(e, dmg, Math.cos(ang), Math.sin(ang), def.knockback * this.getKnockbackMult(), evolved, 'compass_orbit');
              }
            }
            for (const b of this.bosses) {
              if (Math.hypot(b.x - ix, b.y - iy) < (evolved ? 30 : 24) * this.getAreaMult() + b.radius) {
                this.damageBoss(b, dmg, evolved, 'compass_orbit');
              }
            }
            for (const pil of this.pillars) {
              if (pil.state === 'standing' && Math.hypot(pil.x - ix, pil.y - iy) < 22 * this.getAreaMult() + pil.radius) {
                this.damagePillar(pil, dmg, ix, iy);
              }
            }
          }
        }
        continue;
      }

      ow.timer -= dt;
      if (ow.timer > 0) continue;
      ow.timer = Math.max(0.16, def.baseCooldown * atkMult * Math.pow(0.94, ow.level - 1));

      if (ow.id === 'chafa_clutch') {
        this.fireClutchVolley(def.baseCount + Math.floor(ow.level / 2));
      } else if (ow.id === 'headphones_bass') {
        this.fireHeadphonesBass(ow.level);
      } else if (ow.id === 'dandiya_twirl') {
        this.fireDandiyaTwirl(ow.level);
      } else if (ow.id === 'lotus_lure') {
        this.fireLotusLure(ow.level);
      } else if (ow.id === 'laadla_stick') {
        this.fireLaadlaStick(ow.level);
      } else if (ow.id === 'superman_rocket') {
        this.fireSupermanRocket(ow.level);
      } else if (ow.id === 'static_arc') {
        this.fireStaticArc(ow.level);
      } else if (ow.id === 'cyclic_ring') {
        this.fireCyclicRing(ow.level);
      } else if (ow.id === 'red_pen_slash') {
        this.fireRedPenSlash(ow.level);
      } else if (ow.id === 'auto_horn') {
        this.fireAutoHorn(ow.level);
      } else if (ow.id === 'chalk_barrage') {
        this.fireChalkBarrage(ow.level);
      } else if (ow.id === 'sine_wave_chalk') {
        this.fireSineWaveChalk(ow.level);
      }
    }
  }

  private getNearestTargets(count: number, maxRange: number): Array<{ x: number; y: number }> {
    const p = this.player;
    return this.getNearestTargetsFrom(p.x, p.y, count, maxRange, true);
  }

  private getNearestTargetsFrom(
    ox: number,
    oy: number,
    count: number,
    maxRange: number,
    fallbackFacing = false
  ): Array<{ x: number; y: number }> {
    const p = this.player;
    const list: Array<{ x: number; y: number; d: number }> = [];
    for (const b of this.bosses) {
      const d = Math.hypot(b.x - ox, b.y - oy);
      if (d <= maxRange * 1.4) list.push({ x: b.x, y: b.y, d: d * 0.7 });
    }
    for (const e of this.enemies) {
      const d = Math.hypot(e.x - ox, e.y - oy);
      if (d <= maxRange) list.push({ x: e.x, y: e.y, d });
    }
    list.sort((a, b) => a.d - b.d);
    if (list.length === 0) {
      if (!fallbackFacing) return [];
      const out: Array<{ x: number; y: number }> = [];
      for (let i = 0; i < count; i++) {
        out.push({ x: p.x + p.facingX * 160, y: p.y + p.facingY * 160 });
      }
      return out;
    }
    const out: Array<{ x: number; y: number }> = [];
    for (let i = 0; i < count; i++) out.push(list[i % list.length]!);
    return out;
  }

  private fireHeadphonesBass(lvl: number): void {
    const p = this.player;
    const ow = p.weapons.find((w) => w.id === 'headphones_bass');
    const evolved = Boolean(ow?.evolved);
    const def = WEAPONS.headphones_bass;
    const rad = (def.baseRange * this.getAreaMult() + lvl * 11) * (evolved ? 1.28 : 1);
    const dmg = (def.baseDamage + (lvl - 1) * 9) * this.getDamageMult() * (evolved ? 1.65 : 1);
    this.callbacks.onSound?.('bass');
    this.shake = Math.max(this.shake, evolved ? 7.5 : 5.5);
    this.addParticle({ x: p.x, y: p.y, z: 10, vx: 0, vy: 0, vz: 0, size: rad, color: evolved ? '#10b981' : '#22d3ee', life: 0.3, maxLife: 0.3, shape: 'ring', rot: 0, rotSpeed: 0 });
    this.addParticle({ x: p.x, y: p.y, z: 12, vx: 0, vy: 0, vz: 0, size: rad * 0.68, color: evolved ? '#06b6d4' : '#334155', life: 0.22, maxLife: 0.22, shape: 'ring', rot: 0, rotSpeed: 0 });
    if (evolved) {
      this.addParticle({ x: p.x, y: p.y, z: 14, vx: 0, vy: 0, vz: 0, size: rad * 0.42, color: '#22d3ee', life: 0.2, maxLife: 0.2, shape: 'ring', rot: 0, rotSpeed: 0 });
    }
    for (const e of this.enemies) {
      const d = Math.hypot(e.x - p.x, e.y - p.y);
      if (d <= rad + e.radius) {
        this.damageEnemy(e, dmg, (e.x - p.x) / (d || 1), (e.y - p.y) / (d || 1), def.knockback * this.getKnockbackMult() * (evolved ? 1.55 : 1), evolved, 'headphones_bass');
      }
    }
    for (const b of this.bosses) {
      if (Math.hypot(b.x - p.x, b.y - p.y) <= rad + b.radius) this.damageBoss(b, dmg, evolved, 'headphones_bass');
    }
  }

  private fireDandiyaTwirl(lvl: number): void {
    const p = this.player;
    const ow = p.weapons.find((w) => w.id === 'dandiya_twirl');
    const evolved = Boolean(ow?.evolved);
    const def = WEAPONS.dandiya_twirl;
    const count = evolved ? 8 : def.baseCount + Math.floor(lvl / 2);
    const dmg = (def.baseDamage + (lvl - 1) * 8) * this.getDamageMult() * (evolved ? 1.6 : 1);
    this.callbacks.onSound?.('clack');
    for (let i = 0; i < count; i++) {
      const ang = this.timeSec * (evolved ? 6.5 : 5) + (i / count) * Math.PI * 2;
      this.projectiles.push({
        uid: this.uidSeq++,
        weaponId: 'dandiya_twirl',
        x: p.x + Math.cos(ang) * (evolved ? 38 : 24),
        y: p.y + Math.sin(ang) * (evolved ? 38 : 24),
        z: p.z + 18,
        vx: Math.cos(ang) * (evolved ? 340 : 280),
        vy: Math.sin(ang) * (evolved ? 340 : 280),
        vz: 0,
        radius: (evolved ? 16 : 14) * Math.min(1.3, this.getAreaMult()),
        damage: dmg,
        life: (evolved ? 0.85 : 0.55) + lvl * 0.05,
        maxLife: (evolved ? 0.85 : 0.55) + lvl * 0.05,
        pierce: evolved ? 14 : 4 + lvl,
        wrapsLeft: this.getTomeLevel('modulo'),
        maxWraps: this.getTomeLevel('modulo'),
        knockback: def.knockback * this.getKnockbackMult(),
        color: evolved ? '#ff6b00' : def.color,
        accent: evolved ? '#fde047' : def.accent,
        label: '╱',
        hitIds: new Set(),
        rot: ang,
        rotSpeed: evolved ? 26 : 18,
        evolved,
      });
    }
  }

  private fireLotusLure(lvl: number): void {
    const p = this.player;
    const ow = p.weapons.find((w) => w.id === 'lotus_lure');
    const evolved = Boolean(ow?.evolved);
    const lbMult = 1 + (ow?.limitBreak ?? 0) * 0.18;
    const def = WEAPONS.lotus_lure;
    const count = evolved ? 2 : 1;
    const tgts = this.getNearestTargets(count, def.baseRange);
    this.callbacks.onSound?.('snap');
    for (let i = 0; i < count; i++) {
      const ang = Math.atan2(tgts[i]!.y - p.y, tgts[i]!.x - p.x) + (count > 1 ? (i === 0 ? -0.25 : 0.25) : 0);
      this.projectiles.push({
        uid: this.uidSeq++,
        weaponId: 'lotus_lure',
        x: p.x,
        y: p.y,
        z: p.z + 16,
        vx: Math.cos(ang) * (evolved ? 235 : 210),
        vy: Math.sin(ang) * (evolved ? 235 : 210),
        vz: 0,
        radius: (evolved ? 30 : 22) * this.getAreaMult(),
        damage: (def.baseDamage + (lvl - 1) * 9) * this.getDamageMult() * (evolved ? 1.55 : 1) * lbMult,
        life: evolved ? 2.8 : 2.3,
        maxLife: evolved ? 2.8 : 2.3,
        pierce: (evolved ? 28 : 18) + lvl * 4,
        wrapsLeft: this.getTomeLevel('modulo') + (this.hasArcana('proof_by_vibes') ? 2 : 0),
        maxWraps: this.getTomeLevel('modulo') + (this.hasArcana('proof_by_vibes') ? 2 : 0),
        knockback: def.knockback,
        color: evolved ? '#ec4899' : def.color,
        accent: evolved ? '#fbcfe8' : def.accent,
        cutout: def.cutout,
        pullVortex: true,
        hitIds: new Set(),
        rot: 0,
        rotSpeed: evolved ? 5 : 3,
        homing: ow?.unionId === 'rescue_bouquet' ? 4.2 : 0,
        evolved,
      });
    }
  }

  private fireLaadlaStick(lvl: number): void {
    const p = this.player;
    const ow = p.weapons.find((w) => w.id === 'laadla_stick');
    const evolved = Boolean(ow?.evolved);
    const lbMult = 1 + (ow?.limitBreak ?? 0) * 0.18;
    const def = WEAPONS.laadla_stick;
    const count = evolved ? 3 : 1;
    const tgt = this.getNearestTargets(1, def.baseRange)[0]!;
    const baseAng = Math.atan2(tgt.y - p.y, tgt.x - p.x);
    this.callbacks.onSound?.('plop');
    this.addFloat(p.x, p.y, 44, this.rng.chance(0.4) ? 'MEOW!' : 'GHOP!', '#b45309', 13, evolved);
    for (let i = 0; i < count; i++) {
      const ang = baseAng + (count > 1 ? (i - 1) * 0.22 : 0);
      this.projectiles.push({
        uid: this.uidSeq++,
        weaponId: 'laadla_stick',
        x: p.x,
        y: p.y,
        z: p.z + 16,
        vx: Math.cos(ang) * (evolved ? 410 : 350),
        vy: Math.sin(ang) * (evolved ? 410 : 350),
        vz: 0,
        radius: (evolved ? 21 : 17) * this.getAreaMult(),
        damage: (def.baseDamage + (lvl - 1) * 10) * this.getDamageMult() * (evolved ? 1.55 : 1) * lbMult,
        life: evolved ? 1.15 : 0.9,
        maxLife: evolved ? 1.15 : 0.9,
        pierce: (evolved ? 8 : 3) + lvl,
        wrapsLeft: this.getTomeLevel('modulo'),
        maxWraps: this.getTomeLevel('modulo'),
        knockback: def.knockback * this.getKnockbackMult() * (evolved ? 1.35 : 1),
        color: evolved ? '#b45309' : def.color,
        accent: evolved ? '#fde68a' : def.accent,
        label: ow?.unionId === 'meow_missile' ? '🚀' : 'GHOP',
        aoeRadius: ow?.unionId === 'meow_missile' ? 110 * this.getAreaMult() : undefined,
        latch: true,
        hitIds: new Set(),
        rot: ang,
        rotSpeed: 10,
        evolved,
      });
    }
  }

  private fireSupermanRocket(lvl: number): void {
    const p = this.player;
    const ow = p.weapons.find((w) => w.id === 'superman_rocket');
    const evolved = Boolean(ow?.evolved);
    const lbMult = 1 + (ow?.limitBreak ?? 0) * 0.18;
    const def = WEAPONS.superman_rocket;
    const count = (evolved ? 3 : 1) + Math.floor(lvl / 3);
    const tgts = this.getNearestTargets(count, def.baseRange);
    this.callbacks.onSound?.('bonk_heavy');
    for (let i = 0; i < count; i++) {
      const ang = Math.atan2(tgts[i]!.y - p.y, tgts[i]!.x - p.x) + (count > 1 ? (i - (count - 1) / 2) * 0.16 : 0);
      this.projectiles.push({
        uid: this.uidSeq++,
        weaponId: 'superman_rocket',
        x: p.x,
        y: p.y,
        z: p.z + 20,
        vx: Math.cos(ang) * (evolved ? 490 : 440),
        vy: Math.sin(ang) * (evolved ? 490 : 440),
        vz: 0,
        radius: (evolved ? 25 : 20) * this.getAreaMult(),
        damage: (def.baseDamage + (lvl - 1) * 16) * this.getDamageMult() * (evolved ? 1.5 : 1) * lbMult,
        life: 1.65,
        maxLife: 1.65,
        pierce: evolved ? 4 : 2,
        wrapsLeft: this.getTomeLevel('modulo'),
        maxWraps: this.getTomeLevel('modulo'),
        knockback: def.knockback * this.getKnockbackMult(),
        color: '#ef4444',
        accent: evolved ? '#fde047' : '#ffffff',
        label: '🚀',
        aoeRadius: (evolved ? 155 : 96) * this.getAreaMult(),
        hitIds: new Set(),
        rot: ang,
        rotSpeed: 0,
        evolved,
      });
    }
  }

  private fireClutchVolley(count: number): void {
    const p = this.player;
    const ow = p.weapons.find((w) => w.id === 'chafa_clutch');
    const lvl = ow?.level ?? 1;
    const evolved = Boolean(ow?.evolved);
    const total = evolved ? Math.max(7, count + 4) : count;
    const def = WEAPONS.chafa_clutch;
    const targets = this.getNearestTargets(total, def.baseRange * this.getAreaMult() * (evolved ? 1.4 : 1));
    this.callbacks.onSound?.('snap');
    for (let i = 0; i < total; i++) {
      const t = targets[i]!;
      const ang = Math.atan2(t.y - p.y, t.x - p.x) + (total > 1 ? (i - (total - 1) / 2) * (evolved ? 0.22 : 0.14) : 0);
      const speed = evolved ? 490 : 420;
      this.projectiles.push({
        uid: this.uidSeq++,
        weaponId: 'chafa_clutch',
        x: p.x,
        y: p.y,
        z: p.z + 18,
        vx: Math.cos(ang) * speed,
        vy: Math.sin(ang) * speed,
        vz: 0,
        radius: (evolved ? 16 : 13) * Math.min(1.3, this.getAreaMult()),
        damage: (def.baseDamage + (lvl - 1) * 7) * this.getDamageMult() * (evolved ? 1.55 : 1),
        life: evolved ? 1.9 : 1.5,
        maxLife: evolved ? 1.9 : 1.5,
        pierce: (evolved ? 5 : 1) + Math.floor(lvl / 3),
        wrapsLeft: this.getTomeLevel('modulo') + (evolved ? 1 : 0),
        maxWraps: this.getTomeLevel('modulo') + (evolved ? 1 : 0),
        knockback: def.knockback * this.getKnockbackMult(),
        color: evolved ? '#ff2e88' : def.color,
        accent: evolved ? '#fbbf24' : def.accent,
        cutout: def.cutout,
        latch: true,
        hitIds: new Set(),
        rot: ang,
        rotSpeed: evolved ? 15 : 9,
        homing: this.getRelicStacks('eigen_arrow') * 2.8 + (evolved ? 3.8 : 0),
        evolved,
      });
    }
  }

  private fireStaticArc(lvl: number): void {
    const p = this.player;
    const ow = p.weapons.find((w) => w.id === 'static_arc');
    const evolved = Boolean(ow?.evolved);
    const def = WEAPONS.static_arc;
    const range = def.baseRange * (1 + this.getTomeLevel('tome_induction') * 0.22) * this.getAreaMult() * (evolved ? 1.4 : 1);
    const bounces = (evolved ? 10 : 2 + Math.floor(lvl / 2)) + this.getTomeLevel('tome_induction') + (p.hasHoldMyHand ? 2 : 0);
    const dmg = (def.baseDamage + (lvl - 1) * 8) * this.getDamageMult() * (p.hasHoldMyHand ? 1.35 : 1) * (evolved ? 1.55 : 1);
    const visited = new Set<number>();
    let curX = p.x;
    let curY = p.y;
    let struckAny = false;

    for (let i = 0; i < bounces; i++) {
      let bestE: EnemyEntity | null = null;
      let bestD = range;
      for (const e of this.enemies) {
        if (visited.has(e.uid)) continue;
        const d = Math.hypot(e.x - curX, e.y - curY);
        if (d < bestD) {
          bestD = d;
          bestE = e;
        }
      }
      if (bestE) {
        visited.add(bestE.uid);
        this.addArc(curX, curY, bestE.x, bestE.y, evolved ? '#06b6d4' : p.hasHoldMyHand ? '#fb7185' : '#22d3ee', evolved ? 3.8 : p.hasHoldMyHand ? 3.4 : 2.8, Math.max(p.z, bestE.z) + 14);
        this.damageEnemy(bestE, dmg, (bestE.x - curX) / (bestD || 1), (bestE.y - curY) / (bestD || 1), def.knockback * this.getKnockbackMult(), evolved, 'static_arc');
        curX = bestE.x;
        curY = bestE.y;
        struckAny = true;
      } else {
        const b = this.bosses.find((bo) => !visited.has(bo.uid) && Math.hypot(bo.x - curX, bo.y - curY) < range * 1.2);
        if (b) {
          visited.add(b.uid);
          this.addArc(curX, curY, b.x, b.y, evolved ? '#f472b6' : p.hasHoldMyHand ? '#fb7185' : '#67e8f9', evolved ? 6 : 4.5, Math.max(p.z, b.z) + 18);
          this.damageBoss(b, dmg, evolved, 'static_arc');
          curX = b.x;
          curY = b.y;
          struckAny = true;
        }
        break;
      }
    }
    if (struckAny) {
      this.callbacks.onSound?.('zap');
      if (evolved && p.hp < p.maxHp) p.hp = Math.min(p.maxHp, p.hp + 2);
    }
  }

  private fireCyclicRing(lvl: number): void {
    const p = this.player;
    const ow = p.weapons.find((w) => w.id === 'cyclic_ring');
    const evolved = Boolean(ow?.evolved);
    const def = WEAPONS.cyclic_ring;
    const count = (def.baseCount + Math.floor(lvl / 2)) + (evolved ? 2 : 0);
    const wraps = evolved ? 6 : 1 + this.getWrapBonus() + Math.floor(lvl / 3);
    const labels = evolved ? ['ℤ∞', 'MOD', '∞!', 'ℤ+'] : ['ℤ', '-1', '0', '+1', '∞', 'mod'];
    for (let i = 0; i < count; i++) {
      const ang = (i / count) * Math.PI * 2 + this.timeSec * 0.9;
      this.projectiles.push({
        uid: this.uidSeq++,
        weaponId: 'cyclic_ring',
        x: p.x,
        y: p.y,
        z: p.z + 18,
        vx: Math.cos(ang) * (evolved ? 380 : 330),
        vy: Math.sin(ang) * (evolved ? 380 : 330),
        vz: 0,
        radius: (evolved ? 15 : 13) * Math.min(1.28, this.getAreaMult()),
        damage: (def.baseDamage + (lvl - 1) * 9) * this.getDamageMult() * (evolved ? 1.55 : 1),
        life: 2.8 + wraps * 0.55,
        maxLife: 2.8 + wraps * 0.55,
        pierce: (evolved ? 6 : 2) + Math.floor(lvl / 2),
        wrapsLeft: wraps,
        maxWraps: wraps,
        knockback: def.knockback * this.getKnockbackMult(),
        color: evolved ? '#7c3aed' : def.color,
        accent: evolved ? '#c084fc' : def.accent,
        label: labels[(i + lvl) % labels.length],
        hitIds: new Set(),
        rot: 0,
        rotSpeed: evolved ? 12 : 6,
        homing: this.getRelicStacks('eigen_arrow') * 2.2 + (evolved ? 1.4 : 0),
        evolved,
        wrapExplode: evolved,
      });
    }
  }

  private fireRedPenSlash(lvl: number): void {
    const p = this.player;
    const ow = p.weapons.find((w) => w.id === 'red_pen_slash');
    const evolved = Boolean(ow?.evolved);
    const def = WEAPONS.red_pen_slash;
    const targets = this.getNearestTargets(1, def.baseRange);
    const baseAng = Math.atan2(targets[0]!.y - p.y, targets[0]!.x - p.x);
    const lanes = evolved ? 5 : 1 + Math.floor(lvl / 2);
    const wraps = this.getWrapBonus() + (evolved ? 1 : 0);
    this.callbacks.onSound?.('snap');
    for (let i = 0; i < lanes; i++) {
      const offset = (i - (lanes - 1) / 2) * (evolved ? 0.16 : 0.14);
      const ang = baseAng + offset;
      this.projectiles.push({
        uid: this.uidSeq++,
        weaponId: 'red_pen_slash',
        x: p.x,
        y: p.y,
        z: p.z + 16,
        vx: Math.cos(ang) * (evolved ? 680 : 610),
        vy: Math.sin(ang) * (evolved ? 680 : 610),
        vz: 0,
        radius: (evolved ? 13 : 11) * Math.min(1.28, this.getAreaMult()),
        damage: (def.baseDamage + (lvl - 1) * 11) * this.getDamageMult() * (evolved ? 1.55 : 1),
        life: evolved ? 2.4 : 2.0,
        maxLife: evolved ? 2.4 : 2.0,
        pierce: (evolved ? 18 : 8) + lvl * 2,
        wrapsLeft: wraps,
        maxWraps: wraps,
        knockback: def.knockback * this.getKnockbackMult(),
        color: evolved ? '#dc2626' : def.color,
        accent: evolved ? '#fbbf24' : def.accent,
        label: evolved ? '100' : i % 2 === 0 ? '✓' : '✗',
        hitIds: new Set(),
        rot: ang,
        rotSpeed: 0,
        isCrit: evolved,
        evolved,
      });
    }
  }

  private fireAutoHorn(lvl: number): void {
    const p = this.player;
    const ow = p.weapons.find((w) => w.id === 'auto_horn');
    const evolved = Boolean(ow?.evolved);
    const lbMult = 1 + (ow?.limitBreak ?? 0) * 0.18;
    const def = WEAPONS.auto_horn;
    const rad = (def.baseRange * this.getAreaMult() + lvl * 12) * (evolved ? 1.4 : 1);
    const dmg = (def.baseDamage + (lvl - 1) * 10) * this.getDamageMult() * (evolved ? 1.55 : 1) * lbMult;
    this.callbacks.onSound?.('horn');
    this.shake = Math.max(this.shake, evolved ? 8 : 4.5);
    this.addParticle({ x: p.x, y: p.y, z: p.groundZ + 10, vx: 0, vy: 0, vz: 0, size: rad, color: '#facc15', life: 0.25, maxLife: 0.25, shape: 'ring', rot: 0, rotSpeed: 0 });
    if (evolved) {
      this.addParticle({ x: p.x, y: p.y, z: p.groundZ + 12, vx: 0, vy: 0, vz: 0, size: rad * 0.72, color: '#16a34a', life: 0.3, maxLife: 0.3, shape: 'ring', rot: 0, rotSpeed: 0 });
    }
    this.addFloat(p.x, p.y, 44, evolved ? 'PEEP!!' : 'PEEP!', '#15803d', evolved ? 20 : 16, true);
    for (const e of this.enemies) {
      const d = Math.hypot(e.x - p.x, e.y - p.y);
      if (d <= rad + e.radius) {
        this.damageEnemy(e, dmg, (e.x - p.x) / (d || 1), (e.y - p.y) / (d || 1), def.knockback * this.getKnockbackMult() * (evolved ? 1.35 : 1), evolved, 'auto_horn');
        e.stunTimer = Math.max(e.stunTimer, evolved ? 0.7 : 0.35);
      }
    }
    for (const b of this.bosses) {
      if (Math.hypot(b.x - p.x, b.y - p.y) <= rad + b.radius) {
        this.damageBoss(b, dmg, evolved, 'auto_horn');
      }
    }
  }

  private fireChalkBarrage(lvl: number): void {
    const p = this.player;
    const ow = p.weapons.find((w) => w.id === 'chalk_barrage');
    const evolved = Boolean(ow?.evolved);
    const lbMult = 1 + (ow?.limitBreak ?? 0) * 0.18;
    const def = WEAPONS.chalk_barrage;
    const count = (evolved ? 4 : 1) + Math.floor(lvl / 2);
    const targets = this.getNearestTargets(count, def.baseRange * this.getAreaMult());
    for (let i = 0; i < count; i++) {
      const t = targets[i]!;
      const flight = 0.65;
      const startZ = p.z + 24;
      const targetZ = this.getGroundHeightAt(t.x, t.y);
      const g = 1200;
      const vz = (targetZ - startZ + 0.5 * g * flight * flight) / flight;
      this.projectiles.push({
        uid: this.uidSeq++,
        weaponId: 'chalk_barrage',
        x: p.x,
        y: p.y,
        z: startZ,
        vx: (t.x - p.x) / flight,
        vy: (t.y - p.y) / flight,
        vz,
        radius: (evolved ? 22 : 16) * this.getAreaMult(),
        damage: (def.baseDamage + (lvl - 1) * 12) * this.getDamageMult() * (evolved ? 1.45 : 1) * lbMult,
        life: 1.4,
        maxLife: 1.4,
        pierce: 99,
        wrapsLeft: 0,
        maxWraps: 0,
        knockback: def.knockback * this.getKnockbackMult(),
        color: evolved ? '#db2777' : def.color,
        accent: def.accent,
        label: '∎',
        hitIds: new Set(),
        rot: 0,
        rotSpeed: 8,
        arcGravity: g,
        aoeRadius: (evolved ? 115 : 72) * this.getAreaMult() + lvl * 6,
        evolved,
      });
    }
  }

  private fireSineWaveChalk(lvl: number): void {
    const p = this.player;
    const ow = p.weapons.find((w) => w.id === 'sine_wave_chalk');
    const evolved = Boolean(ow?.evolved);
    const lbMult = 1 + (ow?.limitBreak ?? 0) * 0.18;
    const def = WEAPONS.sine_wave_chalk;
    const targets = this.getNearestTargets(1, def.baseRange);
    const ang = Math.atan2(targets[0]!.y - p.y, targets[0]!.x - p.x);
    const waves = (evolved ? 4 : 1) + Math.floor(lvl / 3);
    const wraps = this.getTomeLevel('modulo') + (this.hasArcana('proof_by_vibes') ? 2 : 0) + (evolved ? 2 : 0);
    this.callbacks.onSound?.('zap');
    for (let i = 0; i < waves; i++) {
      const a = ang + (i / waves) * Math.PI * 2;
      this.projectiles.push({
        uid: this.uidSeq++,
        weaponId: 'sine_wave_chalk',
        x: p.x,
        y: p.y,
        z: p.z + 16,
        vx: Math.cos(a) * (evolved ? 430 : 390),
        vy: Math.sin(a) * (evolved ? 430 : 390),
        vz: 0,
        radius: (evolved ? 21 : 18) * this.getAreaMult(),
        damage: (def.baseDamage + (lvl - 1) * 10) * this.getDamageMult() * (evolved ? 1.5 : 1) * lbMult,
        life: evolved ? 2.1 : 1.15,
        maxLife: evolved ? 2.1 : 1.15,
        pierce: (evolved ? 14 : 6) + lvl,
        wrapsLeft: wraps,
        maxWraps: wraps,
        knockback: def.knockback * this.getKnockbackMult(),
        color: evolved ? '#059669' : def.color,
        accent: def.accent,
        label: '∿',
        hitIds: new Set(),
        rot: a,
        rotSpeed: 0,
        waveAmp: 170 + lvl * 18,
        wrapExplode: ow?.unionId === 'fourier_harmony',
        evolved,
      });
    }
  }

  // ---- PROJECTILES (with TRUE Cyclic Screen-Wrap!) ----
  private updateProjectiles(dt: number): void {
    const p = this.player;
    // Normalize wrap extents on huge desktop monitors while preserving exact phone edge wraps!
    const halfW = Math.min(520, Math.max(180, this.viewW / 2 - 8));
    const halfH = Math.min(440, Math.max(220, this.viewH / 2 - 8));
    const kept: ProjectileEntity[] = [];

    for (const pr of this.projectiles) {
      pr.life -= dt;
      if (pr.life <= 0) continue;

      if (pr.arcGravity) {
        pr.vz -= pr.arcGravity * dt;
        pr.z += pr.vz * dt;
        pr.x += pr.vx * dt;
        pr.y += pr.vy * dt;
        pr.rot += pr.rotSpeed * dt;
        const deckZ = this.getGroundHeightAt(pr.x, pr.y);
        if (pr.z <= deckZ) {
          // Chalk Q.E.D. crater impact right on the deck/ground!
          const rad = pr.aoeRadius ?? 72;
          this.addParticle({ x: pr.x, y: pr.y, z: deckZ + 2, vx: 0, vy: 0, vz: 0, size: rad, color: pr.color, life: 0.28, maxLife: 0.28, shape: 'ring', rot: 0, rotSpeed: 0 });
          this.burstParticles(pr.x, pr.y, deckZ + 4, '#fff7fb', 10, 'square', 160);
          for (const e of this.enemies) {
            const d = Math.hypot(e.x - pr.x, e.y - pr.y);
            if (d <= rad + e.radius) {
              this.damageEnemy(e, pr.damage, (e.x - pr.x) / (d || 1), (e.y - pr.y) / (d || 1), pr.knockback, false, pr.weaponId);
              e.stunTimer = Math.max(e.stunTimer, 0.35);
            }
          }
          for (const b of this.bosses) {
            if (Math.hypot(b.x - pr.x, b.y - pr.y) <= rad + b.radius) this.damageBoss(b, pr.damage, false, pr.weaponId);
          }
          for (const pil of this.pillars) {
            if (pil.state === 'standing' && Math.hypot(pil.x - pr.x, pil.y - pr.y) <= rad + pil.radius) {
              this.damagePillar(pil, pr.damage, pr.x, pr.y);
            }
          }
          continue;
        }
        kept.push(pr);
        continue;
      }

      if (pr.homing && pr.homing > 0 && !pr.fromEnemy) {
        const tgt = this.getNearestTargetsFrom(pr.x, pr.y, 1, 380, false)[0];
        if (tgt) {
          const sp = Math.hypot(pr.vx, pr.vy) || 320;
          const desired = Math.atan2(tgt.y - pr.y, tgt.x - pr.x);
          const cur = Math.atan2(pr.vy, pr.vx);
          let diff = desired - cur;
          while (diff > Math.PI) diff -= Math.PI * 2;
          while (diff < -Math.PI) diff += Math.PI * 2;
          const next = cur + diff * Math.min(1, pr.homing * dt);
          pr.vx = Math.cos(next) * sp;
          pr.vy = Math.sin(next) * sp;
        }
      }

      if (pr.waveAmp) {
        const perp = Math.atan2(pr.vy, pr.vx) + Math.PI / 2;
        const osc = Math.sin((pr.maxLife - pr.life) * 22) * pr.waveAmp;
        pr.x += (pr.vx + Math.cos(perp) * osc) * dt;
        pr.y += (pr.vy + Math.sin(perp) * osc) * dt;
      } else {
        pr.x += pr.vx * dt;
        pr.y += pr.vy * dt;
      }
      pr.rot += pr.rotSpeed * dt;

      // TRUE INFINITY: Cyclic Integer Screen-Edge Wrap!
      if (!pr.fromEnemy && pr.wrapsLeft > 0) {
        let wrapped = false;
        if (pr.x < this.camX - halfW) {
          pr.x = this.camX + halfW;
          wrapped = true;
        } else if (pr.x > this.camX + halfW) {
          pr.x = this.camX - halfW;
          wrapped = true;
        }
        if (pr.y < this.camY - halfH) {
          pr.y = this.camY + halfH;
          wrapped = true;
        } else if (pr.y > this.camY + halfH) {
          pr.y = this.camY - halfH;
          wrapped = true;
        }
        if (wrapped) {
          pr.wrapsLeft -= 1;
          pr.hitIds.clear();
          pr.damage *= 1.18; // Wrapping boosts power!
          p.wraps += 1;
          this.wrapPulseTimer = 0.25;
          this.callbacks.onSound?.('wrap');
          this.burstParticles(pr.x, pr.y, pr.z, '#a78bfa', pr.wrapExplode ? 12 : 5, 'square', pr.wrapExplode ? 160 : 90);
          if (pr.wrapExplode) {
            this.addParticle({ x: pr.x, y: pr.y, z: pr.z, vx: 0, vy: 0, vz: 0, size: 115, color: '#c084fc', life: 0.28, maxLife: 0.28, shape: 'ring', rot: 0, rotSpeed: 0 });
            for (const o of this.enemies) {
              if (Math.hypot(o.x - pr.x, o.y - pr.y) < 115) {
                this.damageEnemy(o, pr.damage * 0.75, 0, 0, 140, true, pr.weaponId);
              }
            }
            for (const b of this.bosses) {
              if (Math.hypot(b.x - pr.x, b.y - pr.y) < 115 + b.radius) {
                this.damageBoss(b, pr.damage * 0.75, true, pr.weaponId);
              }
            }
            for (const pil of this.pillars) {
              if (pil.state === 'standing' && Math.hypot(pil.x - pr.x, pil.y - pr.y) < 115 + pil.radius) {
                this.damagePillar(pil, pr.damage * 0.75, pr.x, pr.y);
              }
            }
          }
          if (pr.wrapsLeft === 0) {
            this.addFloat(pr.x, pr.y, 20, 'mod∞', '#7c3aed', 11, false);
          }
        }
      }

      if (pr.fromEnemy) {
        if (Math.abs(p.z - pr.z) < 34 && Math.hypot(pr.x - p.x, pr.y - p.y) < pr.radius + p.radius * 0.72) {
          this.damagePlayer(pr.damage);
          continue;
        }
        kept.push(pr);
        continue;
      }

      let alive = true;
      if (pr.pullVortex) {
        // Deep-Water Lotus gently drags nearby enemies into its blooming petals!
        for (const e of this.enemies) {
          const dd = Math.hypot(pr.x - e.x, pr.y - e.y);
          if (dd < 155 && dd > 8) {
            e.x += ((pr.x - e.x) / dd) * 135 * dt;
            e.y += ((pr.y - e.y) / dd) * 135 * dt;
          }
        }
      }
      for (const e of this.enemies) {
        if (pr.hitIds.has(e.uid)) continue;
        if (Math.hypot(e.x - pr.x, e.y - pr.y) < pr.radius + e.radius) {
          pr.hitIds.add(e.uid);
          const sp = Math.hypot(pr.vx, pr.vy) || 1;
          this.damageEnemy(e, pr.damage, pr.vx / sp, pr.vy / sp, pr.knockback, false, pr.weaponId);
          if (pr.latch) e.latchedTimer = Math.max(e.latchedTimer, 0.75);
          if (pr.aoeRadius && !pr.arcGravity) {
            this.burstParticles(pr.x, pr.y, pr.z, '#ef4444', 18, 'confetti', 240);
            this.addParticle({ x: pr.x, y: pr.y, z: pr.z, vx: 0, vy: 0, vz: 0, size: pr.aoeRadius, color: '#ef4444', life: 0.25, maxLife: 0.25, shape: 'ring', rot: 0, rotSpeed: 0 });
            for (const o of this.enemies) {
              if (o.uid !== e.uid && Math.hypot(o.x - pr.x, o.y - pr.y) < pr.aoeRadius) {
                this.damageEnemy(o, pr.damage * 0.75, 0, 0, pr.knockback * 0.6, false, pr.weaponId);
              }
            }
            for (const b of this.bosses) {
              if (Math.hypot(b.x - pr.x, b.y - pr.y) < pr.aoeRadius + b.radius) {
                this.damageBoss(b, pr.damage * 0.75, false, pr.weaponId);
              }
            }
            for (const pil of this.pillars) {
              if (pil.state === 'standing' && Math.hypot(pil.x - pr.x, pil.y - pr.y) < pr.aoeRadius + pil.radius) {
                this.damagePillar(pil, pr.damage * 0.75, pr.x, pr.y);
              }
            }
          }
          pr.pierce -= 1;
          if (pr.pierce <= 0) {
            alive = false;
            break;
          }
        }
      }
      if (alive) {
        for (const pil of this.pillars) {
          if (pil.state !== 'standing' || pr.hitIds.has(pil.uid)) continue;
          if (Math.hypot(pil.x - pr.x, pil.y - pr.y) < pr.radius + pil.radius) {
            pr.hitIds.add(pil.uid);
            this.damagePillar(pil, pr.damage, pr.x, pr.y);
            this.addUltCharge(1.2);
            pr.pierce -= 1;
            if (pr.pierce <= 0) {
              alive = false;
              break;
            }
          }
        }
      }
      if (alive) {
        for (const b of this.bosses) {
          if (pr.hitIds.has(b.uid)) continue;
          if (Math.hypot(b.x - pr.x, b.y - pr.y) < pr.radius + b.radius) {
            pr.hitIds.add(b.uid);
            this.damageBoss(b, pr.damage, false, pr.weaponId);
            pr.pierce -= 1;
            if (pr.pierce <= 0) {
              alive = false;
              break;
            }
          }
        }
      }
      if (alive) kept.push(pr);
    }

    this.projectiles = kept;
  }

  // ---- WAVE DIRECTOR & BOSSES ----
  private updateWaveDirector(dt: number): void {
    const map = MAPS[this.mapId];
    this.eliteSpawnCooldown = Math.max(0, this.eliteSpawnCooldown - dt);
    this.spawnTimer -= dt;
    if (this.spawnTimer <= 0 && this.enemies.length < MAX_ENEMIES) {
      const rate = Math.max(0.18, 0.86 / Math.sqrt(this.difficultyMult));
      this.spawnTimer = rate;
      const batch = Math.min(8, 2 + Math.floor(this.difficultyMult * 1.15));
      const maxActiveElites = 3 + Math.min(3, this.loopNumber);
      let activeElites = this.enemies.reduce((n, e) => n + (e.elite ? 1 : 0), 0);

      for (let i = 0; i < batch && this.enemies.length < MAX_ENEMIES; i++) {
        const pool = map.enemyPool
          .map((id) => ENEMIES[id])
          .filter((d) => this.timeSec >= d.minTime);
        const totalW = pool.reduce((s, d) => s + d.weight, 0) || 1;
        let roll = this.rng.range(0, totalW);
        let picked = pool[0] ?? ENEMIES.missed_homework;
        for (const d of pool) {
          roll -= d.weight;
          if (roll <= 0) {
            picked = d;
            break;
          }
        }
        const ang = this.rng.range(0, Math.PI * 2);
        const dist = Math.max(this.viewW, this.viewH) * 0.56 + this.rng.range(35, 110);
        const canElite =
          this.timeSec >= 55 &&
          this.eliteSpawnCooldown <= 0 &&
          activeElites < maxActiveElites;
        const elite = canElite && this.rng.chance(0.28 + this.cursedLevel * 0.05);
        if (elite) {
          activeElites += 1;
          this.eliteSpawnCooldown = Math.max(11, 20 - this.cursedLevel * 1.2);
        }
        this.spawnEnemy(picked.id, this.player.x + Math.cos(ang) * dist, this.player.y + Math.sin(ang) * dist, elite);
      }
    }

    if (this.timeSec >= this.nextBossTime && this.bosses.length < 2) {
      this.bossesSpawnedCount += 1;
      const bossOrder: BossId[] = [MAPS[this.mapId].bossId, 'dev', 'viral', 'false_infinity', 'lantern_baron', 'exam_boss', 'midnight_clock'];
      let bId = this.bossesSpawnedCount === 1 ? MAPS[this.mapId].bossId : bossOrder[(this.bossesSpawnedCount - 1) % bossOrder.length]!;
      if (this.bossesSpawnedCount === 3 || this.timeSec >= 290) {
        if (!this.bossesKilled.includes('midnight_clock')) bId = 'midnight_clock';
      }
      this.spawnBoss(bId, false);
      this.nextBossTime = this.timeSec + Math.max(75, 115 - this.loopNumber * 6);
    }
  }

  private spawnEnemy(id: EnemyId, x: number, y: number, elite = false): EnemyEntity {
    const def = ENEMIES[id];
    const diff = DIFFICULTIES[this.save.difficulty ?? 'normal'];
    const timeMin = this.timeSec / 60;
    const overtimeHp = Math.pow(1.42, Math.max(0, timeMin - 0.45));
    const hpScale = Math.pow(this.difficultyMult, 1.56) * overtimeHp * (elite ? 4.8 : 1.65) * diff.hp * (this.save.modifiers?.inverse ? 1.45 : 1);
    const speedScale = 1 + Math.min(2.2, (this.difficultyMult - 1) * 0.22 + timeMin * 0.22);
    const e: EnemyEntity = {
      uid: this.uidSeq++,
      id,
      x: Math.max(-HALF_WORLD + 30, Math.min(HALF_WORLD - 30, x)),
      y: Math.max(-HALF_WORLD + 30, Math.min(HALF_WORLD - 30, y)),
      z: 0,
      groundZ: this.getGroundHeightAt(x, y),
      vx: 0,
      vy: 0,
      vz: 0,
      hp: Math.round(def.hp * hpScale),
      maxHp: Math.round(def.hp * hpScale),
      radius: elite ? def.radius * 1.28 : def.radius,
      speed: def.speed * speedScale * (elite ? 1.18 : 1) * diff.speed,
      damage: Math.round(def.damage * (1 + (this.difficultyMult - 1) * 0.54 + timeMin * 0.22) * diff.dmg),
      xp: def.xp * (elite ? 3 : 1),
      coins: def.coins * (elite ? 3 : 1),
      flash: 0,
      latchedTimer: 0,
      stunTimer: 0,
      stateTimer: this.rng.range(1.2, 3.0),
      chargeDirX: 0,
      chargeDirY: 0,
      charging: false,
      telegraph: 0,
      phase: this.rng.range(0, Math.PI * 2),
      elite,
      splitDone: false,
    };
    this.enemies.push(e);
    this.callbacks.onDiscovery?.('enemy', id);
    return e;
  }

  spawnBoss(id: BossId, cursed: boolean): BossEntity {
    const def = BOSSES[id];
    const ang = this.rng.range(0, Math.PI * 2);
    const x = Math.max(-HALF_WORLD + 220, Math.min(HALF_WORLD - 220, this.player.x + Math.cos(ang) * 320));
    const y = Math.max(-HALF_WORLD + 220, Math.min(HALF_WORLD - 220, this.player.y + Math.sin(ang) * 320));
    const diff = DIFFICULTIES[this.save.difficulty ?? 'normal'];
    const overtimeBossHp = Math.pow(1.36, Math.max(0, this.timeSec / 60 - 0.5));
    const hp = Math.round(def.hp * (1.1 + Math.pow(this.difficultyMult, 1.38) * 0.78) * overtimeBossHp * (cursed ? 0.95 : 1) * diff.hp);
    const roasts =
      id === 'dev' && this.save.devRoastsCustom.length > 0
        ? this.save.devRoastsCustom
        : id === 'viral' && this.save.viralRoastsCustom.length > 0
        ? this.save.viralRoastsCustom
        : def.roasts;

    const b: BossEntity = {
      uid: this.uidSeq++,
      id,
      x,
      y,
      z: 20,
      groundZ: this.getGroundHeightAt(x, y),
      vx: 0,
      vy: 0,
      vz: 0,
      hp,
      maxHp: hp,
      radius: def.radius,
      shielded: true,
      shieldAltarsLeft: 2,
      attackTimer: 1.8,
      attackKind: 0,
      flash: 0,
      speechText: roasts[0] ?? 'WAIT A SECOND!',
      speechTimer: 3.4,
      phase: 0,
      spawnTime: this.timeSec,
      clockSecLeft: 90,
      summonTimer: 7,
      dashTimer: 0,
      dashDirX: 0,
      dashDirY: 0,
    };
    this.bosses.push(b);
    this.activeBossBannerTimer = 3.2;
    this.callbacks.onSound?.('boss');
    this.callbacks.onDiscovery?.('boss', id);
    this.shake = 10;

    // Spawn 2 Megabonk Shield Altars around the player!
    for (let i = 0; i < 2; i++) {
      const aa = ang + (i === 0 ? 1.55 : -1.55);
      this.spawnShrineAt(
        'charge',
        this.player.x + Math.cos(aa) * 235,
        this.player.y + Math.sin(aa) * 235,
        b.uid,
        def.altarLabel
      );
    }
    this.pushToast(`BOSS: ${def.name}! Stand on ${def.altarLabel} pads!`, def.color, '👑');
    return b;
  }

  private updateEnemies(dt: number): void {
    const p = this.player;
    const kept: EnemyEntity[] = [];
    const enemyById = new Map<number, EnemyEntity>();
    const riderCounts = new Map<number, number>();
    for (const e of this.enemies) {
      if (e.hp > 0) {
        enemyById.set(e.uid, e);
        e.riderCount = 0;
      }
    }
    for (const e of this.enemies) {
      if (e.hp > 0 && e.stackHostUid && enemyById.has(e.stackHostUid)) {
        riderCounts.set(e.stackHostUid, (riderCounts.get(e.stackHostUid) ?? 0) + 1);
      }
    }
    for (const [uid, cnt] of riderCounts) {
      const h = enemyById.get(uid);
      if (h) h.riderCount = cnt;
    }
    let stackCount = this.enemies.reduce((n, e) => n + (e.stackHostUid ? 1 : 0), 0);
    let climbingCount = this.enemies.reduce((n, e) => n + (e.climbing ? 1 : 0), 0);

    for (const e of this.enemies) {
      if (e.hp <= 0) continue;
      const def = ENEMIES[e.id];
      e.flash = Math.max(0, e.flash - dt);
      e.latchedTimer = Math.max(0, e.latchedTimer - dt);
      e.stunTimer = Math.max(0, e.stunTimer - dt);
      e.phase += dt * 4.5;

      // Piggyback crowd-stacking: perch snugly atop carrier enemy!
      if (e.stackHostUid) {
        const host = enemyById.get(e.stackHostUid);
        if (!host || host.hp <= 0 || host.climbing || Math.hypot(host.x - e.x, host.y - e.y) > 95) {
          e.stackHostUid = undefined;
          e.stackLevel = 0;
          e.vz = Math.max(e.vz, 130);
          e.fallSpin = this.rng.chance(0.5) ? 6 : -6;
        } else {
          e.x = host.x + Math.sin(this.timeSec * 6.5 + e.uid) * 4;
          e.y = host.y + 1;
          e.z = host.z + host.radius * 1.38;
          e.groundZ = host.groundZ;
          e.vz = 0;
          if (Math.abs(p.z - e.z) < 28 && Math.hypot(p.x - e.x, p.y - e.y) < p.radius + e.radius - 4) {
            this.damagePlayer(e.damage);
          }
          kept.push(e);
          continue;
        }
      }

      if (e.fallSpin) {
        e.fallSpin *= Math.pow(0.25, dt);
        if (Math.abs(e.fallSpin) < 0.25) e.fallSpin = 0;
      }

      if (e.climbing) {
        const targetZ = e.climbTargetZ ?? 62;
        const climbSpd = e.elite ? 115 : 88;
        e.z += climbSpd * dt;
        e.vx *= 0.6;
        e.vy *= 0.6;
        if (this.rng.chance(0.22)) {
          this.addParticle({ x: e.x, y: e.y, z: e.z, vx: this.rng.range(-25, 25), vy: this.rng.range(-15, 15), vz: 10, size: 4, color: '#e2e8f0', life: 0.22, maxLife: 0.22, shape: 'dot', rot: 0, rotSpeed: 0 });
        }
        if (e.z >= targetZ) {
          e.z = targetZ;
          e.groundZ = targetZ;
          e.climbing = false;
          e.vz = 115;
          // Nudge well onto the closest matching platform deck so climbers fan out cleanly instead of bouncing back off the rim!
          let targetPlat: PlatformEntity | null = null;
          let bestDist = Infinity;
          for (const pl of this.platforms) {
            if (pl.height !== targetZ) continue;
            if (!this.isPointInsidePlatform(e.x, e.y, pl, 32)) continue;
            const dp = Math.hypot(e.x - pl.x, e.y - pl.y);
            if (dp < bestDist) {
              bestDist = dp;
              targetPlat = pl;
            }
          }
          if (targetPlat) {
            const dxp = targetPlat.x - e.x;
            const dyp = targetPlat.y - e.y;
            const dp = Math.hypot(dxp, dyp) || 1;
            e.x += (dxp / dp) * 42;
            e.y += (dyp / dp) * 42;
          }
        }
        kept.push(e);
        continue;
      }

      if (e.z > e.groundZ || e.vz > 0) {
        e.vz -= GRAVITY * 0.72 * dt;
        e.z += e.vz * dt;
        if (e.z <= e.groundZ) {
          e.z = e.groundZ;
          e.vz = 0;
          e.fallSpin = 0;
          // Check Cliff Drop slam impact!
          if ((e.cliffFallDrop ?? 0) >= 38) {
            const dropH = e.cliffFallDrop!;
            e.cliffFallDrop = 0;
            const dropDmg = Math.max(28, Math.round(e.maxHp * (e.elite ? 0.2 : 0.3) * Math.min(1.5, dropH / 62)));
            this.cliffDrops += 1;
            this.addUltCharge(e.elite ? 8 : 3.5);
            this.addParticle({ x: e.x, y: e.y, z: e.groundZ + 4, vx: 0, vy: 0, vz: 0, size: e.radius * 2.2, color: '#f59e0b', life: 0.26, maxLife: 0.26, shape: 'ring', rot: 0, rotSpeed: 0 });
            this.addFloat(e.x, e.y, e.groundZ + e.radius + 16, e.elite ? 'CLIFF DROP!!' : 'DROP!', '#d97706', e.elite ? 15 : 12, e.elite);
            e.stunTimer = Math.max(e.stunTimer, e.elite ? 1.1 : 0.65);
            e.hp -= dropDmg;
            e.flash = 0.14;
            this.damageDone += dropDmg;
            if (e.hp <= 0) {
              this.killEnemy(e);
              continue;
            }
          }
        }
      }

      const dx = p.x - e.x;
      const dy = p.y - e.y;
      const d = Math.hypot(dx, dy) || 1;
      // Crowd-control resistance ramps up over time so clutches/stuns can't permfreeze late hordes
      const ccDecay = Math.max(0.28, 1 / (1 + Math.max(0, this.timeSec - 50) / 100));
      const slow = e.latchedTimer > 0 ? Math.max(0.72, 1 - 0.65 * ccDecay) : 1;
      // Live speed surge: even already-spawned enemies pick up speed as time climbs!
      const liveSpeed = e.speed * (1 + Math.min(1.5, Math.max(0, this.timeSec - 45) / 130));

      if (e.stunTimer <= 0) {
        if (def.behavior === 'zigzag') {
          const perp = Math.sin(e.phase * 1.4) * 0.9;
          e.vx += (((dx / d) - (dy / d) * perp) * liveSpeed * slow - e.vx) * Math.min(1, dt * 6);
          e.vy += (((dy / d) + (dx / d) * perp) * liveSpeed * slow - e.vy) * Math.min(1, dt * 6);
        } else if (def.behavior === 'charger') {
          e.stateTimer -= dt;
          if (e.charging) {
            const chargeSpd = 365 * (1 + Math.min(0.65, this.timeSec / 280));
            e.vx = e.chargeDirX * chargeSpd;
            e.vy = e.chargeDirY * chargeSpd;
            if (e.stateTimer <= 0) {
              e.charging = false;
              e.stateTimer = 2.6;
            }
          } else if (e.telegraph > 0) {
            e.vx *= 0.85;
            e.vy *= 0.85;
            e.telegraph -= dt;
            if (e.telegraph <= 0) {
              e.charging = true;
              e.stateTimer = 0.65;
              this.callbacks.onSound?.('horn');
            }
          } else {
            e.vx += ((dx / d) * liveSpeed * slow - e.vx) * Math.min(1, dt * 5);
            e.vy += ((dy / d) * liveSpeed * slow - e.vy) * Math.min(1, dt * 5);
            if (e.stateTimer <= 0 && d < 420) {
              e.telegraph = 0.65;
              e.chargeDirX = dx / d;
              e.chargeDirY = dy / d;
              this.telegraphs.push({
                uid: this.uidSeq++,
                kind: 'line',
                x: e.x,
                y: e.y,
                x2: e.x + e.chargeDirX * 260,
                y2: e.y + e.chargeDirY * 260,
                radius: 22,
                timer: 0.65,
                duration: 0.65,
                damage: e.damage,
                color: '#ef4444',
              });
            }
          }
        } else if (def.behavior === 'drone') {
          const targetD = 190;
          const moveSign = d > targetD ? 1 : -0.4;
          e.vx += ((dx / d) * liveSpeed * moveSign * slow - e.vx) * Math.min(1, dt * 5);
          e.vy += ((dy / d) * liveSpeed * moveSign * slow - e.vy) * Math.min(1, dt * 5);
          e.stateTimer -= dt;
          if (e.stateTimer <= 0 && d < 360) {
            e.stateTimer = 3.2;
            this.telegraphs.push({
              uid: this.uidSeq++,
              kind: 'circle',
              x: p.x,
              y: p.y,
              radius: 56,
              timer: 1.05,
              duration: 1.05,
              damage: e.damage,
              color: '#f472b6',
            });
          }
        } else if (def.behavior === 'barricade') {
          // BHS parking cones sit stubbornly stationary — jump right over them!
          e.vx *= Math.pow(0.04, dt);
          e.vy *= Math.pow(0.04, dt);
        } else if (def.behavior === 'blink') {
          // Imaginary Unit (i) phase-shifts sideways off the real line!
          e.stateTimer -= dt;
          e.vx += ((dx / d) * liveSpeed * slow - e.vx) * Math.min(1, dt * 6);
          e.vy += ((dy / d) * liveSpeed * slow - e.vy) * Math.min(1, dt * 6);
          if (e.stateTimer <= 0 && d < 380) {
            e.stateTimer = this.rng.range(2.2, 3.3);
            const side = this.rng.chance(0.5) ? 1 : -1;
            const perpX = -(dy / d) * side;
            const perpY = (dx / d) * side;
            this.addParticle({ x: e.x, y: e.y, z: 8, vx: 0, vy: 0, vz: 0, size: 32, color: '#67e8f9', life: 0.25, maxLife: 0.25, shape: 'ring', rot: 0, rotSpeed: 0 });
            e.x = Math.max(-HALF_WORLD + 40, Math.min(HALF_WORLD - 40, e.x + perpX * 82));
            e.y = Math.max(-HALF_WORLD + 40, Math.min(HALF_WORLD - 40, e.y + perpY * 82));
            this.burstParticles(e.x, e.y, 10, '#818cf8', 6, 'square', 110);
            this.addFloat(e.x, e.y, e.radius + 14, 'i!', '#4f46e5', 12, false);
          }
        } else {
          e.vx += ((dx / d) * liveSpeed * slow - e.vx) * Math.min(1, dt * 6);
          e.vy += ((dy / d) * liveSpeed * slow - e.vy) * Math.min(1, dt * 6);
        }
      } else {
        e.vx *= Math.pow(0.08, dt);
        e.vy *= Math.pow(0.08, dt);
      }

      const prevGroundZ = e.groundZ;
      const nextEX = Math.max(-HALF_WORLD + 30, Math.min(HALF_WORLD - 30, e.x + e.vx * dt));
      const nextEY = Math.max(-HALF_WORLD + 30, Math.min(HALF_WORLD - 30, e.y + e.vy * dt));

      // Megabonk Wall-Climbing when player stands on High Ground (capped to keep fights readable!)
      const isWallBlocking = (tx: number, ty: number): PlatformEntity | null => {
        const hitPlat = this.getPlatformAt(tx, ty);
        if (hitPlat && hitPlat.height > e.groundZ + 12 && hitPlat.height > e.z + 12 && this.getRampHeightAt(e.x, e.y, hitPlat) === null) {
          return hitPlat;
        }
        return null;
      };
      let blockedByWall = false;
      if (def.behavior !== 'barricade' && e.stunTimer <= 0) {
        const hitPlat = isWallBlocking(nextEX, nextEY);
        if (hitPlat) {
          if (climbingCount < 6 && (p.groundZ >= hitPlat.height - 6 || p.z >= hitPlat.height - 6 || e.elite)) {
            e.climbing = true;
            e.climbTargetZ = hitPlat.height;
            e.vx = 0;
            e.vy = 0;
            climbingCount += 1;
            blockedByWall = true;
          } else {
            // Slide cleanly along X or Y instead of pinning dead against the cliff!
            if (!isWallBlocking(nextEX, e.y)) {
              e.x = nextEX;
            } else if (!isWallBlocking(e.x, nextEY)) {
              e.y = nextEY;
            }
            blockedByWall = true;
          }
        }
      }

      if (!blockedByWall) {
        e.x = nextEX;
        e.y = nextEY;
      }
      const newGroundZ = this.getGroundHeightAt(e.x, e.y);
      // Trigger dramatic Cliff Drop across ANY multi-story drop (3F->2F, 2F->1F, 1F->0)!
      if (prevGroundZ - newGroundZ >= 40 && !e.cliffFallDrop) {
        e.cliffFallDrop = prevGroundZ - newGroundZ;
        e.vz = Math.max(e.vz, 120);
        e.fallSpin = (e.vx >= 0 ? 1 : -1) * 8.5;
        this.toppleStackFrom(e.uid);
      }
      e.groundZ = newGroundZ;
      if (e.vz <= 0 && !e.cliffFallDrop) {
        if (e.z > e.groundZ && e.z - e.groundZ <= 12) e.z = e.groundZ;
        else if (e.z < e.groundZ && e.groundZ - e.z <= 22) e.z = e.groundZ;
      }

      // Contact with player (jumping OR standing on elevated terrace avoids ground enemies below!)
      if (Math.abs(p.z - e.z) < 28 && Math.hypot(p.x - e.x, p.y - e.y) < p.radius + e.radius - 4) {
        if (e.id === 'plain_milk' && p.invulnTimer <= 0) this.milkHitsTaken += 1;
        this.damagePlayer(e.damage);
      }

      kept.push(e);
    }

    // Soft enemy-to-enemy separation (bounded spatial grid reused across ticks to avoid GC churn!)
    const cell = 56;
    const grid = this.sepGrid;
    for (const k of this.sepUsedKeys) {
      const bucket = grid.get(k);
      if (bucket) {
        bucket.length = 0;
        this.sepPool.push(bucket);
      }
    }
    grid.clear();
    this.sepUsedKeys.length = 0;
    for (const e of kept) {
      const gx = Math.floor(e.x / cell);
      const gy = Math.floor(e.y / cell);
      const key = ((gx + 512) << 11) | (gy + 512);
      let arr = grid.get(key);
      if (!arr) {
        arr = this.sepPool.pop() ?? [];
        grid.set(key, arr);
        this.sepUsedKeys.push(key);
      }
      arr.push(e);
    }
    for (const e of kept) {
      const gx = Math.floor(e.x / cell);
      const gy = Math.floor(e.y / cell);
      for (let ox = -1; ox <= 1; ox++) {
        for (let oy = -1; oy <= 1; oy++) {
          const arr = grid.get(((gx + ox + 512) << 11) | (gy + oy + 512));
          if (!arr) continue;
          for (const o of arr) {
            if (o.uid <= e.uid) continue;
            const dx = o.x - e.x;
            const dy = o.y - e.y;
            const distSq = dx * dx + dy * dy;
            const minD = e.radius + o.radius - 2;
            if (distSq > 0.01 && distSq < minD * minD) {
              const dist = Math.sqrt(distSq);
              // Funny Megabonk crowd-stacking: swarms climb onto each other's shoulders (1 rider/host, max 3 tall)!
              if (
                stackCount < 18 &&
                kept.length >= 6 &&
                dist < minD * 0.72 &&
                !e.climbing &&
                !o.climbing &&
                !o.stackHostUid &&
                (riderCounts.get(e.uid) ?? 0) === 0 &&
                (riderCounts.get(o.uid) ?? 0) === 0 &&
                ENEMIES[e.id].behavior !== 'barricade' &&
                ENEMIES[o.id].behavior !== 'barricade' &&
                (e.stackLevel ?? 0) < 2 &&
                !e.elite &&
                this.rng.chance(dt * 0.9)
              ) {
                o.stackHostUid = e.uid;
                o.stackLevel = (e.stackLevel ?? 0) + 1;
                riderCounts.set(e.uid, 1);
                e.riderCount = 1;
                stackCount += 1;
                continue;
              }
              if (e.stackHostUid || o.stackHostUid || Math.abs(e.z - o.z) > 22) continue;
              const push = (minD - dist) * 0.35;
              const nx = dx / dist;
              const ny = dy / dist;
              const exN = Math.max(-HALF_WORLD + 30, Math.min(HALF_WORLD - 30, e.x - nx * push));
              const eyN = Math.max(-HALF_WORLD + 30, Math.min(HALF_WORLD - 30, e.y - ny * push));
              const oxN = Math.max(-HALF_WORLD + 30, Math.min(HALF_WORLD - 30, o.x + nx * push));
              const oyN = Math.max(-HALF_WORLD + 30, Math.min(HALF_WORLD - 30, o.y + ny * push));
              const ep = this.getPlatformAt(exN, eyN);
              if (!ep || ep.height <= e.z + 12) {
                e.x = exN;
                e.y = eyN;
              }
              const op = this.getPlatformAt(oxN, oyN);
              if (!op || op.height <= o.z + 12) {
                o.x = oxN;
                o.y = oyN;
              }
            }
          }
        }
      }
    }

    this.enemies = kept;
  }

  private updateBosses(dt: number): void {
    const p = this.player;
    for (const b of this.bosses) {
      const def = BOSSES[b.id];
      b.flash = Math.max(0, b.flash - dt);
      b.phase += dt * 3;
      b.speechTimer = Math.max(0, b.speechTimer - dt);
      b.attackTimer -= dt;
      b.summonTimer -= dt;

      const dx = p.x - b.x;
      const dy = p.y - b.y;
      const d = Math.hypot(dx, dy) || 1;

      if (b.id === 'midnight_clock') {
        b.clockSecLeft = Math.max(0, b.clockSecLeft - dt);
        if (b.clockSecLeft <= 0) {
          b.clockSecLeft = 45;
          b.attackTimer = 0.05;
          b.dashTimer = 0.65;
          b.dashDirX = dx / d;
          b.dashDirY = dy / d;
          this.cursedLevel += 1;
          this.shake = Math.max(this.shake, 14);
          this.screenFlash = 0.5;
          this.screenFlashColor = '#fef08a';
          this.callbacks.onSound?.('boss');
          this.burstParticles(b.x, b.y, b.z + 16, '#fbbf24', 28, 'confetti', 280);
          b.speechText = 'MIDNIGHT GONG! ENRAGE!!';
          b.speechTimer = 3.2;
          this.pushToast('MIDNIGHT 00:00! Clock Enraged (+15% Swarm)! 🕛', '#f59e0b', '🕛');
        }
      }

      const bossSpeedMult = 1 + Math.min(1.15, (this.timeSec / 60) * 0.22);
      if (b.dashTimer > 0) {
        b.dashTimer -= dt;
        b.vx = b.dashDirX * 320 * bossSpeedMult;
        b.vy = b.dashDirY * 320 * bossSpeedMult;
      } else {
        b.vx += ((dx / d) * def.speed * bossSpeedMult - b.vx) * Math.min(1, dt * 4);
        b.vy += ((dy / d) * def.speed * bossSpeedMult - b.vy) * Math.min(1, dt * 4);
      }
      b.x = Math.max(-HALF_WORLD + 80, Math.min(HALF_WORLD - 80, b.x + b.vx * dt));
      b.y = Math.max(-HALF_WORLD + 80, Math.min(HALF_WORLD - 80, b.y + b.vy * dt));

      // Boss elevation tracking (hops dramatically onto high cliffs to chase her!)
      const bGround = this.getGroundHeightAt(b.x, b.y);
      if (bGround > b.groundZ + 12) {
        b.climbing = true;
        b.z += (bGround - b.z) * Math.min(1, dt * 6);
        if (Math.abs(b.z - bGround) < 6) {
          b.z = bGround;
          b.groundZ = bGround;
          b.climbing = false;
        }
      } else {
        b.climbing = false;
        b.groundZ = bGround;
        b.z += (bGround + 12 - b.z) * Math.min(1, dt * 7);
      }

      if (Math.abs(p.z - b.z) < 42 && Math.hypot(p.x - b.x, p.y - b.y) < p.radius + b.radius - 4) {
        this.damagePlayer(def.damage);
      }

      if (b.speechTimer <= 0 && this.rng.chance(dt * 0.25)) {
        const list =
          b.id === 'dev' && this.save.devRoastsCustom.length > 0
            ? this.save.devRoastsCustom
            : b.id === 'viral' && this.save.viralRoastsCustom.length > 0
            ? this.save.viralRoastsCustom
            : def.roasts;
        b.speechText = this.rng.pick(list);
        b.speechTimer = 3.0;
      }

      if (b.attackTimer <= 0) {
        b.attackTimer = b.shielded ? 2.6 : 2.0;
        b.attackKind = (b.attackKind + 1) % 3;
        if (b.attackKind === 0) {
          // Radial projectile fan
          const n = b.id === 'midnight_clock' ? 12 : 8;
          for (let i = 0; i < n; i++) {
            const ang = (i / n) * Math.PI * 2 + b.phase * 0.4;
            this.projectiles.push({
              uid: this.uidSeq++,
              weaponId: 'cyclic_ring',
              fromEnemy: true,
              x: b.x,
              y: b.y,
              z: b.z + 16,
              vx: Math.cos(ang) * 185,
              vy: Math.sin(ang) * 185,
              vz: 0,
              radius: 10,
              damage: Math.round(def.damage * 0.65),
              life: 3.0,
              maxLife: 3.0,
              pierce: 1,
              wrapsLeft: 0,
              maxWraps: 0,
              knockback: 0,
              color: def.color,
              accent: def.accent,
              label:
                b.id === 'dev'
                  ? '!'
                  : b.id === 'viral'
                  ? 'KG'
                  : b.id === 'false_infinity'
                  ? '.14'
                  : b.id === 'lantern_baron'
                  ? '✦'
                  : b.id === 'exam_boss'
                  ? 'F!'
                  : '12',
              hitIds: new Set(),
              rot: 0,
              rotSpeed: 4,
            });
          }
        } else if (b.attackKind === 1) {
          // Jump-dodgeable shockwave ring or telegraph circle!
          this.telegraphs.push({
            uid: this.uidSeq++,
            kind: 'circle',
            x: p.x,
            y: p.y,
            z: p.groundZ,
            radius: 78,
            timer: 1.0,
            duration: 1.0,
            damage: def.damage,
            color: def.color,
          });
        } else {
          // Dash charge!
          b.dashDirX = dx / d;
          b.dashDirY = dy / d;
          b.dashTimer = 0.55;
        }
      }

      if (b.summonTimer <= 0 && this.enemies.length < MAX_ENEMIES - 12) {
        b.summonTimer = 9;
        for (let i = 0; i < 3; i++) {
          const a = this.rng.range(0, Math.PI * 2);
          this.spawnEnemy(b.id === 'false_infinity' ? 'imaginary_i' : 'missed_homework', b.x + Math.cos(a) * 65, b.y + Math.sin(a) * 65);
        }
      }
    }
  }

  private updateTelegraphs(dt: number): void {
    const p = this.player;
    const kept: TelegraphZone[] = [];
    for (const tz of this.telegraphs) {
      tz.timer -= dt;
      if (tz.timer <= 0) {
        if (tz.kind === 'circle') {
          const tzZ = tz.z ?? 0;
          this.addParticle({ x: tz.x, y: tz.y, z: tzZ + 3, vx: 0, vy: 0, vz: 0, size: tz.radius, color: tz.color, life: 0.25, maxLife: 0.25, shape: 'ring', rot: 0, rotSpeed: 0 });
          if (Math.abs(p.z - tzZ) < 34 && Math.hypot(p.x - tz.x, p.y - tz.y) < tz.radius + p.radius * 0.6) {
            this.damagePlayer(tz.damage);
          }
        }
        continue;
      }
      kept.push(tz);
    }
    this.telegraphs = kept;
  }

  // ---- DAMAGE & DEATH ----
  damageEnemy(
    e: EnemyEntity,
    rawDmg: number,
    dirX: number,
    dirY: number,
    knockback: number,
    isForcedCrit: boolean,
    sourceWeapon?: WeaponId
  ): void {
    if (e.hp <= 0) return;
    const def = ENEMIES[e.id];
    const isCrit = isForcedCrit || this.rng.chance(this.getCritChance());
    const highMult = this.getHighGroundMult(e.z);
    let dmg = rawDmg * highMult * (isCrit ? this.getCritMult() : 1);
    if (def.isFraud && this.getRelicStacks('fake_real_receipt') > 0) {
      dmg *= 1 + 0.2 * this.getRelicStacks('fake_real_receipt');
    }
    const finalDmg = Math.max(1, Math.round(dmg));
    e.hp -= finalDmg;
    e.flash = 0.1;
    this.damageDone += finalDmg;
    if (sourceWeapon) this.damageByWeapon[sourceWeapon] = (this.damageByWeapon[sourceWeapon] ?? 0) + finalDmg;

    // Adaptive knockback resistance so late-game builds can't permastun enemies off-screen!
    const baseKb = e.elite ? 0.42 : def.behavior === 'tank' ? 0.25 : 1;
    const kbResist = baseKb * Math.max(0.32, 1 / (1 + (this.difficultyMult - 1) * 0.28));
    e.vx += dirX * knockback * kbResist;
    e.vy += dirY * knockback * kbResist;
    if (knockback >= 180) this.toppleStackFrom(e.uid);

    if (isCrit && this.getTomeLevel('qed') > 0) {
      // Q.E.D. crit spawns tiny exploding square!
      this.burstParticles(e.x, e.y, 12, '#f472b6', 6, 'square', 140);
    }

    this.addFloat(
      e.x + this.rng.range(-10, 10),
      e.y,
      e.z + e.radius + 8,
      `${highMult > 1 ? '▲' : ''}${finalDmg}${isCrit ? '!' : ''}`,
      highMult > 1 ? '#d97706' : isCrit ? '#ff4d8d' : '#334155',
      isCrit ? 16 : 12,
      isCrit
    );
    this.callbacks.onSound?.(isCrit ? 'crit' : 'hit');

    if (e.hp <= 0) {
      this.killEnemy(e);
    }
  }

  private killEnemy(e: EnemyEntity): void {
    this.toppleStackFrom(e.uid);
    const def = ENEMIES[e.id];
    const p = this.player;
    p.kills += 1;
    this.addUltCharge(e.elite ? 7 : 2.2);
    this.combo += 1;
    this.comboTimer = 3.2;
    this.maxCombo = Math.max(this.maxCombo, this.combo);
    if (this.combo >= 100 && this.feverTier < 3) {
      this.feverTier = 3;
      this.callbacks.onSound?.('jackpot');
      this.pushToast('100× MOD-365 FEVER!! 2× Coins + Sparkles! 🔥', '#f59e0b', '🔥');
      this.burstParticles(p.x, p.y, p.z + 20, '#fbbf24', 22, 'confetti', 260);
    } else if (this.combo >= 50 && this.feverTier < 2) {
      this.feverTier = 2;
      this.callbacks.onSound?.('levelup');
      this.pushToast('50× FEVER! 2× Coin Drops! ✨', '#eab308', '✨');
    } else if (this.combo >= 25 && this.feverTier < 1) {
      this.feverTier = 1;
      this.pushToast('25× COMBO! 1.5× Coins! 💛', '#f472b6', '💛');
    }
    if (this.getRelicStacks('mikasa_scarf') > 0) p.killSpeedTimer = 1.1;

    // Juicy expanding pop-ring + flying shards on every enemy kill!
    this.addParticle({
      x: e.x,
      y: e.y,
      z: 6,
      vx: 0,
      vy: 0,
      vz: 0,
      size: e.radius * (e.elite ? 3.2 : 2.1),
      color: e.elite ? '#facc15' : def.color,
      life: e.elite ? 0.34 : 0.22,
      maxLife: e.elite ? 0.34 : 0.22,
      shape: 'ring',
      rot: 0,
      rotSpeed: 0,
    });
    this.burstParticles(e.x, e.y, 10, def.color, e.elite ? 18 : 11, e.elite ? 'confetti' : 'star', e.elite ? 240 : 195);
    if (this.combo === 10 || this.combo === 25 || this.combo === 50) {
      this.addFloat(p.x, p.y, 52, `${this.combo}× COMBO!`, '#ff4d8d', 18, true);
    }
    this.spawnPickup('xp', e.x, e.y, e.xp, e.elite ? '#f472b6' : '#38bdf8');
    if (this.rng.chance(e.elite ? 0.85 : 0.16)) {
      this.spawnPickup('coin', e.x + this.rng.range(-10, 10), e.y + this.rng.range(-10, 10), e.elite ? Math.min(8, e.coins) : Math.max(1, Math.round(e.coins * 0.7)), '#facc15');
    }
    if (e.elite) {
      this.elitesKilled += 1;
      this.hitstop = Math.max(this.hitstop, 0.028);
      this.shake = Math.max(this.shake, 6.5);
      this.addFloat(e.x, e.y, e.radius + 22, 'ELITE!', '#f59e0b', 16, true);
      if (this.rng.chance(0.18)) {
        this.spawnPickup('chest', e.x, e.y, 0, '#facc15');
      } else {
        this.spawnPickup('heart', e.x + 12, e.y, 18, '#fb7185');
      }
    } else if (this.rng.chance(0.025)) {
      this.spawnPickup('heart', e.x, e.y, 20, '#fb7185');
    }

    // Backbench chatter bursts into a gentle hush ring telegraph!
    if (def.behavior === 'bomber') {
      this.telegraphs.push({
        uid: this.uidSeq++,
        kind: 'circle',
        x: e.x,
        y: e.y,
        z: e.groundZ,
        radius: 52,
        timer: 0.72,
        duration: 0.72,
        damage: Math.max(8, Math.round(e.damage * 0.85)),
        color: '#38bdf8',
      });
    }

    // Fraudulent Real splits into 2 embarrassing decimal fragments!
    if (def.splitTo && !e.splitDone && this.enemies.length < MAX_ENEMIES - 2) {
      e.splitDone = true;
      for (let i = 0; i < 2; i++) {
        const sub = this.spawnEnemy(def.splitTo, e.x + (i === 0 ? -16 : 16), e.y + this.rng.range(-8, 8));
        sub.vz = 150;
      }
    }
  }

  damageBoss(b: BossEntity, rawDmg: number, isForcedCrit: boolean, sourceWeapon?: WeaponId): void {
    if (b.hp <= 0) return;
    const isCrit = isForcedCrit || this.rng.chance(this.getCritChance());
    const highMult = this.getHighGroundMult(b.z);
    let dmg = rawDmg * highMult * (isCrit ? this.getCritMult() : 1);
    if (this.getRelicStacks('fake_real_receipt') > 0) dmg *= 1 + 0.2 * this.getRelicStacks('fake_real_receipt');
    if (b.shielded) dmg *= 0.22; // Encourage breaking shield altars!
    const finalDmg = Math.max(1, Math.round(dmg));
    b.hp -= finalDmg;
    b.flash = 0.08;
    this.damageDone += finalDmg;
    if (sourceWeapon) this.damageByWeapon[sourceWeapon] = (this.damageByWeapon[sourceWeapon] ?? 0) + finalDmg;

    this.addFloat(
      b.x + this.rng.range(-20, 20),
      b.y + (b.shielded ? 12 : 0),
      b.z + (b.shielded ? b.radius - 10 : b.radius + 14),
      b.shielded ? `(${finalDmg})` : `${highMult > 1 ? '▲' : ''}${finalDmg}${isCrit ? '!' : ''}`,
      b.shielded ? '#64748b' : highMult > 1 ? '#d97706' : isCrit ? '#e11d48' : '#7c3aed',
      b.shielded ? 11 : isCrit ? 19 : 14,
      !b.shielded && isCrit
    );
    if (b.hp <= 0) {
      this.killBoss(b);
    }
  }

  private killBoss(b: BossEntity): void {
    const def = BOSSES[b.id];
    this.bosses = this.bosses.filter((x) => x.uid !== b.uid);
    // Clean up any leftover shield altars for this boss
    this.shrines = this.shrines.filter((s) => s.bossUid !== b.uid);
    this.bossesKilled.push(b.id);
    this.player.kills += 1;
    this.shake = 16;
    this.hitstop = 0.09;
    this.screenFlash = 0.65;
    this.screenFlashColor = '#fef08a';
    this.callbacks.onSound?.('synergy');
    this.burstParticles(b.x, b.y, 18, def.color, 34, 'confetti', 290);
    this.spawnPickup('chest', b.x, b.y, 1, '#facc15');
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * Math.PI * 2;
      this.spawnPickup('coin', b.x + Math.cos(a) * 34, b.y + Math.sin(a) * 34, 8, '#facc15');
    }
    // Bun Maska & Chai boss kill heal
    const cocoa = this.getRelicStacks('maskawala_hc');
    if (cocoa > 0) this.player.hp = Math.min(this.player.maxHp, this.player.hp + 25 * cocoa);

    this.loopNumber += 1;
    this.checkChallenges(false);
    // Optional Boss Portal lets you leap straight to the next Pune map keeping your entire build!
    if (b.id !== 'midnight_clock' && !this.shrines.some((s) => s.kind === 'boss_portal')) {
      const ang = this.rng.range(0, Math.PI * 2);
      this.spawnShrineAt('boss_portal', this.player.x + Math.cos(ang) * 165, this.player.y + Math.sin(ang) * 165);
    }
    if (b.id === 'dev') {
      this.pushToast('DEV MUTED!! Boss Portal opened! ↗', '#e11d48', '🔇');
    } else if (b.id === 'viral') {
      this.pushToast('VIRAL TIRED OUT!! Cardio wins! 💪', '#0284c7', '🏋');
    } else if (b.id === 'lantern_baron') {
      this.pushToast('COURTYARD SAVED!! Golden lights glow!', '#d97706', '🏮');
    } else if (b.id === 'midnight_clock' && !this.victoryTriggered) {
      this.victoryTriggered = true;
      this.checkChallenges(true);
      this.pushToast('MOD 365 WRAPPED! Happy Dec 31st!!', '#f59e0b', '🎆');
      const winSummary = this.buildSummary(true);
      this.runBankedBaseline = {
        coinsEarned: winSummary.coinsEarned,
        kills: winSummary.kills,
        bonks: winSummary.bonksCount,
        wraps: winSummary.wrapsCount,
        bossesKilledLen: this.bossesKilled.length,
        damageDone: winSummary.damageDone,
      };
      this.callbacks.onRunEnd?.(winSummary);
      this.setMode('victory');
      return;
    } else {
      this.pushToast(`${def.name} defeated! Loop ${this.loopNumber} → ∞`, def.color, '🏆');
    }
  }

  damagePlayer(rawDmg: number): void {
    const p = this.player;
    if (rawDmg <= 0 || p.invulnTimer > 0 || this.mode !== 'playing') return;
    // Cap damage reduction at 55% max so stacking gloves + mandalas + glare never makes you immune
    const rawReduce =
      Math.pow(0.85, this.getRelicStacks('cold_hands_glove')) *
      Math.pow(0.88, this.getRelicStacks('mandala_blessing')) *
      Math.pow(0.92, this.getRelicStacks('strict_teacher_glare'));
    const reduce = Math.max(0.45, rawReduce);
    const dmg = Math.max(1, Math.round(rawDmg * reduce));
    p.hp -= dmg;
    p.invulnTimer = 0.56;
    p.flashTimer = 0.25;
    this.shake = Math.max(this.shake, 9);
    this.callbacks.onSound?.('hurt');
    this.addFloat(p.x, p.y, p.z + 36, `-${dmg}`, '#e11d48', 16, true);

    if (p.hp <= 0) {
      if (p.intMaxAvailable) {
        // Signed integer overflow wraps HP back to MAX!!
        p.intMaxAvailable = false;
        p.hp = p.maxHp;
        p.invulnTimer = 2.0;
        p.intMaxFlash = 1.6;
        this.intMaxUsedThisRun = true;
        this.save.intMaxTriggered = true;
        this.callbacks.onPersist?.();
        this.screenFlash = 0.75;
        this.screenFlashColor = '#e9d5ff';
        this.shake = 16;
        this.callbacks.onSound?.('synergy');
        this.pushToast('INT_MAX WRAP! HP overflowed to 100%! ℤ', '#7c3aed', '🔑');
        for (const e of this.enemies) {
          const dd = Math.hypot(e.x - p.x, e.y - p.y);
          if (dd < 380) {
            this.damageEnemy(e, 140 * this.getDamageMult(), (e.x - p.x) / (dd || 1), (e.y - p.y) / (dd || 1), 520, true);
          }
        }
        return;
      }
      p.hp = 0;
      this.checkChallenges(false);
      this.callbacks.onRunEnd?.(this.buildSummary(false));
      this.setMode('gameover');
    }
  }

  // ---- PICKUPS, XP & UPGRADES ----
  private spawnPickup(kind: PickupEntity['kind'], x: number, y: number, value: number, color: string): void {
    if (kind === 'chest') {
      const existingChests = this.pickups.filter((p) => p.kind === 'chest').length;
      if (existingChests >= MAX_GROUND_CHESTS) {
        this.spawnPickup('coin', x, y, 10, '#facc15');
        return;
      }
    }

    if (kind === 'xp' || kind === 'coin') {
      const feverCoinMult = kind === 'coin' ? (this.feverTier >= 2 ? 1.5 : this.feverTier === 1 ? 1.25 : 1) : 1;
      const finalVal = Math.max(1, Math.round(value * feverCoinMult));
      for (const existing of this.pickups) {
        if (existing.kind === kind && !existing.magnetized && Math.hypot(existing.x - x, existing.y - y) < 42) {
          existing.value += finalVal;
          if (kind === 'xp' && existing.value >= 25) existing.color = '#a855f7';
          return;
        }
      }
      if (this.pickups.length >= MAX_GROUND_PICKUPS) {
        const same = this.pickups.find((p) => p.kind === kind);
        if (same) {
          same.value += finalVal;
          if (kind === 'xp' && same.value >= 25) same.color = '#a855f7';
          return;
        }
        return;
      }
      value = finalVal;
    }

    this.pickups.push({
      uid: this.uidSeq++,
      kind,
      x,
      y,
      z: 10,
      vz: this.rng.range(90, 175),
      value,
      color,
      bob: this.rng.range(0, Math.PI * 2),
      magnetized: false,
    });
  }

  private updatePickups(dt: number): void {
    const p = this.player;
    const magnetRad = this.getMagnetRadius();
    const kept: PickupEntity[] = [];

    for (const pk of this.pickups) {
      pk.bob += dt * 5;
      if (pk.z > 0 || pk.vz > 0) {
        pk.vz -= 780 * dt;
        pk.z += pk.vz * dt;
        if (pk.z < 0) {
          pk.z = 0;
          pk.vz = 0;
        }
      }
      const d = Math.hypot(p.x - pk.x, p.y - pk.y);
      if (pk.kind !== 'chest' && d < magnetRad) {
        pk.magnetized = true;
      }
      if (pk.magnetized) {
        const pull = 540;
        pk.x += ((p.x - pk.x) / (d || 1)) * pull * dt;
        pk.y += ((p.y - pk.y) / (d || 1)) * pull * dt;
      }
      if (d < p.radius + (pk.kind === 'chest' ? 18 : 14)) {
        if (pk.kind === 'xp') {
          const xpGain = Math.round(
            pk.value *
              DIFFICULTIES[this.save.difficulty ?? 'normal'].xp *
              (1 +
                (this.save.metaLevels.xp ?? 0) * 0.1 +
                this.getTomeLevel('fc_attendance') * 0.18 +
                this.getRelicStacks('sticky_notes') * 0.15)
          );
          p.xp += xpGain;
          this.callbacks.onSound?.('xp', Math.min(20, this.combo));
          while (p.xp >= p.xpNeed) {
            p.xp -= p.xpNeed;
            p.level += 1;
            p.xpNeed = Math.round(p.xpNeed * 1.24 + 10);
            if (p.level === 31 && !this.level31Celebrated) {
              this.level31Celebrated = true;
              this.save.hitLevel31 = true;
              this.callbacks.onPersist?.();
              this.triggerConfettiNova('LEVEL 31 · DEC 31 BONUS!! 🎉');
            }
            this.enqueueLevelUp();
          }
        } else if (pk.kind === 'coin') {
          const amt = Math.round(pk.value * (1 + this.getRelicStacks('stickered_phone') * 0.2));
          p.coins += amt;
          this.callbacks.onSound?.('coin');
        } else if (pk.kind === 'heart') {
          p.hp = Math.min(p.maxHp, p.hp + pk.value);
          this.addFloat(p.x, p.y, 34, `+${pk.value}`, '#fb7185', 14, true);
        } else if (pk.kind === 'chest') {
          this.enqueueChest(pk.value >= 1);
        }
        continue;
      }
      kept.push(pk);
    }
    this.pickups = kept;
  }

  private rollRarity(boost = 0): Rarity {
    const luck = this.getLuck() + boost;
    const r = this.rng.next();
    if (r < 0.03 * luck) return 'mythic';
    if (r < 0.11 * luck) return 'legendary';
    if (r < 0.25 * luck) return 'epic';
    if (r < 0.48 * luck) return 'rare';
    if (r < 0.74 * luck) return 'uncommon';
    return 'common';
  }

  getReadyEvolutions(): EvolutionDef[] {
    const out: EvolutionDef[] = [];
    for (const eid of EVOLUTION_ORDER) {
      const evo = EVOLUTIONS[eid];
      const w = this.player.weapons.find((ow) => ow.id === evo.weaponId);
      if (!w || w.evolved || w.level < evo.minWeaponLevel) continue;
      if (this.getTomeLevel(evo.tomeId) >= 1) out.push(evo);
    }
    return out;
  }

  private rollLevelUpBonus(): LevelUpRoll {
    const luck = this.getLuck();
    const syms = ['🌼', '⚡', 'ℤ', '💎', '🍫', '⭐'];
    const r = this.rng.next();
    if (r < Math.min(0.24, 0.11 * luck)) {
      const s = this.rng.pick(syms);
      return { kind: 'triple', picksAllowed: 3, picksRemaining: 3, reels: [s, s, s], settled: false };
    }
    if (r < Math.min(0.62, 0.44 * luck)) {
      const s = this.rng.pick(syms);
      const other = this.rng.pick(syms.filter((x) => x !== s));
      const reels: [string, string, string] = [s, s, other];
      // Shuffle position so pair isn't always left two
      const swap = this.rng.pick([0, 1, 2]);
      const tmp = reels[2]!;
      reels[2] = reels[swap]!;
      reels[swap] = tmp;
      return { kind: 'double', picksAllowed: 2, picksRemaining: 2, reels, settled: false };
    }
    const shuffled = [...syms].sort(() => this.rng.next() - 0.5);
    return { kind: 'single', picksAllowed: 1, picksRemaining: 1, reels: [shuffled[0]!, shuffled[1]!, shuffled[2]!], settled: false };
  }

  private enqueueLevelUp(): void {
    if (this.mode === 'playing') {
      this.openLevelUpModal();
    } else {
      this.queuedLevelUps += 1;
    }
  }

  private enqueueChest(isBossChest: boolean): void {
    if (this.mode === 'playing') {
      this.openChest(isBossChest);
    } else {
      this.queuedChests.push(isBossChest);
    }
  }

  openLevelUpModal(): void {
    this.currentChoices = this.generateUpgradeChoices(3, this.pendingUpgradeRarityBoost);
    this.pickedChoiceIndices = [];
    this.levelUpRoll = this.rollLevelUpBonus();
    this.pendingUpgradeRarityBoost = 0;
    this.callbacks.onSound?.('levelup');
    this.setMode('levelup');
  }

  rerollChoices(): boolean {
    if (this.player.rerolls <= 0) return false;
    this.player.rerolls -= 1;
    this.currentChoices = this.generateUpgradeChoices(3, 0.2);
    this.pickedChoiceIndices = [];
    this.callbacks.onSound?.('snap');
    return true;
  }

  skipLevelUp(): void {
    const p = this.player;
    const bonusXp = Math.max(8, Math.round(p.xpNeed * 0.25));
    p.xp += bonusXp;
    this.callbacks.onSound?.('xp', 12);
    this.pushToast(`Left on Read! +${bonusXp} XP saved`, '#8b5cf6', '⏭');
    this.levelUpRoll = null;
    this.pickedChoiceIndices = [];
    this.setMode('playing');
  }

  banishChoice(idx: number): boolean {
    const p = this.player;
    const c = this.currentChoices[idx];
    if (!c || p.banishes <= 0 || c.kind === 'evolution' || c.kind === 'heal') return false;
    if (this.pickedChoiceIndices.includes(idx)) return false;
    p.banishes -= 1;
    this.banishedKeys.add(`${c.kind}:${c.id}`);
    if (this.lockedChoice && this.lockedChoice.kind === c.kind && this.lockedChoice.id === c.id) {
      this.lockedChoice = null;
    }
    this.callbacks.onSound?.('clack');
    this.pushToast(`Sent ${c.name} to Backbench!`, '#64748b', '🚫');
    const replacements = this.generateUpgradeChoices(3, 0.1).filter(
      (cand) => !this.currentChoices.some((ex, i) => i !== idx && ex.kind === cand.kind && ex.id === cand.id)
    );
    if (replacements[0]) {
      this.currentChoices[idx] = replacements[0];
    } else {
      this.currentChoices[idx] = {
        kind: 'heal',
        id: 'hot_choc_refill',
        name: 'Emergency Hot Chocolate',
        subtitle: 'Maskawala & Co',
        icon: '🍫',
        rarity: 'common',
        color: '#7c2d12',
        effectLine: 'Heal 45% HP & +15 Coins',
      };
    }
    return true;
  }

  lockChoice(idx: number): boolean {
    const p = this.player;
    const c = this.currentChoices[idx];
    if (!c || p.locks <= 0 || c.kind === 'heal') return false;
    if (this.lockedChoice && this.lockedChoice.kind === c.kind && this.lockedChoice.id === c.id) {
      return false;
    }
    p.locks -= 1;
    this.lockedChoice = { ...c };
    this.callbacks.onSound?.('snap');
    this.pushToast(`Clipped ${c.name} for next roll!`, '#d97706', '🌼');
    return true;
  }

  generateUpgradeChoices(count: number, rarityBoost = 0): UpgradeChoice[] {
    const p = this.player;
    const pool: UpgradeChoice[] = [];
    const weightedPool: UpgradeChoice[] = [];

    // Check any ready Weapon Evolutions first (guaranteed custom frame slot!)
    const picked: UpgradeChoice[] = [];
    const usedKeys = new Set<string>();
    if (this.lockedChoice && !this.banishedKeys.has(`${this.lockedChoice.kind}:${this.lockedChoice.id}`)) {
      picked.push(this.lockedChoice);
      usedKeys.add(`${this.lockedChoice.kind}:${this.lockedChoice.id}`);
      this.lockedChoice = null;
    }
    const readyEvos = this.getReadyEvolutions();
    for (const evo of readyEvos) {
      if (picked.length >= count) break;
      const choice: UpgradeChoice = {
        kind: 'evolution',
        id: evo.weaponId,
        evoId: evo.id,
        name: evo.name,
        subtitle: `EVOLUTION · ${WEAPONS[evo.weaponId].name}`,
        icon: evo.icon,
        cutout: evo.cutout,
        rarity: 'mythic',
        isNew: true,
        color: evo.color,
        effectLine: evo.effectText,
        evoHint: '★ SUPER WEAPON READY!',
      };
      picked.push(choice);
      usedKeys.add(`evolution:${evo.id}`);
      usedKeys.add(`weapon:${evo.weaponId}`);
    }

    // Slot-freeing Weapon Unions!
    for (const u of this.getReadyUnions()) {
      if (picked.length >= count) break;
      picked.push({
        kind: 'union',
        id: u.id,
        unionId: u.id,
        name: u.name,
        subtitle: `UNION · FREES 1 SLOT`,
        icon: u.icon,
        cutout: u.cutout,
        rarity: 'mythic',
        isNew: true,
        color: u.color,
        effectLine: u.effectText,
        evoHint: `Merges ${WEAPONS[u.weaponA].name} + ${WEAPONS[u.weaponB].name}`,
      });
      usedKeys.add(`union:${u.id}`);
    }

    // Limit Break post-max overflow scaling for evolved weapons!
    for (const ow of p.weapons) {
      if (!ow.evolved || ow.level < 5) continue;
      const lbNext = (ow.limitBreak ?? 0) + 1;
      const def = WEAPONS[ow.id];
      const lbChoice: UpgradeChoice = {
        kind: 'limit_break',
        id: ow.id,
        name: `${ow.evolvedName ?? def.name} ★+${lbNext}`,
        subtitle: 'LIMIT BREAK',
        icon: def.icon,
        cutout: def.cutout,
        rarity: 'legendary',
        color: '#f59e0b',
        effectLine: '+18% DMG & +1 Level (infinite!)',
      };
      pool.push(lbChoice);
      weightedPool.push(lbChoice);
    }

    // Weapons (max 4 active slots; once full, only offer upgrades to owned!)
    const canAddWeapon = p.weapons.length < 4;
    for (const id of WEAPON_ORDER) {
      if (this.banishedKeys.has(`weapon:${id}`)) continue;
      const def = WEAPONS[id];
      const owned = p.weapons.find((w) => w.id === id);
      const evo = getEvolutionByWeapon(id);
      const evoHint = evo && !owned?.evolved
        ? owned
          ? `Pairs w/ ${TOMES[evo.tomeId].name} (${owned.level}/${evo.minWeaponLevel})`
          : `Evolves → ${evo.name}`
        : undefined;
      if (owned && !owned.evolved) {
        const c: UpgradeChoice = {
          kind: 'weapon',
          id,
          name: def.name,
          subtitle: `Lv ${owned.level} → ${owned.level + 1}`,
          icon: def.icon,
          cutout: def.cutout,
          rarity: this.rollRarity(rarityBoost),
          levelAfter: owned.level + 1,
          color: def.color,
          effectLine: `Power up · ${def.shortTag}`,
          evoHint,
        };
        pool.push(c);
        // Smart boost: push weapons toward their Evolution!
        const weight = evo && owned.level < evo.minWeaponLevel ? (this.getTomeLevel(evo.tomeId) > 0 ? 4 : 2) : 1;
        for (let k = 0; k < weight; k++) weightedPool.push(c);
      } else if (!owned && canAddWeapon) {
        const c: UpgradeChoice = {
          kind: 'weapon',
          id,
          name: def.name,
          subtitle: `NEW · ${def.shortTag}`,
          icon: def.icon,
          cutout: def.cutout,
          rarity: def.rarity,
          isNew: true,
          levelAfter: 1,
          color: def.color,
          effectLine: shortText(def.lore, 64),
          evoHint,
        };
        pool.push(c);
        weightedPool.push(c);
      }
    }

    // Tomes
    for (const id of TOME_ORDER) {
      if (this.banishedKeys.has(`tome:${id}`)) continue;
      const def = TOMES[id];
      const lvl = this.getTomeLevel(id);
      const evo = getEvolutionByTome(id);
      const matchingWeapon = evo ? p.weapons.find((w) => w.id === evo.weaponId && !w.evolved) : undefined;
      const evoHint = evo && matchingWeapon ? `Evolves ${WEAPONS[evo.weaponId].name}!` : undefined;
      const c: UpgradeChoice = {
        kind: 'tome',
        id,
        name: def.name,
        subtitle: lvl > 0 ? `Lv ${lvl} → ${lvl + 1}` : `TOME · ${def.subtitle}`,
        icon: def.icon,
        rarity: this.rollRarity(rarityBoost),
        levelAfter: lvl + 1,
        isNew: lvl === 0,
        color: def.color,
        effectLine: def.effectText,
        evoHint,
      };
      pool.push(c);
      // Strongly boost missing matching Tome when player is already building the weapon!
      const weight = matchingWeapon && lvl === 0 ? 4 : 1;
      for (let k = 0; k < weight; k++) weightedPool.push(c);
    }

    // Relics (boost rare odds cleanly!)
    for (const id of RELIC_ORDER) {
      if (this.banishedKeys.has(`relic:${id}`)) continue;
      const def = RELICS[id];
      const stacks = this.getRelicStacks(id);
      if (stacks >= MAX_RELIC_STACKS[id]) continue;
      const c: UpgradeChoice = {
        kind: 'relic',
        id,
        name: def.name,
        subtitle: stacks > 0 ? `×${stacks} → ×${stacks + 1}` : `RELIC`,
        icon: def.icon,
        cutout: def.cutout,
        rarity: def.rarity,
        isNew: stacks === 0,
        color: def.color,
        effectLine: def.effectText,
      };
      pool.push(c);
      weightedPool.push(c);
    }

    const srcPool = weightedPool.length > 0 ? weightedPool : pool;
    let guard = 0;
    while (picked.length < count && guard < 150) {
      guard += 1;
      const cand = this.rng.pick(srcPool);
      const key = `${cand.kind}:${cand.id}`;
      if (usedKeys.has(key)) continue;
      if (cand.id === 'teal_polo' || cand.id === 'flower_clutch') {
        usedKeys.add(key);
        picked.push(cand);
        continue;
      }
      if (picked.length === 0 && cand.kind !== 'weapon' && this.rng.chance(0.5)) continue;
      usedKeys.add(key);
      picked.push(cand);
    }
    if (picked.length < count) {
      picked.push({
        kind: 'heal',
        id: 'hot_choc_refill',
        name: 'Emergency Hot Chocolate',
        subtitle: 'Maskawala & Co',
        icon: '🍫',
        rarity: 'common',
        color: '#7c2d12',
        effectLine: 'Heal 45% HP & +15 Coins',
      });
    }
    return picked;
  }

  private grantChoiceEffect(choice: UpgradeChoice): void {
    const p = this.player;
    if (choice.kind === 'evolution' && choice.evoId) {
      const evo = EVOLUTIONS[choice.evoId];
      const existing = p.weapons.find((w) => w.id === evo.weaponId);
      if (existing) {
        existing.evolved = true;
        existing.evolvedId = evo.id;
        existing.evolvedName = evo.name;
        existing.level += 1;
      }
      this.evolutionsThisRun += 1;
      if (this.callbacks.onDiscovery) {
        this.callbacks.onDiscovery('evolution', evo.id);
      } else if (!this.save.discoveredEvolutions.includes(evo.id)) {
        this.save.discoveredEvolutions.push(evo.id);
      }
      this.callbacks.onPersist?.();
      this.screenFlash = 0.72;
      this.screenFlashColor = '#fef08a';
      this.shake = 14;
      this.callbacks.onSound?.('evolution');
      this.pushToast(`EVOLVED: ${evo.name}! ★`, evo.color, evo.icon, evo.cutout);
      this.burstParticles(p.x, p.y, 24, evo.color, 34, 'confetti', 310);
    } else if (choice.kind === 'union' && choice.unionId) {
      const u = UNIONS[choice.unionId];
      const wA = p.weapons.find((w) => w.id === u.weaponA);
      const wB = p.weapons.find((w) => w.id === u.weaponB);
      if (wA && wB) {
        wA.level = Math.max(wA.level, wB.level) + 2;
        wA.evolved = true;
        wA.unionId = u.id;
        wA.evolvedName = u.name;
        p.weapons = p.weapons.filter((w) => w !== wB);
      }
      this.evolutionsThisRun += 1;
      this.screenFlash = 0.72;
      this.screenFlashColor = '#e9d5ff';
      this.callbacks.onSound?.('synergy');
      this.pushToast(`UNION FORGED: ${u.name}! (+1 slot free!)`, u.color, u.icon, u.cutout);
      this.burstParticles(p.x, p.y, 24, u.color, 34, 'confetti', 310);
    } else if (choice.kind === 'limit_break') {
      const id = choice.id as WeaponId;
      const existing = p.weapons.find((w) => w.id === id);
      if (existing) {
        existing.limitBreak = (existing.limitBreak ?? 0) + 1;
        existing.level += 1;
        this.callbacks.onSound?.('levelup');
        this.pushToast(`LIMIT BREAK: ${existing.evolvedName ?? WEAPONS[id].name} ★+${existing.limitBreak}!`, '#f59e0b', '★');
      }
    } else if (choice.kind === 'weapon') {
      const id = choice.id as WeaponId;
      const existing = p.weapons.find((w) => w.id === id);
      if (existing) existing.level += 1;
      else if (p.weapons.length < 4) p.weapons.push({ id, level: 1, timer: 0.15, phase: 0 });
      else {
        p.coins += 40;
        p.hp = Math.min(p.maxHp, p.hp + 25);
        this.pushToast('4-Weapon Cap! +40 Coins & +25 HP', '#f59e0b', '💎');
      }
      this.callbacks.onDiscovery?.('weapon', id);
    } else if (choice.kind === 'tome') {
      const id = choice.id as TomeId;
      const existing = p.tomes.find((t) => t.id === id);
      if (existing) existing.level += 1;
      else p.tomes.push({ id, level: 1 });
      this.callbacks.onDiscovery?.('tome', id);
    } else if (choice.kind === 'relic') {
      this.grantRelic(choice.id as RelicId);
    } else if (choice.kind === 'heal') {
      p.hp = Math.min(p.maxHp, p.hp + Math.round(p.maxHp * 0.45));
      p.coins += 15;
    }
    this.checkSynergies();
  }

  applyChoice(choice: UpgradeChoice): void {
    const idx = this.currentChoices.indexOf(choice);
    if (idx >= 0 && this.pickedChoiceIndices.includes(idx)) return;
    if (idx >= 0) this.pickedChoiceIndices.push(idx);
    this.grantChoiceEffect(choice);

    if (this.levelUpRoll && this.levelUpRoll.picksRemaining > 1) {
      this.levelUpRoll.picksRemaining -= 1;
      this.callbacks.onSound?.('snap');
      // Refresh level-up modal cleanly so player picks their 2nd card!
      this.setMode('levelup');
      return;
    }

    if (this.getRelicStacks('sticky_notes') > 0) {
      this.pushToast(`📝 "${this.rng.pick(STICKY_NOTE_MESSAGES)}"`, '#ca8a04', '📝');
    }
    this.levelUpRoll = null;
    this.pickedChoiceIndices = [];
    this.setMode('playing');
  }

  claimAllLevelUpChoices(): void {
    for (let i = 0; i < this.currentChoices.length; i++) {
      if (this.pickedChoiceIndices.includes(i)) continue;
      this.pickedChoiceIndices.push(i);
      this.grantChoiceEffect(this.currentChoices[i]!);
    }
    this.callbacks.onSound?.('jackpot');
    if (this.getRelicStacks('sticky_notes') > 0) {
      this.pushToast(`📝 "${this.rng.pick(STICKY_NOTE_MESSAGES)}"`, '#ca8a04', '📝');
    }
    this.levelUpRoll = null;
    this.pickedChoiceIndices = [];
    this.setMode('playing');
  }

  grantRelic(id: RelicId): void {
    const p = this.player;
    p.relics[id] = (p.relics[id] ?? 0) + 1;
    if (id === 'maskawala_hc') {
      p.maxHp += 30;
      p.hp = Math.min(p.maxHp, p.hp + 30);
    } else if (id === 'home_tiffin') {
      p.maxHp += 20;
      p.hp = Math.min(p.maxHp, p.hp + 20);
    } else if (id === 'sticky_notes') {
      p.rerolls += 1;
    } else if (id === 'int_max_key') {
      p.intMaxAvailable = true;
    }
    this.callbacks.onDiscovery?.('relic', id);
    this.checkSynergies();
  }

  private checkSynergies(): void {
    const p = this.player;
    this.recomputeSets();
    if (!p.hasFullBelly && this.getRelicStacks('home_tiffin') > 0 && this.getRelicStacks('maskawala_hc') > 0) {
      p.hasFullBelly = true;
      const bonus = Math.round(p.maxHp * 0.2);
      p.maxHp += bonus;
      p.hp = Math.min(p.maxHp, p.hp + bonus);
      this.callbacks.onSound?.('synergy');
      this.pushToast('SYNERGY: FULL BELLY BUFF! (+20% HP & Heals)', '#2563eb', '🍱');
    }
    if (p.hasHoldMyHand) return;
    const hasPolo = this.getRelicStacks('teal_polo') > 0;
    const hasHands = this.getRelicStacks('cold_hands_glove') > 0;
    const staticLv = p.weapons.find((w) => w.id === 'static_arc')?.level ?? 0;
    if ((hasPolo && hasHands) || (hasPolo && staticLv >= 2)) {
      p.hasHoldMyHand = true;
      this.save.synergyUnlocked = true;
      this.callbacks.onPersist?.();
      this.screenFlash = 0.7;
      this.screenFlashColor = '#ffe4e6';
      this.callbacks.onSound?.('synergy');
      this.pushToast('SYNERGY: HOLD MY HAND! ⚡♥', '#e11d48', '🤝', './assets/cutouts/teal-polo-clutched.png');
      this.burstParticles(p.x, p.y, 24, '#fb7185', 26, 'heart', 210);
    }
  }

  private openChest(isBossChest = false): void {
    this.chestsOpened += 1;
    const luck = this.getLuck();
    const availableRelics = RELIC_ORDER.filter((id) => this.getRelicStacks(id) < MAX_RELIC_STACKS[id]);
    const rollMulti = this.rng.next();
    const slotCount: 1 | 3 | 5 =
      rollMulti < Math.min(0.14, (isBossChest ? 0.08 : 0.04) * luck)
        ? 5
        : rollMulti < Math.min(0.45, (isBossChest ? 0.34 : 0.2) * luck)
        ? 3
        : 1;
    const isJackpot = slotCount >= 3 || (isBossChest ? this.rng.chance(0.45) : this.rng.chance(0.28));
    const baseCoins = isBossChest ? 14 : 8;
    const jackpotBonusCoins = isJackpot ? Math.round(this.rng.range(10, 22) * (slotCount === 5 ? 1.4 : 1)) : 0;
    const bonusDrops: NonNullable<ChestReward['bonusDrops']> = [];

    if (availableRelics.length === 0) {
      const total = baseCoins + 8 + jackpotBonusCoins;
      this.player.coins += total;
      this.player.hp = Math.min(this.player.maxHp, this.player.hp + Math.round(this.player.maxHp * 0.15));
      this.callbacks.onSound?.('chest');
      this.pendingChestReward = {
        kind: 'coins',
        name: slotCount === 5 ? '5-SLOT COIN RAIN!!' : isJackpot ? 'JACKPOT COIN VAULT!' : 'Maxed Relics Cache',
        icon: '💎',
        rarity: slotCount >= 3 || isJackpot ? 'legendary' : 'rare',
        desc: `+${total} Coins & +15% HP`,
        color: '#f59e0b',
        isJackpot,
        jackpotBonusCoins: total,
        slotCount,
      };
      this.setMode('chest');
      return;
    }

    const unownedIconic: RelicId[] = [];
    if (this.getRelicStacks('teal_polo') === 0) unownedIconic.push('teal_polo');
    if (this.getRelicStacks('flower_clutch') === 0) unownedIconic.push('flower_clutch');
    if (this.getRelicStacks('int_max_key') === 0 && this.rng.chance(0.35)) unownedIconic.push('int_max_key');

    const pickedRelic =
      unownedIconic.length > 0 && this.rng.chance(0.65)
        ? this.rng.pick(unownedIconic)
        : this.rng.pick(availableRelics);

    const def = RELICS[pickedRelic];
    this.grantRelic(pickedRelic);
    const stacks = this.getRelicStacks(pickedRelic);
    this.player.coins += baseCoins + jackpotBonusCoins;

    // Multi-item bonus drops for 3-slot & 5-slot chests!
    const extraCount = slotCount - 1;
    for (let i = 0; i < extraCount; i++) {
      const moreRelics = RELIC_ORDER.filter((id) => this.getRelicStacks(id) < MAX_RELIC_STACKS[id]);
      if (moreRelics.length > 0 && this.rng.chance(0.45)) {
        const extraId = this.rng.pick(moreRelics);
        const ed = RELICS[extraId];
        this.grantRelic(extraId);
        bonusDrops.push({ icon: ed.icon, name: ed.name, color: ed.color, cutout: ed.cutout, valueText: 'RELIC' });
      } else if (this.rng.chance(0.35)) {
        const healAmt = Math.round(this.player.maxHp * 0.14);
        this.player.hp = Math.min(this.player.maxHp, this.player.hp + healAmt);
        bonusDrops.push({ icon: '🍫', name: 'Hot Choc Sip', color: '#7c2d12', valueText: `+${healAmt} HP` });
      } else {
        const cAmt = Math.round(this.rng.range(6, 14));
        this.player.coins += cAmt;
        bonusDrops.push({ icon: '💰', name: 'Bonus Coins', color: '#f59e0b', valueText: `+${cAmt}` });
      }
    }

    this.burstParticles(this.player.x, this.player.y, 14, def.color, isJackpot ? 30 : 20, 'confetti', isJackpot ? 280 : 220);

    // Build tantalizing decoy reel entries for the gambling spin (reveal SFX plays once on settle!)
    const reelItems: NonNullable<ChestReward['reelItems']> = [];
    for (let i = 0; i < 12; i++) {
      const rId = this.rng.pick(RELIC_ORDER);
      const rd = RELICS[rId];
      reelItems.push({ name: rd.name, icon: rd.icon, cutout: rd.cutout, color: rd.color, rarity: rd.rarity });
    }

    this.pendingChestReward = {
      kind: 'relic',
      name: def.name,
      icon: def.icon,
      cutout: def.cutout,
      rarity: def.rarity,
      desc: `${def.effectText}${stacks > 1 ? ` (×${stacks})` : ''}${isJackpot ? ` · +${baseCoins + jackpotBonusCoins} coins!` : ` · +${baseCoins} coins`}`,
      color: def.color,
      isJackpot,
      jackpotBonusCoins: baseCoins + jackpotBonusCoins,
      slotCount,
      bonusDrops,
      reelItems,
    };
    this.setMode('chest');
  }

  // ---- PASSIVE TIMERS ----
  private checkPassiveTimers(dt: number): void {
    const p = this.player;
    // Tome of Class Bell shockwave pulse
    const tBell = this.getTomeLevel('tome_bell');
    if (tBell > 0) {
      p.timer555Acc += dt;
      if (p.timer555Acc >= Math.max(2.2, 5.2 - tBell * 0.55)) {
        p.timer555Acc = 0;
        const rad = 140 * this.getAreaMult();
        this.addParticle({ x: p.x, y: p.y, z: 6, vx: 0, vy: 0, vz: 0, size: rad, color: '#fb923c', life: 0.25, maxLife: 0.25, shape: 'ring', rot: 0, rotSpeed: 0 });
        for (const e of this.enemies) {
          if (Math.hypot(e.x - p.x, e.y - p.y) < rad) {
            this.damageEnemy(e, 26 * tBell * this.getDamageMult(), (e.x - p.x) / 80, (e.y - p.y) / 80, 220, false);
          }
        }
      }
    }

    // Hold-Hands Heart Pulse (scales with stacks!)
    const gloves = this.getRelicStacks('cold_hands_glove');
    if (gloves > 0 || p.hasHoldMyHand) {
      p.handholdTimer -= dt;
      if (p.handholdTimer <= 0) {
        p.handholdTimer = p.hasHoldMyHand ? 6.5 : 10;
        const pulseDmg = (22 + 12 * Math.max(1, gloves)) * this.getDamageMult();
        this.burstParticles(p.x, p.y, p.z + 18, '#fb7185', 14, 'heart', 175);
        p.hp = Math.min(p.maxHp, p.hp + 5 + Math.max(1, gloves));
        for (const e of this.enemies) {
          if (Math.hypot(e.x - p.x, e.y - p.y) < 190) {
            this.damageEnemy(e, pulseDmg, (e.x - p.x) / 80, (e.y - p.y) / 80, 260, p.hasHoldMyHand);
          }
        }
      }
    }

    // Home-Cooked Tiffin gentle regen
    const tiffin = this.getRelicStacks('home_tiffin');
    if (tiffin > 0) {
      p.tiffinHealTimer -= dt;
      if (p.tiffinHealTimer <= 0) {
        p.tiffinHealTimer = 8;
        const heal = 6 * tiffin;
        p.hp = Math.min(p.maxHp, p.hp + heal);
        this.addFloat(p.x, p.y, 34, `+${heal} 🍱`, '#2563eb', 13, false);
      }
    }

    // Flute of Serenity calming wave
    const flute = this.getRelicStacks('krishna_flute');
    if (flute > 0) {
      p.fluteTimer -= dt;
      if (p.fluteTimer <= 0) {
        p.fluteTimer = 9;
        this.addParticle({ x: p.x, y: p.y, z: p.z + 8, vx: 0, vy: 0, vz: 0, size: 220, color: '#38bdf8', life: 0.4, maxLife: 0.4, shape: 'ring', rot: 0, rotSpeed: 0 });
        this.healPlayer(Math.round(5 * flute * this.getArtMult()), '🪈');
        for (const e of this.enemies) {
          if (Math.hypot(e.x - p.x, e.y - p.y) < 220) e.latchedTimer = Math.max(e.latchedTimer, 1.8);
        }
      }
    }

    // Floral Vase Charm periodic healing petal aura (art ref: painting-lotus-pot.jpg!)
    const vase = this.getRelicStacks('floral_vase');
    if (vase > 0) {
      p.floralVaseTimer -= dt;
      if (p.floralVaseTimer <= 0) {
        p.floralVaseTimer = 11;
        this.addParticle({ x: p.x, y: p.y, z: p.z + 8, vx: 0, vy: 0, vz: 0, size: 170, color: '#ec4899', life: 0.35, maxLife: 0.35, shape: 'ring', rot: 0, rotSpeed: 0 });
        this.burstParticles(p.x, p.y, p.z + 16, '#fbcfe8', 10, 'heart', 120);
        this.healPlayer(Math.round(7 * vase * this.getArtMult()), '🏺');
      }
    }

    // Dec 31 Confetti Cannon
    if (this.getRelicStacks('dec31_confetti') > 0) {
      p.confettiTimer -= dt;
      if (p.confettiTimer <= 0) {
        p.confettiTimer = 31;
        this.triggerConfettiNova('DEC 31 CONFETTI BLAST!! 🎉');
      }
    }
  }

  getReadyUnions(): UnionDef[] {
    const out: UnionDef[] = [];
    for (const uid of UNION_ORDER) {
      const u = UNIONS[uid];
      const wA = this.player.weapons.find((w) => w.id === u.weaponA);
      const wB = this.player.weapons.find((w) => w.id === u.weaponB);
      if (!wA || !wB || wA.unionId || wB.unionId) continue;
      if (wA.level >= u.minLevel && wB.level >= u.minLevel) out.push(u);
    }
    return out;
  }

  healPlayer(amount: number, icon = '💗'): void {
    const p = this.player;
    const amt = Math.max(1, Math.round(amount * (p.hasFullBelly ? 1.15 : 1)));
    p.hp = Math.min(p.maxHp, p.hp + amt);
    this.addFloat(p.x, p.y, p.z + 36, `+${amt} ${icon}`, '#ec4899', 13, false);
    if (this.hasArcana('no_milk')) {
      this.addParticle({ x: p.x, y: p.y, z: p.z + 8, vx: 0, vy: 0, vz: 0, size: 165, color: '#f472b6', life: 0.3, maxLife: 0.3, shape: 'ring', rot: 0, rotSpeed: 0 });
      for (const e of this.enemies) {
        if (Math.hypot(e.x - p.x, e.y - p.y) < 165) this.damageEnemy(e, 45 * this.getDamageMult(), 0, 0, 220, false);
      }
    }
  }

  openArcanaModal(): void {
    const remaining = ARCANA_ORDER.filter((id) => !this.player.arcanas.includes(id));
    if (remaining.length === 0) return;
    const pool = [...remaining].sort(() => this.rng.next() - 0.5);
    this.pendingArcanaChoices = pool.slice(0, Math.min(3, pool.length));
    this.callbacks.onSound?.('levelup');
    this.setMode('arcana');
  }

  applyArcana(id: ArcanaId): void {
    if (!this.player.arcanas.includes(id)) {
      this.player.arcanas.push(id);
      const def = ARCANAS[id];
      this.callbacks.onSound?.('synergy');
      this.pushToast(`ARCANA: ${def.name}!`, def.color, def.icon);
      this.burstParticles(this.player.x, this.player.y, this.player.z + 18, def.color, 20, 'confetti', 220);
    }
    this.pendingArcanaChoices = [];
    this.setMode('playing');
  }

  triggerMiniEvent(idx: number): void {
    const p = this.player;
    if (idx === 0) {
      const ang = this.rng.range(0, Math.PI * 2);
      this.spawnShrineAt('tiffin_pod', p.x + Math.cos(ang) * 260, p.y + Math.sin(ang) * 260);
      this.pushToast('EVENT: Home Tiffin Drop Pod landed nearby! 🍱', '#2563eb', '🪂');
    } else if (idx === 1) {
      this.pushToast('EVENT: FC Road 6 PM Rush Hour! 🛺', '#eab308', '🛺');
      for (let i = 0; i < 6 && this.enemies.length < MAX_ENEMIES; i++) {
        const a = (i / 6) * Math.PI * 2;
        this.spawnEnemy('fc_auto', p.x + Math.cos(a) * 390, p.y + Math.sin(a) * 390);
      }
    } else if (idx === 2) {
      this.pushToast('EVENT: Golden Coin-Pinata Macaque Rush! 🪙', '#65a30d', '🪷');
      for (let i = 0; i < 5 && this.enemies.length < MAX_ENEMIES; i++) {
        const a = (i / 5) * Math.PI * 2;
        const m = this.spawnEnemy('macaque_bandit', p.x + Math.cos(a) * 360, p.y + Math.sin(a) * 360);
        m.coins = 5;
      }
    } else {
      this.pushToast('EVENT: Free Grading Anvil dropped nearby! 🔨', '#0284c7', '🔨');
      const ang = this.rng.range(0, Math.PI * 2);
      this.spawnShrineAt('anvil', p.x + Math.cos(ang) * 250, p.y + Math.sin(ang) * 250);
    }
  }

  transitionToNextMap(): void {
    const idx = MAP_ORDER.indexOf(this.mapId);
    const nextMap = MAP_ORDER[(idx + 1) % MAP_ORDER.length]!;
    this.mapId = nextMap;
    this.enemies = [];
    this.bosses = [];
    this.projectiles = [];
    this.telegraphs = [];
    this.pickups = [];
    this.shrines = [];
    this.props = [];
    this.platforms = [];
    this.pillars = [];
    this.player.x = 0;
    this.player.y = 0;
    this.player.z = 0;
    this.player.groundZ = 0;
    this.camX = 0;
    this.camY = 0;
    this.generatePlatforms();
    this.spawnInitialShrines();
    this.generateProps();
    this.generatePillars();
    this.spawnInitialWave();
    this.nextBossTime = this.timeSec + 75;
    this.screenFlash = 0.65;
    this.screenFlashColor = '#e9d5ff';
    this.callbacks.onMapTransition?.(nextMap);
    this.callbacks.onSound?.('synergy');
    this.pushToast(`WARPED → ${MAPS[nextMap].name}! Build kept!`, MAPS[nextMap].accent, '🌀');
  }

  checkChallenges(won: boolean): void {
    const earned: ChallengeId[] = [];
    if (this.bossesKilled.length > 0 && this.milkHitsTaken === 0) earned.push('clean_dev');
    if (this.maxCombo >= 100) earned.push('fever_100');
    if (this.save.modifiers?.inverse && (won || this.timeSec >= 180)) earned.push('win_inverse');
    if (this.evolutionsThisRun >= 2) earned.push('double_evo');
    if (this.pillarCrushes >= 5) earned.push('pillar_wrecker');
    if (this.player.level >= 31) earned.push('level_31');
    let added = false;
    for (const cid of earned) {
      if (!this.save.completedChallenges.includes(cid)) {
        this.save.completedChallenges.push(cid);
        const def = CHALLENGES.find((c) => c.id === cid);
        if (def) this.pushToast(`CONTRACT STAMPED: ${def.title} (+2% coins!)`, '#10b981', def.icon);
        added = true;
      }
    }
    if (added) this.callbacks.onPersist?.();
  }

  private triggerConfettiNova(msg: string): void {
    const p = this.player;
    this.shake = 10;
    this.screenFlash = 0.35;
    this.screenFlashColor = '#fef3c7';
    this.callbacks.onSound?.('synergy');
    this.pushToast(msg, '#f97316', '🎉');
    this.burstParticles(p.x, p.y, 24, '#ff6f9c', 32, 'confetti', 310);
    const dmg = 85 * this.getDamageMult();
    for (const e of this.enemies) {
      if (Math.hypot(e.x - p.x, e.y - p.y) < 420) this.damageEnemy(e, dmg, 0, 0, 260, true);
    }
    for (const b of this.bosses) this.damageBoss(b, dmg, true);
  }

  // ---- FX HELPERS ----
  private addArc(x1: number, y1: number, x2: number, y2: number, color: string, width: number, z = this.player.z + 12): void {
    const pts = [{ x: x1, y: y1 }];
    const steps = 4;
    for (let i = 1; i < steps; i++) {
      const t = i / steps;
      pts.push({
        x: x1 + (x2 - x1) * t + this.rng.range(-18, 18),
        y: y1 + (y2 - y1) * t + this.rng.range(-18, 18),
      });
    }
    pts.push({ x: x2, y: y2 });
    this.arcs.push({ points: pts, z, life: 0.16, maxLife: 0.16, color, width });
  }

  private addParticle(pt: Particle): void {
    if (this.particles.length >= MAX_PARTICLES) this.particles.shift();
    this.particles.push(pt);
  }

  private burstParticles(x: number, y: number, z: number, color: string, count: number, shape: Particle['shape'], speed: number): void {
    const palette = ['#ff6f9c', '#ffd452', '#4de1a0', '#8f6cff', '#38bdf8'];
    for (let i = 0; i < count; i++) {
      const ang = this.rng.range(0, Math.PI * 2);
      const sp = this.rng.range(speed * 0.35, speed);
      this.addParticle({
        x,
        y,
        z,
        vx: Math.cos(ang) * sp,
        vy: Math.sin(ang) * sp,
        vz: this.rng.range(60, 210),
        size: shape === 'confetti' ? this.rng.range(6, 10) : this.rng.range(4, 8),
        color: shape === 'confetti' ? this.rng.pick(palette) : color,
        life: this.rng.range(0.3, 0.72),
        maxLife: 0.72,
        shape,
        rot: this.rng.range(0, Math.PI * 2),
        rotSpeed: this.rng.range(-9, 9),
        gravity: 540,
      });
    }
  }

  private addFloat(x: number, y: number, z: number, text: string, color: string, size: number, isCrit: boolean): void {
    if (this.floats.length >= MAX_FLOATS) this.floats.shift();
    const minX = this.camX - this.viewW / 2 + 30;
    const maxX = this.camX + this.viewW / 2 - 30;
    const cx = Math.max(minX, Math.min(maxX, x));
    this.floats.push({ x: cx, y, z, vy: isCrit ? 62 : 46, text, color, size, life: isCrit ? 0.8 : 0.58, maxLife: isCrit ? 0.8 : 0.58, isCrit });
  }

  pushToast(text: string, color: string, icon?: string, cutout?: string): void {
    this.toasts.unshift({ text, color, timer: 3.1, duration: 3.1, icon, cutout });
    if (this.toasts.length > 3) this.toasts.pop();
  }

  private updateFx(dt: number): void {
    this.particles = this.particles.filter((pt) => {
      pt.life -= dt;
      if (pt.life <= 0) return false;
      pt.x += pt.vx * dt;
      pt.y += pt.vy * dt;
      if (pt.gravity) {
        pt.vz -= pt.gravity * dt;
        pt.z = Math.max(0, pt.z + pt.vz * dt);
      } else {
        pt.z += pt.vz * dt;
      }
      pt.rot += pt.rotSpeed * dt;
      return true;
    });
    this.arcs = this.arcs.filter((a) => {
      a.life -= dt;
      return a.life > 0;
    });
    this.floats = this.floats.filter((f) => {
      f.life -= dt;
      f.z += f.vy * dt;
      return f.life > 0;
    });
    this.toasts = this.toasts.filter((t) => {
      t.timer -= dt;
      return t.timer > 0;
    });
  }

  private updateCamera(dt: number): void {
    const blend = Math.min(1, dt * 8.5);
    this.camX += (this.player.x - this.camX) * blend;
    this.camY += (this.player.y - this.camY) * blend;
  }

  buildSummary(victory: boolean): RunSummary {
    const p = this.player;
    const diff = DIFFICULTIES[this.save.difficulty ?? 'normal'];
    const modMult =
      (this.save.modifiers?.hyper ? 1.45 : 1) *
      (this.save.modifiers?.inverse ? 1.5 : 1) *
      this.getChallengeCoinBonus() *
      (this.player.activeSets.includes('PUNE') ? 1.25 : 1);
    const rawCoins = Math.max(
      10,
      Math.round((p.coins * 0.25 + this.timeSec * 0.16 + p.kills * 0.08 + this.bossesKilled.length * 30) * diff.coins * modMult)
    );
    const base = !victory ? this.runBankedBaseline : null;
    return {
      mapId: this.mapId,
      loopNumber: this.loopNumber,
      timeSec: Math.floor(this.timeSec),
      level: p.level,
      kills: base ? Math.max(0, p.kills - base.kills) : p.kills,
      coinsEarned: base ? Math.max(0, rawCoins - base.coinsEarned) : rawCoins,
      maxCombo: this.maxCombo,
      bossesKilled: base ? this.bossesKilled.slice(base.bossesKilledLen) : [...this.bossesKilled],
      devBeaten: base ? this.bossesKilled.slice(base.bossesKilledLen).includes('dev') : this.bossesKilled.includes('dev'),
      synergyTriggered: p.hasHoldMyHand,
      intMaxUsed: this.intMaxUsedThisRun,
      wrapsCount: base ? Math.max(0, p.wraps - base.wraps) : p.wraps,
      bonksCount: base ? Math.max(0, p.bonks - base.bonks) : p.bonks,
      victory,
      difficulty: this.save.difficulty ?? 'normal',
      evolutions: p.weapons.filter((w) => w.evolvedId).map((w) => w.evolvedId!),
      modifiers: { ...(this.save.modifiers ?? { hurry: false, hyper: false, inverse: false }) },
      damageByWeapon: { ...this.damageByWeapon },
      damageDone: Math.round(base ? Math.max(0, this.damageDone - base.damageDone) : this.damageDone),
      weapons: p.weapons.map((w) => ({ id: w.id, level: w.level })),
      tomes: p.tomes.map((t) => ({ id: t.id, level: t.level })),
      relics: Object.entries(p.relics)
        .filter(([, s]) => (s ?? 0) > 0)
        .map(([id, s]) => ({ id: id as RelicId, stacks: s ?? 0 })),
      dateIso: new Date().toISOString(),
    };
  }
}
