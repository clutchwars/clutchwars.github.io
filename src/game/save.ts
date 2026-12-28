import { BOSSES, DEFAULT_DEV_ROASTS, OLD_DEFAULT_DEV_ROASTS, VIRAL_ROASTS } from './data/bosses.ts';
import { ENEMIES } from './data/enemies.ts';
import { META_UPGRADES } from './data/meta.ts';
import { RELIC_ORDER } from './data/relics.ts';
import { TOME_ORDER } from './data/tomes.ts';
import { EVOLUTION_ORDER, WEAPON_ORDER } from './data/weapons.ts';
import type { BossId, DifficultyId, EnemyId, EvolutionId, MapId, MetaUpgradeDef, RelicId, RunSummary, SaveData, TomeId, WeaponId } from './types.ts';

const SAVE_KEY = 'clutchwars_mod365_save_v1';
const LEGACY_SAVE_KEY = 'clutchbonk_mod365_save_v1';

export function createDefaultSave(): SaveData {
  return {
    version: 1,
    coins: 0,
    totalRuns: 0,
    totalKills: 0,
    totalBonks: 0,
    totalWraps: 0,
    bestTimeSec: 0,
    bestLevel: 1,
    bestLoop: 0,
    bestKills: 0,
    devDefeated: 0,
    bossesDefeated: [],
    mapsWon: [],
    synergyUnlocked: false,
    intMaxTriggered: false,
    hitLevel31: false,
    cursedRunSurvived: false,
    discoveredWeapons: ['chafa_clutch'],
    discoveredTomes: [],
    discoveredRelics: [],
    discoveredEnemies: [],
    discoveredBosses: [],
    metaLevels: {
      hp: 0,
      damage: 0,
      speed: 0,
      jump: 0,
      xp: 0,
      luck: 0,
      static: 0,
      magnet: 0,
    },
    openedLetters: [],
    muted: false,
    musicEnabled: true,
    difficulty: 'normal',
    discoveredEvolutions: [],
    devRoastsCustom: [...DEFAULT_DEV_ROASTS],
    viralRoastsCustom: [...VIRAL_ROASTS],
    mapBestLevel: {},
    mapBestTimeSec: {},
    history: [],
    bestLoopEver: 0,
    highestCombo: 0,
  };
}

function uniqPush<T>(arr: T[], item: T): void {
  if (!arr.includes(item)) arr.push(item);
}

function filterValid<T extends string>(arr: unknown, valid: ReadonlySet<string>): T[] {
  if (!Array.isArray(arr)) return [];
  return arr.filter((item): item is T => typeof item === 'string' && valid.has(item));
}

export function loadSave(): SaveData {
  try {
    const raw = localStorage.getItem(SAVE_KEY) ?? localStorage.getItem(LEGACY_SAVE_KEY);
    if (!raw) return createDefaultSave();
    const parsed = JSON.parse(raw) as Partial<SaveData>;
    const def = createDefaultSave();
    const validWeapons = new Set<string>(WEAPON_ORDER);
    const validTomes = new Set<string>(TOME_ORDER);
    const validRelics = new Set<string>(RELIC_ORDER);
    const validEnemies = new Set<string>(Object.keys(ENEMIES));
    const validBosses = new Set<string>(Object.keys(BOSSES));
    const validEvos = new Set<string>(EVOLUTION_ORDER);
    const validDiff = parsed.difficulty === 'chill' || parsed.difficulty === 'normal' || parsed.difficulty === 'chaos'
      ? parsed.difficulty
      : 'normal';
    const discoveredWeapons = filterValid<WeaponId>(parsed.discoveredWeapons, validWeapons);
    if (!discoveredWeapons.includes('chafa_clutch')) discoveredWeapons.unshift('chafa_clutch');
    return {
      ...def,
      ...parsed,
      metaLevels: { ...def.metaLevels, ...(parsed.metaLevels ?? {}) },
      discoveredWeapons,
      discoveredTomes: filterValid<TomeId>(parsed.discoveredTomes, validTomes),
      discoveredRelics: filterValid<RelicId>(parsed.discoveredRelics, validRelics),
      discoveredEnemies: filterValid<EnemyId>(parsed.discoveredEnemies, validEnemies),
      discoveredBosses: filterValid<BossId>(parsed.discoveredBosses, validBosses),
      discoveredEvolutions: filterValid<EvolutionId>(parsed.discoveredEvolutions, validEvos),
      difficulty: validDiff as DifficultyId,
      bossesDefeated: filterValid<BossId>(parsed.bossesDefeated, validBosses),
      mapsWon: Array.isArray(parsed.mapsWon) ? parsed.mapsWon : [],
      openedLetters: Array.isArray(parsed.openedLetters) ? parsed.openedLetters : [],
      devRoastsCustom: (() => {
        if (!Array.isArray(parsed.devRoastsCustom) || parsed.devRoastsCustom.length === 0) {
          return [...DEFAULT_DEV_ROASTS];
        }
        const oldSet = new Set(OLD_DEFAULT_DEV_ROASTS);
        const onlyOldDefaults = parsed.devRoastsCustom.every((line) => oldSet.has(line));
        return onlyOldDefaults ? [...DEFAULT_DEV_ROASTS] : parsed.devRoastsCustom;
      })(),
      viralRoastsCustom:
        Array.isArray(parsed.viralRoastsCustom) && parsed.viralRoastsCustom.length > 0
          ? parsed.viralRoastsCustom
          : [...VIRAL_ROASTS],
      mapBestLevel: parsed.mapBestLevel && typeof parsed.mapBestLevel === 'object' ? { ...parsed.mapBestLevel } : {},
      mapBestTimeSec: parsed.mapBestTimeSec && typeof parsed.mapBestTimeSec === 'object' ? { ...parsed.mapBestTimeSec } : {},
      history: Array.isArray(parsed.history) ? parsed.history.slice(0, 12) : [],
    };
  } catch {
    return createDefaultSave();
  }
}

export function persistSave(save: SaveData): void {
  try {
    localStorage.setItem(SAVE_KEY, JSON.stringify(save));
  } catch {
    // Ignore storage quota errors in private browsing
  }
}

export function recordDiscovery(
  save: SaveData,
  kind: 'weapon' | 'tome' | 'relic' | 'enemy' | 'boss',
  id: string
): boolean {
  let added = false;
  if (kind === 'weapon' && !save.discoveredWeapons.includes(id as WeaponId)) {
    save.discoveredWeapons.push(id as WeaponId);
    added = true;
  } else if (kind === 'tome' && !save.discoveredTomes.includes(id as TomeId)) {
    save.discoveredTomes.push(id as TomeId);
    added = true;
  } else if (kind === 'relic' && !save.discoveredRelics.includes(id as RelicId)) {
    save.discoveredRelics.push(id as RelicId);
    added = true;
  } else if (kind === 'enemy' && !save.discoveredEnemies.includes(id as EnemyId)) {
    save.discoveredEnemies.push(id as EnemyId);
    added = true;
  } else if (kind === 'boss' && !save.discoveredBosses.includes(id as BossId)) {
    save.discoveredBosses.push(id as BossId);
    added = true;
  }
  if (added) persistSave(save);
  return added;
}

export function recordRunSummary(save: SaveData, summary: RunSummary): void {
  save.totalRuns += 1;
  save.coins += summary.coinsEarned;
  save.totalKills += summary.kills;
  save.totalBonks += summary.bonksCount;
  save.totalWraps += summary.wrapsCount;
  save.bestTimeSec = Math.max(save.bestTimeSec, summary.timeSec);
  save.bestLevel = Math.max(save.bestLevel, summary.level);
  save.bestLoop = Math.max(save.bestLoop, summary.loopNumber);
  save.bestLoopEver = Math.max(save.bestLoopEver, summary.loopNumber);
  save.bestKills = Math.max(save.bestKills, summary.kills);
  save.highestCombo = Math.max(save.highestCombo, summary.maxCombo);
  save.mapBestLevel[summary.mapId] = Math.max(save.mapBestLevel[summary.mapId] ?? 0, summary.level);
  save.mapBestTimeSec[summary.mapId] = Math.max(save.mapBestTimeSec[summary.mapId] ?? 0, summary.timeSec);
  if (summary.devBeaten) save.devDefeated += 1;
  for (const b of summary.bossesKilled) uniqPush(save.bossesDefeated, b);
  if (summary.victory) uniqPush(save.mapsWon, summary.mapId as MapId);
  if (summary.synergyTriggered) save.synergyUnlocked = true;
  if (summary.intMaxUsed) save.intMaxTriggered = true;
  if (summary.level >= 31) save.hitLevel31 = true;
  save.history = [summary, ...save.history].slice(0, 12);
  persistSave(save);
}

export function getMetaCost(def: MetaUpgradeDef, currentLevel: number): number {
  return def.baseCost + currentLevel * def.costStep;
}

export function buyMetaUpgrade(save: SaveData, id: MetaUpgradeDef['id']): boolean {
  const def = META_UPGRADES.find((m) => m.id === id);
  if (!def) return false;
  const lvl = save.metaLevels[id] ?? 0;
  if (lvl >= def.maxLevel) return false;
  const cost = getMetaCost(def, lvl);
  if (save.coins < cost) return false;
  save.coins -= cost;
  save.metaLevels[id] = lvl + 1;
  persistSave(save);
  return true;
}

export function exportSaveCode(save: SaveData): string {
  const json = JSON.stringify(save);
  return btoa(unescape(encodeURIComponent(json)));
}

export function importSaveCode(code: string): SaveData | null {
  try {
    const json = decodeURIComponent(escape(atob(code.trim())));
    const parsed = JSON.parse(json) as Partial<SaveData>;
    if (!parsed || typeof parsed.coins !== 'number') return null;
    const merged = { ...createDefaultSave(), ...parsed };
    persistSave(merged);
    return merged;
  } catch {
    return null;
  }
}
