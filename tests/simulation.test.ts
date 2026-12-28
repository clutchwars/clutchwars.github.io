import assert from 'node:assert/strict';
import test from 'node:test';
import { GameEngine, MAX_RELIC_STACKS } from '../src/game/engine.ts';
import { createDefaultSave, buyMetaUpgrade, getMetaCost, sanitizeSave, importSaveCode, redeemSecretCode } from '../src/game/save.ts';
import { META_UPGRADES, VAULT_LETTERS } from '../src/game/data/meta.ts';
import { isMapUnlocked, MAP_ORDER } from '../src/game/data/maps.ts';
import { WEAPON_ORDER, EVOLUTION_ORDER } from '../src/game/data/weapons.ts';
import { HERO_ORDER, UNION_ORDER, CHALLENGES } from '../src/game/data/extras.ts';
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

    for (let tick = 0; tick < 6000 && eng.timeSec < 120; tick++) {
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
      if (eng.mode === 'arcana' && eng.pendingArcanaChoices[0]) eng.applyArcana(eng.pendingArcanaChoices[0]);
    }

    assert.ok(Number.isFinite(eng.player.x) && Number.isFinite(eng.player.y), `${mapId}: finite player pos`);
    assert.ok(eng.enemies.length <= 165, `${mapId}: enemy cap respected`);
    assert.ok(eng.particles.length <= 300, `${mapId}: particle cap respected`);
    assert.ok(
      eng.bossesSpawnedCount >= 1 || eng.bosses.length >= 1 || eng.bossesKilled.length >= 1,
      `${mapId}: expected at least 1 boss spawned by 120s`
    );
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
  assert.equal(RELIC_ORDER.length, 21);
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
  engFresh.arcanasOffered = 3;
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
    else if (eng.mode === 'arcana' && eng.pendingArcanaChoices[0]) eng.applyArcana(eng.pendingArcanaChoices[0]);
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

test('Batch 1 regressions: ascending ramp Z-snap, 3F stairs, shrine/prop clearance & Z check', () => {
  for (const mapId of MAP_ORDER) {
    const save = createDefaultSave();
    const eng = new GameEngine(save, {}, 3131);
    eng.startRun(mapId, 3131);

    // Every initial shrine must sit on ground outside platforms
    for (const s of eng.shrines) {
      assert.equal(eng.getGroundHeightAt(s.x, s.y), 0, `${mapId}: shrine ${s.label} spawned on platform`);
    }

    // No prop should sit inside a platform footprint
    for (const pr of eng.props) {
      assert.equal(eng.getPlatformAt(pr.x, pr.y), null, `${mapId}: prop ${pr.kind} spawned inside platform`);
    }

    // Every T3 south stair bottom must fit strictly inside T2 bounds and stay disjoint from T2 stair X-span
    for (const t3 of eng.platforms.filter((p) => p.tier === 3 && p.rampSide === 'south')) {
      const t2 = eng.platforms.find(
        (p) => p.tier === 2 && Math.abs(t3.x - p.x) < p.w / 2 && Math.abs(t3.y - p.y) < p.h / 2
      );
      assert.ok(t2, `${mapId}: T3 ${t3.label} missing parent T2`);
      const r3Len = t3.rampLen ?? 46;
      const r3BotY = t3.y + t3.h / 2 + r3Len;
      assert.ok(r3BotY <= t2!.y + t2!.h / 2, `${mapId}: T3 ${t3.label} stair overhangs T2 (${r3BotY} > ${t2!.y + t2!.h / 2})`);
      if (t2!.rampSide === 'south') {
        const x3Min = t3.x + (t3.rampOffsetX ?? 0) - (t3.rampWidth ?? t3.w * 0.52) / 2;
        const x3Max = t3.x + (t3.rampOffsetX ?? 0) + (t3.rampWidth ?? t3.w * 0.52) / 2;
        const x2Min = t2!.x + (t2!.rampOffsetX ?? 0) - (t2!.rampWidth ?? t2!.w * 0.52) / 2;
        const x2Max = t2!.x + (t2!.rampOffsetX ?? 0) + (t2!.rampWidth ?? t2!.w * 0.52) / 2;
        assert.ok(x3Max <= x2Min || x3Min >= x2Max, `${mapId}: T3 stair overlaps T2 stair X-span`);
      }
    }
  }

  // Step-heights between joined transit decks must be walkable (<= 20px)
  const bhs = new GameEngine(createDefaultSave(), {}, 11);
  bhs.startRun('bhs', 11);
  const metro = bhs.platforms.find((p) => p.label?.includes('METRO'))!;
  const concourse = bhs.platforms.find((p) => p.label === 'CONCOURSE')!;
  assert.ok(metro.height - concourse.height <= 20, `BHS concourse->metro step too tall: ${metro.height - concourse.height}`);

  const fc = new GameEngine(createDefaultSave(), {}, 12);
  fc.startRun('fc_road', 12);
  const skywalk = fc.platforms.find((p) => p.label === 'FC SKYWALK')!;
  const westStair = fc.platforms.find((p) => p.label === 'WEST STAIR')!;
  assert.ok(skywalk.height - westStair.height <= 20, `FC skywalk step too tall: ${skywalk.height - westStair.height}`);

  // Walking UP BHS BREWERY DECK south ramp must raise player.z smoothly to 50 and grant +35% DMG!
  const brew = bhs.platforms.find((p) => p.label?.includes('BREWERY'))!;
  const rampCX = brew.x + (brew.rampOffsetX ?? 0);
  bhs.enemies = [];
  bhs.player.weapons = [];
  bhs.player.x = rampCX;
  bhs.player.y = brew.y + brew.h / 2 + 52;
  bhs.player.z = 0;
  bhs.player.groundZ = 0;
  let climbedOnRamp = false;
  for (let i = 0; i < 65 && bhs.player.y > brew.y; i++) {
    bhs.step(0.02, { ...idle, moveY: -1 });
    if (bhs.player.groundZ > 10 && bhs.player.groundZ < 45 && Math.abs(bhs.player.z - bhs.player.groundZ) < 1) {
      climbedOnRamp = true;
    }
  }
  assert.ok(climbedOnRamp, 'Expected player.z to track groundZ continuously while ascending ramp');
  assert.ok(bhs.player.z >= 48, `Expected player.z to climb ramp to ~50, got z=${bhs.player.z} (groundZ=${bhs.player.groundZ}, y=${bhs.player.y})`);
  assert.equal(bhs.getHighGroundMult(0), 1.35, 'Expected +35% high-ground bonus after walking up ramp');

  // Standing high above a ground shrine must NOT charge it
  const sh = bhs.shrines.find((s) => s.kind === 'charge')!;
  bhs.player.x = sh.x;
  bhs.player.y = sh.y;
  bhs.player.z = 120;
  bhs.player.vz = 0;
  bhs.step(0.05, idle);
  assert.equal(sh.progress, 0, 'High-altitude player must not charge ground shrine underneath');
});

test('Batch 1 regressions: sanitizeSave/importSaveCode, midnight_clock enrage, delta banking, XP queue & 4-weapon cap', () => {
  // 1) sanitizeSave / importSaveCode strips malicious/invalid payloads safely
  const bad = sanitizeSave({
    coins: -500,
    difficulty: 'invalid_mode',
    metaLevels: { hp: 999, damage: -5 },
    devRoastsCustom: [123, '', '  <img src=x onerror=alert(1)>  '],
    history: [{ mapId: 'bad_map', bossesKilled: ['<script>'], difficulty: 'nope', coinsEarned: -99, timeSec: 12 }],
  });
  assert.equal(bad.coins, 0);
  assert.equal(bad.difficulty, 'normal');
  const hpMax = META_UPGRADES.find((m) => m.id === 'hp')!.maxLevel;
  assert.equal(bad.metaLevels.hp, hpMax);
  assert.equal(bad.metaLevels.damage, 0);
  assert.equal(bad.history.length, 1);
  assert.equal(bad.history[0]!.mapId, 'bhs');
  assert.equal(bad.history[0]!.difficulty, 'normal');
  assert.equal(bad.history[0]!.bossesKilled.length, 0);
  assert.equal(bad.history[0]!.coinsEarned, 0);
  const corruptCode = btoa(JSON.stringify({ coins: -999, metaLevels: null, difficulty: 'bad' }));
  const imported = importSaveCode(corruptCode);
  assert.ok(imported && imported.coins === 0 && imported.difficulty === 'normal');

  // 2) midnight_clock hitting 0s enrages instead of idling silently
  const save = createDefaultSave();
  const eng = new GameEngine(save, {}, 4141);
  eng.startRun('bhs', 4141);
  const clk = eng.spawnBoss('midnight_clock', false);
  clk.clockSecLeft = 0.01;
  const curseBefore = eng.cursedLevel;
  eng.step(0.04, idle);
  assert.ok(eng.cursedLevel > curseBefore, 'midnight_clock hitting 0s must increase cursedLevel');
  assert.ok(clk.clockSecLeft >= 40, `midnight_clock must reset timer after gong, got ${clk.clockSecLeft}`);

  // 3) Victory + KEEP LOOPING delta banking prevents double-counted coins/kills
  const summaries: ReturnType<typeof eng.buildSummary>[] = [];
  const engLoop = new GameEngine(createDefaultSave(), { onRunEnd: (s) => summaries.push(s) }, 4242);
  engLoop.startRun('bhs', 4242);
  engLoop.player.kills = 25;
  engLoop.player.coins = 100;
  const clk2 = engLoop.spawnBoss('midnight_clock', false);
  clk2.shielded = false;
  engLoop.damageBoss(clk2, 999999, true);
  assert.equal(engLoop.mode, 'victory');
  assert.equal(summaries.length, 1);
  // Continue looping and die immediately with no extra gains
  engLoop.setMode('playing');
  engLoop.player.intMaxAvailable = false;
  engLoop.damagePlayer(999999);
  assert.equal(engLoop.mode, 'gameover');
  assert.equal(summaries.length, 2);
  assert.equal(summaries[1]!.coinsEarned, 0, 'Immediate post-victory death must not double-bank coins');
  assert.equal(summaries[1]!.kills, 0, 'Immediate post-victory death must not double-bank kills');

  // 4) Multi-level XP gem queues extra level-ups & triple roll never exceeds 4 weapons
  const engQ = new GameEngine(createDefaultSave(), {}, 4343);
  engQ.startRun('bhs', 4343);
  engQ.pickups.push({
    uid: 70001, kind: 'xp', x: engQ.player.x, y: engQ.player.y, z: 0, vz: 0, value: 400, color: '#a855f7', bob: 0, magnetized: false,
  });
  engQ.step(0.02, idle);
  assert.equal(engQ.mode, 'levelup');
  assert.ok(engQ.player.level >= 3 && engQ.queuedLevelUps >= 1, `Expected queued level-ups from huge XP, got lv=${engQ.player.level}, q=${engQ.queuedLevelUps}`);

  engQ.player.weapons = [
    { id: 'chafa_clutch', level: 1, timer: 0, phase: 0 },
    { id: 'static_arc', level: 1, timer: 0, phase: 0 },
    { id: 'cyclic_ring', level: 1, timer: 0, phase: 0 },
  ];
  engQ.currentChoices = [
    { kind: 'weapon', id: 'dandiya_twirl', name: 'A', subtitle: '', icon: 'a', rarity: 'rare', color: '#fff', effectLine: '' },
    { kind: 'weapon', id: 'lotus_lure', name: 'B', subtitle: '', icon: 'b', rarity: 'rare', color: '#fff', effectLine: '' },
    { kind: 'weapon', id: 'laadla_stick', name: 'C', subtitle: '', icon: 'c', rarity: 'rare', color: '#fff', effectLine: '' },
  ];
  engQ.pickedChoiceIndices = [];
  engQ.claimAllLevelUpChoices();
  assert.equal(engQ.player.weapons.length, 4, `Triple roll must strictly respect 4-weapon cap, got ${engQ.player.weapons.length}`);

  // 5) Crowd-stacking enforces at most 1 direct rider per host (true 0->1->2 chains)
  const engS = new GameEngine(createDefaultSave(), {}, 4444);
  engS.startRun('bhs', 4444);
  engS.player.weapons = [];
  engS.player.hp = 99999;
  engS.player.maxHp = 99999;
  engS.player.invulnTimer = 99;
  engS.player.x = -250;
  engS.player.y = 200;
  engS.enemies = Array.from({ length: 18 }, (_, idx) => ({
    uid: 9900 + idx, id: 'missed_homework' as const, x: -250 + (idx % 3) * 3, y: 200 + Math.floor(idx / 3) * 3, z: 0, groundZ: 0, vx: 0, vy: 0, vz: 0,
    hp: 900, maxHp: 900, radius: 16, speed: 95, damage: 1, xp: 5, coins: 1,
    flash: 0, latchedTimer: 0, stunTimer: 0, stateTimer: 5, chargeDirX: 0, chargeDirY: 0,
    charging: false, telegraph: 0, phase: 0, elite: false, splitDone: false,
  }));
  for (let i = 0; i < 200; i++) {
    engS.player.invulnTimer = 99;
    engS.step(0.02, idle);
  }
  const ridersByHost = new Map<number, number>();
  for (const e of engS.enemies) {
    if (e.stackHostUid !== undefined) {
      ridersByHost.set(e.stackHostUid, (ridersByHost.get(e.stackHostUid) ?? 0) + 1);
    }
  }
  for (const [hUid, count] of ridersByHost) {
    assert.ok(count <= 1, `Host ${hUid} has ${count} direct riders (expected <= 1)`);
  }
});

test('P2/P3 & Tier A: homing target from projectile, Combo Fever, Skip/Banish/Lock, Run Modifiers & Secret Codes', () => {
  // 1) eigen_arrow homing aims toward enemy near projectile, NOT player!
  const engH = new GameEngine(createDefaultSave(), {}, 5050);
  engH.startRun('bhs', 5050);
  engH.player.x = 0; engH.player.y = 0;
  engH.enemies = [
    {
      uid: 5001, id: 'missed_homework', x: 380, y: 80, z: 0, groundZ: 0, vx: 0, vy: 0, vz: 0,
      hp: 500, maxHp: 500, radius: 16, speed: 0, damage: 1, xp: 5, coins: 1,
      flash: 0, latchedTimer: 0, stunTimer: 0, stateTimer: 5, chargeDirX: 0, chargeDirY: 0,
      charging: false, telegraph: 0, phase: 0, elite: false, splitDone: false,
    },
  ];
  engH.projectiles = [
    {
      uid: 5002, weaponId: 'chafa_clutch', x: 300, y: 0, z: 16, vx: 300, vy: 0, vz: 0,
      radius: 12, damage: 20, life: 1, maxLife: 1, pierce: 2, wrapsLeft: 0, maxWraps: 0,
      knockback: 0, color: '#fff', accent: '#fff', hitIds: new Set(), rot: 0, rotSpeed: 0, homing: 8,
    },
  ];
  for (let i = 0; i < 6; i++) engH.step(0.02, idle);
  assert.ok(engH.projectiles[0]!.vy > 20, `Expected homing projectile to steer toward (380,80), got vy=${engH.projectiles[0]!.vy}`);

  // 2) damagePlayer(0) deals no damage & Combo Fever hits tier 2 at 50 kills
  const hpBefore = engH.player.hp;
  engH.damagePlayer(0);
  assert.equal(engH.player.hp, hpBefore, 'damagePlayer(0) must not deal 1 damage');
  engH.combo = 49;
  engH.damageEnemy(engH.enemies[0]!, 9999, 0, 0, 0, true, 'chafa_clutch');
  assert.equal(engH.feverTier, 2, '50× combo must activate Fever tier 2');
  assert.ok((engH.damageByWeapon.chafa_clutch ?? 0) > 0, 'damageByWeapon must record per-weapon damage');

  // 3) Skip (+25% XP), Banish (excludes future rolls) & Lock (pins card into slot 0)
  const engL = new GameEngine(createDefaultSave(), {}, 5151);
  engL.startRun('bhs', 5151);
  engL.openLevelUpModal();
  const xpBefore = engL.player.xp;
  engL.skipLevelUp();
  assert.equal(engL.mode, 'playing');
  assert.ok(engL.player.xp > xpBefore, 'Skip must grant bonus XP');

  engL.openLevelUpModal();
  const banned = engL.currentChoices[0]!;
  if (banned.kind !== 'evolution' && banned.kind !== 'heal') {
    assert.equal(engL.banishChoice(0), true);
    assert.ok(engL.banishedKeys.has(`${banned.kind}:${banned.id}`));
  }
  const toPin = engL.currentChoices[1]!;
  if (toPin.kind !== 'heal') {
    assert.equal(engL.lockChoice(1), true);
    engL.openLevelUpModal();
    assert.equal(engL.currentChoices[0]!.id, toPin.id, 'Locked choice must pin into next level-up roll');
  }

  // 4) Run Modifiers: Hurry speeds clock, Hyper boosts move speed, Inverse boosts enemy HP + rerolls
  const modSave = createDefaultSave();
  modSave.modifiers = { hurry: true, hyper: true, inverse: true };
  const engM = new GameEngine(modSave, {}, 5252);
  engM.startRun('bhs', 5252);
  const normSave = createDefaultSave();
  const engN = new GameEngine(normSave, {}, 5252);
  engN.startRun('bhs', 5252);
  assert.ok(engM.enemies[0]!.maxHp > engN.enemies[0]!.maxHp, 'Inverse must boost enemy HP');
  assert.ok(engM.getMoveSpeed() > engN.getMoveSpeed(), 'Hyper must boost move speed');
  assert.equal(engM.player.rerolls, 3, 'Inverse must grant +1 reroll');
  engM.step(0.04, idle);
  engN.step(0.04, idle);
  assert.ok(engM.timeSec > engN.timeSec * 1.5, 'Hurry must advance clock 1.75x faster');

  // 5) Vault Secret Spell Codes redeem cleanly once and unlock Codex entries
  const codeSave = createDefaultSave();
  const r1 = redeemSecretCode(codeSave, 'mod365');
  assert.equal(r1.ok, true);
  assert.equal(codeSave.coins, 100);
  const rDup = redeemSecretCode(codeSave, 'MOD365');
  assert.equal(rDup.ok, false, 'Secret code must not redeem twice');
  const rRel = redeemSecretCode(codeSave, 'TEALPOLO');
  assert.equal(rRel.ok, true);
  assert.ok(codeSave.discoveredRelics.includes('teal_polo'));
  const rBad = redeemSecretCode(codeSave, 'NOTACODE');
  assert.equal(rBad.ok, false);

  // 6) Multi-item chest returns valid slotCount (1 | 3 | 5) and bonusDrops match
  const engC = new GameEngine(createDefaultSave(), {}, 5353);
  engC.startRun('bhs', 5353);
  engC.pickups.push({ uid: 80001, kind: 'chest', x: engC.player.x, y: engC.player.y, z: 0, vz: 0, value: 1, color: '#facc15', bob: 0, magnetized: false });
  engC.step(0.02, idle);
  const cr = engC.pendingChestReward!;
  assert.ok(cr.slotCount === 1 || cr.slotCount === 3 || cr.slotCount === 5);
  assert.equal(cr.bonusDrops?.length ?? 0, cr.slotCount! - 1);
});

test('Tier B & C: 13 evolutions, heroes, unions, limit break, sets, arcanas, events, portals, bunnyhop & contracts', () => {
  // 1) All 13 weapons now have evolutions & 5 heroes exist
  assert.equal(EVOLUTION_ORDER.length, 13);
  assert.equal(HERO_ORDER.length, 5);
  assert.equal(UNION_ORDER.length, 3);
  assert.equal(CHALLENGES.length, 6);

  // 2) Rocket Hero starts with +25 Max HP & superman_rocket
  const hSave = createDefaultSave();
  hSave.selectedHero = 'rocket_hero';
  const engH = new GameEngine(hSave, {}, 6060);
  engH.startRun('bhs', 6060);
  assert.equal(engH.player.maxHp, 145);
  assert.equal(engH.player.weapons[0]!.id, 'superman_rocket');

  // 3) Weapon Union merges 2 Lv3 weapons & frees 1 active slot + Limit Break scales evolved weapon
  const engU = new GameEngine(createDefaultSave(), {}, 6161);
  engU.startRun('bhs', 6161);
  engU.player.weapons = [
    { id: 'chafa_clutch', level: 3, timer: 0, phase: 0 },
    { id: 'lotus_lure', level: 3, timer: 0, phase: 0 },
  ];
  const unions = engU.getReadyUnions();
  assert.ok(unions.some((u) => u.id === 'rescue_bouquet'), 'Expected Lake-Day Rescue Bouquet union ready');
  engU.openLevelUpModal();
  const uCard = engU.currentChoices.find((c) => c.kind === 'union' && c.unionId === 'rescue_bouquet');
  assert.ok(uCard, 'Union card must appear automatically when ready');
  engU.applyChoice(uCard!);
  assert.equal(engU.player.weapons.length, 1, 'Union must free 1 active weapon slot');
  assert.equal(engU.player.weapons[0]!.unionId, 'rescue_bouquet');
  assert.ok(engU.player.weapons[0]!.level >= 5, 'Union must bump weapon level to >= 5');

  engU.openLevelUpModal();
  const lbCard = engU.currentChoices.find((c) => c.kind === 'limit_break') ?? {
    kind: 'limit_break' as const,
    id: 'chafa_clutch',
    name: 'LB',
    subtitle: '',
    icon: '★',
    rarity: 'legendary' as const,
    color: '#f59e0b',
    effectLine: '',
  };
  engU.applyChoice(lbCard);
  assert.equal(engU.player.weapons[0]!.limitBreak, 1, 'Limit Break must increment weapon limitBreak');

  // 4) Full Belly synergy + Floral Vase + Set Bonus + Arcanas + Mini-Events + Boss Portal + Challenges
  const sC = createDefaultSave();
  const engC = new GameEngine(sC, {}, 6262);
  engC.startRun('bhs', 6262);
  const hp0 = engC.player.maxHp;
  engC.grantRelic('home_tiffin');
  engC.grantRelic('maskawala_hc');
  assert.equal(engC.player.hasFullBelly, true, 'Full Belly synergy must trigger');
  assert.ok(engC.player.maxHp > hp0 + 50, 'Full Belly must add +20% max HP');
  const area0 = engC.getAreaMult();
  engC.grantRelic('floral_vase');
  assert.ok(engC.getAreaMult() > area0, 'Floral Vase Charm must increase Area');

  // 3+ MATH items activate Q.E.D. Mastery set bonus
  engC.player.weapons = [
    { id: 'cyclic_ring', level: 1, timer: 0, phase: 0 },
    { id: 'compass_orbit', level: 1, timer: 0, phase: 0 },
  ];
  engC.grantRelic('eigen_arrow');
  assert.ok(engC.player.activeSets.includes('MATH'), '3 MATH items must activate MATH set bonus');

  // Arcanas: proof_by_vibes adds +2 wraps, no_milk triggers burst on heal
  const wraps0 = engC.getWrapBonus();
  engC.applyArcana('proof_by_vibes');
  assert.equal(engC.getWrapBonus(), wraps0 + 2);
  engC.applyArcana('no_milk');
  engC.enemies = [
    {
      uid: 6299, id: 'missed_homework', x: engC.player.x + 60, y: engC.player.y, z: 0, groundZ: 0, vx: 0, vy: 0, vz: 0,
      hp: 200, maxHp: 200, radius: 16, speed: 0, damage: 1, xp: 5, coins: 1,
      flash: 0, latchedTimer: 0, stunTimer: 0, stateTimer: 5, chargeDirX: 0, chargeDirY: 0,
      charging: false, telegraph: 0, phase: 0, elite: false, splitDone: false,
    },
  ];
  engC.healPlayer(10);
  assert.ok(engC.enemies[0]!.hp < 200, 'no_milk Arcana must damage nearby enemies on heal');

  // Dynamic mini-event spawns Tiffin Drop Pod
  engC.triggerMiniEvent(0);
  assert.ok(engC.shrines.some((s) => s.kind === 'tiffin_pod'), 'Mini-event 0 must spawn tiffin_pod');

  // Boss portal transitions to next Pune map keeping build!
  const keptLvl = 9;
  engC.player.level = keptLvl;
  engC.transitionToNextMap();
  assert.equal(engC.mapId, 'osho_garden', 'Boss portal from bhs must warp to osho_garden');
  assert.equal(engC.player.level, keptLvl, 'Boss portal must keep player level/build');

  // Bunnyhop chains bhopStacks on timed re-jump
  engC.player.bhopTimer = 0.25;
  engC.player.bhopStacks = 1;
  engC.step(0.016, { ...idle, jumpPressed: true });
  assert.equal(engC.player.bhopStacks, 2, 'Timed jump must chain bunnyhop stack');

  // Challenge contracts stamp & persist
  engC.maxCombo = 120;
  engC.pillarCrushes = 6;
  engC.evolutionsThisRun = 2;
  engC.player.level = 31;
  engC.bossesKilled = ['dev'];
  engC.milkHitsTaken = 0;
  engC.checkChallenges(true);
  assert.ok(sC.completedChallenges.includes('fever_100'));
  assert.ok(sC.completedChallenges.includes('pillar_wrecker'));
  assert.ok(sC.completedChallenges.includes('double_evo'));
  assert.ok(sC.completedChallenges.includes('level_31'));
  assert.ok(sC.completedChallenges.includes('clean_dev'));
});
