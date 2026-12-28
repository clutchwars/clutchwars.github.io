import { BOSSES, DEFAULT_DEV_ROASTS, VIRAL_ROASTS } from './data/bosses.ts';
import { ENEMIES } from './data/enemies.ts';
import { MAP_ORDER, MAPS, getMapUnlockStatus, isMapUnlocked } from './data/maps.ts';
import { GALLERY_MEMORIES, META_UPGRADES, VAULT_LETTERS } from './data/meta.ts';
import { RELICS, RELIC_ORDER } from './data/relics.ts';
import { TOMES, TOME_ORDER } from './data/tomes.ts';
import { EVOLUTIONS, EVOLUTION_ORDER, WEAPONS, WEAPON_ORDER } from './data/weapons.ts';
import { DIFFICULTIES, GameEngine } from './engine.ts';
import { buyMetaUpgrade, exportSaveCode, getMetaCost, importSaveCode, persistSave } from './save.ts';
import type { DifficultyId, MapId, RunSummary, SaveData } from './types.ts';

type SubScreen = null | 'codex' | 'shop' | 'vault';
type CodexTab = 'weapons' | 'tomes' | 'relics' | 'enemies' | 'bosses' | 'art' | 'history';

const SVG_VOL_ON = `<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5" fill="currentColor" opacity="0.2"/><path d="M15.54 8.46a5 5 0 0 1 0 7.07"/><path d="M19.07 4.93a10 10 0 0 1 0 14.14"/></svg>`;
const SVG_VOL_OFF = `<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="#e11d48" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"/><line x1="23" y1="9" x2="17" y2="15"/><line x1="17" y1="9" x2="23" y2="15"/></svg>`;
const SVG_MUSIC_ON = `<svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><path d="M9 18V5l12-2v13"/><circle cx="6" cy="18" r="3"/><circle cx="18" cy="16" r="3"/></svg>`;
const SVG_MUSIC_OFF = `<svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="#e11d48" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><path d="M9 18V5l12-2v13"/><circle cx="6" cy="18" r="3"/><circle cx="18" cy="16" r="3"/><line x1="3" y1="3" x2="21" y2="21"/></svg>`;
const SVG_PAUSE = `<svg viewBox="0 0 24 24" width="16" height="16" fill="currentColor"><rect x="6" y="5" width="4.5" height="14" rx="1.5"/><rect x="13.5" y="5" width="4.5" height="14" rx="1.5"/></svg>`;

function formatTime(sec: number): string {
  const s = Math.floor(sec);
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}

export class GameUI {
  private root: HTMLElement;
  private engine: GameEngine;
  private save: SaveData;
  private selectedMap: MapId = 'bhs';
  private subScreen: SubScreen = null;
  private codexTab: CodexTab = 'weapons';
  private lastSummary: RunSummary | null = null;
  private chestSpinTimer: number | null = null;
  private rollSpinTimers: number[] = [];
  private onStartRun: (mapId: MapId) => void;
  private onToggleMute: () => void;
  private onToggleMusic: () => void;
  private onPressJump: () => void;
  private onPressDash: () => void;
  private onPressUlt: () => void;
  private hudRefs: {
    xpFill?: HTMLElement;
    hpFill?: HTMLElement;
    hpText?: HTMLElement;
    esdFill?: HTMLElement;
    esdText?: HTMLElement;
    statsText?: HTMLElement;
    loadout?: HTMLElement;
    bossWrap?: HTMLElement;
    toasts?: HTMLElement;
    onboard?: HTMLElement;
    jumpBtn?: HTMLElement;
    dashBtn?: HTMLElement;
    ultBtn?: HTMLElement;
  } = {};

  constructor(
    root: HTMLElement,
    engine: GameEngine,
    save: SaveData,
    handlers: {
      onStartRun: (mapId: MapId) => void;
      onToggleMute: () => void;
      onToggleMusic: () => void;
      onPressJump: () => void;
      onPressDash: () => void;
      onPressUlt: () => void;
    }
  ) {
    this.root = root;
    this.engine = engine;
    this.save = save;
    this.onStartRun = handlers.onStartRun;
    this.onToggleMute = handlers.onToggleMute;
    this.onToggleMusic = handlers.onToggleMusic;
    this.onPressJump = handlers.onPressJump;
    this.onPressDash = handlers.onPressDash;
    this.onPressUlt = handlers.onPressUlt;
  }

  setLastSummary(summary: RunSummary): void {
    this.lastSummary = summary;
  }

  private getUnlockedUnreadVaultCount(): number {
    return VAULT_LETTERS.filter((l) => l.check(this.save) && !this.save.openedLetters.includes(l.id)).length;
  }

  render(): void {
    if (this.chestSpinTimer !== null) {
      window.clearTimeout(this.chestSpinTimer);
      this.chestSpinTimer = null;
    }
    for (const id of this.rollSpinTimers) window.clearTimeout(id);
    this.rollSpinTimers = [];
    this.hudRefs = {};
    if (this.subScreen === 'codex') {
      this.renderCodex();
      return;
    }
    if (this.subScreen === 'shop') {
      this.renderShop();
      return;
    }
    if (this.subScreen === 'vault') {
      this.renderVault();
      return;
    }

    switch (this.engine.mode) {
      case 'title':
        this.renderTitle();
        break;
      case 'playing':
        this.renderHud();
        break;
      case 'levelup':
        this.renderLevelUp();
        break;
      case 'chest':
        this.renderChest();
        break;
      case 'anvil':
        this.renderAnvil();
        break;
      case 'paused':
        this.renderPause();
        break;
      case 'gameover':
      case 'victory':
        this.renderEnd();
        break;
    }
  }

  private renderTitle(): void {
    const unread = this.getUnlockedUnreadVaultCount();
    const discCount =
      this.save.discoveredWeapons.length +
      this.save.discoveredTomes.length +
      this.save.discoveredRelics.length +
      this.save.discoveredEnemies.length +
      this.save.discoveredBosses.length;
    const totalDisc = WEAPON_ORDER.length + TOME_ORDER.length + RELIC_ORDER.length + Object.keys(ENEMIES).length + Object.keys(BOSSES).length;

    const mapCards = MAP_ORDER.map((id) => {
      const m = MAPS[id];
      const unlocked = isMapUnlocked(id, this.save);
      const selected = this.selectedMap === id && unlocked;
      const hint = unlocked ? m.tagline : getMapUnlockStatus(id, this.save);
      return `
        <button class="map-card ${selected ? 'selected' : ''} ${unlocked ? '' : 'locked'}" data-map="${id}" ${unlocked ? '' : 'disabled'}>
          <div class="map-card-left">
            ${m.thumbnail ? `<img class="map-thumb" src="${m.thumbnail}" alt="${m.name}" />` : `<div class="map-swatch" style="background:linear-gradient(135deg, ${m.bgPrimary}, ${m.accent});"></div>`}
            <div class="map-card-text">
              <div class="map-card-name">${unlocked ? m.name : `🔒 ${m.name}`}</div>
              <div class="map-card-sub">${hint}</div>
            </div>
          </div>
          <span style="font-size:14px;flex-shrink:0;">${selected ? '▶' : ''}</span>
        </button>
      `;
    }).join('');

    this.root.innerHTML = `
      <div class="screen-overlay title-screen">
        <div class="panel-card">
          <div class="hero-brand">
            <img class="sticker-clutch-float" src="./assets/cutouts/flower-clutch.png" alt="Flower Clutch" />
            <span class="brand-pill">DEC 31 · MOD 365 EDITION</span>
            <h1 class="brand-title">CLUTCHWARS</h1>
            <p class="brand-sub">Pastel chaos · ℤ wraps forever · ℝ &amp; ℂ are frauds</p>
          </div>

          <div class="polaroid-row">
            <div class="polaroid">
              <img src="./assets/cutouts/mall-polaroid.jpg" alt="Phoenix Mall mirror memory" />
              <span>Phoenix Mall · Dec</span>
            </div>
            <img class="sticker-polo" src="./assets/cutouts/teal-polo-clutched.png" alt="Teal Knit Polo with Flower Clutch" />
          </div>

          <div class="map-grid">${mapCards}</div>

          <div class="diff-row" role="group" aria-label="Difficulty">
            ${(['chill', 'normal', 'chaos'] as DifficultyId[])
              .map(
                (d) =>
                  `<button class="diff-pill ${d} ${this.save.difficulty === d ? 'active' : ''}" data-diff="${d}">${
                    d === 'chill' ? '🌿 Cozy' : d === 'normal' ? '✨ Normal' : '🔥 Chaos'
                  }</button>`
              )
              .join('')}
          </div>

          <button class="btn primary" id="play-btn">PLAY ${MAPS[this.selectedMap].name.toUpperCase()}!</button>
          <p class="desktop-keys-hint">WASD Move · Space Jump/BONK · Shift Dash · E Ult · P Pause</p>

          <div class="nav-row">
            <button class="btn soft" id="btn-codex">📖 CODEX<br/><small>${discCount}/${totalDisc}</small></button>
            <button class="btn soft" id="btn-shop">🛒 SHOP<br/><small><i class="coin-dot"></i>${this.save.coins}</small></button>
            <button class="btn soft btn-badge" id="btn-vault">
              💌 VAULT<br/><small>${VAULT_LETTERS.filter((l) => l.check(this.save)).length}/${VAULT_LETTERS.length}</small>
              ${unread > 0 ? `<span class="dot-badge">${unread}</span>` : ''}
            </button>
          </div>

          <div style="display:flex;justify-content:space-between;align-items:center;margin-top:10px;font-size:11px;font-weight:800;color:#6c567d;">
            <span>Best: Lv ${this.save.bestLevel} · ${formatTime(this.save.bestTimeSec)} · ${this.save.totalBonks} Bonks</span>
            <button id="btn-mute-title" class="icon-btn" style="width:30px;height:30px;" aria-label="Toggle sound">${this.save.muted ? SVG_VOL_OFF : SVG_VOL_ON}</button>
          </div>
        </div>
      </div>
    `;

    this.root.querySelectorAll<HTMLButtonElement>('[data-map]').forEach((btn) => {
      btn.onclick = () => {
        const id = btn.dataset.map as MapId;
        if (isMapUnlocked(id, this.save)) {
          this.selectedMap = id;
          this.render();
        }
      };
    });
    this.root.querySelectorAll<HTMLButtonElement>('[data-diff]').forEach((btn) => {
      btn.onclick = () => {
        const d = btn.dataset.diff as DifficultyId;
        this.save.difficulty = d;
        persistSave(this.save);
        this.render();
      };
    });
    this.root.querySelector('#play-btn')?.addEventListener('click', () => this.onStartRun(this.selectedMap));
    this.root.querySelector('#btn-codex')?.addEventListener('click', () => {
      this.subScreen = 'codex';
      this.render();
    });
    this.root.querySelector('#btn-shop')?.addEventListener('click', () => {
      this.subScreen = 'shop';
      this.render();
    });
    this.root.querySelector('#btn-vault')?.addEventListener('click', () => {
      this.subScreen = 'vault';
      this.render();
    });
    this.root.querySelector('#btn-mute-title')?.addEventListener('click', () => {
      this.onToggleMute();
      this.render();
    });
  }

  private renderHud(): void {
    this.root.innerHTML = `
      <div class="hud-top">
        <div class="xp-track"><div class="xp-fill" id="hud-xp"></div></div>
        <div class="hud-row">
          <div class="hud-bars">
            <div class="bar-pill"><div class="bar-fill hp" id="hud-hp"></div><span id="hud-hp-txt"></span></div>
            <div class="bar-pill"><div class="bar-fill esd" id="hud-esd"></div><span id="hud-esd-txt"></span></div>
          </div>
          <div class="hud-stats">
            <span class="stat-chip" id="hud-stats-txt"></span>
            <button class="icon-btn hud-icon-sm" id="hud-music" aria-label="Toggle music">${this.save.musicEnabled ? SVG_MUSIC_ON : SVG_MUSIC_OFF}</button>
            <button class="icon-btn hud-icon-sm" id="hud-mute" aria-label="Toggle sound">${this.save.muted ? SVG_VOL_OFF : SVG_VOL_ON}</button>
            <button class="icon-btn hud-icon-sm" id="hud-pause" aria-label="Pause">${SVG_PAUSE}</button>
          </div>
        </div>
        <div class="loadout-strip" id="hud-loadout"></div>
        <div class="hud-boss-wrap" id="hud-boss"></div>
      </div>

      <div class="onboard-chip" id="hud-onboard"></div>
      <div class="toast-stack" id="hud-toasts"></div>

      <div class="controls-layer">
        <div class="action-btns">
          <button class="act-btn ult" id="btn-ult"><span>ULT</span><small class="key-badge">E</small></button>
          <button class="act-btn dash" id="btn-dash"><span>DASH</span><small class="key-badge">SHIFT</small></button>
          <button class="act-btn jump" id="btn-jump"><span>JUMP</span><small class="key-badge">SPACE</small></button>
        </div>
      </div>
    `;

    this.hudRefs.xpFill = this.root.querySelector('#hud-xp') as HTMLElement;
    this.hudRefs.hpFill = this.root.querySelector('#hud-hp') as HTMLElement;
    this.hudRefs.hpText = this.root.querySelector('#hud-hp-txt') as HTMLElement;
    this.hudRefs.esdFill = this.root.querySelector('#hud-esd') as HTMLElement;
    this.hudRefs.esdText = this.root.querySelector('#hud-esd-txt') as HTMLElement;
    this.hudRefs.statsText = this.root.querySelector('#hud-stats-txt') as HTMLElement;
    this.hudRefs.loadout = this.root.querySelector('#hud-loadout') as HTMLElement;
    this.hudRefs.bossWrap = this.root.querySelector('#hud-boss') as HTMLElement;
    this.hudRefs.toasts = this.root.querySelector('#hud-toasts') as HTMLElement;
    this.hudRefs.onboard = this.root.querySelector('#hud-onboard') as HTMLElement;
    this.hudRefs.jumpBtn = this.root.querySelector('#btn-jump') as HTMLElement;
    this.hudRefs.dashBtn = this.root.querySelector('#btn-dash') as HTMLElement;
    this.hudRefs.ultBtn = this.root.querySelector('#btn-ult') as HTMLElement;

    this.root.querySelector('#hud-music')?.addEventListener('click', () => {
      this.onToggleMusic();
      const b = this.root.querySelector('#hud-music');
      if (b) b.innerHTML = this.save.musicEnabled ? SVG_MUSIC_ON : SVG_MUSIC_OFF;
    });
    this.root.querySelector('#hud-mute')?.addEventListener('click', () => {
      this.onToggleMute();
      const b = this.root.querySelector('#hud-mute');
      if (b) b.innerHTML = this.save.muted ? SVG_VOL_OFF : SVG_VOL_ON;
    });
    this.root.querySelector('#hud-pause')?.addEventListener('click', () => {
      this.engine.setMode('paused');
    });

    const jumpBtn = this.hudRefs.jumpBtn;
    const dashBtn = this.hudRefs.dashBtn;
    const ultBtn = this.hudRefs.ultBtn;
    const handleJump = (e: Event) => {
      e.preventDefault();
      this.onPressJump();
    };
    const handleDash = (e: Event) => {
      e.preventDefault();
      this.onPressDash();
    };
    const handleUlt = (e: Event) => {
      e.preventDefault();
      this.onPressUlt();
    };
    jumpBtn?.addEventListener('pointerdown', handleJump);
    dashBtn?.addEventListener('pointerdown', handleDash);
    ultBtn?.addEventListener('pointerdown', handleUlt);

    this.updateHud();
  }

  updateHud(): void {
    if (this.engine.mode !== 'playing' || !this.hudRefs.xpFill) return;
    const p = this.engine.player;
    this.hudRefs.xpFill.style.width = `${Math.min(100, (p.xp / p.xpNeed) * 100)}%`;
    this.hudRefs.hpFill!.style.width = `${Math.max(0, Math.min(100, (p.hp / p.maxHp) * 100))}%`;
    this.hudRefs.hpText!.textContent = `HP ${p.hp}/${p.maxHp}`;
    this.hudRefs.esdFill!.style.width = `${Math.min(100, p.staticCharge)}%`;
    this.hudRefs.esdText!.textContent = p.staticCharge >= 100 ? '⚡ SLAM NOW!' : `ESD ${Math.floor(p.staticCharge)}%`;
    this.hudRefs.statsText!.innerHTML = `Lv ${p.level} · ${formatTime(this.engine.timeSec)} · <i class="coin-dot"></i>${p.coins} · ↻${this.engine.loopNumber}`;

    // Compact single-row loadout strip: active weapons + 1 relic summary counter!
    const badges: string[] = [];
    for (const w of p.weapons) {
      const def = WEAPONS[w.id];
      const evo = w.evolvedId ? EVOLUTIONS[w.evolvedId] : null;
      badges.push(
        `<div class="loadout-badge ${w.evolved ? 'is-evolved' : ''}" style="background:${evo ? evo.color : def.color}33">${def.cutout ? `<img src="${def.cutout}" />` : evo ? evo.icon : def.icon}<small>${w.evolved ? '★' : w.level}</small></div>`
      );
    }
    const relicEntries = Object.entries(p.relics).filter(([, st]) => (st ?? 0) > 0);
    const totalRelicStacks = relicEntries.reduce((sum, [, st]) => sum + (st ?? 0), 0);
    if (totalRelicStacks > 0) {
      const preview = relicEntries.slice(0, 3).map(([id]) => {
        const rd = RELICS[id as keyof typeof RELICS];
        return rd.cutout ? `<img src="${rd.cutout}" />` : rd.icon;
      }).join('');
      badges.push(`<div class="loadout-relic-pill">${preview}<span>×${totalRelicStacks}</span></div>`);
    }
    this.hudRefs.loadout!.innerHTML = badges.join('');

    // Stack compact boss bars for ALL active bosses!
    if (this.engine.bosses.length > 0) {
      this.hudRefs.bossWrap!.innerHTML = this.engine.bosses
        .slice(0, 2)
        .map((b) => {
          const def = BOSSES[b.id];
          const extra =
            b.id === 'midnight_clock'
              ? ` · ${Math.ceil(b.clockSecLeft)}s`
              : b.shielded
              ? ` · SHIELD (${b.shieldAltarsLeft} ${def.altarLabel})`
              : '';
          return `
            <div class="boss-bar-top">
              <div class="boss-bar-head"><span>👑 ${def.name}${extra}</span><span>${Math.max(0, b.hp)}/${b.maxHp}</span></div>
              <div class="boss-bar-track"><div class="boss-bar-fill" style="width:${Math.max(0, (b.hp / b.maxHp) * 100)}%"></div></div>
            </div>
          `;
        })
        .join('');
    } else {
      this.hudRefs.bossWrap!.innerHTML = '';
    }

    // Subtle fading onboarding hint during first seconds (only when no toast occupies the spot!)
    if (this.hudRefs.onboard) {
      if (this.engine.onboardingTimer > 0 && this.engine.toasts.length === 0) {
        const isFine = window.matchMedia('(hover: hover) and (pointer: fine)').matches;
        this.hudRefs.onboard.style.opacity = String(Math.min(1, this.engine.onboardingTimer));
        this.hudRefs.onboard.textContent = isFine
          ? 'Jump onto cliffs (+35% DMG) · Smash pillars · E for APEX SLAM!'
          : 'Hop on cliffs (+35% DMG) · Smash pillars · Tap ULT when glowing!';
      } else {
        this.hudRefs.onboard.style.opacity = '0';
      }
    }

    // Keep top 2 toasts so combat stays uncluttered
    this.hudRefs.toasts!.innerHTML = this.engine.toasts
      .slice(0, 2)
      .map(
        (t) =>
          `<div class="toast" style="border-color:${t.color}">${t.cutout ? `<img src="${t.cutout}" />` : `<span>${t.icon ?? '✨'}</span>`}<span>${t.text}</span></div>`
      )
      .join('');

    // Jump/BONK dynamic button state (shows slam cooldown clearly!)
    const jSpan = this.hudRefs.jumpBtn!.querySelector('span');
    const jBadge = this.hudRefs.jumpBtn!.querySelector('.key-badge');
    if (p.z > 42 && p.slamCooldown <= 0) {
      this.hudRefs.jumpBtn!.classList.add('slam-ready');
      this.hudRefs.jumpBtn!.classList.remove('cooling');
      if (jSpan) jSpan.textContent = 'BONK!';
      if (jBadge) jBadge.textContent = 'SPACE';
    } else if (p.slamCooldown > 0) {
      this.hudRefs.jumpBtn!.classList.remove('slam-ready');
      this.hudRefs.jumpBtn!.classList.add('cooling');
      if (jSpan) jSpan.textContent = p.z > 20 ? 'AIR' : 'JUMP';
      if (jBadge) jBadge.textContent = `${p.slamCooldown.toFixed(1)}s`;
    } else {
      this.hudRefs.jumpBtn!.classList.remove('slam-ready');
      this.hudRefs.jumpBtn!.classList.remove('cooling');
      if (jSpan) jSpan.textContent = 'JUMP';
      if (jBadge) jBadge.textContent = 'SPACE';
    }
    if (p.dashCooldown > 0) this.hudRefs.dashBtn!.classList.add('cooling');
    else this.hudRefs.dashBtn!.classList.remove('cooling');
    if (this.hudRefs.ultBtn) {
      const pct = Math.floor(p.ultCharge);
      const uSpan = this.hudRefs.ultBtn.querySelector('span');
      const uBadge = this.hudRefs.ultBtn.querySelector('.key-badge');
      this.hudRefs.ultBtn.style.setProperty('--ult-pct', `${pct}%`);
      if (pct >= 100) {
        this.hudRefs.ultBtn.classList.add('ult-ready');
        if (uSpan) uSpan.textContent = 'ULT!';
        if (uBadge) uBadge.textContent = 'E';
      } else {
        this.hudRefs.ultBtn.classList.remove('ult-ready');
        if (uSpan) uSpan.textContent = `${pct}%`;
        if (uBadge) uBadge.textContent = 'E';
      }
    }
  }

  private renderLevelUp(): void {
    const roll = this.engine.levelUpRoll;
    const spinning = Boolean(roll && !roll.settled);
    const picked = new Set(this.engine.pickedChoiceIndices);
    const isTriple = Boolean(roll && roll.settled && roll.kind === 'triple');
    const isDouble = Boolean(roll && roll.settled && roll.kind === 'double');

    const cards = this.engine.currentChoices
      .map((c, idx) => {
        const isEvo = c.kind === 'evolution';
        const alreadyPicked = picked.has(idx);
        return `
          <button class="choice-card rarity-${c.rarity} ${isEvo ? 'is-evolution' : ''} ${alreadyPicked ? 'is-picked' : ''} ${isTriple ? 'triple-glow' : ''}" data-choice="${idx}" ${alreadyPicked || spinning || isTriple ? 'disabled' : ''}>
            ${isEvo ? `<div class="evo-crown-tag">★ SUPER WEAPON · EVOLUTION ★</div>` : ''}
            <div class="choice-icon ${isEvo ? 'evo-icon-glow' : ''}" style="background:${c.color}33">${c.cutout ? `<img src="${c.cutout}" />` : c.icon}</div>
            <div class="choice-body">
              <div class="choice-meta">${isEvo ? `SUPER · ${c.subtitle.replace(/^EVOLUTION · /, '')}` : `${c.rarity} · ${c.subtitle}`}${alreadyPicked ? ' · ✓ PICKED' : ''}</div>
              <h4>${c.name}</h4>
              <div class="choice-desc">${c.effectLine}</div>
              ${c.evoHint && !isEvo ? `<div class="evo-hint-pill">🔗 ${c.evoHint}</div>` : ''}
            </div>
          </button>
        `;
      })
      .join('');

    const reelSyms = ['🌼', '⚡', 'ℤ', '💎', '🍫', '⭐'];
    const headline = spinning
      ? 'Rolling Fate…'
      : isTriple
      ? '🎉 TRIPLE! GET ALL 3!!'
      : isDouble
      ? `✨ DOUBLE! Pick ${roll!.picksRemaining} of 3!`
      : 'Pick 1 Upgrade!';

    this.root.innerHTML = `
      <div class="screen-overlay">
        <div class="panel-card" id="lvl-card" style="position:relative;overflow:hidden;">
          <div class="chest-confetti-layer" id="lvl-confetti"></div>
          <div style="text-align:center;">
            <span class="brand-pill" style="background:${isTriple ? '#f59e0b' : isDouble ? '#ff4d8d' : 'var(--purple)'}">LEVEL ${this.engine.player.level}${isTriple ? ' · JACKPOT!' : isDouble ? ' · DOUBLE!' : ''}</span>
            <h2 id="lvl-headline" style="font-family:'Fredoka',sans-serif;margin:6px 0 4px;">${headline}</h2>
            ${
              roll
                ? `<div class="lvl-reel-bar ${roll.settled ? `settled-${roll.kind}` : 'rolling'}" id="lvl-reels">
                    <div class="lvl-reel" id="reel-0">${roll.settled ? roll.reels[0] : reelSyms[0]}</div>
                    <div class="lvl-reel" id="reel-1">${roll.settled ? roll.reels[1] : reelSyms[1]}</div>
                    <div class="lvl-reel" id="reel-2">${roll.settled ? roll.reels[2] : reelSyms[2]}</div>
                  </div>
                  <div class="lvl-roll-caption" id="lvl-caption">${
                    spinning
                      ? '3 match = ALL 3 · 2 match = Pick 2 · 1 = Pick 1'
                      : isTriple
                      ? 'All 3 upgrades unlocked automatically!'
                      : isDouble
                      ? `Two matched! ${roll.picksRemaining} pick${roll.picksRemaining > 1 ? 's' : ''} remaining`
                      : 'No match this time — pick your favorite!'
                  }</div>`
                : ''
            }
          </div>
          <div class="choice-list horizontal-desktop ${spinning ? 'cards-locked' : ''}" id="lvl-cards">${cards}</div>
          ${
            spinning
              ? `<button class="btn soft" id="btn-skip-roll">⚡ Skip Spin</button>`
              : isTriple
              ? `<button class="btn primary" id="btn-claim-all">🎉 CLAIM ALL 3 UPGRADES!</button>`
              : `<button class="btn soft" id="btn-reroll" ${this.engine.player.rerolls <= 0 ? 'disabled' : ''}>🎲 Reroll (${this.engine.player.rerolls} left)</button>`
          }
        </div>
      </div>
    `;

    if (roll && spinning) {
      let ticks = 0;
      const stopped = [false, false, false];
      const settle = () => {
        if (!roll || roll.settled) return;
        roll.settled = true;
        for (const id of this.rollSpinTimers) window.clearTimeout(id);
        this.rollSpinTimers = [];
        if (roll.kind === 'triple') this.engine.callbacks.onSound?.('jackpot');
        else if (roll.kind === 'double') this.engine.callbacks.onSound?.('chest');
        else this.engine.callbacks.onSound?.('reel_stop');
        this.renderLevelUp();
        if (roll.kind === 'triple' || roll.kind === 'double') {
          const confEl = this.root.querySelector('#lvl-confetti') as HTMLElement | null;
          if (confEl) {
            const palette = ['#ff6f9c', '#ffd452', '#34d399', '#8f6cff', '#38bdf8'];
            let html = '';
            const count = roll.kind === 'triple' ? 24 : 12;
            for (let i = 0; i < count; i++) {
              html += `<i style="left:${8 + Math.random() * 84}%;background:${palette[i % palette.length]};animation-delay:${Math.random() * 0.14}s;"></i>`;
            }
            confEl.innerHTML = html;
          }
        }
      };

      const spinStep = () => {
        if (this.engine.mode !== 'levelup' || roll.settled) return;
        ticks += 1;
        for (let rIdx = 0; rIdx < 3; rIdx++) {
          if (stopped[rIdx]) continue;
          const el = this.root.querySelector(`#reel-${rIdx}`);
          if (el) el.textContent = reelSyms[(ticks + rIdx * 2) % reelSyms.length]!;
        }
        this.engine.callbacks.onSound?.('slot_tick', ticks);
        this.rollSpinTimers.push(window.setTimeout(spinStep, 68));
      };
      spinStep();

      // Stop reels left -> middle -> right!
      [340, 620, 920].forEach((ms, rIdx) => {
        this.rollSpinTimers.push(
          window.setTimeout(() => {
            if (this.engine.mode !== 'levelup' || roll.settled) return;
            stopped[rIdx] = true;
            const el = this.root.querySelector(`#reel-${rIdx}`);
            if (el) {
              el.textContent = roll.reels[rIdx]!;
              el.classList.add('reel-locked');
            }
            this.engine.callbacks.onSound?.('reel_stop');
            if (rIdx === 2) {
              this.rollSpinTimers.push(window.setTimeout(settle, 240));
            }
          }, ms)
        );
      });

      this.root.querySelector('#btn-skip-roll')?.addEventListener('click', settle);
      return;
    }

    this.root.querySelector('#btn-claim-all')?.addEventListener('click', () => {
      this.engine.claimAllLevelUpChoices();
    });
    this.root.querySelectorAll<HTMLButtonElement>('[data-choice]').forEach((btn) => {
      btn.onclick = () => {
        const c = this.engine.currentChoices[Number(btn.dataset.choice)];
        if (c) this.engine.applyChoice(c);
      };
    });
    this.root.querySelector('#btn-reroll')?.addEventListener('click', () => {
      if (this.engine.rerollChoices()) this.render();
    });
  }

  private renderChest(): void {
    const r = this.engine.pendingChestReward;
    if (!r) {
      this.engine.setMode('playing');
      return;
    }
    const items = r.reelItems && r.reelItems.length > 0 ? r.reelItems : [{ name: r.name, icon: r.icon, cutout: r.cutout, color: r.color, rarity: r.rarity }];
    let spinning = items.length > 1;
    let revealedAt = spinning ? 0 : performance.now();
    let step = 0;

    this.root.innerHTML = `
      <div class="screen-overlay" id="chest-overlay">
        <div class="panel-card chest-card" id="chest-card" style="text-align:center;position:relative;overflow:hidden;">
          <div class="chest-confetti-layer" id="chest-confetti"></div>
          <span class="brand-pill" id="chest-pill" style="background:#f59e0b">${spinning ? '🎰 ROLLING DROP…' : `${r.rarity.toUpperCase()} CHEST DROP!`}</span>
          <div class="chest-slot-window" id="chest-slot">
            <div class="chest-slot-frame ${spinning ? 'spinning' : `rarity-${r.rarity}`}" id="chest-frame" style="background:${r.color}33;">
              <div id="chest-symbol">${r.cutout ? `<img src="${r.cutout}" />` : `<span>${r.icon}</span>`}</div>
            </div>
          </div>
          <div id="chest-jackpot-badge" class="jackpot-pill" style="display:none;">🎉 JACKPOT +${r.jackpotBonusCoins ?? 0} COINS!</div>
          <h2 id="chest-name" style="font-family:'Fredoka',sans-serif;margin:4px 0;">${spinning ? '???' : r.name}</h2>
          <p class="brand-sub" id="chest-desc" style="margin-bottom:16px;min-height:34px;">${spinning ? 'Tap card to skip spin!' : r.desc}</p>
          <button class="btn primary" id="btn-chest-ok">${spinning ? 'SPINNING… (TAP)' : 'KEEP BONKING <small style="opacity:0.85;font-size:12px;">(SPACE)</small>'}</button>
        </div>
      </div>
    `;

    const pillEl = this.root.querySelector('#chest-pill') as HTMLElement;
    const frameEl = this.root.querySelector('#chest-frame') as HTMLElement;
    const symEl = this.root.querySelector('#chest-symbol') as HTMLElement;
    const nameEl = this.root.querySelector('#chest-name') as HTMLElement;
    const descEl = this.root.querySelector('#chest-desc') as HTMLElement;
    const btnEl = this.root.querySelector('#btn-chest-ok') as HTMLButtonElement;
    const jpEl = this.root.querySelector('#chest-jackpot-badge') as HTMLElement;
    const confEl = this.root.querySelector('#chest-confetti') as HTMLElement;

    const rarityColors: Record<string, string> = {
      common: '#64748b',
      uncommon: '#10b981',
      rare: '#6366f1',
      epic: '#d946ef',
      legendary: '#f59e0b',
      mythic: '#0891b2',
    };

    const finishReveal = () => {
      if (!spinning) return;
      spinning = false;
      if (this.chestSpinTimer !== null) {
        window.clearTimeout(this.chestSpinTimer);
        this.chestSpinTimer = null;
      }
      revealedAt = performance.now();
      frameEl.className = `chest-slot-frame revealed rarity-${r.rarity}`;
      frameEl.style.background = `${r.color}38`;
      frameEl.style.borderColor = rarityColors[r.rarity] ?? '#2f1f3d';
      symEl.innerHTML = r.cutout ? `<img src="${r.cutout}" />` : `<span>${r.icon}</span>`;
      pillEl.textContent = r.isJackpot ? `🔥 ${r.rarity.toUpperCase()} JACKPOT!` : `${r.rarity.toUpperCase()} CHEST DROP!`;
      pillEl.style.background = rarityColors[r.rarity] ?? '#f59e0b';
      nameEl.textContent = r.name;
      descEl.textContent = r.desc;
      btnEl.innerHTML = `KEEP BONKING <small style="opacity:0.85;font-size:12px;">(SPACE)</small>`;
      if (r.isJackpot) {
        jpEl.style.display = 'inline-block';
        this.engine.callbacks.onSound?.('jackpot');
      } else {
        this.engine.callbacks.onSound?.('chest');
      }
      // Lightweight CSS confetti burst!
      const palette = ['#ff6f9c', '#ffd452', '#34d399', '#8f6cff', '#38bdf8'];
      const count = r.isJackpot ? 22 : 12;
      let html = '';
      for (let i = 0; i < count; i++) {
        const left = 8 + Math.random() * 84;
        const delay = Math.random() * 0.16;
        const bg = palette[i % palette.length]!;
        html += `<i style="left:${left}%;background:${bg};animation-delay:${delay}s;"></i>`;
      }
      confEl.innerHTML = html;
    };

    const tickSpin = () => {
      if (!spinning || this.engine.mode !== 'chest') return;
      if (step >= items.length) {
        finishReveal();
        return;
      }
      const cur = items[step]!;
      symEl.innerHTML = cur.cutout ? `<img src="${cur.cutout}" />` : `<span>${cur.icon}</span>`;
      frameEl.style.background = `${cur.color}30`;
      frameEl.style.borderColor = rarityColors[cur.rarity] ?? '#2f1f3d';
      nameEl.textContent = cur.name;
      this.engine.callbacks.onSound?.('slot_tick', step);
      const progress = step / items.length;
      const delay = Math.round(52 + progress * progress * 195);
      step += 1;
      this.chestSpinTimer = window.setTimeout(tickSpin, delay);
    };

    if (spinning) {
      tickSpin();
    }

    const handleAction = () => {
      if (spinning) {
        finishReveal();
        return;
      }
      if (performance.now() - revealedAt < 350) return;
      this.engine.pendingChestReward = null;
      this.engine.setMode('playing');
    };
    btnEl.addEventListener('click', handleAction);
    this.root.querySelector('#chest-card')?.addEventListener('click', (e) => {
      if (spinning && e.target !== btnEl) finishReveal();
    });
    this.root.querySelector('#chest-overlay')?.addEventListener('click', (e) => {
      if (e.target === e.currentTarget) handleAction();
    });
  }

  private renderAnvil(): void {
    const rows = this.engine.player.weapons
      .map((w) => {
        const def = WEAPONS[w.id];
        return `
          <button class="choice-card" data-anvil="${w.id}">
            <div class="choice-icon" style="background:${def.color}33">${def.cutout ? `<img src="${def.cutout}" />` : def.icon}</div>
            <div class="choice-body">
              <div class="choice-meta">Lv ${w.level} → Lv ${w.level + 2}</div>
              <h4>${def.name}</h4>
              <div class="choice-desc">Cost: 25 Coins (You have ${this.engine.player.coins})</div>
            </div>
          </button>
        `;
      })
      .join('');
    this.root.innerHTML = `
      <div class="screen-overlay">
        <div class="panel-card">
          <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:4px;">
            <h2 style="font-family:'Fredoka',sans-serif;margin:0;">🔨 Grading Anvil</h2>
            <span class="stat-chip"><i class="coin-dot"></i>${this.engine.player.coins}</span>
          </div>
          <p class="brand-sub" style="margin:0 0 4px;">Boost any active weapon by +2 tiers (25 coins)</p>
          <div class="choice-list">${rows}</div>
          <button class="btn soft" id="btn-anvil-close">Never mind (Esc)</button>
        </div>
      </div>
    `;
    this.root.querySelectorAll<HTMLButtonElement>('[data-anvil]').forEach((btn) => {
      btn.onclick = () => this.engine.upgradeWeaponAtAnvil(btn.dataset.anvil as typeof this.engine.player.weapons[number]['id']);
    });
    this.root.querySelector('#btn-anvil-close')?.addEventListener('click', () => this.engine.closeAnvil());
  }

  private renderPause(): void {
    this.root.innerHTML = `
      <div class="screen-overlay">
        <div class="panel-card" style="text-align:center;">
          <h2 style="font-family:'Fredoka',sans-serif;margin:0 0 8px;">Paused ⏸</h2>
          <p class="brand-sub">Loop ${this.engine.loopNumber} · ${formatTime(this.engine.timeSec)} · Lv ${this.engine.player.level}</p>
          <div class="choice-list">
            <button class="btn primary" id="p-resume">RESUME</button>
            <button class="btn soft" id="p-music">${this.save.musicEnabled ? '🎵 Music: ON' : '🎵 Music: OFF'}</button>
            <button class="btn soft" id="p-mute">${this.save.muted ? '🔇 SFX: MUTED' : '🔊 SFX: ON'}</button>
            <button class="btn soft" id="p-quit">Back to Title</button>
          </div>
        </div>
      </div>
    `;
    this.root.querySelector('#p-resume')?.addEventListener('click', () => this.engine.setMode('playing'));
    this.root.querySelector('#p-music')?.addEventListener('click', () => {
      this.onToggleMusic();
      this.render();
    });
    this.root.querySelector('#p-mute')?.addEventListener('click', () => {
      this.onToggleMute();
      this.render();
    });
    this.root.querySelector('#p-quit')?.addEventListener('click', () => this.engine.setMode('title'));
  }

  private renderEnd(): void {
    const s = this.lastSummary;
    const isWin = this.engine.mode === 'victory';
    this.root.innerHTML = `
      <div class="screen-overlay">
        <div class="panel-card" style="text-align:center;">
          <span class="brand-pill" style="background:${isWin ? '#f59e0b' : '#ff4d8d'}">${isWin ? 'HAPPY DEC 31 · MOD 365!' : 'RUN COMPLETE'}</span>
          <h2 style="font-family:'Fredoka',sans-serif;margin:8px 0 4px;">${isWin ? 'You Wrapped the Year! 🎆' : 'Bonked Out (For Now!)'}</h2>
          <p class="brand-sub">Saved +${s?.coinsEarned ?? 0} coins to your Shop!</p>

          <div class="stats-grid">
            <div class="stat-box"><b>${formatTime(s?.timeSec ?? 0)}</b><span>Time Survived</span></div>
            <div class="stat-box"><b>Lv ${s?.level ?? 1}</b><span>Loop ${s?.loopNumber ?? 0}</span></div>
            <div class="stat-box"><b>${s?.kills ?? 0}</b><span>Frauds Bonked</span></div>
            <div class="stat-box"><b>${s?.wrapsCount ?? 0}</b><span>ℤ Edge Wraps</span></div>
          </div>

          <div class="choice-list">
            ${isWin ? `<button class="btn teal" id="end-keep">KEEP LOOPING (∞)</button>` : ''}
            <button class="btn primary" id="end-retry">PLAY AGAIN</button>
            <button class="btn soft" id="end-share">📋 Copy Run Card</button>
            <button class="btn soft" id="end-title">Title / Vault / Shop</button>
          </div>
        </div>
      </div>
    `;
    this.root.querySelector('#end-keep')?.addEventListener('click', () => this.engine.setMode('playing'));
    this.root.querySelector('#end-retry')?.addEventListener('click', () => this.onStartRun(this.selectedMap));
    this.root.querySelector('#end-title')?.addEventListener('click', () => this.engine.setMode('title'));
    this.root.querySelector('#end-share')?.addEventListener('click', () => {
      if (!s) return;
      const txt = `CLUTCHWARS Mod 365 (${MAPS[s.mapId].name})\nTime: ${formatTime(s.timeSec)} | Lv ${s.level} | Loop ${s.loopNumber}\nKills: ${s.kills} | ℤ Wraps: ${s.wrapsCount} | Bonks: ${s.bonksCount}${s.devBeaten ? ' | DEV MUTED 🔇' : ''}`;
      void navigator.clipboard?.writeText(txt);
      const btn = this.root.querySelector('#end-share');
      if (btn) btn.textContent = 'Copied! Send it to him ✨';
    });
  }

  private renderCodex(): void {
    const tabs: Array<{ id: CodexTab; label: string }> = [
      { id: 'weapons', label: 'Weapons' },
      { id: 'tomes', label: 'Tomes' },
      { id: 'relics', label: 'Relics' },
      { id: 'enemies', label: 'Enemies' },
      { id: 'bosses', label: 'Bosses' },
      { id: 'art', label: 'Art' },
      { id: 'history', label: 'History' },
    ];
    let itemsHtml = '';
    if (this.codexTab === 'weapons') {
      itemsHtml =
        EVOLUTION_ORDER.map((eid) => {
          const evo = EVOLUTIONS[eid];
          const ok = this.save.discoveredEvolutions.includes(eid);
          return `<div class="list-entry ${ok ? 'evo-codex-entry' : 'undiscovered'}"><div class="entry-icon">${ok && evo.cutout ? `<img src="${evo.cutout}" />` : ok ? evo.icon : '★'}</div><div><b>${ok ? `★ ${evo.name}` : 'Secret Evolution'}</b><div style="font-size:11px;font-weight:700;color:#5c456e">${ok ? evo.effectText : `Pair Lv 4 weapon + matching Tome!`}</div></div></div>`;
        }).join('') +
        WEAPON_ORDER.map((id) => {
          const d = WEAPONS[id];
          const ok = this.save.discoveredWeapons.includes(id);
          return `<div class="list-entry ${ok ? '' : 'undiscovered'}"><div class="entry-icon">${ok && d.cutout ? `<img src="${d.cutout}" />` : ok ? d.icon : '❓'}</div><div><b>${ok ? d.name : 'Undiscovered'}</b><div style="font-size:11px;font-weight:700;color:#5c456e">${ok ? d.lore : 'Find during a run!'}</div></div></div>`;
        }).join('');
    } else if (this.codexTab === 'tomes') {
      itemsHtml = TOME_ORDER.map((id) => {
        const d = TOMES[id];
        const ok = this.save.discoveredTomes.includes(id);
        return `<div class="list-entry ${ok ? '' : 'undiscovered'}"><div class="entry-icon">${ok ? d.icon : '❓'}</div><div><b>${ok ? d.name : 'Undiscovered'}</b><div style="font-size:11px;font-weight:700;color:#5c456e">${ok ? `${d.effectText} — ${d.lore}` : 'Pick on level-up!'}</div></div></div>`;
      }).join('');
    } else if (this.codexTab === 'relics') {
      itemsHtml = RELIC_ORDER.map((id) => {
        const d = RELICS[id];
        const ok = this.save.discoveredRelics.includes(id);
        return `<div class="list-entry ${ok ? '' : 'undiscovered'}"><div class="entry-icon">${ok && d.cutout ? `<img src="${d.cutout}" />` : ok ? d.icon : '❓'}</div><div><b>${ok ? d.name : 'Undiscovered'}</b><div style="font-size:11px;font-weight:700;color:#5c456e">${ok ? `${d.effectText} — ${d.lore}` : 'Open Chests or Shrines!'}</div></div></div>`;
      }).join('');
    } else if (this.codexTab === 'enemies') {
      itemsHtml = Object.values(ENEMIES)
        .map((d) => {
          const ok = this.save.discoveredEnemies.includes(d.id);
          return `<div class="list-entry ${ok ? '' : 'undiscovered'}"><div class="entry-icon" style="font-size:${ok && d.symbol.length > 2 ? '12px' : '19px'};font-weight:900;">${ok ? d.symbol : '❓'}</div><div><b>${ok ? d.name : '???'}</b><div style="font-size:11px;font-weight:700;color:#5c456e">${ok ? d.lore : 'Survive longer to meet!'}</div></div></div>`;
        })
        .join('');
    } else if (this.codexTab === 'art') {
      itemsHtml = `<div class="gallery-grid">${GALLERY_MEMORIES.map(
        (gm) => `
          <div class="gallery-card">
            <img src="${gm.image}" alt="${gm.title}" loading="lazy" />
            <div class="gallery-tag">${gm.tag}</div>
            <b>${gm.title}</b>
            <p>${gm.caption}</p>
          </div>
        `
      ).join('')}</div>`;
    } else if (this.codexTab === 'history') {
      if (this.save.history.length === 0) {
        itemsHtml = `<div class="letter-card"><b>No runs logged yet!</b><div style="font-size:11px;font-weight:700;color:#5c456e;margin-top:4px;">Play a run and your stats, bosses beaten, and loops will appear right here.</div></div>`;
      } else {
        itemsHtml = this.save.history
          .map((h) => {
            const m = MAPS[h.mapId];
            const dateStr = new Date(h.dateIso).toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
            const bossBadges = h.bossesKilled.length > 0 ? h.bossesKilled.map((b) => BOSSES[b]?.name ?? b).join(', ') : 'None';
            return `
              <div class="history-card">
                <div class="history-top">
                  <div style="display:flex;align-items:center;gap:8px;">
                    ${m?.thumbnail ? `<img class="map-thumb" style="width:32px;height:32px;border-radius:8px;" src="${m.thumbnail}" alt="${m.name}" />` : ''}
                    <div>
                      <b>${m?.name ?? h.mapId}</b>
                      <div style="font-size:10px;font-weight:800;color:#6c567d;">${dateStr} · ${DIFFICULTIES[h.difficulty ?? 'normal'].label} · ${h.victory ? '🎆 VICTORY' : 'Run'}</div>
                    </div>
                  </div>
                  <span class="stat-chip"><i class="coin-dot"></i>+${h.coinsEarned}</span>
                </div>
                <div class="history-stats">
                  <span>⏱ ${formatTime(h.timeSec)}</span>
                  <span>Lv ${h.level}</span>
                  <span>↻${h.loopNumber}</span>
                  <span>💀 ${h.kills}</span>
                  <span>🔨 ${h.bonksCount}</span>
                </div>
                <div style="font-size:10px;font-weight:800;color:#6c567d;margin-top:4px;">Bosses: ${bossBadges}</div>
              </div>
            `;
          })
          .join('');
      }
    } else {
      const renderRoastEditor = (who: 'dev' | 'viral', title: string, lines: string[], placeholder: string) => `
        <div class="letter-card" style="margin-top:10px;">
          <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;">
            <b>${title} (${lines.length})</b>
            <button class="btn soft roast-reset" style="width:auto;padding:4px 8px;font-size:10.5px;" data-reset="${who}">Reset</button>
          </div>
          <div class="roast-chip-list">
            ${lines
              .map(
                (line, idx) =>
                  `<span class="roast-chip">${line.replace(/</g, '&lt;')}${lines.length > 1 ? `<button class="roast-del" data-del-who="${who}" data-del-idx="${idx}" aria-label="Remove line">×</button>` : ''}</span>`
              )
              .join('')}
          </div>
          <div class="roast-input-row">
            <input id="roast-input-${who}" type="text" maxlength="44" placeholder="${placeholder}" />
            <button class="btn soft" style="width:auto;" data-add-who="${who}">Add</button>
          </div>
        </div>
      `;
      itemsHtml =
        Object.values(BOSSES)
          .map((d) => {
            const ok = this.save.discoveredBosses.includes(d.id) || d.id === 'dev' || d.id === 'viral';
            const imgSrc =
              d.id === 'dev'
                ? './assets/cutouts/dev-face.png'
                : d.id === 'viral'
                ? './assets/cutouts/viral-face.png'
                : '';
            return `<div class="list-entry ${ok ? '' : 'undiscovered'}"><div class="entry-icon" style="font-size:${ok && d.symbol.length > 2 ? '11px' : '18px'};font-weight:900;overflow:hidden;">${ok ? (imgSrc ? `<img src="${imgSrc}" alt="${d.name}" style="width:100%;height:100%;object-fit:cover;border-radius:50%;" />` : d.symbol) : '❓'}</div><div><b>${ok ? `${d.name} · ${d.title}` : '???'}</b><div style="font-size:11px;font-weight:700;color:#5c456e">${ok ? d.lore : 'Reach later stages!'}</div></div></div>`;
          })
          .join('') +
        renderRoastEditor('dev', 'DEV Roast Lines', this.save.devRoastsCustom, 'e.g. reply dedo...') +
        renderRoastEditor('viral', 'VIRAL Roast Lines', this.save.viralRoastsCustom, 'e.g. leg day hai aaj...');
    }

    this.root.innerHTML = `
      <div class="screen-overlay">
        <div class="panel-card">
          <div style="display:flex;justify-content:space-between;align-items:center;">
            <h2 style="font-family:'Fredoka',sans-serif;margin:0;">📖 Memory Codex</h2>
            <button class="btn soft" style="width:auto;" id="sub-close">Close</button>
          </div>
          <div class="tabs">
            ${tabs.map((t) => `<button class="tab-btn ${this.codexTab === t.id ? 'active' : ''}" data-tab="${t.id}">${t.label}</button>`).join('')}
          </div>
          <div class="item-grid">${itemsHtml}</div>
        </div>
      </div>
    `;

    this.root.querySelector('#sub-close')?.addEventListener('click', () => {
      this.subScreen = null;
      this.render();
    });
    this.root.querySelectorAll<HTMLButtonElement>('[data-tab]').forEach((b) => {
      b.onclick = () => {
        this.codexTab = b.dataset.tab as CodexTab;
        this.render();
      };
    });
    this.root.querySelectorAll<HTMLButtonElement>('[data-add-who]').forEach((btn) => {
      btn.onclick = () => {
        const who = btn.dataset.addWho as 'dev' | 'viral';
        const inp = this.root.querySelector(`#roast-input-${who}`) as HTMLInputElement | null;
        const val = inp?.value.trim();
        if (!val) return;
        const target = who === 'dev' ? this.save.devRoastsCustom : this.save.viralRoastsCustom;
        target.unshift(val);
        persistSave(this.save);
        this.render();
      };
    });
    this.root.querySelectorAll<HTMLButtonElement>('[data-del-who]').forEach((btn) => {
      btn.onclick = () => {
        const who = btn.dataset.delWho as 'dev' | 'viral';
        const idx = Number(btn.dataset.delIdx);
        const target = who === 'dev' ? this.save.devRoastsCustom : this.save.viralRoastsCustom;
        if (target.length <= 1) return;
        target.splice(idx, 1);
        persistSave(this.save);
        this.render();
      };
    });
    this.root.querySelectorAll<HTMLButtonElement>('[data-reset]').forEach((btn) => {
      btn.onclick = () => {
        const who = btn.dataset.reset as 'dev' | 'viral';
        if (who === 'dev') this.save.devRoastsCustom = [...DEFAULT_DEV_ROASTS];
        else this.save.viralRoastsCustom = [...VIRAL_ROASTS];
        persistSave(this.save);
        this.render();
      };
    });
  }

  private renderShop(): void {
    const rows = META_UPGRADES.map((m) => {
      const lvl = this.save.metaLevels[m.id] ?? 0;
      const maxed = lvl >= m.maxLevel;
      const cost = getMetaCost(m, lvl);
      const canBuy = !maxed && this.save.coins >= cost;
      return `
        <div class="list-entry" style="justify-content:space-between;">
          <div style="display:flex;align-items:center;gap:10px;">
            <div class="entry-icon">${m.icon}</div>
            <div>
              <b>${m.name} <small style="color:#ff4d8d">${lvl}/${m.maxLevel}</small></b>
              <div style="font-size:11px;font-weight:700;color:#5c456e">${m.desc} (${m.perLevelLabel})</div>
            </div>
          </div>
          <button class="btn soft" style="width:auto;background:${canBuy ? '#fde047' : '#f3eff7'}" data-buy="${m.id}" ${canBuy ? '' : 'disabled'}>
            ${maxed ? 'MAX' : `<i class="coin-dot"></i>${cost}`}
          </button>
        </div>
      `;
    }).join('');

    this.root.innerHTML = `
      <div class="screen-overlay">
        <div class="panel-card">
          <div style="display:flex;justify-content:space-between;align-items:center;">
            <h2 style="font-family:'Fredoka',sans-serif;margin:0;">🛒 Upgrade Shop</h2>
            <span class="stat-chip"><i class="coin-dot"></i>${this.save.coins}</span>
          </div>
          <div class="item-grid" style="margin:12px 0;">${rows}</div>
          <button class="btn soft" id="sub-close">Back</button>
        </div>
      </div>
    `;

    this.root.querySelector('#sub-close')?.addEventListener('click', () => {
      this.subScreen = null;
      this.render();
    });
    this.root.querySelectorAll<HTMLButtonElement>('[data-buy]').forEach((b) => {
      b.onclick = () => {
        if (buyMetaUpgrade(this.save, b.dataset.buy as typeof META_UPGRADES[number]['id'])) {
          this.render();
        }
      };
    });
  }

  private renderVault(): void {
    const cards = VAULT_LETTERS.map((l) => {
      const unlocked = l.check(this.save);
      if (unlocked && !this.save.openedLetters.includes(l.id)) {
        this.save.openedLetters.push(l.id);
        persistSave(this.save);
      }
      return `
        <div class="letter-card" style="opacity:${unlocked ? 1 : 0.62}">
          <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;">
            <b>${unlocked ? l.icon : '🔒'} ${l.title}</b>
            <small style="font-weight:900;color:${unlocked ? '#10b981' : '#7c3aed'}">${unlocked ? 'UNLOCKED' : l.conditionLabel}</small>
          </div>
          ${
            unlocked
              ? `${l.polaroid ? `<img src="${l.polaroid}" style="width:100%;max-height:240px;object-fit:cover;object-position:center top;border-radius:10px;border:2.5px solid var(--ink);margin-top:8px;" />` : ''}<p class="letter-body">${l.body}</p>`
              : `<p class="letter-body" style="color:#8b789b">Seal intact. Complete the milestone above to open this note.</p>`
          }
        </div>
      `;
    }).join('');

    this.root.innerHTML = `
      <div class="screen-overlay">
        <div class="panel-card">
          <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:8px;">
            <h2 style="font-family:'Fredoka',sans-serif;margin:0;">💌 Dec 31 Vault</h2>
            <button class="btn soft" style="width:auto;" id="sub-close">Close</button>
          </div>
          ${cards}
          <div class="letter-card" style="background:#f5f3ff;">
            <b>Backup / Transfer Save Code</b>
            <div class="roast-input-row">
              <button class="btn soft" id="btn-export">Copy Backup</button>
              <button class="btn soft" id="btn-import">Paste Backup</button>
            </div>
          </div>
        </div>
      </div>
    `;

    this.root.querySelector('#sub-close')?.addEventListener('click', () => {
      this.subScreen = null;
      this.render();
    });
    this.root.querySelector('#btn-export')?.addEventListener('click', () => {
      const code = exportSaveCode(this.save);
      void navigator.clipboard?.writeText(code);
      const b = this.root.querySelector('#btn-export');
      if (b) b.textContent = 'Copied!';
    });
    this.root.querySelector('#btn-import')?.addEventListener('click', () => {
      const code = window.prompt('Paste save backup code:');
      if (!code) return;
      const imported = importSaveCode(code);
      if (imported) {
        Object.assign(this.save, imported);
        this.render();
      }
    });
  }
}
