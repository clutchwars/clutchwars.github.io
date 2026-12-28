import { BOSSES, DEFAULT_DEV_ROASTS, OLD_DEFAULT_DEV_ROASTS, VIRAL_ROASTS } from './data/bosses.ts';
import { ENEMIES } from './data/enemies.ts';
import { CHALLENGES, HERO_ORDER } from './data/extras.ts';
import { MAP_ORDER } from './data/maps.ts';
import { META_UPGRADES, SECRET_CODES, VAULT_LETTERS } from './data/meta.ts';
import { RELIC_ORDER } from './data/relics.ts';
import { TOME_ORDER } from './data/tomes.ts';
import { EVOLUTION_ORDER, WEAPON_ORDER } from './data/weapons.ts';
import type { BossId, ChallengeId, DifficultyId, EnemyId, EvolutionId, HeroId, MapId, MetaUpgradeDef, RelicId, RunSummary, SaveData, TomeId, WeaponId } from './types.ts';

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
    redeemedCodes: [],
    modifiers: { hurry: false, hyper: false, inverse: false },
    selectedHero: 'teal_polo_duo',
    completedChallenges: [],
    liteFx: false,
    reducedMotion: false,
    leftyControls: false,
    hapticsEnabled: true,
    finaleSeen: false,
  };
}

function uniqPush<T>(arr: T[], item: T): void {
  if (!arr.includes(item)) arr.push(item);
}

function filterValid<T extends string>(arr: unknown, valid: ReadonlySet<string>): T[] {
  if (!Array.isArray(arr)) return [];
  return arr.filter((item): item is T => typeof item === 'string' && valid.has(item));
}

function safeNum(v: unknown, fallback = 0, min = 0, max = Number.MAX_SAFE_INTEGER): number {
  return typeof v === 'number' && Number.isFinite(v) ? Math.min(max, Math.max(min, v)) : fallback;
}

function sanitizeRoasts(arr: unknown, defaults: string[], checkOldDev = false): string[] {
  if (!Array.isArray(arr)) return [...defaults];
  const cleaned = arr
    .filter((line): line is string => typeof line === 'string')
    .map((line) => line.trim().slice(0, 64))
    .filter((line) => line.length > 0)
    .slice(0, 30);
  if (cleaned.length === 0) return [...defaults];
  if (checkOldDev) {
    const oldSet = new Set(OLD_DEFAULT_DEV_ROASTS);
    if (cleaned.length >= 4 && cleaned.every((line) => oldSet.has(line))) return [...defaults];
  }
  return cleaned;
}

export function sanitizeSave(raw: unknown): SaveData {
  const def = createDefaultSave();
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return def;
  const parsed = raw as Partial<SaveData>;
  const validWeapons = new Set<string>(WEAPON_ORDER);
  const validTomes = new Set<string>(TOME_ORDER);
  const validRelics = new Set<string>(RELIC_ORDER);
  const validEnemies = new Set<string>(Object.keys(ENEMIES));
  const validBosses = new Set<string>(Object.keys(BOSSES));
  const validEvos = new Set<string>(EVOLUTION_ORDER);
  const validMaps = new Set<string>(MAP_ORDER);
  const validLetters = new Set<string>(VAULT_LETTERS.map((l) => l.id));

  const validDiff: DifficultyId =
    parsed.difficulty === 'chill' || parsed.difficulty === 'normal' || parsed.difficulty === 'chaos'
      ? parsed.difficulty
      : 'normal';

  const discoveredWeapons = filterValid<WeaponId>(parsed.discoveredWeapons, validWeapons);
  if (!discoveredWeapons.includes('chafa_clutch')) discoveredWeapons.unshift('chafa_clutch');

  const metaIn = parsed.metaLevels && typeof parsed.metaLevels === 'object' && !Array.isArray(parsed.metaLevels)
    ? (parsed.metaLevels as Record<string, unknown>)
    : {};
  const metaLevels = { ...def.metaLevels };
  for (const m of META_UPGRADES) {
    metaLevels[m.id] = Math.floor(safeNum(metaIn[m.id], 0, 0, m.maxLevel));
  }

  const mapBestLevel: Partial<Record<MapId, number>> = {};
  const mapBestTimeSec: Partial<Record<MapId, number>> = {};
  if (parsed.mapBestLevel && typeof parsed.mapBestLevel === 'object') {
    for (const [k, v] of Object.entries(parsed.mapBestLevel)) {
      if (validMaps.has(k)) mapBestLevel[k as MapId] = Math.floor(safeNum(v, 0, 0, 9999));
    }
  }
  if (parsed.mapBestTimeSec && typeof parsed.mapBestTimeSec === 'object') {
    for (const [k, v] of Object.entries(parsed.mapBestTimeSec)) {
      if (validMaps.has(k)) mapBestTimeSec[k as MapId] = safeNum(v, 0, 0, 86400 * 365);
    }
  }

  const history: RunSummary[] = [];
  if (Array.isArray(parsed.history)) {
    for (const h of parsed.history.slice(0, 12)) {
      if (!h || typeof h !== 'object') continue;
      const rh = h as Partial<RunSummary>;
      const mId: MapId = typeof rh.mapId === 'string' && validMaps.has(rh.mapId) ? (rh.mapId as MapId) : 'bhs';
      const diff: DifficultyId =
        rh.difficulty === 'chill' || rh.difficulty === 'normal' || rh.difficulty === 'chaos' ? rh.difficulty : 'normal';
      history.push({
        mapId: mId,
        loopNumber: Math.floor(safeNum(rh.loopNumber, 0, 0, 9999)),
        timeSec: safeNum(rh.timeSec, 0, 0, 86400 * 365),
        level: Math.floor(safeNum(rh.level, 1, 1, 9999)),
        kills: Math.floor(safeNum(rh.kills, 0, 0, 1e8)),
        coinsEarned: Math.floor(safeNum(rh.coinsEarned, 0, 0, 1e8)),
        maxCombo: Math.floor(safeNum(rh.maxCombo, 0, 0, 1e7)),
        bossesKilled: filterValid<BossId>(rh.bossesKilled, validBosses),
        devBeaten: Boolean(rh.devBeaten),
        synergyTriggered: Boolean(rh.synergyTriggered),
        intMaxUsed: Boolean(rh.intMaxUsed),
        wrapsCount: Math.floor(safeNum(rh.wrapsCount, 0, 0, 1e8)),
        bonksCount: Math.floor(safeNum(rh.bonksCount, 0, 0, 1e8)),
        victory: Boolean(rh.victory),
        difficulty: diff,
        evolutions: filterValid<EvolutionId>(rh.evolutions, validEvos),
        damageDone: Math.floor(safeNum(rh.damageDone, 0, 0, 1e12)),
        weapons: Array.isArray(rh.weapons)
          ? rh.weapons.filter((w): w is { id: WeaponId; level: number } => Boolean(w && typeof w.id === 'string' && validWeapons.has(w.id))).map((w) => ({ id: w.id, level: Math.floor(safeNum(w.level, 1, 1, 99)) }))
          : [],
        tomes: Array.isArray(rh.tomes)
          ? rh.tomes.filter((t): t is { id: TomeId; level: number } => Boolean(t && typeof t.id === 'string' && validTomes.has(t.id))).map((t) => ({ id: t.id, level: Math.floor(safeNum(t.level, 1, 1, 99)) }))
          : [],
        relics: Array.isArray(rh.relics)
          ? rh.relics.filter((r): r is { id: RelicId; stacks: number } => Boolean(r && typeof r.id === 'string' && validRelics.has(r.id))).map((r) => ({ id: r.id, stacks: Math.floor(safeNum(r.stacks, 1, 1, 99)) }))
          : [],
        dateIso: typeof rh.dateIso === 'string' ? rh.dateIso.slice(0, 40) : new Date(0).toISOString(),
      });
    }
  }

  return {
    ...def,
    version: 1,
    coins: Math.floor(safeNum(parsed.coins, 0, 0, 1e9)),
    totalRuns: Math.floor(safeNum(parsed.totalRuns, 0, 0, 1e7)),
    totalKills: Math.floor(safeNum(parsed.totalKills, 0, 0, 1e9)),
    totalBonks: Math.floor(safeNum(parsed.totalBonks, 0, 0, 1e9)),
    totalWraps: Math.floor(safeNum(parsed.totalWraps, 0, 0, 1e9)),
    bestTimeSec: safeNum(parsed.bestTimeSec, 0, 0, 86400 * 365),
    bestLevel: Math.floor(safeNum(parsed.bestLevel, 1, 1, 9999)),
    bestLoop: Math.floor(safeNum(parsed.bestLoop, 0, 0, 9999)),
    bestKills: Math.floor(safeNum(parsed.bestKills, 0, 0, 1e9)),
    devDefeated: Math.floor(safeNum(parsed.devDefeated, 0, 0, 1e7)),
    bossesDefeated: filterValid<BossId>(parsed.bossesDefeated, validBosses),
    mapsWon: filterValid<MapId>(parsed.mapsWon, validMaps),
    synergyUnlocked: Boolean(parsed.synergyUnlocked),
    intMaxTriggered: Boolean(parsed.intMaxTriggered),
    hitLevel31: Boolean(parsed.hitLevel31),
    cursedRunSurvived: Boolean(parsed.cursedRunSurvived),
    discoveredWeapons,
    discoveredTomes: filterValid<TomeId>(parsed.discoveredTomes, validTomes),
    discoveredRelics: filterValid<RelicId>(parsed.discoveredRelics, validRelics),
    discoveredEnemies: filterValid<EnemyId>(parsed.discoveredEnemies, validEnemies),
    discoveredBosses: filterValid<BossId>(parsed.discoveredBosses, validBosses),
    discoveredEvolutions: filterValid<EvolutionId>(parsed.discoveredEvolutions, validEvos),
    metaLevels,
    openedLetters: filterValid<string>(parsed.openedLetters, validLetters),
    muted: Boolean(parsed.muted),
    musicEnabled: parsed.musicEnabled !== false,
    difficulty: validDiff,
    devRoastsCustom: sanitizeRoasts(parsed.devRoastsCustom, DEFAULT_DEV_ROASTS, true),
    viralRoastsCustom: sanitizeRoasts(parsed.viralRoastsCustom, VIRAL_ROASTS, false),
    mapBestLevel,
    mapBestTimeSec,
    history,
    bestLoopEver: Math.floor(safeNum(parsed.bestLoopEver, 0, 0, 9999)),
    highestCombo: Math.floor(safeNum(parsed.highestCombo, 0, 0, 1e7)),
    redeemedCodes: filterValid<string>(
      Array.isArray(parsed.redeemedCodes) ? parsed.redeemedCodes.map((c) => (typeof c === 'string' ? c.toUpperCase() : c)) : [],
      new Set(SECRET_CODES.map((sc) => sc.code))
    ),
    modifiers: {
      hurry: Boolean(parsed.modifiers?.hurry),
      hyper: Boolean(parsed.modifiers?.hyper),
      inverse: Boolean(parsed.modifiers?.inverse),
    },
    selectedHero: (typeof parsed.selectedHero === 'string' && new Set<string>(HERO_ORDER).has(parsed.selectedHero)
      ? parsed.selectedHero
      : 'teal_polo_duo') as HeroId,
    completedChallenges: filterValid<ChallengeId>(
      parsed.completedChallenges,
      new Set<string>(CHALLENGES.map((c) => c.id))
    ),
    liteFx: Boolean(parsed.liteFx),
    reducedMotion: Boolean(parsed.reducedMotion),
    leftyControls: Boolean(parsed.leftyControls),
    hapticsEnabled: parsed.hapticsEnabled !== false,
    finaleSeen: Boolean(parsed.finaleSeen),
  };
}

export function loadSave(): SaveData {
  try {
    const raw = localStorage.getItem(SAVE_KEY) ?? localStorage.getItem(LEGACY_SAVE_KEY);
    if (!raw) return createDefaultSave();
    return sanitizeSave(JSON.parse(raw));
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
  kind: 'weapon' | 'tome' | 'relic' | 'enemy' | 'boss' | 'evolution',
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
  } else if (kind === 'evolution' && !save.discoveredEvolutions.includes(id as EvolutionId)) {
    save.discoveredEvolutions.push(id as EvolutionId);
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
    const parsed = JSON.parse(json) as unknown;
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return null;
    if (typeof (parsed as { coins?: unknown }).coins !== 'number') return null;
    const sanitized = sanitizeSave(parsed);
    persistSave(sanitized);
    return sanitized;
  } catch {
    return null;
  }
}

export function redeemSecretCode(save: SaveData, rawCode: string): { ok: boolean; msg: string; coins?: number } {
  const code = rawCode.trim().toUpperCase();
  if (!code) return { ok: false, msg: 'Enter a secret code first!' };
  const def = SECRET_CODES.find((c) => c.code === code);
  if (!def) return { ok: false, msg: 'Unknown spell code — keep exploring!' };
  if (save.redeemedCodes.includes(code)) return { ok: false, msg: `${def.code} already redeemed!` };
  save.redeemedCodes.push(code);
  save.coins += def.coins;
  if (def.unlockWeapon && !save.discoveredWeapons.includes(def.unlockWeapon)) {
    save.discoveredWeapons.push(def.unlockWeapon);
  }
  if (def.unlockRelic && !save.discoveredRelics.includes(def.unlockRelic)) {
    save.discoveredRelics.push(def.unlockRelic);
  }
  persistSave(save);
  return { ok: true, msg: `${def.label} (+${def.coins} coins) — ${def.note}`, coins: def.coins };
}
