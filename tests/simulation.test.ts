import assert from 'node:assert/strict';
import test from 'node:test';
import { GameEngine, MAX_RELIC_STACKS } from '../src/game/engine.ts';
import { createDefaultSave, buyMetaUpgrade, getMetaCost } from '../src/game/save.ts';
import { META_UPGRADES, VAULT_LETTERS } from '../src/game/data/meta.ts';
import { isMapUnlocked, MAP_ORDER } from '../src/game/data/maps.ts';
import { WEAPON_ORDER } from '../src/game/data/weapons.ts';
import { TOME_ORDER } from '../src/game/data/tomes.ts';
import { RELIC_ORDER } from '../src/game/data/relics.ts';
import type { InputState } from '../src/game/types.ts';

const idle: InputState = { moveX: 0, moveY: 0, jumpPressed: false, jumpHeld: false, dashPressed: false };

test('Z-axis jump and ground-slam BONK damages nearby enemies and increments bonks', () => {
  const save = createDefaultSave();
  const eng = new GameEngine(save, {}, 42);
  eng.setViewport(390, 844);
  eng.startRun('bhs', 42);

  // Move enemy right next to player
  eng.enemies[0]!.x = 30;
  eng.enemies[0]!.y = 0;
  const beforeHp = eng.enemies[0]!.hp;

  // Jump up
  eng.step(0.016, { ...idle, jumpPressed: true, jumpHeld: true });
  for (let i = 0; i < 12; i++) eng.step(0.016, idle);
  assert.ok(eng.player.z > 40, `Expected airborne z > 40, got ${eng.player.z}`);

  // Press jump mid-air to trigger Ground-Slam BONK!
  eng.step(0.016, { ...idle, jumpPressed: true });
  assert.equal(eng.player.slamming, true);
  for (let i = 0; i < 30; i++) eng.step(0.016, idle);

  assert.equal(eng.player.z, 0);
  assert.ok(eng.player.bonks >= 1, 'Expected bonk counter to increment');
  assert.ok(!eng.enemies[0] || eng.enemies[0]!.hp < beforeHp, 'Expected enemy damaged by bonk slam');
});

test('Cyclic Integer Ring projectiles wrap seamlessly across visible screen edges', () => {
  const save = createDefaultSave();
  const eng = new GameEngine(save, {}, 123);
  eng.setViewport(390, 844);
  eng.startRun('fc_road', 123);
  eng.player.weapons = [{ id: 'cyclic_ring', level: 2, timer: 0, phase: 0 }];
  eng.player.tomes = [{ id: 'modulo', level: 2 }];
  eng.enemies = [];

  for (let i = 0; i < 180; i++) {
    eng.step(0.016, idle);
  }
  assert.ok(eng.player.wraps > 0, `Expected cyclic projectiles to wrap screen edges, got ${eng.player.wraps}`);
});

test('Teal Knit Polo + Hold-Hands triggers HOLD MY HAND synergy and static discharge', () => {
  const save = createDefaultSave();
  const eng = new GameEngine(save, {}, 7);
  eng.setViewport(390, 844);
  eng.startRun('phoenix_mall', 7);
  eng.grantRelic('teal_polo');
  eng.grantRelic('cold_hands_glove');
  assert.equal(eng.player.hasHoldMyHand, true);
  assert.equal(save.synergyUnlocked, true);

  // Charge static to 100%, jump and slam to discharge!
  eng.player.staticCharge = 100;
  eng.player.hp = eng.player.maxHp - 30;
  const hpBefore = eng.player.hp;
  eng.step(0.016, { ...idle, jumpPressed: true });
  for (let i = 0; i < 12; i++) eng.step(0.016, idle);
  eng.step(0.016, { ...idle, jumpPressed: true });
  for (let i = 0; i < 35; i++) eng.step(0.016, idle);
  assert.equal(eng.player.staticCharge, 0, 'Expected static charge discharged to 0 on slam');
  assert.ok(eng.player.hp >= hpBefore, 'Expected Teal Polo discharge heal');
});

test('INT_MAX Wrap Key wraps fatal HP back to 100% exactly once', () => {
  const save = createDefaultSave();
  const eng = new GameEngine(save, {}, 99);
  eng.startRun('bhs', 99);
  eng.grantRelic('int_max_key');
  assert.equal(eng.player.intMaxAvailable, true);

  eng.damagePlayer(9999);
  assert.equal(eng.mode, 'playing', 'Should survive via INT_MAX wrap');
  assert.equal(eng.player.hp, eng.player.maxHp);
  assert.equal(eng.player.intMaxAvailable, false);
  assert.equal(save.intMaxTriggered, true);

  eng.player.invulnTimer = 0;
  eng.damagePlayer(9999);
  assert.equal(eng.mode, 'gameover', 'Second fatal hit should end run');
});

test('All 3 maps run 120 virtual seconds with zero NaN, bounded entities, and boss spawning', () => {
  for (const mapId of MAP_ORDER) {
    const save = createDefaultSave();
    const eng = new GameEngine(save, {}, 20261231);
    eng.setViewport(390, 844);
    eng.startRun(mapId, 20261231);
    // Equip a varied arsenal so all weapons exercise
    eng.player.weapons = [
      { id: 'chafa_clutch', level: 2, timer: 0.1, phase: 0 },
      { id: 'headphones_bass', level: 2, timer: 0.1, phase: 0 },
      { id: 'dandiya_twirl', level: 2, timer: 0.1, phase: 0 },
      { id: 'lotus_lure', level: 1, timer: 0.1, phase: 0 },
    ];
    eng.grantRelic('flower_clutch');
    eng.grantRelic('mikasa_scarf');
    eng.grantRelic('retro_scooter');
    eng.grantRelic('home_tiffin');
    eng.grantRelic('sticky_notes');
    eng.grantRelic('superman_mode');
    eng.grantRelic('mandala_blessing');
    eng.grantRelic('krishna_flute');
    eng.grantRelic('hanuman_resolve');
    eng.grantRelic('dec31_confetti');
    eng.player.hp = 99999; // stress survival without dying mid-test
    eng.player.maxHp = 99999;

    for (let tick = 0; tick < 120 * 25; tick++) {
      const a = tick * 0.05;
      eng.step(0.04, {
        moveX: Math.cos(a),
        moveY: Math.sin(a),
        jumpPressed: tick % 80 === 0,
        jumpHeld: false,
        dashPressed: tick % 50 === 0,
      });
      if (eng.mode === 'levelup') eng.applyChoice(eng.currentChoices[0]!);
      if (eng.mode === 'chest') {
        eng.pendingChestReward = null;
        eng.setMode('playing');
      }
      if (eng.mode === 'anvil') eng.setMode('playing');
    }

    assert.ok(Number.isFinite(eng.player.x) && Number.isFinite(eng.player.y), `${mapId}: finite player pos`);
    assert.ok(eng.enemies.length <= 165, `${mapId}: enemy cap respected`);
    assert.ok(eng.particles.length <= 240, `${mapId}: particle cap respected`);
    assert.ok(eng.bossesSpawnedCount >= 1, `${mapId}: expected at least 1 boss spawned by 120s`);
    assert.ok(eng.player.kills > 0, `${mapId}: expected kills during stress run`);
  }
});

test('DEV boss spawns with 2 MUTE altars and shattering them removes shield', () => {
  const save = createDefaultSave();
  const eng = new GameEngine(save, {}, 55);
  eng.startRun('bhs', 55);
  const dev = eng.spawnBoss('dev', false);
  assert.equal(dev.shielded, true);
  assert.equal(dev.shieldAltarsLeft, 2);

  const altars = eng.shrines.filter((s) => s.isBossAltar && s.bossUid === dev.uid);
  assert.equal(altars.length, 2);
  for (const al of altars) {
    eng.player.x = al.x;
    eng.player.y = al.y;
    for (let i = 0; i < 80; i++) eng.step(0.04, idle);
  }
  assert.equal(dev.shielded, false, 'DEV shield should break after both MUTE altars');
});

test('All weapons, tomes, relics, meta upgrades, maps, and vault milestones validate cleanly', () => {
  assert.equal(WEAPON_ORDER.length, 13);
  assert.equal(TOME_ORDER.length, 8);
  assert.equal(RELIC_ORDER.length, 20);
  assert.equal(MAP_ORDER.length, 5);
  assert.equal(VAULT_LETTERS.length, 10);

  for (const id of RELIC_ORDER) {
    assert.ok(MAX_RELIC_STACKS[id] >= 1, `Missing MAX_RELIC_STACKS entry for ${id}`);
  }
  assert.ok(WEAPON_ORDER.includes('compass_orbit'));
  assert.ok(WEAPON_ORDER.includes('red_pen_slash'));
  assert.ok(WEAPON_ORDER.includes('sine_wave_chalk'));

  const save = createDefaultSave();
  assert.equal(isMapUnlocked('bhs', save), true);
  assert.equal(isMapUnlocked('osho_garden', save), false);
  save.totalRuns = 1;
  assert.equal(isMapUnlocked('osho_garden', save), true);
  assert.equal(isMapUnlocked('fc_road', save), false);
  save.devDefeated = 1;
  assert.equal(isMapUnlocked('fc_road', save), true);
  save.bestLevel = 15;
  assert.equal(isMapUnlocked('streets_of_europe', save), true);
  assert.equal(isMapUnlocked('phoenix_mall', save), true);

  // Welcome letter unlocked immediately; Dev letter unlocked after devDefeated=1
  assert.equal(VAULT_LETTERS[0]!.check(save), true);
  assert.equal(VAULT_LETTERS[1]!.check(save), true);

  save.coins = 100;
  const cost0 = getMetaCost(META_UPGRADES[0]!, 0);
  assert.equal(buyMetaUpgrade(save, 'hp'), true);
  assert.equal(save.metaLevels.hp, 1);
  assert.equal(save.coins, 100 - cost0);
});

test('The Unfair Final exam_boss spawns with 2 GRADE altars and teaching weapons fire cleanly', () => {
  const save = createDefaultSave();
  const eng = new GameEngine(save, {}, 777);
  eng.setViewport(390, 844);
  eng.startRun('phoenix_mall', 777);
  eng.player.weapons = [
    { id: 'compass_orbit', level: 2, timer: 0, phase: 0 },
    { id: 'red_pen_slash', level: 2, timer: 0, phase: 0 },
    { id: 'sine_wave_chalk', level: 2, timer: 0, phase: 0 },
  ];
  const exam = eng.spawnBoss('exam_boss', false);
  assert.equal(exam.shielded, true);
  const altars = eng.shrines.filter((s) => s.isBossAltar && s.bossUid === exam.uid);
  assert.equal(altars.length, 2);
  for (const al of altars) {
    assert.equal(al.label, 'GRADE');
    eng.player.x = al.x;
    eng.player.y = al.y;
    for (let i = 0; i < 80; i++) eng.step(0.04, idle);
  }
  assert.equal(exam.shielded, false);
  assert.ok(Number.isFinite(eng.player.x) && Number.isFinite(eng.player.y));
});

test('Spamming jump cannot trigger repeated heavy BONK slams while slamCooldown is active', () => {
  const save = createDefaultSave();
  const eng = new GameEngine(save, {}, 88);
  eng.setViewport(390, 844);
  eng.startRun('bhs', 88);

  // First jump + mid-air heavy slam works cleanly
  eng.step(0.016, { ...idle, jumpPressed: true });
  for (let i = 0; i < 12; i++) eng.step(0.016, idle);
  eng.step(0.016, { ...idle, jumpPressed: true });
  assert.equal(eng.player.slamming, true);
  for (let i = 0; i < 30; i++) eng.step(0.016, idle);
  assert.equal(eng.player.bonks, 1);
  assert.ok(eng.player.slamCooldown > 1.5, `Expected slam cooldown > 1.5s, got ${eng.player.slamCooldown}`);

  // Immediately hopping and spamming Space mid-air must NOT initiate a second slam!
  for (let i = 0; i < 20; i++) eng.step(0.016, idle); // clear short jumpCooldown
  eng.step(0.016, { ...idle, jumpPressed: true });
  for (let i = 0; i < 12; i++) eng.step(0.016, idle);
  eng.step(0.016, { ...idle, jumpPressed: true });
  assert.equal(eng.player.slamming, false, 'Second slam must be blocked while slamCooldown > 0');
  for (let i = 0; i < 45; i++) eng.step(0.016, idle);
  assert.equal(eng.player.bonks, 1, 'Normal hop landing must not count as a BONK slam');
});

test('VIRAL boss spawns with 2 CARDIO altars and breaking them removes his shield', () => {
  const save = createDefaultSave();
  const eng = new GameEngine(save, {}, 121);
  eng.startRun('osho_garden', 121);
  const viral = eng.spawnBoss('viral', false);
  assert.equal(viral.shielded, true);
  const altars = eng.shrines.filter((s) => s.isBossAltar && s.bossUid === viral.uid);
  assert.equal(altars.length, 2);
  for (const al of altars) {
    assert.equal(al.label, 'CARDIO');
    eng.player.x = al.x;
    eng.player.y = al.y;
    for (let i = 0; i < 80; i++) eng.step(0.04, idle);
  }
  assert.equal(viral.shielded, false);
});

test('Osho Garden nali mist gives Still Smiling speed/damage buff and new weapons fire cleanly', () => {
  const save = createDefaultSave();
  const eng = new GameEngine(save, {}, 333);
  eng.setViewport(390, 844);
  eng.startRun('osho_garden', 333);
  const mist = eng.props.find((p) => p.kind === 'nali_mist');
  assert.ok(mist, 'Osho Garden must spawn nali mist zones');
  eng.player.x = mist!.x;
  eng.player.y = mist!.y;
  eng.player.weapons = [
    { id: 'laadla_stick', level: 2, timer: 0, phase: 0 },
    { id: 'superman_rocket', level: 2, timer: 0, phase: 0 },
    { id: 'lotus_lure', level: 2, timer: 0, phase: 0 },
  ];
  for (let i = 0; i < 40; i++) eng.step(0.03, idle);
  assert.ok(eng.player.happyMistTimer > 0, 'Expected happy mist buff inside nali mist');
  assert.ok(eng.getDamageMult() > 1.1, 'Expected damage boost from Still Smiling buff');
});

test('3-minute run keeps chest modals rare, relic stacks capped, chests non-magnetized, and coins balanced', () => {
  const save = createDefaultSave();
  const eng = new GameEngine(save, {}, 20261227);
  eng.setViewport(1280, 720);
  eng.startRun('bhs', 20261227);

  let chestModals = 0;
  for (let tick = 0; tick < 180 * 30; tick++) {
    const a = tick * 0.04;
    eng.step(1 / 30, {
      moveX: Math.cos(a),
      moveY: Math.sin(a * 0.8),
      jumpPressed: tick % 90 === 0,
      jumpHeld: false,
      dashPressed: tick % 65 === 0,
    });
    if (eng.mode === 'levelup') eng.applyChoice(eng.currentChoices[0]!);
    else if (eng.mode === 'chest') {
      chestModals += 1;
      eng.pendingChestReward = null;
      eng.setMode('playing');
    } else if (eng.mode === 'anvil') eng.closeAnvil();
    else if (eng.mode === 'gameover') {
      eng.player.hp = eng.player.maxHp;
      eng.setMode('playing');
    }
  }

  assert.ok(chestModals <= 12, `Expected rare chest modals (<= 12), got ${chestModals}`);
  assert.ok(eng.chestsOpened <= 12, `Expected <= 12 chests opened in 3 min, got ${eng.chestsOpened}`);
  assert.ok(eng.pickups.filter((p) => p.kind === 'chest').length <= 3, 'Expected <= 3 chests on ground');
  for (const [id, st] of Object.entries(eng.player.relics)) {
    const cap = MAX_RELIC_STACKS[id as keyof typeof MAX_RELIC_STACKS];
    assert.ok((st ?? 0) <= cap, `Relic ${id} exceeded cap ${cap}: got ${st}`);
  }
  const summary = eng.buildSummary(false);
  assert.ok(summary.coinsEarned < 1000, `Expected balanced coin reward (< 1000), got ${summary.coinsEarned}`);
  assert.ok(eng.pickups.every((p) => p.kind !== 'chest' || !p.magnetized), 'Chests must never auto-magnetize');
});
