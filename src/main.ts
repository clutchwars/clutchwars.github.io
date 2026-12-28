import { SoundEngine } from './game/audio.ts';
import { MAPS } from './game/data/maps.ts';
import { GameEngine } from './game/engine.ts';
import { GameRenderer } from './game/renderer.ts';
import { loadSave, persistSave, recordDiscovery, recordRunSummary } from './game/save.ts';
import type { InputState, MapId } from './game/types.ts';
import { GameUI } from './game/ui.ts';
import './styles.css';

const CUTOUT_PATHS = [
  './assets/cutouts/flower-clutch.png',
  './assets/cutouts/teal-polo.png',
  './assets/cutouts/teal-polo-clutched.png',
  './assets/cutouts/headphones.png',
  './assets/cutouts/lotus.png',
  './assets/cutouts/mall-polaroid.jpg',
  './assets/cutouts/dmart-clutch-polaroid.jpg',
  './assets/cutouts/europe-polaroid.jpg',
  './assets/cutouts/lake-hands-polaroid.jpg',
  './assets/cutouts/tiffin-polaroid.jpg',
  './assets/cutouts/navratri-polaroid.jpg',
  './assets/cutouts/superman-rocket.jpg',
  './assets/cutouts/mikasa-polaroid.jpg',
  './assets/cutouts/scooter-polaroid.jpg',
  './assets/cutouts/scooter-glare.jpg',
  './assets/cutouts/bhs-night-view.jpg',
  './assets/cutouts/osho-garden.jpg',
  './assets/cutouts/fc-road-pune.jpg',
  './assets/cutouts/painting-mandala.jpg',
  './assets/cutouts/painting-krishna.jpg',
  './assets/cutouts/painting-hanuman.jpg',
  './assets/cutouts/dev-face.png',
  './assets/cutouts/viral-face.png',
  './assets/cutouts/trio-friends.jpg',
  './assets/maps/bhs-map.jpg',
  './assets/maps/osho-map.jpg',
  './assets/maps/fc-road-map.jpg',
  './assets/maps/europe-map.jpg',
  './assets/maps/phoenix-map.jpg',
];

const canvas = document.getElementById('game-canvas') as HTMLCanvasElement;
const uiRoot = document.getElementById('ui-root') as HTMLElement;
const ctx = canvas.getContext('2d')!;

const save = loadSave();
const sound = new SoundEngine();
sound.setMuted(save.muted);
sound.setMusicEnabled(save.musicEnabled);

const renderer = new GameRenderer();
renderer.preload(CUTOUT_PATHS);

let ui!: GameUI;
let modalOpenedAt = 0;
const pendingInput: InputState = {
  moveX: 0,
  moveY: 0,
  jumpPressed: false,
  jumpHeld: false,
  dashPressed: false,
  ultPressed: false,
};

const engine = new GameEngine(save, {
  onModeChange: (mode) => {
    if (mode !== 'playing' && mode !== 'title') {
      modalOpenedAt = performance.now();
    }
    ui?.render();
    if (engine.mode === 'playing') {
      sound.startMusic();
    } else if (engine.mode === 'title' || engine.mode === 'gameover' || engine.mode === 'victory') {
      sound.stopMusic();
    }
  },
  onSound: (kind, pitch) => {
    switch (kind) {
      case 'jump': sound.playJump(); break;
      case 'bonk': sound.playBonk(false); break;
      case 'bonk_heavy': sound.playBonk(true); break;
      case 'dash': sound.playDash(); break;
      case 'snap': sound.playSnap(); break;
      case 'zap': sound.playZap(); break;
      case 'wrap': sound.playWrap(); break;
      case 'horn': sound.playHorn(); break;
      case 'hit': sound.playHit(false); break;
      case 'crit': sound.playHit(true); break;
      case 'xp': sound.playXp(pitch ?? 0); break;
      case 'coin': sound.playCoin(); break;
      case 'levelup': sound.playLevelUp(); break;
      case 'chest': sound.playChest(); break;
      case 'boss': sound.playBossSpawn(); break;
      case 'hurt': sound.playPlayerHurt(); break;
      case 'synergy': sound.playSynergy(); break;
      case 'plop': sound.playPlop(); break;
      case 'clack': sound.playClack(); break;
      case 'bass': sound.playBass(); break;
      case 'scooter': sound.playScooter(); break;
      case 'slot_tick': sound.playSlotTick(pitch ?? 0); break;
      case 'reel_stop': sound.playReelStop(); break;
      case 'jackpot': sound.playJackpot(); break;
      case 'evolution': sound.playEvolution(); break;
    }
  },
  onDiscovery: (kind, id) => {
    recordDiscovery(save, kind, id);
  },
  onRunEnd: (summary) => {
    recordRunSummary(save, summary);
    ui?.setLastSummary(summary);
  },
});

const startRun = (mapId: MapId) => {
  sound.unlock();
  sound.setMusicKey(MAPS[mapId].musicKey, mapId);
  sound.setBossActive(false);
  engine.startRun(mapId);
  sound.startMusic();
};

ui = new GameUI(uiRoot, engine, save, {
  onStartRun: startRun,
  onToggleMute: () => {
    sound.unlock();
    save.muted = !save.muted;
    sound.setMuted(save.muted);
    persistSave(save);
  },
  onToggleMusic: () => {
    sound.unlock();
    save.musicEnabled = !save.musicEnabled;
    sound.setMusicEnabled(save.musicEnabled);
    persistSave(save);
  },
  onPressJump: () => {
    sound.unlock();
    pendingInput.jumpPressed = true;
    pendingInput.jumpHeld = true;
  },
  onPressDash: () => {
    sound.unlock();
    pendingInput.dashPressed = true;
  },
  onPressUlt: () => {
    sound.unlock();
    pendingInput.ultPressed = true;
  },
});

// ---- RESPONSIVE DPR CANVAS ----
function resize(): void {
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  const w = window.innerWidth;
  const h = window.innerHeight;
  canvas.width = Math.round(w * dpr);
  canvas.height = Math.round(h * dpr);
  canvas.style.width = `${w}px`;
  canvas.style.height = `${h}px`;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  engine.setViewport(w, h);
}
window.addEventListener('resize', resize);
resize();

// ---- KEYBOARD CONTROLS (Laptop support!) ----
const keys = new Set<string>();
window.addEventListener('keydown', (e) => {
  sound.unlock();
  const k = e.key.toLowerCase();
  if (['arrowup', 'arrowdown', 'arrowleft', 'arrowright', ' '].includes(k)) e.preventDefault();
  keys.add(k);

  const modalReady = performance.now() - modalOpenedAt >= 350;

  if (engine.mode === 'playing') {
    if (k === ' ' && !e.repeat) pendingInput.jumpPressed = true;
    if ((k === 'shift' || k === 'k') && !e.repeat) pendingInput.dashPressed = true;
    if ((k === 'e' || k === 'q') && !e.repeat) pendingInput.ultPressed = true;
    if ((k === 'escape' || k === 'p') && !e.repeat) engine.setMode('paused');
  } else if (engine.mode === 'paused' && !e.repeat && (k === 'escape' || k === 'p')) {
    engine.setMode('playing');
  } else if (engine.mode === 'chest' && modalReady && (k === ' ' || k === 'enter' || k === 'escape')) {
    engine.pendingChestReward = null;
    engine.setMode('playing');
  } else if (engine.mode === 'anvil' && modalReady && k === 'escape') {
    engine.closeAnvil();
  } else if (engine.mode === 'levelup' && modalReady) {
    if (engine.levelUpRoll && !engine.levelUpRoll.settled) {
      if (k === ' ' || k === 'enter') {
        const skipBtn = document.querySelector('#btn-skip-roll') as HTMLButtonElement | null;
        skipBtn?.click();
      }
      return;
    }
    const idx = ['1', '2', '3'].indexOf(k);
    if (idx >= 0 && engine.currentChoices[idx]) {
      engine.applyChoice(engine.currentChoices[idx]!);
    }
  } else if ((engine.mode === 'gameover' || engine.mode === 'victory') && modalReady && k === 'enter') {
    startRun(engine.mapId);
  }
});
window.addEventListener('keyup', (e) => {
  keys.delete(e.key.toLowerCase());
});

// ---- FLOATING THUMB JOYSTICK (Phone-first!) ----
let joyPointerId: number | null = null;
let joyOriginX = 0;
let joyOriginY = 0;
let joyVecX = 0;
let joyVecY = 0;
let joyBaseEl: HTMLDivElement | null = null;
let joyKnobEl: HTMLDivElement | null = null;

function destroyJoyVisuals(): void {
  joyBaseEl?.remove();
  joyKnobEl?.remove();
  joyBaseEl = null;
  joyKnobEl = null;
}

canvas.addEventListener('pointerdown', (e) => {
  sound.unlock();
  if (engine.mode !== 'playing' || joyPointerId !== null) return;
  // Activate floating joystick anywhere on left 60% of the screen!
  if (e.clientX > window.innerWidth * 0.62) return;
  joyPointerId = e.pointerId;
  joyOriginX = e.clientX;
  joyOriginY = e.clientY;
  joyVecX = 0;
  joyVecY = 0;
  destroyJoyVisuals();
  joyBaseEl = document.createElement('div');
  joyBaseEl.className = 'joy-base';
  joyBaseEl.style.left = `${joyOriginX}px`;
  joyBaseEl.style.top = `${joyOriginY}px`;
  joyKnobEl = document.createElement('div');
  joyKnobEl.className = 'joy-knob';
  joyKnobEl.style.left = `${joyOriginX}px`;
  joyKnobEl.style.top = `${joyOriginY}px`;
  document.body.append(joyBaseEl, joyKnobEl);
});

window.addEventListener('pointermove', (e) => {
  if (e.pointerId !== joyPointerId) return;
  const maxR = 52;
  const dx = e.clientX - joyOriginX;
  const dy = e.clientY - joyOriginY;
  const d = Math.hypot(dx, dy);
  const clamped = Math.min(maxR, d);
  const ang = Math.atan2(dy, dx);
  joyVecX = d > 6 ? (Math.cos(ang) * clamped) / maxR : 0;
  joyVecY = d > 6 ? (Math.sin(ang) * clamped) / maxR : 0;
  if (joyKnobEl) {
    joyKnobEl.style.left = `${joyOriginX + Math.cos(ang) * clamped}px`;
    joyKnobEl.style.top = `${joyOriginY + Math.sin(ang) * clamped}px`;
  }
});

const endJoy = (e: PointerEvent) => {
  if (e.pointerId !== joyPointerId) return;
  joyPointerId = null;
  joyVecX = 0;
  joyVecY = 0;
  destroyJoyVisuals();
};
window.addEventListener('pointerup', endJoy);
window.addEventListener('pointercancel', endJoy);

document.addEventListener('visibilitychange', () => {
  if (document.hidden && engine.mode === 'playing') {
    engine.setMode('paused');
  }
});

// Expose subtle debug hook for automated browser playtesting (no cheat buttons in UI!)
(window as unknown as { __CLUTCHWARS__: { engine: GameEngine; save: typeof save } }).__CLUTCHWARS__ = {
  engine,
  save,
};

// Initial render
ui.render();

// ---- MAIN RAF LOOP ----
let lastTs = performance.now();
let hudTick = 0;
function loop(ts: number): void {
  const dt = Math.min(0.05, (ts - lastTs) / 1000);
  lastTs = ts;

  let kx = 0;
  let ky = 0;
  if (keys.has('a') || keys.has('arrowleft')) kx -= 1;
  if (keys.has('d') || keys.has('arrowright')) kx += 1;
  if (keys.has('w') || keys.has('arrowup')) ky -= 1;
  if (keys.has('s') || keys.has('arrowdown')) ky += 1;

  pendingInput.moveX = Math.abs(joyVecX) > 0.05 || Math.abs(joyVecY) > 0.05 ? joyVecX : kx;
  pendingInput.moveY = Math.abs(joyVecX) > 0.05 || Math.abs(joyVecY) > 0.05 ? joyVecY : ky;

  if (engine.mode === 'playing') {
    engine.step(dt, pendingInput);
    sound.setBossActive(engine.bosses.length > 0);
  }
  pendingInput.jumpPressed = false;
  pendingInput.dashPressed = false;
  pendingInput.ultPressed = false;

  renderer.render(ctx, engine, window.innerWidth, window.innerHeight, ts / 1000);

  hudTick += dt;
  if (engine.mode === 'playing' && hudTick >= 0.08) {
    hudTick = 0;
    ui.updateHud();
  }

  requestAnimationFrame(loop);
}
requestAnimationFrame(loop);
