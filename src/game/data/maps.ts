import type { MapDef, MapId } from '../types.ts';

export const MAPS: Record<MapId, MapDef> = {
  bhs: {
    id: 'bhs',
    name: 'BHS Nights',
    tagline: 'Baner · Metro viaduct & Cohesity skyline',
    unlockHint: 'Unlocked',
    bgPrimary: '#fce8f3',
    bgSecondary: '#f3e1fa',
    gridLine: 'rgba(139, 92, 168, 0.08)',
    accent: '#ff6f9c',
    accentSoft: '#ffd6e4',
    propColor: '#c9a6e8',
    shadowColor: 'rgba(92, 58, 120, 0.16)',
    enemyPool: ['missed_homework', 'fraud_real', 'late_assignment', 'bhs_cone', 'talking_backbench', 'pop_quiz', 'plain_milk'],
    bossId: 'dev',
    feature: 'fairy_pads',
    thumbnail: './assets/cutouts/bhs-night-view.jpg',
    musicKey: 261.63,
    unlockedByDefault: true,
  },
  osho_garden: {
    id: 'osho_garden',
    name: 'Osho Garden',
    tagline: 'Koregaon Park · Bamboo stream & nali ki baas!',
    unlockHint: 'Finish 1 run (or reach Lv 6)',
    bgPrimary: '#eaf7dc',
    bgSecondary: '#d6efc4',
    gridLine: 'rgba(74, 124, 52, 0.08)',
    accent: '#65a30d',
    accentSoft: '#d9f99d',
    propColor: '#a3e635',
    shadowColor: 'rgba(54, 83, 20, 0.16)',
    enemyPool: ['macaque_bandit', 'missed_homework', 'fraud_real', 'late_assignment', 'plain_milk', 'pop_quiz'],
    bossId: 'viral',
    feature: 'nali_bamboo',
    thumbnail: './assets/cutouts/osho-garden.jpg',
    musicKey: 277.18,
  },
  fc_road: {
    id: 'fc_road',
    name: 'FC Road & Campus',
    tagline: 'Shivajinagar · #अद्वितीय PUNE & chalk proofs',
    unlockHint: 'Reach Loop 1 (or beat Dev once)',
    bgPrimary: '#e5f8ee',
    bgSecondary: '#d4f2e8',
    gridLine: 'rgba(34, 118, 96, 0.09)',
    accent: '#1f9e7a',
    accentSoft: '#c5f2e1',
    propColor: '#8ad4b8',
    shadowColor: 'rgba(24, 92, 74, 0.16)',
    enemyPool: ['fraud_real', 'imaginary_i', 'eps_delta', 'fc_auto', 'matrix_bracket', 'pop_quiz', 'plain_milk'],
    bossId: 'false_infinity',
    feature: 'chalk_autos',
    thumbnail: './assets/cutouts/fc-road-pune.jpg',
    musicKey: 293.66,
  },
  streets_of_europe: {
    id: 'streets_of_europe',
    name: 'Streets of Europe',
    tagline: 'Lanterns · Yellow dress date night',
    unlockHint: 'Reach Lv 10 (or discover 15 Codex entries)',
    bgPrimary: '#fff5da',
    bgSecondary: '#fde7d3',
    gridLine: 'rgba(180, 120, 48, 0.09)',
    accent: '#f59e0b',
    accentSoft: '#fef08a',
    propColor: '#fbbf24',
    shadowColor: 'rgba(146, 64, 14, 0.15)',
    enemyPool: ['fraud_real', 'imaginary_i', 'pop_quiz', 'plain_milk', 'talking_backbench', 'missed_homework', 'late_assignment'],
    bossId: 'false_infinity',
    feature: 'europe_lanterns',
    thumbnail: './assets/cutouts/europe-polaroid.jpg',
    musicKey: 311.13,
  },
  phoenix_mall: {
    id: 'phoenix_mall',
    name: 'Phoenix Mall: Dec 31',
    tagline: 'Viman Nagar · Marble slides & static wool shocks',
    unlockHint: 'Reach Lv 15 (or survive 4 min)',
    bgPrimary: '#fef6e4',
    bgSecondary: '#dff3f5',
    gridLine: 'rgba(20, 88, 96, 0.08)',
    accent: '#166d78',
    accentSoft: '#bce3e6',
    propColor: '#98ced4',
    shadowColor: 'rgba(18, 66, 74, 0.16)',
    enemyPool: ['missed_homework', 'talking_backbench', 'imaginary_i', 'fraud_real', 'eps_delta', 'matrix_bracket', 'fc_auto', 'plain_milk'],
    bossId: 'exam_boss',
    feature: 'static_marble',
    thumbnail: './assets/cutouts/mall-polaroid.jpg',
    musicKey: 329.63,
  },
};

export const MAP_ORDER: MapId[] = ['bhs', 'osho_garden', 'fc_road', 'streets_of_europe', 'phoenix_mall'];

export function isMapUnlocked(
  mapId: MapId,
  save: {
    totalRuns: number;
    devDefeated: number;
    bestLevel: number;
    bestTimeSec: number;
    mapsWon: MapId[];
    discoveredWeapons: string[];
    discoveredTomes: string[];
    discoveredRelics: string[];
    discoveredEnemies: string[];
    discoveredBosses: string[];
  }
): boolean {
  if (mapId === 'bhs') return true;
  if (mapId === 'osho_garden') return save.totalRuns >= 1 || save.bestLevel >= 6;
  if (mapId === 'fc_road') return save.devDefeated > 0 || save.bestLevel >= 10 || save.mapsWon.includes('bhs');
  const disc =
    save.discoveredWeapons.length +
    save.discoveredTomes.length +
    save.discoveredRelics.length +
    save.discoveredEnemies.length +
    save.discoveredBosses.length;
  if (mapId === 'streets_of_europe') return save.bestLevel >= 10 || disc >= 15 || save.mapsWon.includes('fc_road');
  if (mapId === 'phoenix_mall') return save.bestLevel >= 15 || save.bestTimeSec >= 240 || save.mapsWon.includes('streets_of_europe');
  return false;
}
