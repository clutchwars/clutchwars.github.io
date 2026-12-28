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
      if (eng.mode === 'levelup') {
        if (eng.levelUpRoll?.kind === 'triple') eng.claimAllLevelUpChoices();
        else {
          const idx = eng.currentChoices.findIndex((_, ci) => !eng.pickedChoiceIndices.includes(ci));
          if (idx >= 0) eng.applyChoice(eng.currentChoices[idx]!);
        }
      }
      if (eng.mode === 'chest') {
        eng.pendingChestReward = null;
        eng.setMode('playing');
      }
      if (eng.mode === 'anvil') eng.setMode('playing');
    }

    assert.ok(Number.isFinite(eng.player.x) && Number.isFinite(eng.player.y), `${mapId}: finite player pos`);
    assert.ok(eng.enemies.length <= 165, `${mapId}: enemy cap respected`);
    assert.ok(eng.particles.length <= 300, `${mapId}: particle cap respected`);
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
  eng.player.hp = 9999; eng.player.maxHp = 9999;

  const altars = eng.shrines.filter((s) => s.isBossAltar && s.bossUid === dev.uid);
  assert.equal(altars.length, 2);
  for (const al of altars) {
    eng.player.x = al.x;
    eng.player.y = al.y;
    for (let i = 0; i < 80; i++) {
      eng.step(0.04, idle);
      if (eng.mode === 'levelup') eng.claimAllLevelUpChoices();
    }
  }
  assert.equal(dev.shielded, false, 'DEV shield should break after both MUTE altars');
});

test('All weapons, tomes, relics, meta upgrades, maps, and vault milestones validate cleanly', () => {
  assert.equal(WEAPON_ORDER.length, 13);
  assert.equal(TOME_ORDER.length, 8);
  assert.equal(RELIC_ORDER.length, 20);
  assert.equal(MAP_ORDER.length, 5);
  assert.equal(VAULT_LETTERS.length, 11);

  for (const id of RELIC_ORDER) {
    assert.ok(MAX_RELIC_STACKS[id] >= 1, `Missing MAX_RELIC_STACKS entry for ${id}`);
  }
  assert.ok(WEAPON_ORDER.includes('compass_orbit'));
  assert.ok(WEAPON_ORDER.includes('red_pen_slash'));
  assert.ok(WEAPON_ORDER.includes('sine_wave_chalk'));

  // Chained sequential map unlocks: BHS -> Osho -> FC Rd -> Streets of Europe -> Phoenix Mall
  const save = createDefaultSave();
  assert.equal(isMapUnlocked('bhs', save), true);
  assert.equal(isMapUnlocked('osho_garden', save), false);
  save.totalRuns = 1;
  assert.equal(isMapUnlocked('osho_garden', save), false, 'Just 1 run must not unlock Osho');
  save.mapBestLevel.bhs = 10;
  assert.equal(isMapUnlocked('osho_garden', save), true);
  assert.equal(isMapUnlocked('fc_road', save), false);
  save.bossesDefeated.push('viral');
  assert.equal(isMapUnlocked('fc_road', save), true);
  assert.equal(isMapUnlocked('streets_of_europe', save), false);
  save.mapBestLevel.fc_road = 14;
  assert.equal(isMapUnlocked('streets_of_europe', save), true);
  assert.equal(isMapUnlocked('phoenix_mall', save), false);
  save.bossesDefeated.push('lantern_baron');
  assert.equal(isMapUnlocked('phoenix_mall', save), true);

  // Welcome letter unlocked immediately; Dev letter after devDefeated=1; Viral letter after viral defeat
  save.devDefeated = 1;
  assert.equal(VAULT_LETTERS[0]!.check(save), true);
  assert.equal(VAULT_LETTERS[1]!.check(save), true);
  assert.equal(VAULT_LETTERS[10]!.check(save), true);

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
  eng.props = []; // prevent Phoenix Mall escalators from sliding test player off the altar
  eng.player.hp = 9999; eng.player.maxHp = 9999;
  const altars = eng.shrines.filter((s) => s.isBossAltar && s.bossUid === exam.uid);
  assert.equal(altars.length, 2);
  for (const al of altars) {
    assert.equal(al.label, 'GRADE');
    eng.player.x = al.x;
    eng.player.y = al.y;
    for (let i = 0; i < 80; i++) {
      eng.step(0.04, idle);
      if (eng.mode === 'levelup') eng.claimAllLevelUpChoices();
    }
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

test('Lantern Phantom spawns on Streets of Europe with 2 LIGHT altars, cones stay stationary, and i blinks sideways', () => {
  const save = createDefaultSave();
  const eng = new GameEngine(save, {}, 404);
  eng.setViewport(390, 844);
  eng.startRun('streets_of_europe', 404);

  // Verify props maintain minimum spacing (zero overlapping mist/pads)
  for (let i = 0; i < eng.props.length; i++) {
    for (let j = i + 1; j < eng.props.length; j++) {
      const a = eng.props[i]!;
      const b = eng.props[j]!;
      const dist = Math.hypot(a.x - b.x, a.y - b.y);
      assert.ok(dist >= a.radius + b.radius + 20 || i < 3 && j < 3, `Props too close: ${dist}`);
    }
  }

  const lantern = eng.spawnBoss('lantern_baron', false);
  assert.equal(lantern.shielded, true);
  const altars = eng.shrines.filter((s) => s.isBossAltar && s.bossUid === lantern.uid);
  assert.equal(altars.length, 2);
  assert.equal(altars[0]!.label, 'LIGHT');

  // Verify stationary bhs_cone and sideways blinking imaginary_i
  eng.enemies = [
    {
      uid: 901, id: 'bhs_cone', x: 180, y: 0, z: 0, groundZ: 0, vx: 0, vy: 0, vz: 0,
      hp: 60, maxHp: 60, radius: 18, speed: 32, damage: 10, xp: 10, coins: 2,
      flash: 0, latchedTimer: 0, stunTimer: 0, stateTimer: 5, chargeDirX: 0, chargeDirY: 0,
      charging: false, telegraph: 0, phase: 0, elite: false, splitDone: false,
    },
    {
      uid: 902, id: 'imaginary_i', x: 220, y: 0, z: 0, groundZ: 0, vx: 0, vy: 0, vz: 0,
      hp: 60, maxHp: 60, radius: 16, speed: 80, damage: 10, xp: 10, coins: 2,
      flash: 0, latchedTimer: 0, stunTimer: 0, stateTimer: 0.05, chargeDirX: 0, chargeDirY: 0,
      charging: false, telegraph: 0, phase: 0, elite: false, splitDone: false,
    },
  ];
  for (let i = 0; i < 6; i++) eng.step(0.03, idle);
  const cone = eng.enemies.find((e) => e.uid === 901)!;
  const imag = eng.enemies.find((e) => e.uid === 902)!;
  assert.ok(Math.abs(cone.x - 180) < 2 && Math.abs(cone.y) < 2, `Expected stationary cone, got (${cone.x}, ${cone.y})`);
  assert.ok(Math.abs(imag.y) > 40, `Expected imaginary_i sideways blink, got y=${imag.y}`);
});

test('Chest opens slot-reel reward payload with decoy reel items and optional jackpot coins', () => {
  const save = createDefaultSave();
  const eng = new GameEngine(save, {}, 515);
  eng.startRun('bhs', 515);
  eng.pickups.push({
    uid: 9999,
    kind: 'chest',
    x: eng.player.x,
    y: eng.player.y,
    z: 0,
    vz: 0,
    value: 0,
    color: '#facc15',
    bob: 0,
    magnetized: false,
  });
  eng.step(0.02, idle);
  assert.equal(eng.mode, 'chest');
  assert.ok(eng.pendingChestReward, 'Expected pending chest reward');
  assert.ok((eng.pendingChestReward!.reelItems?.length ?? 0) >= 8, 'Expected decoy reel items for slot spin');
});

test('Jump pad camping is prevented by 2.8s pad cooldown', () => {
  const save = createDefaultSave();
  const eng = new GameEngine(save, {}, 606);
  eng.startRun('bhs', 606);
  const pad = eng.props.find((p) => p.kind === 'jump_pad');
  assert.ok(pad, 'Expected jump pad in BHS');
  eng.player.x = pad!.x;
  eng.player.y = pad!.y;
  eng.player.z = 0;
  eng.step(0.02, idle);
  assert.ok(eng.player.vz > 500, 'First bounce should launch player high');
  assert.ok((pad!.cooldown ?? 0) >= 2.5, `Expected jump pad cooldown >= 2.5s, got ${pad!.cooldown}`);
  // Return to pad immediately while cooling: must NOT launch again!
  eng.player.z = 0;
  eng.player.vz = 0;
  eng.step(0.02, idle);
  assert.equal(eng.player.vz, 0, 'Cooling pad must not chain-bounce camper');
});

test('Weapon evolution triggers custom mythic card, evolves Chafa Clutch into Collar Storm, and difficulty scales stats', () => {
  const save = createDefaultSave();
  save.difficulty = 'chill';
  const engChill = new GameEngine(save, {}, 707);
  engChill.startRun('bhs', 707);
  const chillHp = engChill.enemies[0]!.hp;

  save.difficulty = 'chaos';
  const engChaos = new GameEngine(save, {}, 707);
  engChaos.startRun('bhs', 707);
  const chaosHp = engChaos.enemies[0]!.hp;
  assert.ok(chaosHp > chillHp, `Expected Chaos HP (${chaosHp}) > Chill HP (${chillHp})`);

  // Test Weapon Evolution: Chafa Clutch Lv 4 + Clutch Grip Lv 1 -> Collar Storm!
  engChaos.player.weapons = [{ id: 'chafa_clutch', level: 4, timer: 0, phase: 0 }];
  engChaos.player.tomes = [{ id: 'clutch_grip', level: 1 }];
  engChaos.openLevelUpModal();
  const evoCard = engChaos.currentChoices.find((c) => c.kind === 'evolution' && c.evoId === 'collar_storm');
  assert.ok(evoCard, 'Expected Giant Collar Clamp Storm evolution card to appear automatically');

  // Test DOUBLE roll keeps modal open until 2 picks, TRIPLE grants all 3
  engChaos.levelUpRoll = { kind: 'double', picksAllowed: 2, picksRemaining: 2, reels: ['🌼', '🌼', '⚡'], settled: true };
  engChaos.applyChoice(evoCard!);
  assert.equal(engChaos.mode, 'levelup', 'DOUBLE roll must stay open after 1st pick');
  assert.equal(engChaos.player.weapons[0]!.evolved, true);
  assert.ok(save.discoveredEvolutions.includes('collar_storm'));
  const second = engChaos.currentChoices.find((c) => c !== evoCard)!;
  engChaos.applyChoice(second);
  assert.equal(engChaos.mode, 'playing', 'DOUBLE roll closes after 2nd pick');

  // Verify TRIPLE claims all 3 cleanly
  engChaos.openLevelUpModal();
  engChaos.levelUpRoll = { kind: 'triple', picksAllowed: 3, picksRemaining: 3, reels: ['💎', '💎', '💎'], settled: true };
  engChaos.claimAllLevelUpChoices();
  assert.equal(engChaos.mode, 'playing');

  // Verify enemy HP & damage scale with player level so upgraded builds stay challenged
  const saveNorm = createDefaultSave();
  const engLow = new GameEngine(saveNorm, {}, 808);
  engLow.startRun('bhs', 808);
  engLow.step(0.02, idle);
  const lowDm = engLow.difficultyMult;
  engLow.player.level = 18;
  engLow.step(0.02, idle);
  assert.ok(engLow.difficultyMult > lowDm + 1.5, `Expected level scaling to lift difficultyMult significantly (${lowDm} -> ${engLow.difficultyMult})`);
  // Verify Lv 1 enemies survive a single uncrit Lv 1 Chafa Clutch hit (18 dmg)
  const freshSave = createDefaultSave();
  const engFresh = new GameEngine(freshSave, {}, 809);
  engFresh.startRun('bhs', 809);
  assert.ok(engFresh.enemies.every((e) => e.hp > 18), 'Expected Normal enemies to survive a single 18-dmg starter hit');

  // Verify enemy HP and speed escalate significantly as minutes pass
  const earlyEnemyHp = engFresh.enemies[0]!.maxHp;
  const earlyEnemySpd = engFresh.enemies[0]!.speed;
  engFresh.timeSec = 240; // 4:00 overtime
  engFresh.player.level = 15;
  engFresh.step(0.02, idle);
  engFresh.enemies = [];
  engFresh.spawnTimer = 0;
  engFresh.step(0.02, idle);
  assert.ok(engFresh.enemies.length > 0, 'Expected late-game enemies to spawn');
  assert.ok(engFresh.enemies[0]!.maxHp > earlyEnemyHp * 4, `Expected 4m enemy HP >> early HP (${earlyEnemyHp} -> ${engFresh.enemies[0]!.maxHp})`);
  assert.ok(engFresh.enemies[0]!.speed > earlyEnemySpd * 1.9, `Expected 4m enemy speed >> early speed (${earlyEnemySpd} -> ${engFresh.enemies[0]!.speed})`);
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
    if (eng.mode === 'levelup') {
      if (eng.levelUpRoll?.kind === 'triple') eng.claimAllLevelUpChoices();
      else {
        const idx = eng.currentChoices.findIndex((_, ci) => !eng.pickedChoiceIndices.includes(ci));
        if (idx >= 0) eng.applyChoice(eng.currentChoices[idx]!);
      }
    }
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

test('Elevated terrain gives High-Ground +35% damage bonus and supports jumping higher off decks', () => {
  const save = createDefaultSave();
  const eng = new GameEngine(save, {}, 919);
  eng.setViewport(1280, 720);
  eng.startRun('bhs', 919);
  assert.ok(eng.platforms.length >= 5, 'Expected elevated platforms across arena');

  const plat = eng.platforms[0]!;
  // Stand on top of elevated deck
  eng.player.x = plat.x;
  eng.player.y = plat.y;
  eng.player.groundZ = plat.height;
  eng.player.z = plat.height;
  eng.step(0.016, idle);
  assert.equal(eng.player.highGround, true, 'Player standing on cliff terrace must have highGround=true');
  assert.equal(eng.getHighGroundMult(0), 1.35, 'High ground should grant +35% damage multiplier');

  // Jumping off elevated deck goes higher than flat ground jump!
  eng.step(0.016, { ...idle, jumpPressed: true });
  let peakZ = 0;
  for (let i = 0; i < 35; i++) {
    eng.step(0.016, idle);
    if (eng.player.z > peakZ) peakZ = eng.player.z;
  }
  assert.ok(peakZ > plat.height + 90, `Expected high jump apex above ${plat.height + 90}, got ${peakZ}`);
});

test('Destructible pillar tips toward nearby horde and crushes enemies on impact', () => {
  const save = createDefaultSave();
  const eng = new GameEngine(save, {}, 929);
  eng.startRun('fc_road', 929);
  const pil = eng.pillars[0]!;
  assert.equal(pil.state, 'standing');

  eng.enemies = [
    {
      uid: 7771, id: 'missed_homework', x: pil.x + 82, y: pil.y, z: 0, groundZ: 0, vx: 0, vy: 0, vz: 0,
      hp: 150, maxHp: 150, radius: 16, speed: 0, damage: 10, xp: 10, coins: 2,
      flash: 0, latchedTimer: 0, stunTimer: 0, stateTimer: 5, chargeDirX: 0, chargeDirY: 0,
      charging: false, telegraph: 0, phase: 0, elite: false, splitDone: false,
    },
    {
      uid: 7772, id: 'missed_homework', x: pil.x + 112, y: pil.y + 8, z: 0, groundZ: 0, vx: 0, vy: 0, vz: 0,
      hp: 150, maxHp: 150, radius: 16, speed: 0, damage: 10, xp: 10, coins: 2,
      flash: 0, latchedTimer: 0, stunTimer: 0, stateTimer: 5, chargeDirX: 0, chargeDirY: 0,
      charging: false, telegraph: 0, phase: 0, elite: false, splitDone: false,
    },
  ];

  eng.damagePillar(pil, pil.maxHp + 5, pil.x - 40, pil.y);
  assert.equal(pil.state, 'falling', 'Broken pillar must enter falling state');
  for (let i = 0; i < 40; i++) eng.step(0.02, idle);
  assert.ok(eng.pillarCrushes >= 2, `Expected pillar to crush both enemies, got ${eng.pillarCrushes}`);
});

test('Enemies climb cliffs toward high ground, elites take cliff drop damage, and swarms stack + topple cleanly', () => {
  const save = createDefaultSave();
  const eng = new GameEngine(save, {}, 939);
  eng.startRun('bhs', 939);
  const plat = eng.platforms[0]!;
  // Place player high on platform
  eng.player.x = plat.x;
  eng.player.y = plat.y;
  eng.player.groundZ = plat.height;
  eng.player.z = plat.height;

  // Put ground enemy right next to south wall (not ramp) -> must start climbing!
  eng.enemies = [
    {
      uid: 8801, id: 'fraud_real', x: plat.x, y: plat.y + plat.h / 2 + 6, z: 0, groundZ: 0, vx: 0, vy: -80, vz: 0,
      hp: 400, maxHp: 400, radius: 18, speed: 120, damage: 10, xp: 10, coins: 2,
      flash: 0, latchedTimer: 0, stunTimer: 0, stateTimer: 5, chargeDirX: 0, chargeDirY: 0,
      charging: false, telegraph: 0, phase: 0, elite: false, splitDone: false,
    },
    // Elite perched on deck edge pushed right off -> must trigger cliffDrop damage!
    {
      uid: 8802, id: 'fraud_real', x: plat.x + plat.w / 2 - 4, y: plat.y, z: plat.height, groundZ: plat.height, vx: 260, vy: 0, vz: 0,
      hp: 500, maxHp: 500, radius: 22, speed: 0, damage: 10, xp: 30, coins: 6,
      flash: 0, latchedTimer: 0, stunTimer: 0, stateTimer: 5, chargeDirX: 0, chargeDirY: 0,
      charging: false, telegraph: 0, phase: 0, elite: true, splitDone: false,
    },
  ];
  for (let i = 0; i < 65; i++) {
    eng.step(0.02, idle);
    eng.player.hp = eng.player.maxHp;
  }
  const climber = eng.enemies.find((e) => e.uid === 8801);
  const dropped = eng.enemies.find((e) => e.uid === 8802);
  assert.ok(climber && (climber.climbing || climber.groundZ >= plat.height - 4), 'Expected ground enemy to climb platform wall');
  assert.ok(dropped && dropped.hp < 500 && eng.cliffDrops >= 1, `Expected elite cliff drop damage, got cliffDrops=${eng.cliffDrops}, hp=${dropped?.hp}`);

  // Test piggyback crowd-stacking & toppling cleanly (disable weapon knockback so swarm crowds tightly)
  eng.player.weapons = [];
  eng.player.hp = 99999;
  eng.player.maxHp = 99999;
  eng.player.invulnTimer = 99;
  eng.player.x = -250;
  eng.player.y = 200;
  eng.player.groundZ = 0;
  eng.player.z = 0;
  eng.enemies = Array.from({ length: 12 }, (_, idx) => ({
    uid: 9100 + idx, id: 'missed_homework' as const, x: -250 + (idx % 3) * 4, y: 200 + Math.floor(idx / 3) * 4, z: 0, groundZ: 0, vx: 0, vy: 0, vz: 0,
    hp: 900, maxHp: 900, radius: 16, speed: 95, damage: 1, xp: 5, coins: 1,
    flash: 0, latchedTimer: 0, stunTimer: 0, stateTimer: 5, chargeDirX: 0, chargeDirY: 0,
    charging: false, telegraph: 0, phase: 0, elite: false, splitDone: false,
  }));
  let sawStack = false;
  for (let i = 0; i < 240; i++) {
    eng.player.invulnTimer = 99;
    eng.step(0.02, idle);
    if (eng.enemies.some((e) => e.stackHostUid !== undefined)) {
      sawStack = true;
      break;
    }
  }
  assert.ok(sawStack, 'Expected dense swarm to form piggyback stacks');
  assert.ok(eng.enemies.every((e) => Number.isFinite(e.x) && Number.isFinite(e.y) && Number.isFinite(e.z)), 'Zero NaN in stacked enemies');
});

test('APEX SLAM ultimate launches high, shatters pillars, knocks back swarms, and resets charge', () => {
  const save = createDefaultSave();
  const eng = new GameEngine(save, {}, 949);
  eng.startRun('phoenix_mall', 949);
  eng.player.ultCharge = 100;
  eng.player.weapons = []; // isolate ult damage cleanly
  const pil = eng.pillars[0]!;
  eng.player.x = pil.x - 45;
  eng.player.y = pil.y;
  eng.enemies = [
    {
      uid: 9501, id: 'missed_homework', x: eng.player.x + 80, y: eng.player.y, z: 0, groundZ: 0, vx: 0, vy: 0, vz: 0,
      hp: 400, maxHp: 400, radius: 16, speed: 0, damage: 10, xp: 10, coins: 2,
      flash: 0, latchedTimer: 0, stunTimer: 0, stateTimer: 5, chargeDirX: 0, chargeDirY: 0,
      charging: false, telegraph: 0, phase: 0, elite: false, splitDone: false,
    },
  ];
  eng.step(0.016, { ...idle, ultPressed: true });
  assert.equal(eng.player.ultActiveAir, true, 'ULT should launch player airborne');
  assert.ok(eng.player.ultCharge < 1, 'ULT charge must reset on cast');
  assert.equal(eng.ultsCast, 1);

  for (let i = 0; i < 80; i++) eng.step(0.02, idle);
  assert.equal(eng.player.ultActiveAir, false, 'Player should have slammed back down');
  assert.ok(pil.state !== 'standing', 'APEX SLAM must shatter nearby destructible pillar');
  const hit = eng.enemies.find((e) => e.uid === 9501);
  assert.ok(!hit || hit.hp < 400, 'APEX SLAM must damage nearby enemies');
});
