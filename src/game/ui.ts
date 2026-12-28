import { BOSSES, DEFAULT_DEV_ROASTS, VIRAL_ROASTS } from './data/bosses.ts';
import { ENEMIES } from './data/enemies.ts';
import { ARCANAS, CHALLENGES, HEROES, HERO_ORDER, SET_BONUSES } from './data/extras.ts';
import { MAP_ORDER, MAPS, getMapUnlockStatus, isMapUnlocked } from './data/maps.ts';
import { GALLERY_MEMORIES, META_UPGRADES, SECRET_CODES, VAULT_LETTERS } from './data/meta.ts';
import { RELICS, RELIC_ORDER } from './data/relics.ts';
import { TOMES, TOME_ORDER } from './data/tomes.ts';
import { EVOLUTIONS, EVOLUTION_ORDER, WEAPONS, WEAPON_ORDER } from './data/weapons.ts';
import { DIFFICULTIES, GameEngine } from './engine.ts';
import { buyMetaUpgrade, exportSaveCode, getMetaCost, importSaveCode, persistSave, redeemSecretCode } from './save.ts';
import { sharePolaroidRunCard } from './shareCard.ts';
import type { ArcanaId, DifficultyId, HeroId, MapId, RunModifiers, RunSummary, SaveData, WeaponId } from './types.ts';

type SubScreen = null | 'codex' | 'shop' | 'vault' | 'finale';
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

function escapeHtml(str: string): string {
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function getIstCountdown(): { isDec31OrAfter: boolean; text: string } {
  const now = new Date();
  // Shift to IST (+05:30) cleanly using UTC epoch math
  const istMs = now.getTime() + 5.5 * 3600 * 1000;
  const ist = new Date(istMs);
  const year = ist.getUTCFullYear();
  const month = ist.getUTCMonth(); // 11 = Dec
  const date = ist.getUTCDate();
  if ((month === 11 && date === 31) || (month === 0 && date === 1)) {
    return { isDec31OrAfter: true, text: '🎆 HAPPY MOD-365! DEC 31 FINALE LIVE!' };
  }
  const targetUtcMs = Date.UTC(year, 11, 31, 0, 0, 0) - 5.5 * 3600 * 1000;
  const diff = targetUtcMs - now.getTime();
  if (diff <= 0) {
    return { isDec31OrAfter: true, text: '🎆 HAPPY MOD-365! REPLAY FINALE!' };
  }
  const days = Math.floor(diff / 86400000);
  const hrs = Math.floor((diff % 86400000) / 3600000);
  const mins = Math.floor((diff % 3600000) / 60000);
  return { isDec31OrAfter: false, text: `⏳ ${days}d ${hrs}h ${mins}m to Dec 31 Wrap` };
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
    comboPill?: HTMLElement;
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
    if (this.subScreen === 'finale') {
      this.renderFinale();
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
      case 'arcana':
        this.renderArcana();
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
      this.save.discoveredBosses.length +
      this.save.discoveredEvolutions.length;
    const totalDisc =
      WEAPON_ORDER.length +
      TOME_ORDER.length +
      RELIC_ORDER.length +
      Object.keys(ENEMIES).length +
      Object.keys(BOSSES).length +
      EVOLUTION_ORDER.length;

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

    const countdown = getIstCountdown();
    const heroCards = HERO_ORDER.map((hid) => {
      const h = HEROES[hid];
      const unlocked = h.isUnlocked(this.save);
      const active = this.save.selectedHero === hid && unlocked;
      return `<button class="hero-chip ${active ? 'active' : ''} ${unlocked ? '' : 'locked'}" data-hero="${hid}" ${unlocked ? '' : 'disabled'} title="${unlocked ? h.tagline : h.unlockHint}">
        ${unlocked && h.cutout ? `<img src="${h.cutout}" alt="${h.name}" />` : `<span>${unlocked ? h.icon : '🔒'}</span>`}
        <small>${h.name.split(' ')[0]}</small>
      </button>`;
    }).join('');

    this.root.innerHTML = `
      <div class="screen-overlay title-screen">
        <div class="panel-card">
          <div class="hero-brand">
            <img class="sticker-clutch-float" src="./assets/cutouts/flower-clutch.png" alt="Flower Clutch" />
            <button class="countdown-pill ${countdown.isDec31OrAfter ? 'live' : ''}" id="btn-finale">${countdown.text}</button>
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

          <div class="hero-strip" role="group" aria-label="Hero">${heroCards}</div>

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

          <div class="mod-row" role="group" aria-label="Run Modifiers">
            ${(
              [
                ['hurry', '⚡ Hurry', '1.75× clock'],
                ['hyper', '🚀 Hyper', '+22% SPD · +45% coins'],
                ['inverse', '−ℤ Inverse', 'Twilight · +50% coins'],
              ] as Array<[keyof RunModifiers, string, string]>
            )
              .map(
                ([k, lbl, tip]) =>
                  `<button class="mod-pill ${this.save.modifiers?.[k] ? 'active' : ''}" data-mod="${k}" title="${tip}">${lbl}</button>`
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
    this.root.querySelectorAll<HTMLButtonElement>('[data-mod]').forEach((btn) => {
      btn.onclick = () => {
        const k = btn.dataset.mod as keyof RunModifiers;
        if (!this.save.modifiers) this.save.modifiers = { hurry: false, hyper: false, inverse: false };
        this.save.modifiers[k] = !this.save.modifiers[k];
        persistSave(this.save);
        this.render();
      };
    });
    this.root.querySelector('#play-btn')?.addEventListener('click', () => this.onStartRun(this.selectedMap));
    this.root.querySelector('#btn-finale')?.addEventListener('click', () => {
      this.subScreen = 'finale';
      this.render();
    });
    this.root.querySelectorAll<HTMLButtonElement>('[data-hero]').forEach((btn) => {
      btn.onclick = () => {
        const hid = btn.dataset.hero as HeroId;
        if (HEROES[hid]?.isUnlocked(this.save)) {
          this.save.selectedHero = hid;
          persistSave(this.save);
          this.render();
        }
      };
    });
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
        <div class="combo-pill" id="hud-combo" style="display:none;"></div>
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
    this.hudRefs.comboPill = this.root.querySelector('#hud-combo') as HTMLElement;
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

    if (this.hudRefs.comboPill) {
      const c = this.engine.combo;
      if (c >= 5) {
        this.hudRefs.comboPill.style.display = 'inline-flex';
        const ft = this.engine.feverTier;
        this.hudRefs.comboPill.className = `combo-pill ${ft >= 2 ? 'fever-gold' : ft === 1 ? 'fever-warm' : ''}`;
        this.hudRefs.comboPill.textContent = ft >= 2 ? `🔥 ${c}× FEVER (1.5× COINS)` : ft === 1 ? `✨ ${c}× COMBO (1.25× COINS)` : `${c}× COMBO`;
      } else {
        this.hudRefs.comboPill.style.display = 'none';
      }
    }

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
        const isUnion = c.kind === 'union';
        const isLb = c.kind === 'limit_break';
        const alreadyPicked = picked.has(idx);
        const isPinned = Boolean(
          this.engine.lockedChoice &&
            this.engine.lockedChoice.kind === c.kind &&
            this.engine.lockedChoice.id === c.id
        );
        const canBanish = !spinning && !isTriple && !alreadyPicked && this.engine.player.banishes > 0 && !isEvo && !isUnion && !isLb && c.kind !== 'heal';
        const canLock = !spinning && !isTriple && !alreadyPicked && this.engine.player.locks > 0 && c.kind !== 'heal' && !isPinned;
        const crown = isUnion
          ? `<div class="evo-crown-tag" style="background:#8b5cf6;">💐 UNION · FREES 1 SLOT</div>`
          : isEvo
          ? `<div class="evo-crown-tag">★ SUPER WEAPON · EVOLUTION ★</div>`
          : isLb
          ? `<div class="pin-crown-tag">★ LIMIT BREAK OVERFLOW</div>`
          : isPinned
          ? `<div class="pin-crown-tag">🌼 CLIPPED FOR NEXT ROLL</div>`
          : '';
        return `
          <div class="choice-slot">
            <button class="choice-card rarity-${c.rarity} ${isEvo || isUnion ? 'is-evolution' : ''} ${alreadyPicked ? 'is-picked' : ''} ${isTriple ? 'triple-glow' : ''} ${isPinned ? 'is-locked-card' : ''}" data-choice="${idx}" ${alreadyPicked || spinning || isTriple ? 'disabled' : ''}>
              ${crown}
              <div class="choice-icon ${isEvo || isUnion ? 'evo-icon-glow' : ''}" style="background:${c.color}33">${c.cutout ? `<img src="${c.cutout}" />` : c.icon}</div>
              <div class="choice-body">
                <div class="choice-meta">${isUnion ? 'MYTHIC UNION' : isEvo ? `SUPER · ${c.subtitle.replace(/^EVOLUTION · /, '')}` : isLb ? 'LIMIT BREAK' : `${c.rarity} · ${c.subtitle}`}${alreadyPicked ? ' · ✓ PICKED' : ''}</div>
                <h4>${c.name}</h4>
                <div class="choice-desc">${c.effectLine}</div>
                ${c.evoHint && !isEvo ? `<div class="evo-hint-pill">🔗 ${c.evoHint}</div>` : ''}
              </div>
            </button>
            ${
              canBanish || canLock
                ? `<div class="choice-mini-actions">
                    ${canLock ? `<button class="mini-act lock" data-lock="${idx}" title="Clip for next roll">🌼 Lock (${this.engine.player.locks})</button>` : ''}
                    ${canBanish ? `<button class="mini-act banish" data-banish="${idx}" title="Send to backbench this run">🚫 Banish (${this.engine.player.banishes})</button>` : ''}
                  </div>`
                : ''
            }
          </div>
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
              : `<div class="lvl-action-row">
                  <button class="btn soft" id="btn-reroll" ${this.engine.player.rerolls <= 0 ? 'disabled' : ''}>🎲 Reroll (${this.engine.player.rerolls})</button>
                  <button class="btn soft" id="btn-skip-xp">⏭ Skip (+25% XP)</button>
                </div>`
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
    this.root.querySelector('#btn-skip-xp')?.addEventListener('click', () => {
      this.engine.skipLevelUp();
    });
    this.root.querySelectorAll<HTMLButtonElement>('[data-banish]').forEach((btn) => {
      btn.onclick = (e) => {
        e.stopPropagation();
        if (this.engine.banishChoice(Number(btn.dataset.banish))) this.render();
      };
    });
    this.root.querySelectorAll<HTMLButtonElement>('[data-lock]').forEach((btn) => {
      btn.onclick = (e) => {
        e.stopPropagation();
        if (this.engine.lockChoice(Number(btn.dataset.lock))) this.render();
      };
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
          <span class="brand-pill" id="chest-pill" style="background:#f59e0b">${spinning ? `🎰 ROLLING ${(r.slotCount ?? 1) >= 3 ? `${r.slotCount}-SLOT ` : ''}DROP…` : `${(r.slotCount ?? 1) >= 3 ? `${r.slotCount}-SLOT ` : ''}${r.rarity.toUpperCase()} DROP!`}</span>
          <div class="chest-slot-window" id="chest-slot">
            <div class="chest-slot-frame ${spinning ? 'spinning' : `rarity-${r.rarity}`}" id="chest-frame" style="background:${r.color}33;">
              <div id="chest-symbol">${r.cutout ? `<img src="${r.cutout}" />` : `<span>${r.icon}</span>`}</div>
            </div>
          </div>
          <div id="chest-jackpot-badge" class="jackpot-pill" style="display:none;">🎉 ${(r.slotCount ?? 1) >= 3 ? `${r.slotCount}-SLOT ` : ''}JACKPOT +${r.jackpotBonusCoins ?? 0} COINS!</div>
          <h2 id="chest-name" style="font-family:'Fredoka',sans-serif;margin:4px 0;">${spinning ? '???' : r.name}</h2>
          <p class="brand-sub" id="chest-desc" style="margin-bottom:10px;min-height:28px;">${spinning ? 'Tap card or Space to reveal!' : r.desc}</p>
          <div id="chest-bonus-row" class="chest-bonus-row" style="display:${!spinning && r.bonusDrops?.length ? 'flex' : 'none'};">${
            !spinning && r.bonusDrops?.length
              ? r.bonusDrops
                  .map(
                    (bd) =>
                      `<div class="chest-bonus-chip" style="border-color:${bd.color}">${bd.cutout ? `<img src="${bd.cutout}" />` : `<span>${bd.icon}</span>`}<b>${bd.valueText}</b></div>`
                  )
                  .join('')
              : ''
          }</div>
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
      const bonusRow = this.root.querySelector('#chest-bonus-row') as HTMLElement | null;
      if (bonusRow && r.bonusDrops?.length) {
        bonusRow.style.display = 'flex';
        bonusRow.innerHTML = r.bonusDrops
          .map(
            (bd) =>
              `<div class="chest-bonus-chip" style="border-color:${bd.color}">${bd.cutout ? `<img src="${bd.cutout}" />` : `<span>${bd.icon}</span>`}<b>${bd.valueText}</b></div>`
          )
          .join('');
      }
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
    const grimoireEntries = EVOLUTION_ORDER.map((eid) => {
      const evo = EVOLUTIONS[eid];
      const wDef = WEAPONS[evo.weaponId];
      const tDef = TOMES[evo.tomeId];
      const ownedW = this.engine.player.weapons.find((w) => w.id === evo.weaponId);
      const tomeLv = this.engine.getTomeLevel(evo.tomeId);
      const evolved = Boolean(ownedW?.evolved);
      const ready = Boolean(ownedW && !evolved && ownedW.level >= evo.minWeaponLevel && tomeLv >= 1);
      const rank = ready ? 0 : evolved ? 1 : ownedW || tomeLv > 0 ? 2 : 3;
      const cls = evolved ? 'is-evolved' : ready ? 'is-ready' : ownedW || tomeLv > 0 ? 'is-active' : '';
      const status = evolved
        ? '★ EVOLVED'
        : ready
        ? '⚡ READY!'
        : `${ownedW ? `Lv${ownedW.level}` : '–'}/${evo.minWeaponLevel} + ${tomeLv > 0 ? `T${tomeLv}` : '–'}`;
      return {
        rank,
        html: `
        <div class="grim-row ${cls}">
          <span class="grim-pair">${wDef.icon} + ${tDef.icon}</span>
          <span class="grim-name">${evolved || ready || this.save.discoveredEvolutions.includes(eid) ? evo.name : '???'}</span>
          <span class="grim-stat">${status}</span>
        </div>`,
      };
    });
    grimoireEntries.sort((a, b) => a.rank - b.rank);
    const grimoire = grimoireEntries.map((x) => x.html).join('');

    this.root.innerHTML = `
      <div class="screen-overlay">
        <div class="panel-card" style="text-align:center;">
          <h2 style="font-family:'Fredoka',sans-serif;margin:0 0 4px;">Paused ⏸</h2>
          <p class="brand-sub" style="margin-bottom:8px;">Loop ${this.engine.loopNumber} · ${formatTime(this.engine.timeSec)} · Lv ${this.engine.player.level}</p>
          <div class="grimoire-box">
            <div class="grimoire-head">📖 Lesson Plan Pairs (Evolutions)</div>
            ${grimoire}
          </div>
          ${
            this.engine.player.activeSets.length > 0
              ? `<div class="set-row">${this.engine.player.activeSets
                  .map((tag) => `<span class="set-pill">${SET_BONUSES[tag].icon} ${SET_BONUSES[tag].name}</span>`)
                  .join('')}</div>`
              : ''
          }
          <div class="comfort-row">
            <button class="mod-pill ${this.save.liteFx ? 'active' : ''}" data-comfort="liteFx">🔋 Lite FX</button>
            <button class="mod-pill ${this.save.reducedMotion ? 'active' : ''}" data-comfort="reducedMotion">🌙 Calm</button>
            <button class="mod-pill ${this.save.leftyControls ? 'active' : ''}" data-comfort="leftyControls">🤚 Lefty</button>
            <button class="mod-pill ${this.save.hapticsEnabled ? 'active' : ''}" data-comfort="hapticsEnabled">📳 Buzz</button>
          </div>
          <div class="choice-list">
            <button class="btn primary" id="p-resume">RESUME</button>
            <div class="lvl-action-row">
              <button class="btn soft" id="p-music">${this.save.musicEnabled ? '🎵 Music: ON' : '🎵 Music: OFF'}</button>
              <button class="btn soft" id="p-mute">${this.save.muted ? '🔇 SFX: OFF' : '🔊 SFX: ON'}</button>
            </div>
            <button class="btn soft" id="p-quit">Back to Title</button>
          </div>
        </div>
      </div>
    `;
    this.root.querySelectorAll<HTMLButtonElement>('[data-comfort]').forEach((btn) => {
      btn.onclick = () => {
        const k = btn.dataset.comfort as 'liteFx' | 'reducedMotion' | 'leftyControls' | 'hapticsEnabled';
        this.save[k] = !this.save[k];
        this.engine.callbacks.onPersist?.();
        this.render();
      };
    });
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
    const dpsEntries = Object.entries(s?.damageByWeapon ?? {})
      .filter(([, v]) => (v ?? 0) > 0)
      .sort((a, b) => (b[1] ?? 0) - (a[1] ?? 0));
    const dpsTotal = dpsEntries.reduce((sum, [, v]) => sum + (v ?? 0), 0) || 1;
    const dpsHtml =
      dpsEntries.length > 0
        ? `<div class="dps-chart">
            <div class="grimoire-head">⚔️ Weapon Damage Breakdown</div>
            ${dpsEntries
              .slice(0, 4)
              .map(([wId, dmg]) => {
                const def = WEAPONS[wId as WeaponId];
                const pct = Math.round(((dmg ?? 0) / dpsTotal) * 100);
                return `<div class="dps-row">
                  <span class="dps-name">${def?.icon ?? '✨'} ${def?.name ?? wId}</span>
                  <div class="dps-track"><div class="dps-fill" style="width:${pct}%;background:${def?.color ?? '#ff6f9c'}"></div></div>
                  <span class="dps-val">${pct}%</span>
                </div>`;
              })
              .join('')}
          </div>`
        : '';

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
          ${dpsHtml}

          <div class="choice-list">
            ${isWin ? `<button class="btn teal" id="end-keep">KEEP LOOPING (∞)</button>` : ''}
            <button class="btn primary" id="end-retry">PLAY AGAIN</button>
            <div class="lvl-action-row">
              <button class="btn soft" id="end-png">📸 Polaroid PNG</button>
              <button class="btn soft" id="end-share">📋 Copy Text</button>
            </div>
            <button class="btn soft" id="end-title">Title / Vault / Shop</button>
          </div>
        </div>
      </div>
    `;
    this.root.querySelector('#end-keep')?.addEventListener('click', () => this.engine.setMode('playing'));
    this.root.querySelector('#end-retry')?.addEventListener('click', () => this.onStartRun(this.engine.mapId));
    this.root.querySelector('#end-title')?.addEventListener('click', () => this.engine.setMode('title'));
    this.root.querySelector('#end-png')?.addEventListener('click', () => {
      if (!s) return;
      const btn = this.root.querySelector('#end-png');
      if (btn) btn.textContent = 'Generating…';
      void sharePolaroidRunCard(s, this.save.selectedHero).then((res) => {
        if (btn) {
          btn.textContent = res === 'shared' ? 'Shared! ✨' : res === 'downloaded' ? 'Saved PNG! 📸' : 'Try screenshot!';
        }
      });
    });
    this.root.querySelector('#end-share')?.addEventListener('click', () => {
      if (!s) return;
      const txt = `CLUTCHWARS Mod 365 (${MAPS[s.mapId].name})\nTime: ${formatTime(s.timeSec)} | Lv ${s.level} | Loop ${s.loopNumber}\nKills: ${s.kills} | ℤ Wraps: ${s.wrapsCount} | Bonks: ${s.bonksCount}${s.devBeaten ? ' | DEV MUTED 🔇' : ''}`;
      const btn = this.root.querySelector('#end-share');
      if (navigator.clipboard?.writeText) {
        navigator.clipboard
          .writeText(txt)
          .then(() => {
            if (btn) btn.textContent = 'Copied! Send it to him ✨';
          })
          .catch(() => {
            if (btn) btn.textContent = 'Clipboard blocked — screenshot!';
          });
      } else if (btn) {
        btn.textContent = 'Clipboard unavailable';
      }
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
            const bossBadges = h.bossesKilled.length > 0 ? h.bossesKilled.map((b) => escapeHtml(BOSSES[b]?.name ?? b)).join(', ') : 'None';
            return `
              <div class="history-card">
                <div class="history-top">
                  <div style="display:flex;align-items:center;gap:8px;">
                    ${m?.thumbnail ? `<img class="map-thumb" style="width:32px;height:32px;border-radius:8px;" src="${m.thumbnail}" alt="${escapeHtml(m.name)}" />` : ''}
                    <div>
                      <b>${escapeHtml(m?.name ?? h.mapId)}</b>
                      <div style="font-size:10px;font-weight:800;color:#6c567d;">${escapeHtml(dateStr)} · ${DIFFICULTIES[h.difficulty ?? 'normal']?.label ?? 'Normal'} · ${h.victory ? '🎆 VICTORY' : 'Run'}</div>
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
                  `<span class="roast-chip">${escapeHtml(line)}${lines.length > 1 ? `<button class="roast-del" data-del-who="${who}" data-del-idx="${idx}" aria-label="Remove line">×</button>` : ''}</span>`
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
          <div class="letter-card" style="background:#ecfdf5;">
            <div style="display:flex;justify-content:space-between;align-items:center;">
              <b>🏅 Challenge Contracts</b>
              <small style="font-weight:900;color:#059669">${this.save.completedChallenges.length}/${CHALLENGES.length} (+${this.save.completedChallenges.length * 2}% COINS)</small>
            </div>
            <div class="contract-grid">
              ${CHALLENGES.map((ch) => {
                const done = this.save.completedChallenges.includes(ch.id);
                return `<div class="contract-chip ${done ? 'done' : ''}"><span>${done ? '✅' : ch.icon}</span><div><b>${ch.title}</b><small>${ch.desc}</small></div></div>`;
              }).join('')}
            </div>
          </div>
          <div class="letter-card" style="background:#fff7ed;">
            <div style="display:flex;justify-content:space-between;align-items:center;">
              <b>✨ Secret Spell Codes</b>
              <small style="font-weight:900;color:#d97706">${this.save.redeemedCodes.length}/${SECRET_CODES.length} Found</small>
            </div>
            <div style="font-size:11px;font-weight:700;color:#78556e;margin-top:2px;">Hint: anniversary jokes, memes &amp; favorites (e.g. MOD365).</div>
            <div class="roast-input-row">
              <input id="secret-code-input" type="text" maxlength="20" placeholder="Enter code..." />
              <button class="btn soft" style="width:auto;" id="btn-redeem-code">Redeem</button>
            </div>
            <div id="secret-code-msg" style="font-size:11px;font-weight:800;margin-top:4px;color:#5c456e;"></div>
          </div>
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
    this.root.querySelector('#btn-redeem-code')?.addEventListener('click', () => {
      const inp = this.root.querySelector('#secret-code-input') as HTMLInputElement | null;
      const msgEl = this.root.querySelector('#secret-code-msg') as HTMLElement | null;
      if (!inp) return;
      const res = redeemSecretCode(this.save, inp.value);
      if (res.ok) {
        this.engine.callbacks.onSound?.('jackpot');
        inp.value = '';
        this.render();
        const nextMsg = this.root.querySelector('#secret-code-msg') as HTMLElement | null;
        if (nextMsg) {
          nextMsg.style.color = '#059669';
          nextMsg.textContent = res.msg;
        }
      } else if (msgEl) {
        msgEl.style.color = '#e11d48';
        msgEl.textContent = res.msg;
      }
    });
    this.root.querySelector('#btn-export')?.addEventListener('click', () => {
      const code = exportSaveCode(this.save);
      const b = this.root.querySelector('#btn-export');
      if (navigator.clipboard?.writeText) {
        navigator.clipboard
          .writeText(code)
          .then(() => {
            if (b) b.textContent = 'Copied!';
          })
          .catch(() => {
            if (b) b.textContent = 'Blocked — copy failed';
          });
      } else if (b) {
        b.textContent = 'Clipboard unavailable';
      }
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

  private renderArcana(): void {
    const choices = this.engine.pendingArcanaChoices;
    const cards = choices
      .map((id) => {
        const a = ARCANAS[id];
        return `<button class="choice-card arcana-card" data-arcana="${id}" style="border-color:${a.color};">
          <div class="choice-icon" style="background:${a.color}30">${a.icon}</div>
          <div class="choice-body">
            <div class="choice-meta" style="color:${a.color}">STICKY-NOTE ARCANA</div>
            <h4>${a.name}</h4>
            <div class="choice-desc">${a.effectText}</div>
          </div>
        </button>`;
      })
      .join('');
    this.root.innerHTML = `
      <div class="screen-overlay">
        <div class="panel-card" style="text-align:center;">
          <span class="brand-pill" style="background:#eab308;color:#241430;">📝 STICKY-NOTE BLESSING</span>
          <h2 style="font-family:'Fredoka',sans-serif;margin:6px 0 4px;">Pick 1 Arcana Rule!</h2>
          <div class="choice-list horizontal-desktop" style="margin-top:8px;">${cards}</div>
        </div>
      </div>
    `;
    this.root.querySelectorAll<HTMLButtonElement>('[data-arcana]').forEach((btn) => {
      btn.onclick = () => this.engine.applyArcana(btn.dataset.arcana as ArcanaId);
    });
  }

  private renderFinale(): void {
    let sec = 10;
    const awardCrown = () => {
      this.save.finaleSeen = true;
      this.engine.player.midnightCrown = true;
      this.engine.callbacks.onPersist?.();
      this.engine.callbacks.onSound?.('jackpot');
    };
    this.root.innerHTML = `
      <div class="screen-overlay finale-overlay">
        <div class="panel-card finale-card" style="text-align:center;position:relative;overflow:hidden;">
          <div class="chest-confetti-layer" id="finale-fw"></div>
          <span class="brand-pill" style="background:#f59e0b;">DEC 31 · 23:59:50 → 00:00:00</span>
          <h1 class="brand-title" id="finale-count" style="font-size:52px;margin:10px 0 4px;">${sec}</h1>
          <h2 id="finale-title" style="font-family:'Fredoka',sans-serif;margin:0 0 8px;">Wrapping Year 1…</h2>
          <p class="brand-sub" id="finale-msg">One loop around the sun since that Teal Polo evening at Phoenix Mall.</p>
          <div style="display:flex;gap:8px;margin-top:12px;">
            <button class="btn soft" id="finale-skip">🎆 Skip to Midnight</button>
            <button class="btn primary" id="finale-close" style="display:none;">Wear Midnight Crown 👑</button>
          </div>
        </div>
      </div>
    `;
    const fire = () => {
      awardCrown();
      const ct = this.root.querySelector('#finale-count');
      const tt = this.root.querySelector('#finale-title');
      const ms = this.root.querySelector('#finale-msg');
      const sk = this.root.querySelector('#finale-skip') as HTMLElement | null;
      const cl = this.root.querySelector('#finale-close') as HTMLElement | null;
      const fw = this.root.querySelector('#finale-fw');
      if (ct) ct.textContent = '00:00!';
      if (tt) tt.textContent = 'Happy Anniversary!! 🎆👑';
      if (ms) ms.textContent = 'Midnight Crown halo permanently unlocked on your hero! Here’s to Loop 2, Loop 3, and mod-365 forever. ℤ';
      if (sk) sk.style.display = 'none';
      if (cl) cl.style.display = 'block';
      if (fw) {
        const pal = ['#ff6f9c', '#fde047', '#34d399', '#8f6cff', '#38bdf8'];
        let h = '';
        for (let i = 0; i < 40; i++) {
          h += `<i style="left:${4 + Math.random() * 92}%;background:${pal[i % pal.length]};animation-delay:${Math.random() * 0.4}s;"></i>`;
        }
        fw.innerHTML = h;
      }
    };
    const timer = window.setInterval(() => {
      if (this.subScreen !== 'finale') {
        window.clearInterval(timer);
        return;
      }
      sec -= 1;
      const ct = this.root.querySelector('#finale-count');
      if (sec <= 0) {
        window.clearInterval(timer);
        fire();
      } else if (ct) {
        ct.textContent = String(sec);
      }
    }, 650);
    this.root.querySelector('#finale-skip')?.addEventListener('click', () => {
      window.clearInterval(timer);
      fire();
    });
    this.root.querySelector('#finale-close')?.addEventListener('click', () => {
      window.clearInterval(timer);
      this.subScreen = null;
      this.render();
    });
  }
}
