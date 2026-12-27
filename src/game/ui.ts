import { BOSSES } from './data/bosses.ts';
import { ENEMIES } from './data/enemies.ts';
import { MAP_ORDER, MAPS, isMapUnlocked } from './data/maps.ts';
import { GALLERY_MEMORIES, META_UPGRADES, VAULT_LETTERS } from './data/meta.ts';
import { RELICS, RELIC_ORDER } from './data/relics.ts';
import { TOMES, TOME_ORDER } from './data/tomes.ts';
import { WEAPONS, WEAPON_ORDER } from './data/weapons.ts';
import { GameEngine } from './engine.ts';
import { buyMetaUpgrade, exportSaveCode, getMetaCost, importSaveCode, persistSave } from './save.ts';
import type { MapId, RunSummary, SaveData } from './types.ts';

type SubScreen = null | 'codex' | 'shop' | 'vault';
type CodexTab = 'weapons' | 'tomes' | 'relics' | 'enemies' | 'bosses' | 'art';

const SVG_VOL_ON = `<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5" fill="currentColor" opacity="0.2"/><path d="M15.54 8.46a5 5 0 0 1 0 7.07"/><path d="M19.07 4.93a10 10 0 0 1 0 14.14"/></svg>`;
const SVG_VOL_OFF = `<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="#e11d48" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"/><line x1="23" y1="9" x2="17" y2="15"/><line x1="17" y1="9" x2="23" y2="15"/></svg>`;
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
  private onStartRun: (mapId: MapId) => void;
  private onToggleMute: () => void;
  private onToggleMusic: () => void;
  private onPressJump: () => void;
  private onPressDash: () => void;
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
  }

  setLastSummary(summary: RunSummary): void {
    this.lastSummary = summary;
  }

  private getUnlockedUnreadVaultCount(): number {
    return VAULT_LETTERS.filter((l) => l.check(this.save) && !this.save.openedLetters.includes(l.id)).length;
  }

  render(): void {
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
      return `
        <button class="map-card ${selected ? 'selected' : ''} ${unlocked ? '' : 'locked'}" data-map="${id}" ${unlocked ? '' : 'disabled'}>
          <div style="display:flex;align-items:center;gap:10px;">
            ${m.thumbnail ? `<img class="map-thumb" src="${m.thumbnail}" alt="${m.name}" />` : `<div class="map-swatch" style="background:linear-gradient(135deg, ${m.bgPrimary}, ${m.accent});"></div>`}
            <div>
              <div style="font-family:'Fredoka',sans-serif;font-size:14px;font-weight:700;">${unlocked ? m.name : `🔒 ${m.name}`}</div>
              <div style="font-size:10.5px;font-weight:800;color:#6c567d;">${unlocked ? m.tagline : m.unlockHint}</div>
            </div>
          </div>
          <span style="font-size:14px;">${selected ? '▶' : ''}</span>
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

          <button class="btn primary" id="play-btn">PLAY ${MAPS[this.selectedMap].name.toUpperCase()}!</button>
          <p class="desktop-keys-hint">WASD / Arrows Move · Space Jump/BONK · Shift Dash · P Pause</p>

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
            <button class="icon-btn" id="hud-mute" aria-label="Toggle sound">${this.save.muted ? SVG_VOL_OFF : SVG_VOL_ON}</button>
            <button class="icon-btn" id="hud-pause" aria-label="Pause">${SVG_PAUSE}</button>
          </div>
        </div>
        <div class="loadout-strip" id="hud-loadout"></div>
        <div class="hud-boss-wrap" id="hud-boss"></div>
      </div>

      <div class="onboard-chip" id="hud-onboard"></div>
      <div class="toast-stack" id="hud-toasts"></div>

      <div class="controls-layer">
        <div class="action-btns">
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
    const handleJump = (e: Event) => {
      e.preventDefault();
      this.onPressJump();
    };
    const handleDash = (e: Event) => {
      e.preventDefault();
      this.onPressDash();
    };
    jumpBtn?.addEventListener('pointerdown', handleJump);
    dashBtn?.addEventListener('pointerdown', handleDash);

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
      badges.push(
        `<div class="loadout-badge" style="background:${def.color}33">${def.cutout ? `<img src="${def.cutout}" />` : def.icon}<small>${w.level}</small></div>`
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
          ? 'WASD to move · Space to Jump & BONK! · Stand in rings'
          : 'Drag left to move · Jump → BONK! to slam · Stand in rings';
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
  }

  private renderLevelUp(): void {
    const cards = this.engine.currentChoices
      .map(
        (c, idx) => `
        <button class="choice-card rarity-${c.rarity}" data-choice="${idx}">
          <div class="choice-icon" style="background:${c.color}33">${c.cutout ? `<img src="${c.cutout}" />` : c.icon}</div>
          <div class="choice-body">
            <div class="choice-meta">${c.rarity} · ${c.subtitle}</div>
            <h4>${c.name}</h4>
            <div class="choice-desc">${c.effectLine}</div>
          </div>
        </button>
      `
      )
      .join('');

    this.root.innerHTML = `
      <div class="screen-overlay">
        <div class="panel-card">
          <div style="text-align:center;">
            <span class="brand-pill" style="background:var(--purple)">LEVEL ${this.engine.player.level}</span>
            <h2 style="font-family:'Fredoka',sans-serif;margin:6px 0 2px;">Pick an Upgrade!</h2>
            <p class="brand-sub">Break the build · Choose 1 of 3</p>
          </div>
          <div class="choice-list horizontal-desktop">${cards}</div>
          <button class="btn soft" id="btn-reroll" ${this.engine.player.rerolls <= 0 ? 'disabled' : ''}>
            🎲 Reroll (${this.engine.player.rerolls} left)
          </button>
        </div>
      </div>
    `;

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
    this.root.innerHTML = `
      <div class="screen-overlay" id="chest-overlay">
        <div class="panel-card" style="text-align:center;">
          <span class="brand-pill" style="background:#f59e0b">${r.rarity.toUpperCase()} CHEST DROP!</span>
          <div style="margin:18px auto;width:116px;height:116px;border-radius:28px;border:4px solid var(--ink);background:${r.color}33;display:grid;place-items:center;box-shadow:var(--shadow);">
            ${r.cutout ? `<img src="${r.cutout}" style="width:88px;height:88px;object-fit:contain;" />` : `<span style="font-size:52px;">${r.icon}</span>`}
          </div>
          <h2 style="font-family:'Fredoka',sans-serif;margin:4px 0;">${r.name}</h2>
          <p class="brand-sub" style="margin-bottom:16px;">${r.desc}</p>
          <button class="btn primary" id="btn-chest-ok">KEEP BONKING <small style="opacity:0.85;font-size:12px;">(SPACE)</small></button>
        </div>
      </div>
    `;
    const openedAt = performance.now();
    const dismiss = () => {
      if (performance.now() - openedAt < 350) return;
      this.engine.pendingChestReward = null;
      this.engine.setMode('playing');
    };
    this.root.querySelector('#btn-chest-ok')?.addEventListener('click', dismiss);
    this.root.querySelector('#chest-overlay')?.addEventListener('click', (e) => {
      if (e.target === e.currentTarget) dismiss();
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
      { id: 'art', label: 'Art & Memories' },
    ];
    let itemsHtml = '';
    if (this.codexTab === 'weapons') {
      itemsHtml = WEAPON_ORDER.map((id) => {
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
    } else {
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
        `<div class="letter-card" style="margin-top:10px;">
          <b>Custom DEV Roast Lines (${this.save.devRoastsCustom.length})</b>
          <div style="font-size:11px;font-weight:700;color:#5c456e;margin-top:3px;">Add any new annoying line Dev says and it pops up in his speech bubble!</div>
          <div class="roast-input-row">
            <input id="roast-input" type="text" maxlength="40" placeholder="e.g. Bro wait listen—" />
            <button class="btn soft" style="width:auto;" id="roast-add">Add</button>
          </div>
        </div>`;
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
    this.root.querySelector('#roast-add')?.addEventListener('click', () => {
      const inp = this.root.querySelector('#roast-input') as HTMLInputElement | null;
      const val = inp?.value.trim();
      if (val) {
        this.save.devRoastsCustom.unshift(val);
        persistSave(this.save);
        this.render();
      }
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
