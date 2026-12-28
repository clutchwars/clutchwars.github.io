import type { ArcanaId, ChallengeId, HeroId, ItemTag, RelicId, SaveData, UnionId, WeaponId } from '../types.ts';

export interface HeroDef {
  id: HeroId;
  name: string;
  tagline: string;
  starterWeapon: WeaponId;
  icon: string;
  cutout?: string;
  color: string;
  unlockHint: string;
  hpBonus?: number;
  speedMult?: number;
  luckBonus?: number;
  dashCdMult?: number;
  ultMult?: number;
  startsWithScooter?: boolean;
  isUnlocked: (save: SaveData) => boolean;
}

export const HEROES: Record<HeroId, HeroDef> = {
  teal_polo_duo: {
    id: 'teal_polo_duo',
    name: 'Teal Polo Duo',
    tagline: 'Balanced · Chafa Clutch',
    starterWeapon: 'chafa_clutch',
    icon: '🌼',
    cutout: './assets/cutouts/teal-polo-clutched.png',
    color: '#176670',
    unlockHint: 'Starter',
    isUnlocked: () => true,
  },
  yellow_dress: {
    id: 'yellow_dress',
    name: 'Yellow Dress',
    tagline: '+25% Luck · Dandiya Twirl',
    starterWeapon: 'dandiya_twirl',
    icon: '🏮',
    cutout: './assets/cutouts/europe-polaroid.jpg',
    color: '#f59e0b',
    unlockHint: 'Starter',
    luckBonus: 0.25,
    isUnlocked: () => true,
  },
  mikasa_sprinter: {
    id: 'mikasa_sprinter',
    name: 'Mikasa Sprinter',
    tagline: '+14% SPD · Short Dash',
    starterWeapon: 'laadla_stick',
    icon: '🧣',
    cutout: './assets/cutouts/mikasa-polaroid.jpg',
    color: '#9f1239',
    unlockHint: 'Starter',
    speedMult: 1.14,
    dashCdMult: 0.8,
    isUnlocked: () => true,
  },
  rocket_hero: {
    id: 'rocket_hero',
    name: 'Rocket Hero',
    tagline: '+25 HP · +35% APEX SLAM',
    starterWeapon: 'superman_rocket',
    icon: '🚀',
    cutout: './assets/cutouts/superman-rocket.jpg',
    color: '#ef4444',
    unlockHint: 'Starter',
    hpBonus: 25,
    ultMult: 1.35,
    isUnlocked: () => true,
  },
  scooter_queen: {
    id: 'scooter_queen',
    name: 'Scooter Queen',
    tagline: '+18% SPD · Ramming Dash',
    starterWeapon: 'auto_horn',
    icon: '🛵',
    cutout: './assets/cutouts/scooter-polaroid.jpg',
    color: '#0d9488',
    unlockHint: '2 runs or Scooter Relic',
    speedMult: 1.18,
    startsWithScooter: true,
    isUnlocked: (s) => s.totalRuns >= 2 || s.discoveredRelics.includes('retro_scooter'),
  },
};

export const HERO_ORDER: HeroId[] = ['teal_polo_duo', 'yellow_dress', 'mikasa_sprinter', 'rocket_hero', 'scooter_queen'];

export interface ArcanaDef {
  id: ArcanaId;
  name: string;
  icon: string;
  color: string;
  effectText: string;
  lore: string;
}

export const ARCANAS: Record<ArcanaId, ArcanaDef> = {
  no_milk: {
    id: 'no_milk',
    name: 'No Plain Milk Allowed',
    icon: '🍫',
    color: '#7c2d12',
    effectText: 'Heals trigger a 45-dmg pink shock burst!',
    lore: 'Strict house rules: hot chocolate & tiffins only — healing now bonks back!',
  },
  static_season: {
    id: 'static_season',
    name: 'Static Season',
    icon: '⚡',
    color: '#06b6d4',
    effectText: 'Every Dash chains lightning to 5 foes!',
    lore: 'Peak December wool energy. Even dodging zaps nearby frauds.',
  },
  proof_by_vibes: {
    id: 'proof_by_vibes',
    name: 'Proof by Vibes',
    icon: 'ℤ',
    color: '#7c3aed',
    effectText: '+2 Screen Wraps · +12% Crit Chance',
    lore: 'Skipped the epsilon-delta lemma straight to cyclic victory.',
  },
  baner_downhill: {
    id: 'baner_downhill',
    name: 'Baner Downhill',
    icon: '👟',
    color: '#10b981',
    effectText: 'Timed hops chain +15% Speed & +12% Slam!',
    lore: 'Pure BHS downhill momentum across ramps and rooftops.',
  },
  art_sketchbook: {
    id: 'art_sketchbook',
    name: 'Art Class Sketchbook',
    icon: '🎨',
    color: '#db2777',
    effectText: '+40% Museum Charm power & shrine speed',
    lore: 'Mandala, Flute, Mace & Floral Vase charms shine even brighter.',
  },
  ghop_echo: {
    id: 'ghop_echo',
    name: 'Ghop Ghop Ghop',
    icon: '🐱',
    color: '#d97706',
    effectText: 'Bonk Slams trigger a second echo wave!',
    lore: 'Main keha laadle… one slam is never enough.',
  },
};

export const ARCANA_ORDER: ArcanaId[] = [
  'no_milk',
  'static_season',
  'proof_by_vibes',
  'baner_downhill',
  'art_sketchbook',
  'ghop_echo',
];

export interface UnionDef {
  id: UnionId;
  name: string;
  weaponA: WeaponId;
  weaponB: WeaponId;
  minLevel: number;
  icon: string;
  cutout?: string;
  color: string;
  effectText: string;
}

export const UNIONS: Record<UnionId, UnionDef> = {
  rescue_bouquet: {
    id: 'rescue_bouquet',
    name: 'Lake-Day Rescue Bouquet',
    weaponA: 'chafa_clutch',
    weaponB: 'lotus_lure',
    minLevel: 3,
    icon: '💐',
    cutout: './assets/cutouts/lotus.png',
    color: '#ec4899',
    effectText: 'Merges Clutch + Lotus (frees 1 slot!) · Homing Storm',
  },
  meow_missile: {
    id: 'meow_missile',
    name: 'MEOW Missile Plunger',
    weaponA: 'laadla_stick',
    weaponB: 'superman_rocket',
    minLevel: 3,
    icon: '🚀',
    cutout: './assets/cutouts/superman-rocket.jpg',
    color: '#f97316',
    effectText: 'Merges Plunger + Rocket (frees 1 slot!) · Stun Nukes',
  },
  fourier_harmony: {
    id: 'fourier_harmony',
    name: 'Fourier Mod-365 Harmony',
    weaponA: 'cyclic_ring',
    weaponB: 'sine_wave_chalk',
    minLevel: 3,
    icon: '∿',
    color: '#8b5cf6',
    effectText: 'Merges Ring + Sine (frees 1 slot!) · Wrap Nova',
  },
};

export const UNION_ORDER: UnionId[] = ['rescue_bouquet', 'meow_missile', 'fourier_harmony'];

export const ITEM_TAGS: Partial<Record<WeaponId | RelicId, ItemTag[]>> = {
  chafa_clutch: ['CLUTCH'],
  flower_clutch: ['CLUTCH'],
  mikasa_scarf: ['CLUTCH', 'FESTIVE'],
  cold_hands_glove: ['CLUTCH', 'FESTIVE'],
  cyclic_ring: ['MATH'],
  compass_orbit: ['MATH'],
  red_pen_slash: ['MATH'],
  chalk_barrage: ['MATH'],
  sine_wave_chalk: ['MATH'],
  fake_real_receipt: ['MATH'],
  eigen_arrow: ['MATH'],
  int_max_key: ['MATH'],
  auto_horn: ['PUNE'],
  laadla_stick: ['PUNE'],
  lotus_lure: ['PUNE'],
  maskawala_hc: ['PUNE'],
  retro_scooter: ['PUNE'],
  home_tiffin: ['PUNE'],
  mandala_blessing: ['ART'],
  krishna_flute: ['ART'],
  hanuman_resolve: ['ART'],
  floral_vase: ['ART'],
  sticky_notes: ['ART', 'FESTIVE'],
  dandiya_twirl: ['FESTIVE'],
  dec31_confetti: ['FESTIVE'],
  superman_rocket: ['FESTIVE'],
  superman_mode: ['FESTIVE'],
  gold_star_sticker: ['MATH', 'ART'],
  lesson_plan: ['MATH'],
  strict_teacher_glare: ['CLUTCH'],
  teal_polo: ['CLUTCH', 'PUNE'],
  headphones_bass: ['FESTIVE'],
  static_arc: ['PUNE', 'FESTIVE'],
  stickered_phone: ['PUNE'],
};

export const SET_BONUSES: Record<ItemTag, { name: string; icon: string; effect: string }> = {
  CLUTCH: { name: 'Collar Lockdown', icon: '🌼', effect: '+20% Knockback & Latch' },
  MATH: { name: 'Q.E.D. Mastery', icon: 'ℤ', effect: '+15% Crit & +18% DMG' },
  PUNE: { name: 'Local Legend', icon: '🛺', effect: '+15% Speed & +25% Coins' },
  ART: { name: 'Gallery Aura', icon: '🎨', effect: '+18% Area & +20% Shrines' },
  FESTIVE: { name: 'Dec-31 Energy', icon: '🎉', effect: '+18% Atk Spd & +15% Luck' },
};

export interface ChallengeDef {
  id: ChallengeId;
  title: string;
  desc: string;
  icon: string;
  coinBonusPct: number;
}

export const CHALLENGES: ChallengeDef[] = [
  { id: 'clean_dev', title: 'Zero-Milk Boss', desc: 'Beat any boss taking 0 Plain Milk hits', icon: '🥛', coinBonusPct: 2 },
  { id: 'fever_100', title: 'MOD-365 Fever', desc: 'Reach a 100× kill combo', icon: '🔥', coinBonusPct: 2 },
  { id: 'win_inverse', title: 'Mirror −ℤ', desc: 'Survive 3:00 or win in Inverse mode', icon: '−ℤ', coinBonusPct: 2 },
  { id: 'double_evo', title: 'Super Teacher', desc: 'Evolve 2 weapons in a single run', icon: '★', coinBonusPct: 2 },
  { id: 'pillar_wrecker', title: 'Timber Squad', desc: 'Crush 5+ enemies with falling pillars', icon: '🏛', coinBonusPct: 2 },
  { id: 'level_31', title: 'Dec 31 Legend', desc: 'Reach Level 31 in a single run', icon: '31', coinBonusPct: 2 },
];
