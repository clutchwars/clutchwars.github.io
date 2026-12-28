import { BOSSES } from './data/bosses.ts';
import { ENEMIES } from './data/enemies.ts';
import { MAPS } from './data/maps.ts';
import { STICKY_NOTE_MESSAGES } from './data/meta.ts';
import { RELICS, RELIC_ORDER } from './data/relics.ts';
import { TOMES, TOME_ORDER } from './data/tomes.ts';
import { EVOLUTION_ORDER, EVOLUTIONS, WEAPONS, WEAPON_ORDER, getEvolutionByTome, getEvolutionByWeapon } from './data/weapons.ts';
import { SeededRng } from './rng.ts';
import type {
  BossEntity,
  BossId,
  ChestReward,
  DifficultyId,
  EnemyEntity,
  EnemyId,
  EvolutionDef,
  FloatingText,
  GameMode,
  HudToast,
  InputState,
  LevelUpRoll,
  LightningArc,
  MapId,
  Particle,
  PickupEntity,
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
  onDiscovery?: (kind: 'weapon' | 'tome' | 'relic' | 'enemy' | 'boss', id: string) => void;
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
  telegraphs: TelegraphZone[] = [];
  arcs: LightningArc[] = [];
  particles: Particle[] = [];
  floats: FloatingText[] = [];
  toasts: HudToast[] = [];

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

  constructor(save: SaveData, callbacks: EngineCallbacks = {}, seed: number = Date.now()) {
    this.save = save;
    this.callbacks = callbacks;
    this.rng = new SeededRng(seed);
    this.player = this.createPlayer();
    this.generateProps();
    this.spawnInitialShrines();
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

    this.enemies = [];
    this.bosses = [];
    this.projectiles = [];
    this.pickups = [];
    this.shrines = [];
    this.props = [];
    this.telegraphs = [];
    this.arcs = [];
    this.particles = [];
    this.floats = [];
    this.toasts = [];

    this.player = this.createPlayer();
    this.camX = this.player.x;
    this.camY = this.player.y;
    this.generateProps();
    this.spawnInitialShrines();
    this.spawnInitialWave();
    this.pushToast(`${MAPS[mapId].name} · Loop 0`, MAPS[mapId].accent, '✨');
    this.setMode('playing');
  }

  private createPlayer(): PlayerState {
    const ml = this.save.metaLevels;
    const maxHp = 120 + (ml.hp ?? 0) * 15;
    return {
      x: 0,
      y: 0,
      z: 0,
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
      squash: 1,
      flashTimer: 0,
      weapons: [{ id: 'chafa_clutch', level: 1, timer: 0.2, phase: 0 }],
      tomes: [],
      relics: {},
      hasHoldMyHand: false,
      intMaxAvailable: false,
      intMaxFlash: 0,
      storedCapDmg: 0,
      handholdTimer: 10,
      confettiTimer: 31,
      timer555Acc: 0,
      chaiSpeedTimer: 0,
      tiffinHealTimer: 8,
      fluteTimer: 9,
      supermanTimer: 0,
      happyMistTimer: 0,
      scooterDashTimer: 0,
      killSpeedTimer: 0,
      rerolls: 2,
      speedBoost: 1,
    };
  }

  setMode(mode: GameMode): void {
    this.mode = mode;
    this.callbacks.onModeChange?.(mode);
  }

  private generateProps(): void {
    const map = MAPS[this.mapId];
    const nearPads = [
      { x: 160, y: -120 },
      { x: -175, y: 150 },
      { x: 240, y: 210 },
    ];
    for (const p of nearPads) {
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
        radius: map.feature === 'static_marble' || map.feature === 'nali_bamboo' ? 66 : 31,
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
      for (let attempt = 0; attempt < 24; attempt++) {
        const x = this.rng.range(-HALF_WORLD + 140, HALF_WORLD - 140);
        const y = this.rng.range(-HALF_WORLD + 140, HALF_WORLD - 140);
        if (Math.hypot(x, y) < 240) continue;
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
    this.spawnShrineAt('greed', -250, -220);
    this.spawnShrineAt('hot_choc', -210, 290);
    this.spawnShrineAt('curse', 320, 260);
    this.spawnShrineAt('anvil', 0, -470);
  }

  private spawnShrineAt(kind: ShrineKind, x: number, y: number, bossUid?: number, labelOverride?: string): ShrineEntity {
    const meta: Record<ShrineKind, { label: string; color: string; radius: number }> = {
      charge: { label: 'CHARGE', color: '#f472b6', radius: 62 },
      greed: { label: 'GREED ×2', color: '#facc15', radius: 44 },
      curse: { label: 'DEV BELL', color: '#fb7185', radius: 44 },
      anvil: { label: 'ANVIL', color: '#38bdf8', radius: 44 },
      hot_choc: { label: 'MASKAWALA', color: '#9a3412', radius: 48 },
    };
    const m = meta[kind];
    const s: ShrineEntity = {
      uid: this.uidSeq++,
      kind,
      x: Math.max(-HALF_WORLD + 120, Math.min(HALF_WORLD - 120, x)),
      y: Math.max(-HALF_WORLD + 120, Math.min(HALF_WORLD - 120, y)),
      radius: bossUid ? 64 : m.radius,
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
  getDamageMult(): number {
    const ml = this.save.metaLevels;
    return (
      (1 + (ml.damage ?? 0) * 0.08 + this.getRelicStacks('gold_star_sticker') * 0.14) *
      (this.player.happyMistTimer > 0 ? 1.15 : 1)
    );
  }
  getAttackSpeedMult(): number {
    return Math.max(0.45, (1 - this.getTomeLevel('tome_bell') * 0.08) / (1 + this.getTomeLevel('modulo') * 0.1));
  }
  getAreaMult(): number {
    return Math.min(1.55, 1 + this.getTomeLevel('topology') * 0.12);
  }
  getKnockbackMult(): number {
    return 1 + this.getTomeLevel('clutch_grip') * 0.2 + this.getRelicStacks('strict_teacher_glare') * 0.4;
  }
  getCritChance(): number {
    return Math.min(
      0.72,
      0.08 +
        this.getTomeLevel('qed') * 0.1 +
        this.getRelicStacks('flower_clutch') * 0.2 +
        this.getRelicStacks('mikasa_scarf') * 0.15
    );
  }
  getCritMult(): number {
    return 1.85 + this.getTomeLevel('qed') * 0.28;
  }
  getWrapBonus(): number {
    return 1 + this.getTomeLevel('modulo');
  }
  getLuck(): number {
    return 1 + (this.save.metaLevels.luck ?? 0) * 0.1 + this.getTomeLevel('fc_attendance') * 0.18;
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
    const mult = Math.min(
      1.85,
      1 +
        (this.save.metaLevels.speed ?? 0) * 0.06 +
        this.getTomeLevel('bhs_stroll') * 0.1 +
        (p.chaiSpeedTimer > 0 ? 0.35 : 0) +
        (p.happyMistTimer > 0 ? 0.18 : 0) +
        (p.killSpeedTimer > 0 ? 0.24 : 0)
    );
    return base * mult * p.speedBoost;
  }
  getJumpVel(): number {
    return 565 * (1 + (this.save.metaLevels.jump ?? 0) * 0.08 + this.getTomeLevel('bhs_stroll') * 0.12);
  }

  // ---- MAIN UPDATE STEP ----
  step(rawDt: number, input: InputState): void {
    const dt = Math.min(0.05, Math.max(0, rawDt));
    // Update subtle toasts/flash even when paused on modals? Only during playing.
    if (this.mode !== 'playing') return;

    if (this.hitstop > 0) {
      this.hitstop = Math.max(0, this.hitstop - dt);
      this.shake = Math.max(0, this.shake - dt * 18);
      return;
    }

    this.timeSec += dt;
    this.shake = Math.max(0, this.shake - dt * 28);
    this.screenFlash = Math.max(0, this.screenFlash - dt * 2.8);
    this.activeBossBannerTimer = Math.max(0, this.activeBossBannerTimer - dt);
    this.wrapPulseTimer = Math.max(0, this.wrapPulseTimer - dt);
    this.anvilGraceTimer = Math.max(0, this.anvilGraceTimer - dt);
    this.onboardingTimer = Math.max(0, this.onboardingTimer - dt);

    if (this.comboTimer > 0) {
      this.comboTimer -= dt;
      if (this.comboTimer <= 0) this.combo = 0;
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

    this.updatePlayer(dt, input);
    this.updateProps(dt);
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
    p.chaiSpeedTimer = Math.max(0, p.chaiSpeedTimer - dt);
    p.happyMistTimer = Math.max(0, p.happyMistTimer - dt);
    p.scooterDashTimer = Math.max(0, p.scooterDashTimer - dt);
    p.killSpeedTimer = Math.max(0, p.killSpeedTimer - dt);
    p.supermanTimer = Math.max(0, p.supermanTimer - dt);
    p.intMaxFlash = Math.max(0, p.intMaxFlash - dt);
    p.squash += (1 - p.squash) * Math.min(1, dt * 14);

    if (p.z <= 0) p.coyoteTimer = 0.12;
    else p.coyoteTimer = Math.max(0, p.coyoteTimer - dt);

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
      p.dashCooldown = Math.max(0.45, 0.85 - this.getTomeLevel('tome_bell') * 0.06);
      p.invulnTimer = Math.max(p.invulnTimer, 0.24);
      p.dashDirX = mag > 0.08 ? nx : p.facingX;
      p.dashDirY = mag > 0.08 ? ny : p.facingY;
      p.squash = 1.28;
      if (this.getRelicStacks('retro_scooter') > 0) {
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
    }

    // Jump / Ground-Slam BONK! (Slam has a cooldown so Space-spamming isn't OP)
    if (p.jumpBuffer > 0) {
      if (p.coyoteTimer > 0 && p.z <= 4 && p.jumpCooldown <= 0) {
        p.vz = this.getJumpVel();
        p.coyoteTimer = 0;
        p.jumpBuffer = 0;
        p.slamming = false;
        p.squash = 1.32;
        this.callbacks.onSound?.('jump');
        this.burstParticles(p.x, p.y, 2, '#fff7ed', 7, 'dot', 110);
      } else if (p.z > 42 && !p.slamming && p.slamCooldown <= 0) {
        p.slamming = true;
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
    p.x = Math.max(-HALF_WORLD + 40, Math.min(HALF_WORLD - 40, p.x + p.vx * dt));
    p.y = Math.max(-HALF_WORLD + 40, Math.min(HALF_WORLD - 40, p.y + p.vy * dt));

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

    // Z-axis gravity & Lesson Plan air charge
    if (p.z > 0 || p.vz > 0) {
      p.vz -= GRAVITY * dt;
      p.z += p.vz * dt;
      if (this.getRelicStacks('lesson_plan') > 0 && p.z > 10) {
        p.storedCapDmg = Math.min(260 * this.getRelicStacks('lesson_plan'), p.storedCapDmg + dt * 130 * this.getRelicStacks('lesson_plan'));
      }
      if (p.z <= 0) {
        p.z = 0;
        const wasHeavySlam = p.slamming;
        p.vz = 0;
        p.jumpCooldown = 0.28;
        if (wasHeavySlam) {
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
          this.burstParticles(p.x, p.y, 2, '#fff7ed', 4, 'dot', 75);
        }
      }
    }
  }

  private performBonkSlam(heavy: boolean): void {
    const p = this.player;
    p.squash = heavy ? 0.62 : 0.78;
    p.bonks += 1;
    const radBase = heavy ? 128 : 88;
    const radius = radBase * this.getAreaMult() * (1 + this.getTomeLevel('bhs_stroll') * 0.18 + (this.save.metaLevels.jump ?? 0) * 0.06);
    const hanumanMult = 1 + this.getRelicStacks('hanuman_resolve') * 0.35;
    const dmg =
      ((heavy ? 30 : 12) *
        this.getDamageMult() *
        (1 + this.getTomeLevel('bhs_stroll') * 0.22 + (this.save.metaLevels.jump ?? 0) * 0.12) +
        p.storedCapDmg) *
      hanumanMult;
    p.storedCapDmg = 0;

    this.shake = Math.max(this.shake, heavy ? 11 : 5);
    if (heavy) this.hitstop = Math.max(this.hitstop, 0.04);
    this.callbacks.onSound?.(heavy ? 'bonk_heavy' : 'bonk');

    // Expanding shockwave ring
    this.addParticle({
      x: p.x,
      y: p.y,
      z: 3,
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
      if (pr.kind === 'jump_pad' && d < pr.radius + p.radius * 0.6 && p.z < 14 && (!pr.cooldown || pr.cooldown <= 0)) {
        const bounceMult = p.jumpPadFatigue > 0 ? 0.94 : 1.38;
        p.vz = this.getJumpVel() * bounceMult;
        p.coyoteTimer = 0;
        p.squash = 1.45;
        pr.cooldown = JUMP_PAD_COOLDOWN;
        pr.maxCooldown = JUMP_PAD_COOLDOWN;
        p.jumpPadFatigue = 1.4;
        this.callbacks.onSound?.('jump');
        this.burstParticles(pr.x, pr.y, 4, pr.color, 12, 'star', 190);
        this.addFloat(pr.x, pr.y, 26, bounceMult > 1 ? 'BOING!' : 'HOP', '#d97706', 14, bounceMult > 1);
      } else if (pr.kind === 'escalator' && d < pr.radius && p.z < 12) {
        p.vx += (pr.dirX ?? 1) * 560 * dt;
        p.vy += (pr.dirY ?? 0) * 560 * dt;
      } else if (pr.kind === 'speed_breaker' && d < pr.radius && p.z < 8) {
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
  }

  private updateShrines(dt: number): void {
    const p = this.player;
    for (const s of this.shrines) {
      s.bob += dt * 2.8;
      if (s.used) continue;
      const d = Math.hypot(p.x - s.x, p.y - s.y);
      const inside = d <= s.radius + p.radius * 0.65;

      if (s.kind === 'charge') {
        if (inside) {
          const shrineSpeed = 1 + this.getRelicStacks('mandala_blessing') * 0.25;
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
              this.openLevelUpModal();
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
          const heal = Math.round(p.maxHp * 0.42);
          p.hp = Math.min(p.maxHp, p.hp + heal);
          p.chaiSpeedTimer = 7.5;
          this.callbacks.onSound?.('levelup');
          this.burstParticles(s.x, s.y, 12, '#fef3c7', 16, 'heart', 150);
          this.addFloat(p.x, p.y, 38, `+${heal} 🍫`, '#7c2d12', 18, true);
          this.pushToast('Maskawala Hot Chocolate! +42% HP + Zoomies!', '#7c2d12', '🍫');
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
        // Continuous orbiting geometry compasses
        const count = def.baseCount + Math.floor(ow.level / 2);
        const orbitRad = def.baseRange * this.getAreaMult() + ow.level * 8;
        ow.timer -= dt;
        if (ow.timer <= 0) {
          ow.timer = Math.max(0.14, def.baseCooldown * atkMult);
          const dmg = (def.baseDamage + (ow.level - 1) * 7) * this.getDamageMult();
          for (let i = 0; i < count; i++) {
            const ang = ow.phase + (i / count) * Math.PI * 2;
            const ix = p.x + Math.cos(ang) * orbitRad;
            const iy = p.y + Math.sin(ang) * orbitRad;
            for (const e of this.enemies) {
              if (Math.hypot(e.x - ix, e.y - iy) < 22 * this.getAreaMult() + e.radius) {
                this.damageEnemy(e, dmg, Math.cos(ang), Math.sin(ang), def.knockback * this.getKnockbackMult(), false);
              }
            }
            for (const b of this.bosses) {
              if (Math.hypot(b.x - ix, b.y - iy) < 24 * this.getAreaMult() + b.radius) {
                this.damageBoss(b, dmg, false);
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
    const list: Array<{ x: number; y: number; d: number }> = [];
    for (const b of this.bosses) {
      const d = Math.hypot(b.x - p.x, b.y - p.y);
      if (d <= maxRange * 1.4) list.push({ x: b.x, y: b.y, d: d * 0.7 });
    }
    for (const e of this.enemies) {
      const d = Math.hypot(e.x - p.x, e.y - p.y);
      if (d <= maxRange) list.push({ x: e.x, y: e.y, d });
    }
    list.sort((a, b) => a.d - b.d);
    if (list.length === 0) {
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
        this.damageEnemy(e, dmg, (e.x - p.x) / (d || 1), (e.y - p.y) / (d || 1), def.knockback * this.getKnockbackMult() * (evolved ? 1.55 : 1), evolved);
      }
    }
    for (const b of this.bosses) {
      if (Math.hypot(b.x - p.x, b.y - p.y) <= rad + b.radius) this.damageBoss(b, dmg, evolved);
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
    const def = WEAPONS.lotus_lure;
    const tgt = this.getNearestTargets(1, def.baseRange)[0]!;
    const ang = Math.atan2(tgt.y - p.y, tgt.x - p.x);
    this.callbacks.onSound?.('snap');
    this.projectiles.push({
      uid: this.uidSeq++,
      weaponId: 'lotus_lure',
      x: p.x,
      y: p.y,
      z: p.z + 16,
      vx: Math.cos(ang) * 210,
      vy: Math.sin(ang) * 210,
      vz: 0,
      radius: 22 * this.getAreaMult(),
      damage: (def.baseDamage + (lvl - 1) * 9) * this.getDamageMult(),
      life: 2.3,
      maxLife: 2.3,
      pierce: 18 + lvl * 4,
      wrapsLeft: this.getTomeLevel('modulo'),
      maxWraps: this.getTomeLevel('modulo'),
      knockback: def.knockback,
      color: def.color,
      accent: def.accent,
      cutout: def.cutout,
      pullVortex: true,
      hitIds: new Set(),
      rot: 0,
      rotSpeed: 3,
    });
  }

  private fireLaadlaStick(lvl: number): void {
    const p = this.player;
    const def = WEAPONS.laadla_stick;
    const tgt = this.getNearestTargets(1, def.baseRange)[0]!;
    const ang = Math.atan2(tgt.y - p.y, tgt.x - p.x);
    this.callbacks.onSound?.('plop');
    this.addFloat(p.x, p.y, 44, this.rng.chance(0.4) ? 'MEOW!' : 'GHOP!', '#b45309', 13, false);
    this.projectiles.push({
      uid: this.uidSeq++,
      weaponId: 'laadla_stick',
      x: p.x,
      y: p.y,
      z: p.z + 16,
      vx: Math.cos(ang) * 350,
      vy: Math.sin(ang) * 350,
      vz: 0,
      radius: 17 * this.getAreaMult(),
      damage: (def.baseDamage + (lvl - 1) * 10) * this.getDamageMult(),
      life: 0.9,
      maxLife: 0.9,
      pierce: 3 + lvl,
      wrapsLeft: this.getTomeLevel('modulo'),
      maxWraps: this.getTomeLevel('modulo'),
      knockback: def.knockback * this.getKnockbackMult(),
      color: def.color,
      accent: def.accent,
      label: 'GHOP',
      latch: true,
      hitIds: new Set(),
      rot: ang,
      rotSpeed: 10,
    });
  }

  private fireSupermanRocket(lvl: number): void {
    const p = this.player;
    const def = WEAPONS.superman_rocket;
    const count = 1 + Math.floor(lvl / 3);
    const tgts = this.getNearestTargets(count, def.baseRange);
    this.callbacks.onSound?.('bonk_heavy');
    for (let i = 0; i < count; i++) {
      const ang = Math.atan2(tgts[i]!.y - p.y, tgts[i]!.x - p.x);
      this.projectiles.push({
        uid: this.uidSeq++,
        weaponId: 'superman_rocket',
        x: p.x,
        y: p.y,
        z: p.z + 20,
        vx: Math.cos(ang) * 440,
        vy: Math.sin(ang) * 440,
        vz: 0,
        radius: 20 * this.getAreaMult(),
        damage: (def.baseDamage + (lvl - 1) * 16) * this.getDamageMult(),
        life: 1.6,
        maxLife: 1.6,
        pierce: 2,
        wrapsLeft: this.getTomeLevel('modulo'),
        maxWraps: this.getTomeLevel('modulo'),
        knockback: def.knockback * this.getKnockbackMult(),
        color: '#ef4444',
        accent: '#ffffff',
        label: '🚀',
        aoeRadius: 96 * this.getAreaMult(),
        hitIds: new Set(),
        rot: ang,
        rotSpeed: 0,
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
        this.addArc(curX, curY, bestE.x, bestE.y, evolved ? '#06b6d4' : p.hasHoldMyHand ? '#fb7185' : '#22d3ee', evolved ? 3.8 : p.hasHoldMyHand ? 3.4 : 2.8);
        this.damageEnemy(bestE, dmg, (bestE.x - curX) / (bestD || 1), (bestE.y - curY) / (bestD || 1), def.knockback * this.getKnockbackMult(), evolved);
        curX = bestE.x;
        curY = bestE.y;
        struckAny = true;
      } else {
        const b = this.bosses.find((bo) => !visited.has(bo.uid) && Math.hypot(bo.x - curX, bo.y - curY) < range * 1.2);
        if (b) {
          visited.add(b.uid);
          this.addArc(curX, curY, b.x, b.y, evolved ? '#f472b6' : p.hasHoldMyHand ? '#fb7185' : '#67e8f9', evolved ? 6 : 4.5);
          this.damageBoss(b, dmg, evolved);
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
    const def = WEAPONS.auto_horn;
    const rad = def.baseRange * this.getAreaMult() + lvl * 12;
    const dmg = (def.baseDamage + (lvl - 1) * 10) * this.getDamageMult();
    this.callbacks.onSound?.('horn');
    this.shake = Math.max(this.shake, 4.5);
    this.addParticle({
      x: p.x,
      y: p.y,
      z: 10,
      vx: 0,
      vy: 0,
      vz: 0,
      size: rad,
      color: '#facc15',
      life: 0.25,
      maxLife: 0.25,
      shape: 'ring',
      rot: 0,
      rotSpeed: 0,
    });
    this.addFloat(p.x, p.y, 44, 'PEEP!', '#15803d', 16, true);
    for (const e of this.enemies) {
      const d = Math.hypot(e.x - p.x, e.y - p.y);
      if (d <= rad + e.radius) {
        this.damageEnemy(e, dmg, (e.x - p.x) / (d || 1), (e.y - p.y) / (d || 1), def.knockback * this.getKnockbackMult(), false);
        e.stunTimer = Math.max(e.stunTimer, 0.35);
      }
    }
    for (const b of this.bosses) {
      if (Math.hypot(b.x - p.x, b.y - p.y) <= rad + b.radius) {
        this.damageBoss(b, dmg, false);
      }
    }
  }

  private fireChalkBarrage(lvl: number): void {
    const p = this.player;
    const def = WEAPONS.chalk_barrage;
    const count = 1 + Math.floor(lvl / 2);
    const targets = this.getNearestTargets(count, def.baseRange * this.getAreaMult());
    for (let i = 0; i < count; i++) {
      const t = targets[i]!;
      const flight = 0.65;
      this.projectiles.push({
        uid: this.uidSeq++,
        weaponId: 'chalk_barrage',
        x: p.x,
        y: p.y,
        z: p.z + 24,
        vx: (t.x - p.x) / flight,
        vy: (t.y - p.y) / flight,
        vz: 390,
        radius: 16 * this.getAreaMult(),
        damage: (def.baseDamage + (lvl - 1) * 12) * this.getDamageMult(),
        life: 1.4,
        maxLife: 1.4,
        pierce: 99,
        wrapsLeft: 0,
        maxWraps: 0,
        knockback: def.knockback * this.getKnockbackMult(),
        color: def.color,
        accent: def.accent,
        label: '∎',
        hitIds: new Set(),
        rot: 0,
        rotSpeed: 8,
        arcGravity: 1200,
        aoeRadius: 72 * this.getAreaMult() + lvl * 6,
      });
    }
  }

  private fireSineWaveChalk(lvl: number): void {
    const p = this.player;
    const def = WEAPONS.sine_wave_chalk;
    const targets = this.getNearestTargets(1, def.baseRange);
    const ang = Math.atan2(targets[0]!.y - p.y, targets[0]!.x - p.x);
    const waves = 1 + Math.floor(lvl / 3);
    this.callbacks.onSound?.('zap');
    for (let i = 0; i < waves; i++) {
      const a = ang + i * Math.PI;
      this.projectiles.push({
        uid: this.uidSeq++,
        weaponId: 'sine_wave_chalk',
        x: p.x,
        y: p.y,
        z: p.z + 16,
        vx: Math.cos(a) * 390,
        vy: Math.sin(a) * 390,
        vz: 0,
        radius: 18 * this.getAreaMult(),
        damage: (def.baseDamage + (lvl - 1) * 10) * this.getDamageMult(),
        life: 1.15,
        maxLife: 1.15,
        pierce: 6 + lvl,
        wrapsLeft: this.getTomeLevel('modulo'),
        maxWraps: this.getTomeLevel('modulo'),
        knockback: def.knockback * this.getKnockbackMult(),
        color: def.color,
        accent: def.accent,
        label: '∿',
        hitIds: new Set(),
        rot: a,
        rotSpeed: 0,
        waveAmp: 170 + lvl * 18,
        waveOriginY: p.y,
      });
    }
  }

  // ---- PROJECTILES (with TRUE Cyclic Screen-Wrap!) ----
  private updateProjectiles(dt: number): void {
    const p = this.player;
    const halfW = this.viewW / 2 - 8;
    const halfH = this.viewH / 2 - 8;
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
        if (pr.z <= 0) {
          // Chalk Q.E.D. crater impact!
          const rad = pr.aoeRadius ?? 72;
          this.addParticle({ x: pr.x, y: pr.y, z: 2, vx: 0, vy: 0, vz: 0, size: rad, color: pr.color, life: 0.28, maxLife: 0.28, shape: 'ring', rot: 0, rotSpeed: 0 });
          this.burstParticles(pr.x, pr.y, 4, '#fff7fb', 10, 'square', 160);
          for (const e of this.enemies) {
            const d = Math.hypot(e.x - pr.x, e.y - pr.y);
            if (d <= rad + e.radius) {
              this.damageEnemy(e, pr.damage, (e.x - pr.x) / (d || 1), (e.y - pr.y) / (d || 1), pr.knockback, false);
              e.stunTimer = Math.max(e.stunTimer, 0.35);
            }
          }
          for (const b of this.bosses) {
            if (Math.hypot(b.x - pr.x, b.y - pr.y) <= rad + b.radius) this.damageBoss(b, pr.damage, false);
          }
          continue;
        }
        kept.push(pr);
        continue;
      }

      if (pr.homing && pr.homing > 0 && !pr.fromEnemy) {
        const tgt = this.getNearestTargets(1, 360)[0];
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
        const osc = Math.cos(pr.life * 22) * pr.waveAmp;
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
            this.addParticle({ x: pr.x, y: pr.y, z: 6, vx: 0, vy: 0, vz: 0, size: 115, color: '#c084fc', life: 0.28, maxLife: 0.28, shape: 'ring', rot: 0, rotSpeed: 0 });
            for (const o of this.enemies) {
              if (Math.hypot(o.x - pr.x, o.y - pr.y) < 115) {
                this.damageEnemy(o, pr.damage * 0.75, 0, 0, 140, true);
              }
            }
          }
          if (pr.wrapsLeft === 0) {
            this.addFloat(pr.x, pr.y, 20, 'mod∞', '#7c3aed', 11, false);
          }
        }
      }

      if (pr.fromEnemy) {
        if (p.z < 20 && Math.hypot(pr.x - p.x, pr.y - p.y) < pr.radius + p.radius * 0.72) {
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
          this.damageEnemy(e, pr.damage, pr.vx / sp, pr.vy / sp, pr.knockback, false);
          if (pr.latch) e.latchedTimer = Math.max(e.latchedTimer, 0.75);
          if (pr.aoeRadius && !pr.arcGravity) {
            this.burstParticles(pr.x, pr.y, 12, '#ef4444', 18, 'confetti', 240);
            this.addParticle({ x: pr.x, y: pr.y, z: 6, vx: 0, vy: 0, vz: 0, size: pr.aoeRadius, color: '#ef4444', life: 0.25, maxLife: 0.25, shape: 'ring', rot: 0, rotSpeed: 0 });
            for (const o of this.enemies) {
              if (o.uid !== e.uid && Math.hypot(o.x - pr.x, o.y - pr.y) < pr.aoeRadius) {
                this.damageEnemy(o, pr.damage * 0.75, 0, 0, pr.knockback * 0.6, false);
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
        for (const b of this.bosses) {
          if (pr.hitIds.has(b.uid)) continue;
          if (Math.hypot(b.x - pr.x, b.y - pr.y) < pr.radius + b.radius) {
            pr.hitIds.add(b.uid);
            this.damageBoss(b, pr.damage, false);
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
    const hpScale = Math.pow(this.difficultyMult, 1.56) * overtimeHp * (elite ? 4.8 : 1.65) * diff.hp;
    const speedScale = 1 + Math.min(2.2, (this.difficultyMult - 1) * 0.22 + timeMin * 0.22);
    const e: EnemyEntity = {
      uid: this.uidSeq++,
      id,
      x: Math.max(-HALF_WORLD + 30, Math.min(HALF_WORLD - 30, x)),
      y: Math.max(-HALF_WORLD + 30, Math.min(HALF_WORLD - 30, y)),
      z: 0,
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
      vx: 0,
      vy: 0,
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

    for (const e of this.enemies) {
      if (e.hp <= 0) continue;
      const def = ENEMIES[e.id];
      e.flash = Math.max(0, e.flash - dt);
      e.latchedTimer = Math.max(0, e.latchedTimer - dt);
      e.stunTimer = Math.max(0, e.stunTimer - dt);
      e.phase += dt * 4.5;

      if (e.z > 0 || e.vz > 0) {
        e.vz -= GRAVITY * 0.72 * dt;
        e.z += e.vz * dt;
        if (e.z < 0) {
          e.z = 0;
          e.vz = 0;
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

      e.x += e.vx * dt;
      e.y += e.vy * dt;

      // Contact with player (jumping cleanly hops OVER ground enemies & BHS cones!)
      if (p.z < 24 && Math.hypot(p.x - e.x, p.y - e.y) < p.radius + e.radius - 4) {
        this.damagePlayer(e.damage);
      }

      kept.push(e);
    }

    // Soft enemy-to-enemy separation (bounded check using spatial bucketing!)
    const cell = 56;
    const grid = new Map<number, EnemyEntity[]>();
    for (const e of kept) {
      const gx = Math.floor(e.x / cell);
      const gy = Math.floor(e.y / cell);
      const key = ((gx + 512) << 11) | (gy + 512);
      let arr = grid.get(key);
      if (!arr) {
        arr = [];
        grid.set(key, arr);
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
              const push = (minD - dist) * 0.35;
              const nx = dx / dist;
              const ny = dy / dist;
              e.x -= nx * push;
              e.y -= ny * push;
              o.x += nx * push;
              o.y += ny * push;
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

      if (b.id === 'midnight_clock') {
        b.clockSecLeft = Math.max(0, b.clockSecLeft - dt);
      }

      const dx = p.x - b.x;
      const dy = p.y - b.y;
      const d = Math.hypot(dx, dy) || 1;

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

      if (p.z < 30 && Math.hypot(p.x - b.x, p.y - b.y) < p.radius + b.radius - 4) {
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
              z: 18,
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
          this.addParticle({ x: tz.x, y: tz.y, z: 3, vx: 0, vy: 0, vz: 0, size: tz.radius, color: tz.color, life: 0.25, maxLife: 0.25, shape: 'ring', rot: 0, rotSpeed: 0 });
          if (p.z < 20 && Math.hypot(p.x - tz.x, p.y - tz.y) < tz.radius + p.radius * 0.6) {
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
  damageEnemy(e: EnemyEntity, rawDmg: number, dirX: number, dirY: number, knockback: number, isForcedCrit: boolean): void {
    if (e.hp <= 0) return;
    const def = ENEMIES[e.id];
    const isCrit = isForcedCrit || this.rng.chance(this.getCritChance());
    let dmg = rawDmg * (isCrit ? this.getCritMult() : 1);
    if (def.isFraud && this.getRelicStacks('fake_real_receipt') > 0) {
      dmg *= 1 + 0.2 * this.getRelicStacks('fake_real_receipt');
    }
    const finalDmg = Math.max(1, Math.round(dmg));
    e.hp -= finalDmg;
    e.flash = 0.1;
    this.damageDone += finalDmg;

    // Adaptive knockback resistance so late-game builds can't permastun enemies off-screen!
    const baseKb = e.elite ? 0.42 : def.behavior === 'tank' ? 0.25 : 1;
    const kbResist = baseKb * Math.max(0.32, 1 / (1 + (this.difficultyMult - 1) * 0.28));
    e.vx += dirX * knockback * kbResist;
    e.vy += dirY * knockback * kbResist;

    if (isCrit && this.getTomeLevel('qed') > 0) {
      // Q.E.D. crit spawns tiny exploding square!
      this.burstParticles(e.x, e.y, 12, '#f472b6', 6, 'square', 140);
    }

    this.addFloat(
      e.x + this.rng.range(-10, 10),
      e.y,
      e.z + e.radius + 8,
      `${finalDmg}${isCrit ? '!' : ''}`,
      isCrit ? '#ff4d8d' : '#334155',
      isCrit ? 16 : 12,
      isCrit
    );
    this.callbacks.onSound?.(isCrit ? 'crit' : 'hit');

    if (e.hp <= 0) {
      this.killEnemy(e);
    }
  }

  private killEnemy(e: EnemyEntity): void {
    const def = ENEMIES[e.id];
    const p = this.player;
    p.kills += 1;
    this.combo += 1;
    this.comboTimer = 3.2;
    this.maxCombo = Math.max(this.maxCombo, this.combo);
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

  damageBoss(b: BossEntity, rawDmg: number, isForcedCrit: boolean): void {
    const isCrit = isForcedCrit || this.rng.chance(this.getCritChance());
    let dmg = rawDmg * (isCrit ? this.getCritMult() : 1);
    if (this.getRelicStacks('fake_real_receipt') > 0) dmg *= 1 + 0.2 * this.getRelicStacks('fake_real_receipt');
    if (b.shielded) dmg *= 0.22; // Encourage breaking shield altars!
    const finalDmg = Math.max(1, Math.round(dmg));
    b.hp -= finalDmg;
    b.flash = 0.08;
    this.damageDone += finalDmg;

    this.addFloat(
      b.x + this.rng.range(-20, 20),
      b.y + (b.shielded ? 12 : 0),
      b.shielded ? b.radius - 10 : b.radius + 14,
      b.shielded ? `(${finalDmg})` : `${finalDmg}${isCrit ? '!' : ''}`,
      b.shielded ? '#64748b' : isCrit ? '#e11d48' : '#7c3aed',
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
    if (b.id === 'dev') {
      this.pushToast('DEV MUTED!! Victory peace restored!', '#e11d48', '🔇');
    } else if (b.id === 'viral') {
      this.pushToast('VIRAL TIRED OUT!! Cardio wins! 💪', '#0284c7', '🏋');
    } else if (b.id === 'lantern_baron') {
      this.pushToast('COURTYARD SAVED!! Golden lights glow!', '#d97706', '🏮');
    } else if (b.id === 'midnight_clock' && !this.victoryTriggered) {
      this.victoryTriggered = true;
      this.pushToast('MOD 365 WRAPPED! Happy Dec 31st!!', '#f59e0b', '🎆');
      this.callbacks.onRunEnd?.(this.buildSummary(true));
      this.setMode('victory');
      return;
    } else {
      this.pushToast(`${def.name} defeated! Loop ${this.loopNumber} → ∞`, def.color, '🏆');
    }
  }

  damagePlayer(rawDmg: number): void {
    const p = this.player;
    if (p.invulnTimer > 0 || this.mode !== 'playing') return;
    // Cap damage reduction at 55% max so stacking gloves + mandalas never makes you immune
    const rawReduce =
      Math.pow(0.85, this.getRelicStacks('cold_hands_glove')) *
      Math.pow(0.88, this.getRelicStacks('mandala_blessing'));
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
        this.save.intMaxTriggered = true;
        this.screenFlash = 0.75;
        this.screenFlashColor = '#e9d5ff';
        this.shake = 16;
        this.callbacks.onSound?.('synergy');
        this.pushToast('INT_MAX WRAP! HP overflowed to 100%! ℤ', '#7c3aed', '🔑');
        for (const e of this.enemies) {
          if (Math.hypot(e.x - p.x, e.y - p.y) < 380) {
            this.damageEnemy(e, 140 * this.getDamageMult(), (e.x - p.x) / 100, (e.y - p.y) / 100, 520, true);
          }
        }
        return;
      }
      p.hp = 0;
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
      for (const existing of this.pickups) {
        if (existing.kind === kind && !existing.magnetized && Math.hypot(existing.x - x, existing.y - y) < 42) {
          existing.value += value;
          if (kind === 'xp' && existing.value >= 25) existing.color = '#a855f7';
          return;
        }
      }
      if (this.pickups.length >= MAX_GROUND_PICKUPS) {
        const same = this.pickups.find((p) => p.kind === kind && !p.magnetized);
        if (same) {
          same.value += value;
          if (kind === 'xp' && same.value >= 25) same.color = '#a855f7';
          return;
        }
      }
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
          if (p.xp >= p.xpNeed) {
            p.xp -= p.xpNeed;
            p.level += 1;
            p.xpNeed = Math.round(p.xpNeed * 1.24 + 10);
            if (p.level === 31 && !this.level31Celebrated) {
              this.level31Celebrated = true;
              this.save.hitLevel31 = true;
              this.triggerConfettiNova('LEVEL 31 · DEC 31 BONUS!! 🎉');
            }
            this.openLevelUpModal();
          }
        } else if (pk.kind === 'coin') {
          const amt = Math.round(pk.value * (1 + this.getRelicStacks('stickered_phone') * 0.2));
          p.coins += amt;
          this.callbacks.onSound?.('coin');
        } else if (pk.kind === 'heart') {
          p.hp = Math.min(p.maxHp, p.hp + pk.value);
          this.addFloat(p.x, p.y, 34, `+${pk.value}`, '#fb7185', 14, true);
        } else if (pk.kind === 'chest') {
          this.openChest(pk.value >= 1);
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

  generateUpgradeChoices(count: number, rarityBoost = 0): UpgradeChoice[] {
    const p = this.player;
    const pool: UpgradeChoice[] = [];
    const weightedPool: UpgradeChoice[] = [];

    // Check any ready Weapon Evolutions first (guaranteed custom frame slot!)
    const picked: UpgradeChoice[] = [];
    const usedKeys = new Set<string>();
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

    // Weapons (max 4 active slots; once full, only offer upgrades to owned!)
    const canAddWeapon = p.weapons.length < 4;
    for (const id of WEAPON_ORDER) {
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
      if (!this.save.discoveredEvolutions.includes(evo.id)) {
        this.save.discoveredEvolutions.push(evo.id);
      }
      this.screenFlash = 0.72;
      this.screenFlashColor = '#fef08a';
      this.shake = 14;
      this.callbacks.onSound?.('evolution');
      this.pushToast(`EVOLVED: ${evo.name}! ★`, evo.color, evo.icon, evo.cutout);
      this.burstParticles(p.x, p.y, 24, evo.color, 34, 'confetti', 310);
    } else if (choice.kind === 'weapon') {
      const id = choice.id as WeaponId;
      const existing = p.weapons.find((w) => w.id === id);
      if (existing) existing.level += 1;
      else p.weapons.push({ id, level: 1, timer: 0.15, phase: 0 });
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
    if (p.hasHoldMyHand) return;
    const hasPolo = this.getRelicStacks('teal_polo') > 0;
    const hasHands = this.getRelicStacks('cold_hands_glove') > 0;
    const staticLv = p.weapons.find((w) => w.id === 'static_arc')?.level ?? 0;
    if ((hasPolo && hasHands) || (hasPolo && staticLv >= 2)) {
      p.hasHoldMyHand = true;
      this.save.synergyUnlocked = true;
      this.screenFlash = 0.7;
      this.screenFlashColor = '#ffe4e6';
      this.callbacks.onSound?.('synergy');
      this.pushToast('SYNERGY: HOLD MY HAND! ⚡♥', '#e11d48', '🤝', './assets/cutouts/teal-polo-clutched.png');
      this.burstParticles(p.x, p.y, 24, '#fb7185', 26, 'heart', 210);
    }
  }

  private openChest(isBossChest = false): void {
    this.chestsOpened += 1;
    this.callbacks.onSound?.('chest');
    const availableRelics = RELIC_ORDER.filter((id) => this.getRelicStacks(id) < MAX_RELIC_STACKS[id]);
    const isJackpot = isBossChest ? this.rng.chance(0.45) : this.rng.chance(0.28);
    const baseCoins = isBossChest ? 20 : 12;
    const jackpotBonusCoins = isJackpot ? Math.round(this.rng.range(20, 46)) : 0;

    if (availableRelics.length === 0) {
      const total = baseCoins + 8 + jackpotBonusCoins;
      this.player.coins += total;
      this.player.hp = Math.min(this.player.maxHp, this.player.hp + Math.round(this.player.maxHp * 0.15));
      this.pendingChestReward = {
        kind: 'coins',
        name: isJackpot ? 'JACKPOT COIN VAULT!' : 'Maxed Relics Cache',
        icon: '💎',
        rarity: isJackpot ? 'legendary' : 'rare',
        desc: `+${total} Coins & +15% HP`,
        color: '#f59e0b',
        isJackpot,
        jackpotBonusCoins: total,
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
    this.burstParticles(this.player.x, this.player.y, 14, def.color, isJackpot ? 30 : 20, 'confetti', isJackpot ? 280 : 220);

    // Build tantalizing decoy reel entries for the gambling spin!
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
      desc: `${def.effectText}${stacks > 1 ? ` (×${stacks})` : ''}${isJackpot ? ` · +${baseCoins + jackpotBonusCoins} coins (${baseCoins} + ${jackpotBonusCoins} bonus!)` : ` · +${baseCoins} coins`}`,
      color: def.color,
      isJackpot,
      jackpotBonusCoins: baseCoins + jackpotBonusCoins,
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

    // Hold-Hands Heart Pulse
    if (this.getRelicStacks('cold_hands_glove') > 0 || p.hasHoldMyHand) {
      p.handholdTimer -= dt;
      if (p.handholdTimer <= 0) {
        p.handholdTimer = p.hasHoldMyHand ? 6.5 : 10;
        this.burstParticles(p.x, p.y, 18, '#fb7185', 14, 'heart', 175);
        p.hp = Math.min(p.maxHp, p.hp + 6);
        for (const e of this.enemies) {
          if (Math.hypot(e.x - p.x, e.y - p.y) < 190) {
            this.damageEnemy(e, 34 * this.getDamageMult(), (e.x - p.x) / 80, (e.y - p.y) / 80, 260, p.hasHoldMyHand);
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
        this.addParticle({ x: p.x, y: p.y, z: 8, vx: 0, vy: 0, vz: 0, size: 220, color: '#38bdf8', life: 0.4, maxLife: 0.4, shape: 'ring', rot: 0, rotSpeed: 0 });
        p.hp = Math.min(p.maxHp, p.hp + 5 * flute);
        for (const e of this.enemies) {
          if (Math.hypot(e.x - p.x, e.y - p.y) < 220) e.latchedTimer = Math.max(e.latchedTimer, 1.8);
        }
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
  private addArc(x1: number, y1: number, x2: number, y2: number, color: string, width: number): void {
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
    this.arcs.push({ points: pts, life: 0.16, maxLife: 0.16, color, width });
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
    return {
      mapId: this.mapId,
      loopNumber: this.loopNumber,
      timeSec: Math.floor(this.timeSec),
      level: p.level,
      kills: p.kills,
      coinsEarned: Math.max(
        10,
        Math.round((p.coins * 0.45 + this.timeSec * 0.18 + p.kills * 0.12 + this.bossesKilled.length * 35) * diff.coins)
      ),
      maxCombo: this.maxCombo,
      bossesKilled: [...this.bossesKilled],
      devBeaten: this.bossesKilled.includes('dev'),
      synergyTriggered: p.hasHoldMyHand,
      intMaxUsed: this.save.intMaxTriggered,
      wrapsCount: p.wraps,
      bonksCount: p.bonks,
      victory,
      difficulty: this.save.difficulty ?? 'normal',
      evolutions: p.weapons.filter((w) => w.evolvedId).map((w) => w.evolvedId!),
      damageDone: Math.round(this.damageDone),
      weapons: p.weapons.map((w) => ({ id: w.id, level: w.level })),
      tomes: p.tomes.map((t) => ({ id: t.id, level: t.level })),
      relics: Object.entries(p.relics)
        .filter(([, s]) => (s ?? 0) > 0)
        .map(([id, s]) => ({ id: id as RelicId, stacks: s ?? 0 })),
      dateIso: new Date().toISOString(),
    };
  }
}
