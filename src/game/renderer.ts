import { BOSSES } from './data/bosses.ts';
import { ENEMIES } from './data/enemies.ts';
import { MAPS } from './data/maps.ts';
import { WEAPONS } from './data/weapons.ts';
import { GameEngine, WORLD_SIZE } from './engine.ts';

const HALF_WORLD = WORLD_SIZE / 2;

export class GameRenderer {
  private images = new Map<string, HTMLImageElement>();
  private patterns = new Map<string, CanvasPattern | null>();
  private patternsReady = false;
  private ink = '#241430';
  private terrainInk = 'rgba(66, 42, 60, 0.72)';

  private ensurePatterns(ctx: CanvasRenderingContext2D): void {
    if (this.patternsReady) return;
    this.patternsReady = true;

    const make = (size: number, draw: (c: CanvasRenderingContext2D, s: number) => void): CanvasPattern | null => {
      const off = document.createElement('canvas');
      off.width = size;
      off.height = size;
      const octx = off.getContext('2d');
      if (!octx) return null;
      draw(octx, size);
      return ctx.createPattern(off, 'repeat');
    };

    const hash = (n: number) => {
      const x = Math.sin(n * 127.1 + 311.7) * 43758.5453;
      return x - Math.floor(x);
    };

    // 1) Mossy organic garden stone (Osho slabs & stepping rocks)
    this.patterns.set('moss_stone', make(128, (c, s) => {
      c.fillStyle = '#dde5cc';
      c.fillRect(0, 0, s, s);
      // Soft watercolor pigment washes
      for (let i = 0; i < 14; i++) {
        const px = hash(i * 3) * s;
        const py = hash(i * 3 + 1) * s;
        const r = 18 + hash(i * 3 + 2) * 26;
        c.fillStyle = i % 2 === 0 ? 'rgba(132, 169, 108, 0.16)' : 'rgba(245, 241, 224, 0.34)';
        c.beginPath(); c.arc(px, py, r, 0, Math.PI * 2); c.fill();
      }
      // Irregular rounded flagstones
      const stones = [
        [10, 8, 48, 36], [64, 12, 54, 34],
        [4, 52, 38, 38], [48, 50, 46, 36], [98, 52, 28, 34],
        [14, 94, 52, 30], [72, 92, 50, 32],
      ];
      for (let i = 0; i < stones.length; i++) {
        const [x, y, w, h] = stones[i]!;
        c.fillStyle = i % 3 === 0 ? 'rgba(255,252,240,0.45)' : i % 3 === 1 ? 'rgba(196,208,178,0.38)' : 'rgba(220,224,200,0.4)';
        c.strokeStyle = 'rgba(92, 104, 76, 0.32)';
        c.lineWidth = 1.6;
        c.beginPath(); c.roundRect(x, y, w, h, 10); c.fill(); c.stroke();
      }
      // Subtle moss flecks & stone grain
      for (let i = 0; i < 42; i++) {
        c.fillStyle = i % 3 === 0 ? 'rgba(101, 163, 13, 0.22)' : 'rgba(71, 85, 58, 0.14)';
        c.beginPath();
        c.arc(hash(i * 7 + 99) * s, hash(i * 7 + 100) * s, 1 + hash(i) * 2.2, 0, Math.PI * 2);
        c.fill();
      }
    }));

    // 2) Warm cedar wood planks (Osho footbridges, bamboo decks, BHS rooftop bar)
    this.patterns.set('wood_planks', make(128, (c, s) => {
      c.fillStyle = '#e8d0ad';
      c.fillRect(0, 0, s, s);
      const rows = 6;
      const rh = s / rows;
      for (let r = 0; r < rows; r++) {
        const y = r * rh;
        const tone = hash(r * 11 + 5);
        c.fillStyle = tone > 0.66 ? 'rgba(180, 128, 76, 0.22)' : tone > 0.33 ? 'rgba(255, 240, 212, 0.28)' : 'rgba(154, 108, 66, 0.14)';
        c.fillRect(0, y, s, rh);
        // Wavy organic wood grain fibers
        c.strokeStyle = 'rgba(116, 74, 40, 0.18)';
        c.lineWidth = 1;
        for (let g = 0; g < 3; g++) {
          const gy = y + 4 + g * 6 + hash(r + g * 5) * 2;
          c.beginPath();
          c.moveTo(0, gy);
          c.bezierCurveTo(s * 0.3, gy + (hash(r + g) - 0.5) * 4, s * 0.7, gy - (hash(r * 2 + g) - 0.5) * 4, s, gy);
          c.stroke();
        }
        // Plank horizontal seam
        c.strokeStyle = 'rgba(84, 52, 28, 0.32)';
        c.lineWidth = 1.4;
        c.beginPath(); c.moveTo(0, y); c.lineTo(s, y); c.stroke();
        // Staggered vertical plank end joint + iron nails
        const jx = ((r * 47 + 22) % (s - 18)) + 9;
        c.beginPath(); c.moveTo(jx, y); c.lineTo(jx, y + rh); c.stroke();
        c.fillStyle = 'rgba(62, 42, 28, 0.45)';
        c.beginPath();
        c.arc(jx - 4, y + 5, 1.3, 0, Math.PI * 2);
        c.arc(jx - 4, y + rh - 5, 1.3, 0, Math.PI * 2);
        c.arc(jx + 4, y + 5, 1.3, 0, Math.PI * 2);
        c.arc(jx + 4, y + rh - 5, 1.3, 0, Math.PI * 2);
        c.fill();
      }
    }));

    // 3) Handmade terracotta brick (FC Road verandas, Europe galleries, BHS food stalls)
    this.patterns.set('terracotta_brick', make(96, (c, s) => {
      c.fillStyle = '#f2dfd0';
      c.fillRect(0, 0, s, s);
      const rows = 6;
      const cols = 3;
      const rh = s / rows;
      const cw = s / cols;
      for (let r = 0; r < rows; r++) {
        const off = (r % 2) * (cw * 0.5);
        for (let col = -1; col <= cols; col++) {
          const x = col * cw + off;
          const y = r * rh;
          const t = hash(r * 13 + col * 7);
          c.fillStyle = t > 0.65 ? 'rgba(204, 118, 86, 0.36)' : t > 0.3 ? 'rgba(226, 152, 112, 0.28)' : 'rgba(182, 98, 72, 0.28)';
          c.strokeStyle = 'rgba(120, 68, 48, 0.22)';
          c.lineWidth = 1.1;
          c.beginPath();
          c.roundRect(x + 1.5, y + 1.5, cw - 3, rh - 3, 2.5);
          c.fill(); c.stroke();
        }
      }
      // Fine clay speckles
      for (let i = 0; i < 32; i++) {
        c.fillStyle = 'rgba(110, 58, 38, 0.14)';
        c.fillRect(hash(i * 5) * s, hash(i * 5 + 1) * s, 2, 2);
      }
    }));

    // 4) Rounded pastel cobblestones (BHS plazas, Europe courtyards, FC quad)
    this.patterns.set('cobble_paver', make(96, (c, s) => {
      c.fillStyle = '#e7dfd5';
      c.fillRect(0, 0, s, s);
      const rows = 4;
      const cols = 4;
      const rh = s / rows;
      const cw = s / cols;
      for (let r = 0; r < rows; r++) {
        const off = (r % 2) * (cw * 0.5);
        for (let col = -1; col <= cols; col++) {
          const x = col * cw + off + 2;
          const y = r * rh + 2;
          const t = hash(r * 17 + col * 9);
          c.fillStyle = t > 0.6 ? 'rgba(255, 250, 244, 0.62)' : t > 0.28 ? 'rgba(218, 206, 198, 0.48)' : 'rgba(202, 186, 204, 0.34)';
          c.strokeStyle = 'rgba(98, 76, 86, 0.26)';
          c.lineWidth = 1.2;
          c.beginPath();
          c.roundRect(x, y, cw - 4, rh - 4, 6);
          c.fill(); c.stroke();
          // Tiny curved specular bevel
          c.strokeStyle = 'rgba(255,255,255,0.5)';
          c.lineWidth = 1;
          c.beginPath(); c.moveTo(x + 5, y + 3); c.lineTo(x + cw - 11, y + 3); c.stroke();
        }
      }
    }));

    // 5) Veined luxury marble (Phoenix Mall atriums, BHS sky club)
    this.patterns.set('veined_marble', make(128, (c, s) => {
      c.fillStyle = '#f2fafb';
      c.fillRect(0, 0, s, s);
      // Soft diagonal mineral clouds
      const g = c.createLinearGradient(0, 0, s, s);
      g.addColorStop(0, 'rgba(186, 230, 236, 0.28)');
      g.addColorStop(0.5, 'rgba(255, 255, 255, 0.4)');
      g.addColorStop(1, 'rgba(203, 213, 225, 0.26)');
      c.fillStyle = g;
      c.fillRect(0, 0, s, s);
      // Organic branching veins
      c.strokeStyle = 'rgba(94, 148, 158, 0.22)';
      c.lineWidth = 1.5;
      c.beginPath();
      c.moveTo(0, 28); c.bezierCurveTo(38, 18, 62, 62, 128, 44);
      c.moveTo(46, 40); c.quadraticCurveTo(68, 86, 98, 128);
      c.moveTo(12, 120); c.bezierCurveTo(44, 96, 84, 108, 128, 86);
      c.stroke();
      // Subtle hairline gold grout tiles
      c.strokeStyle = 'rgba(202, 168, 92, 0.26)';
      c.lineWidth = 1.1;
      c.strokeRect(0, 0, s / 2, s / 2);
      c.strokeRect(s / 2, 0, s / 2, s / 2);
      c.strokeRect(0, s / 2, s / 2, s / 2);
      c.strokeRect(s / 2, s / 2, s / 2, s / 2);
    }));

    // 6) Scalloped roof tiles (Pagoda eaves, Europe terracotta villas, FC lofts)
    this.patterns.set('roof_tiles', make(64, (c, s) => {
      c.fillStyle = '#e7b59a';
      c.fillRect(0, 0, s, s);
      const rows = 4;
      const cols = 4;
      const rh = s / rows;
      const cw = s / cols;
      for (let r = 0; r < rows; r++) {
        const off = (r % 2) * (cw * 0.5);
        for (let col = -1; col <= cols; col++) {
          const cx = col * cw + off + cw / 2;
          const cy = r * rh;
          c.fillStyle = (r + col) % 2 === 0 ? 'rgba(255, 240, 224, 0.28)' : 'rgba(156, 84, 62, 0.2)';
          c.strokeStyle = 'rgba(92, 46, 36, 0.34)';
          c.lineWidth = 1.2;
          c.beginPath();
          c.moveTo(cx - cw / 2, cy);
          c.lineTo(cx - cw / 2, cy + rh * 0.55);
          c.arc(cx, cy + rh * 0.55, cw / 2, Math.PI, 0, true);
          c.lineTo(cx + cw / 2, cy);
          c.closePath();
          c.fill(); c.stroke();
        }
      }
    }));

    // 7) Terrazzo / speckled pastel concrete (BHS Metro, FC Skywalk)
    this.patterns.set('pastel_concrete', make(96, (c, s) => {
      c.fillStyle = '#ece6f0';
      c.fillRect(0, 0, s, s);
      for (let i = 0; i < 60; i++) {
        const cols = ['rgba(148,118,176,0.2)', 'rgba(255,255,255,0.55)', 'rgba(244,114,182,0.16)', 'rgba(100,116,139,0.15)'];
        c.fillStyle = cols[i % cols.length]!;
        const x = hash(i * 9) * s;
        const y = hash(i * 9 + 1) * s;
        c.beginPath();
        c.arc(x, y, 1 + hash(i * 9 + 2) * 2.4, 0, Math.PI * 2);
        c.fill();
      }
      c.strokeStyle = 'rgba(98, 82, 118, 0.14)';
      c.lineWidth = 1;
      c.strokeRect(0, 0, s, s);
    }));

    // 8) Skylight glass pane grid (Phoenix Mall upper decks & catwalks)
    this.patterns.set('glass_grid', make(96, (c, s) => {
      c.fillStyle = '#dff6fa';
      c.fillRect(0, 0, s, s);
      // Soft sky gloss bands
      c.fillStyle = 'rgba(255, 255, 255, 0.45)';
      c.beginPath();
      c.moveTo(0, 0); c.lineTo(34, 0); c.lineTo(0, 34); c.closePath(); c.fill();
      c.beginPath();
      c.moveTo(s, 0); c.lineTo(s, 28); c.lineTo(28, s); c.lineTo(0, s); c.lineTo(s - 28, 0); c.closePath();
      c.fillStyle = 'rgba(255, 255, 255, 0.28)';
      c.fill();
      c.strokeStyle = 'rgba(14, 116, 144, 0.24)';
      c.lineWidth = 1.6;
      c.strokeRect(0, 0, s / 2, s / 2);
      c.strokeRect(s / 2, 0, s / 2, s / 2);
      c.strokeRect(0, s / 2, s / 2, s / 2);
      c.strokeRect(s / 2, s / 2, s / 2, s / 2);
    }));
  }

  private tracePlatformShape(
    ctx: CanvasRenderingContext2D,
    shape: NonNullable<GameEngine['platforms'][number]['shape']>,
    hw: number,
    hh: number
  ): void {
    ctx.beginPath();
    if (shape === 'circle') {
      ctx.ellipse(0, 0, hw, hh, 0, 0, Math.PI * 2);
    } else if (shape === 'octagon') {
      const cx = Math.min(hw * 0.42, 34);
      const cy = Math.min(hh * 0.42, 30);
      ctx.moveTo(-hw + cx, -hh);
      ctx.lineTo(hw - cx, -hh);
      ctx.lineTo(hw, -hh + cy);
      ctx.lineTo(hw, hh - cy);
      ctx.lineTo(hw - cx, hh);
      ctx.lineTo(-hw + cx, hh);
      ctx.lineTo(-hw, hh - cy);
      ctx.lineTo(-hw, -hh + cy);
      ctx.closePath();
    } else if (shape === 'diamond') {
      const dx = Math.min(hw * 0.34, 28);
      const dy = Math.min(hh * 0.34, 24);
      ctx.moveTo(-hw + dx, -hh);
      ctx.lineTo(hw - dx, -hh);
      ctx.lineTo(hw, -dy * 0.35);
      ctx.lineTo(hw - dx * 0.2, hh - dy * 0.3);
      ctx.lineTo(hw - dx, hh);
      ctx.lineTo(-hw + dx, hh);
      ctx.lineTo(-hw + dx * 0.2, hh - dy * 0.3);
      ctx.lineTo(-hw, -dy * 0.35);
      ctx.closePath();
    } else if (shape === 'organic_slab') {
      // Hand-carved mossy garden boulder slab with soft uneven scalloped curves!
      ctx.moveTo(-hw * 0.72, -hh * 0.96);
      ctx.quadraticCurveTo(0, -hh * 1.12, hw * 0.72, -hh * 0.92);
      ctx.quadraticCurveTo(hw * 1.08, -hh * 0.45, hw * 0.96, hh * 0.22);
      ctx.quadraticCurveTo(hw * 0.88, hh * 1.0, hw * 0.36, hh * 0.98);
      ctx.quadraticCurveTo(-hw * 0.12, hh * 1.08, -hw * 0.62, hh * 0.94);
      ctx.quadraticCurveTo(-hw * 1.08, hh * 0.56, -hw * 0.96, -hh * 0.18);
      ctx.quadraticCurveTo(-hw * 1.04, -hh * 0.82, -hw * 0.72, -hh * 0.96);
      ctx.closePath();
    } else if (shape === 'pagoda_eaves') {
      // Flared upturned sweeping roof eaves!
      const flare = 12;
      ctx.moveTo(-hw - flare, -hh - 4);
      ctx.quadraticCurveTo(0, -hh + 10, hw + flare, -hh - 4);
      ctx.quadraticCurveTo(hw + 2, 0, hw + flare, hh + 6);
      ctx.quadraticCurveTo(0, hh - 4, -hw - flare, hh + 6);
      ctx.quadraticCurveTo(-hw - 2, 0, -hw - flare, -hh - 4);
      ctx.closePath();
    } else if (shape === 'arch_bridge') {
      // Gently bowed curved bridge deck!
      const bow = 8;
      ctx.moveTo(-hw, -hh + 4);
      ctx.quadraticCurveTo(0, -hh - bow, hw, -hh + 4);
      ctx.lineTo(hw, hh + 2);
      ctx.quadraticCurveTo(0, hh - bow * 0.6, -hw, hh + 2);
      ctx.closePath();
    } else {
      // Architectural chamfered terrace (NOT a plain rounded bubble box!)
      ctx.roundRect(-hw, -hh, hw * 2, hh * 2, 8);
    }
  }

  preload(paths: string[]): void {
    for (const p of paths) {
      if (this.images.has(p)) continue;
      const img = new Image();
      img.src = p;
      this.images.set(p, img);
    }
  }

  ensureMapLoaded(mapId: GameEngine['mapId']): void {
    const path = this.getMapArtPath(mapId);
    if (this.images.has(path)) return;
    const img = new Image();
    img.src = path;
    this.images.set(path, img);
  }

  private getImg(path?: string): HTMLImageElement | null {
    if (!path) return null;
    const img = this.images.get(path);
    return img && img.complete && img.naturalWidth > 0 ? img : null;
  }

  render(ctx: CanvasRenderingContext2D, engine: GameEngine, w: number, h: number, timeNow: number): void {
    const map = MAPS[engine.mapId];
    ctx.save();

    // Base rich pastel gradient backdrop
    const grad = ctx.createRadialGradient(w * 0.5, h * 0.35, 30, w * 0.5, h * 0.5, Math.max(w, h) * 0.85);
    grad.addColorStop(0, map.bgPrimary);
    grad.addColorStop(1, map.bgSecondary);
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);

    // Subtle camera shake
    const sx = engine.shake > 0.2 ? (Math.random() - 0.5) * engine.shake * 2 : 0;
    const sy = engine.shake > 0.2 ? (Math.random() - 0.5) * engine.shake * 2 : 0;

    ctx.save();
    ctx.translate(Math.round(w / 2 - engine.camX + sx), Math.round(h / 2 - engine.camY + sy));

    this.drawFloorPattern(ctx, engine, w, h, timeNow);
    this.drawWorldBounds(ctx, map.accent);
    this.drawProps(ctx, engine, timeNow);
    this.drawTelegraphs(ctx, engine, timeNow);
    this.drawPillarTelegraphs(ctx, engine, timeNow);
    if (engine.player.ultActiveAir) this.drawUltTargetRing(ctx, engine, timeNow);
    this.drawBossAltarTethers(ctx, engine, timeNow);
    this.drawShrines(ctx, engine, timeNow);
    this.drawPickups(ctx, engine, timeNow);

    // Tier-interleaved 2.5D painter's order so 1-, 2-, and 3-story joined buildings stack seamlessly!
    const isBehindTier = (x: number, y: number, z: number, tier: number): boolean =>
      engine.platforms.some(
        (pl) =>
          (pl.tier ?? 1) === tier &&
          z < pl.height - 6 &&
          y < pl.y + pl.h / 2 &&
          y > pl.y - pl.h / 2 - 24 &&
          x > pl.x - pl.w / 2 - 14 &&
          x < pl.x + pl.w / 2 + 14
      );
    const actorBucket = (x: number, y: number, z: number, climbing?: boolean): 0 | 1 | 2 | 3 => {
      if (z >= 136) return 3;
      if (z >= 86) return 2;
      if (z >= 36) return isBehindTier(x, y, z, 2) && !climbing ? 1 : 2;
      if (climbing) return 2;
      if (isBehindTier(x, y, z, 1)) return 0;
      if (isBehindTier(x, y, z, 2)) return 1;
      return 1;
    };

    const buckets: [
      Array<{ y: number; z: number; fn: () => void }>,
      Array<{ y: number; z: number; fn: () => void }>,
      Array<{ y: number; z: number; fn: () => void }>,
      Array<{ y: number; z: number; fn: () => void }>,
    ] = [[], [], [], []];

    for (const e of engine.enemies) {
      if (Math.abs(e.x - engine.camX) > w * 0.65 || Math.abs(e.y - engine.camY) > h * 0.65) continue;
      const b = actorBucket(e.x, e.y, e.z, Boolean(e.climbing || e.stackHostUid));
      buckets[b].push({ y: e.y, z: e.z, fn: () => this.drawEnemy(ctx, e, map.shadowColor, timeNow) });
    }
    for (const bEnt of engine.bosses) {
      const b = actorBucket(bEnt.x, bEnt.y, bEnt.z, Boolean(bEnt.climbing));
      buckets[b].push({ y: bEnt.y, z: bEnt.z, fn: () => this.drawBoss(ctx, bEnt, map.shadowColor, timeNow) });
    }
    for (const pil of engine.pillars) {
      if (Math.abs(pil.x - engine.camX) > w * 0.72 || Math.abs(pil.y - engine.camY) > h * 0.72) continue;
      buckets[1].push({ y: pil.y, z: 0, fn: () => this.drawPillar(ctx, pil, timeNow) });
    }
    const pBucket = engine.player.ultActiveAir
      ? 3
      : actorBucket(engine.player.x, engine.player.y, engine.player.z);
    buckets[pBucket].push({ y: engine.player.y, z: engine.player.z + 2, fn: () => this.drawPlayer(ctx, engine, map.shadowColor, timeNow) });

    const sortBucket = (arr: Array<{ y: number; z: number; fn: () => void }>) => {
      arr.sort((a, b) => (a.z !== b.z && Math.abs(a.y - b.y) < 18 ? a.z - b.z : a.y - b.y));
      for (const item of arr) item.fn();
    };

    sortBucket(buckets[0]);
    this.drawPlatformsByTier(ctx, engine, 1, timeNow);
    sortBucket(buckets[1]);
    this.drawPlatformsByTier(ctx, engine, 2, timeNow);
    sortBucket(buckets[2]);
    this.drawPlatformsByTier(ctx, engine, 3, timeNow);
    sortBucket(buckets[3]);

    this.drawOrbitingWeapons(ctx, engine, timeNow);
    this.drawProjectiles(ctx, engine, timeNow);
    this.drawArcs(ctx, engine);
    this.drawParticles(ctx, engine);
    this.drawFloatingTexts(ctx, engine);
    // Speech bubbles stay ABOVE floating damage numbers so DEV's roasts stay crystal clear!
    this.drawBossSpeechBubbles(ctx, engine, timeNow);

    ctx.restore();

    // Soft atmospheric vignette & dappled screen-space light so center pops!
    this.drawAtmosphere(ctx, engine, w, h, timeNow);

    // Inverse Mode (-ℤ) cool twilight tint filter!
    if (engine.save.modifiers?.inverse) {
      ctx.fillStyle = 'rgba(56, 26, 94, 0.22)';
      ctx.fillRect(0, 0, w, h);
    }

    // Combo Fever golden rim shimmer!
    if (engine.mode === 'playing' && engine.feverTier >= 1) {
      const fa = (engine.feverTier >= 3 ? 0.55 : engine.feverTier === 2 ? 0.36 : 0.2) * (0.75 + Math.sin(timeNow * 8) * 0.25);
      ctx.strokeStyle = engine.feverTier >= 3 ? `rgba(245, 158, 11, ${fa})` : `rgba(251, 191, 36, ${fa})`;
      ctx.lineWidth = engine.feverTier >= 3 ? 10 : 6;
      ctx.strokeRect(3, 3, w - 6, h - 6);
    }

    // Low-HP pulsing danger rim!
    if (engine.mode === 'playing' && engine.player.hp / engine.player.maxHp < 0.35) {
      const pulse = 0.14 + Math.sin(timeNow * 7) * 0.08;
      const vGrad = ctx.createRadialGradient(w / 2, h / 2, Math.min(w, h) * 0.28, w / 2, h / 2, Math.max(w, h) * 0.68);
      vGrad.addColorStop(0, 'rgba(225, 29, 72, 0)');
      vGrad.addColorStop(1, `rgba(225, 29, 72, ${pulse})`);
      ctx.fillStyle = vGrad;
      ctx.fillRect(0, 0, w, h);
    }

    // Cyclic Integer Wrap edge shimmer!
    if (engine.wrapPulseTimer > 0) {
      const a = Math.min(1, engine.wrapPulseTimer / 0.25) * 0.58;
      ctx.strokeStyle = `rgba(143, 108, 255, ${a})`;
      ctx.lineWidth = 10;
      ctx.strokeRect(5, 5, w - 10, h - 10);
    }

    // Off-screen edge arrows pointing toward Shrines & Bosses + Mini-Map Radar
    if (engine.mode === 'playing') {
      this.drawIndicators(ctx, engine, w, h);
      this.drawMiniMap(ctx, engine, w, h, timeNow);
    }

    // Full-screen impact flash (Static Shock / INT_MAX / Boss kill!)
    if (engine.screenFlash > 0.01) {
      ctx.fillStyle = engine.screenFlashColor;
      ctx.globalAlpha = Math.min(0.6, engine.screenFlash);
      ctx.fillRect(0, 0, w, h);
      ctx.globalAlpha = 1;
    }

    ctx.restore();
  }

  private getMapArtPath(mapId: GameEngine['mapId']): string {
    switch (mapId) {
      case 'bhs': return './assets/maps/bhs-map.jpg';
      case 'osho_garden': return './assets/maps/osho-map.jpg';
      case 'fc_road': return './assets/maps/fc-road-map.jpg';
      case 'streets_of_europe': return './assets/maps/europe-map.jpg';
      case 'phoenix_mall': return './assets/maps/phoenix-map.jpg';
    }
  }

  private drawFloorPattern(ctx: CanvasRenderingContext2D, engine: GameEngine, w: number, h: number, t: number): void {
    const mapArt = this.getImg(this.getMapArtPath(engine.mapId));
    if (!mapArt) this.ensureMapLoaded(engine.mapId);
    if (mapArt) {
      // Soft outer bleed beyond arena bounds so wide screens never show hard edges
      ctx.fillStyle = MAPS[engine.mapId].bgSecondary;
      ctx.fillRect(engine.camX - w * 0.75, engine.camY - h * 0.75, w * 1.5, h * 1.5);
      // Full illustrated pastel neighborhood painted seamlessly across the playable arena!
      ctx.drawImage(mapArt, -HALF_WORLD, -HALF_WORLD, WORLD_SIZE, WORLD_SIZE);
      // Subtle warm clarity veil so enemies, shrines, XP gems & projectiles pop without washing out the watercolor art!
      ctx.fillStyle = 'rgba(255, 250, 246, 0.07)';
      ctx.fillRect(-HALF_WORLD, -HALF_WORLD, WORLD_SIZE, WORLD_SIZE);
      if (engine.mapId === 'bhs') {
        this.drawBhsCenterPlaza(ctx, t);
      }
      return;
    }

    const map = MAPS[engine.mapId];
    const step = engine.mapId === 'phoenix_mall' ? 78 : engine.mapId === 'streets_of_europe' ? 72 : 66;
    const minX = Math.floor((engine.camX - w / 2 - step) / step) * step;
    const maxX = Math.ceil((engine.camX + w / 2 + step) / step) * step;
    const minY = Math.floor((engine.camY - h / 2 - step) / step) * step;
    const maxY = Math.ceil((engine.camY + h / 2 + step) / step) * step;

    if (engine.mapId === 'phoenix_mall') {
      // Glossy diagonal-lit checkerboard marble!
      for (let y = minY; y <= maxY; y += step) {
        for (let x = minX; x <= maxX; x += step) {
          const checker = (Math.floor(x / step) + Math.floor(y / step)) & 1;
          ctx.fillStyle = checker ? 'rgba(255,255,255,0.52)' : 'rgba(182,226,230,0.28)';
          ctx.fillRect(x, y, step, step);
          if (checker) {
            ctx.fillStyle = 'rgba(255,255,255,0.34)';
            ctx.beginPath();
            ctx.moveTo(x, y + step * 0.65);
            ctx.lineTo(x + step * 0.65, y);
            ctx.lineTo(x + step, y);
            ctx.lineTo(x + step, y + step * 0.35);
            ctx.lineTo(x + step * 0.35, y + step);
            ctx.lineTo(x, y + step);
            ctx.closePath();
            ctx.fill();
          }
        }
      }
    } else if (engine.mapId === 'streets_of_europe') {
      // Warm staggered cobblestone arches
      for (let y = minY; y <= maxY; y += step) {
        const off = (Math.floor(y / step) & 1) * (step * 0.5);
        for (let x = minX - step; x <= maxX; x += step) {
          const checker = (Math.floor(x / step) + Math.floor(y / step)) & 1;
          ctx.fillStyle = checker ? 'rgba(255, 244, 214, 0.38)' : 'rgba(245, 208, 150, 0.16)';
          ctx.beginPath();
          ctx.roundRect(x + off + 3, y + 3, step - 6, step - 6, 12);
          ctx.fill();
        }
      }
    } else if (engine.mapId === 'bhs') {
      // Soft evening terrace pavers + faint warm tile glint
      for (let y = minY; y <= maxY; y += step) {
        for (let x = minX; x <= maxX; x += step) {
          const checker = (Math.floor(x / step) + Math.floor(y / step)) & 1;
          ctx.fillStyle = checker ? 'rgba(255, 255, 255, 0.24)' : 'rgba(216, 180, 232, 0.12)';
          ctx.fillRect(x + 2, y + 2, step - 4, step - 4);
        }
      }
    }

    ctx.strokeStyle = map.gridLine;
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    for (let x = minX; x <= maxX; x += step) {
      ctx.moveTo(x, minY);
      ctx.lineTo(x, maxY);
    }
    for (let y = minY; y <= maxY; y += step) {
      ctx.moveTo(minX, y);
      ctx.lineTo(maxX, y);
    }
    ctx.stroke();

    // Subtle organic tufts / fallen petals / ambient floor storytelling
    for (let y = minY; y <= maxY; y += step * 2) {
      for (let x = minX; x <= maxX; x += step * 2) {
        const hash = Math.abs(Math.sin(x * 12.9898 + y * 78.233) * 43758.5453) % 1;
        if (hash < 0.24 && engine.mapId === 'osho_garden') {
          // Fallen bamboo leaves & moss pebbles
          ctx.fillStyle = 'rgba(101, 163, 13, 0.24)';
          ctx.save();
          ctx.translate(x + step * 0.5, y + step * 0.6);
          ctx.rotate(hash * 6.28);
          ctx.beginPath();
          ctx.ellipse(0, 0, 11, 3.5, 0, 0, Math.PI * 2);
          ctx.fill();
          ctx.restore();
        } else if (hash < 0.2 && engine.mapId === 'bhs') {
          // Soft bokeh reflection pools
          const g = ctx.createRadialGradient(x + step, y + step, 2, x + step, y + step, 28);
          g.addColorStop(0, 'rgba(255, 224, 140, 0.22)');
          g.addColorStop(1, 'rgba(255, 224, 140, 0)');
          ctx.fillStyle = g;
          ctx.beginPath();
          ctx.arc(x + step, y + step, 28, 0, Math.PI * 2);
          ctx.fill();
        }
      }
    }

    // Subtle deterministic ground doodles
    const glyphs =
      engine.mapId === 'fc_road'
        ? ['ℤ', 'Q.E.D.', 'mod n', '#अद्वितीय', 'e^(iπ)', 'PUNE']
        : engine.mapId === 'osho_garden'
        ? ['VEER', '🎋', 'MEOW', 'GHOP', '✿']
        : engine.mapId === 'streets_of_europe'
        ? ['🏮', '✦', '💛', '✧']
        : engine.mapId === 'bhs'
        ? ['METRO', '✦', '·', '✿']
        : ['✧', '⚡', '31'];
    ctx.font = '700 13px "Fredoka", sans-serif';
    ctx.textAlign = 'center';
    for (let y = minY; y <= maxY; y += step * 2) {
      for (let x = minX; x <= maxX; x += step * 2) {
        const hash = Math.abs(Math.sin(x * 12.9898 + y * 78.233) * 43758.5453) % 1;
        if (hash >= 0.72) {
          const gi = Math.floor(hash * 100) % glyphs.length;
          ctx.fillStyle =
            engine.mapId === 'fc_road'
              ? 'rgba(31,158,122,0.16)'
              : engine.mapId === 'osho_garden'
              ? 'rgba(77,124,15,0.15)'
              : engine.mapId === 'streets_of_europe'
              ? 'rgba(217,119,6,0.16)'
              : engine.mapId === 'bhs'
              ? 'rgba(255,111,156,0.16)'
              : 'rgba(22,109,120,0.12)';
          ctx.fillText(glyphs[gi]!, x + step, y + step + Math.sin(t + x * 0.01) * 2);
        }
      }
    }

    // World-space Pune map-inspired landmarks (kept soft & readable under combat!)
    this.drawMapLandmarks(ctx, engine.mapId, t);
  }

  private drawMapLandmarks(ctx: CanvasRenderingContext2D, mapId: GameEngine['mapId'], t: number): void {
    ctx.save();
    if (mapId === 'bhs') {
      // Elevated Pune Metro viaduct running diagonally across Balewadi High Street
      ctx.save();
      ctx.translate(-80, -140);
      ctx.rotate(-0.34);
      // Soft viaduct shadow
      ctx.fillStyle = 'rgba(76, 42, 108, 0.08)';
      ctx.fillRect(-1300, -10, 2600, 68);
      // Concrete deck rails
      ctx.fillStyle = 'rgba(233, 213, 255, 0.42)';
      ctx.strokeStyle = 'rgba(139, 92, 168, 0.28)';
      ctx.lineWidth = 3;
      ctx.fillRect(-1300, -34, 2600, 56);
      ctx.strokeRect(-1300, -34, 2600, 56);
      // Twin metro track lines + sleepers
      ctx.strokeStyle = 'rgba(126, 34, 206, 0.22)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(-1300, -18); ctx.lineTo(1300, -18);
      ctx.moveTo(-1300, 6); ctx.lineTo(1300, 6);
      ctx.stroke();
      // Animated pastel metro train gliding gently along the viaduct!
      const trainX = ((t * 115) % 2400) - 1200;
      ctx.fillStyle = 'rgba(255, 255, 255, 0.65)';
      ctx.strokeStyle = 'rgba(168, 85, 247, 0.45)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.roundRect(trainX, -28, 175, 42, 12);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = 'rgba(255, 111, 156, 0.42)';
      ctx.fillRect(trainX + 10, -18, 155, 6);
      // Metro station canopy
      ctx.fillStyle = 'rgba(196, 181, 253, 0.36)';
      ctx.strokeStyle = 'rgba(109, 40, 217, 0.3)';
      ctx.beginPath();
      ctx.roundRect(-340, -58, 220, 104, 18);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = 'rgba(109, 40, 217, 0.35)';
      ctx.font = '800 12px "Fredoka", sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('BALEWADI METRO', -230, -4);
      ctx.restore();
      this.drawDistrictBadge(ctx, -420, 320, 'WEST · BALEWADI HIGH ST', 'rgba(162, 28, 175, 0.24)');
    } else if (mapId === 'osho_garden') {
      // Winding reclaimed mossy stream flowing across Osho Teerth Park!
      ctx.save();
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      const drawStreamPath = () => {
        ctx.beginPath();
        for (let sx = -1250; sx <= 1250; sx += 90) {
          const sy = Math.sin(sx * 0.0032) * 210 - 110;
          if (sx === -1250) ctx.moveTo(sx, sy);
          else ctx.lineTo(sx, sy);
        }
      };
      // Mossy pebble bank
      drawStreamPath();
      ctx.strokeStyle = 'rgba(77, 124, 15, 0.2)';
      ctx.lineWidth = 112;
      ctx.stroke();
      // Deep emerald stream bed
      drawStreamPath();
      ctx.strokeStyle = 'rgba(21, 128, 61, 0.24)';
      ctx.lineWidth = 82;
      ctx.stroke();
      // Shimmering aqua surface ripples
      drawStreamPath();
      ctx.strokeStyle = 'rgba(110, 231, 183, 0.32)';
      ctx.lineWidth = 34;
      ctx.setLineDash([40, 32]);
      ctx.lineDashOffset = -t * 28;
      ctx.stroke();
      ctx.setLineDash([]);
      // Stepping stones across the stream
      for (const bx of [-340, 0, 380]) {
        const by = Math.sin(bx * 0.0032) * 210 - 110;
        for (let s = -2; s <= 2; s++) {
          ctx.fillStyle = 'rgba(214, 211, 209, 0.65)';
          ctx.strokeStyle = 'rgba(54, 83, 20, 0.28)';
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.ellipse(bx + (s % 2) * 6, by + s * 22, 19, 11, s * 0.12, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();
        }
      }
      ctx.restore();
      this.drawDistrictBadge(ctx, 290, 290, 'KP · OSHO TEERTH PARK', 'rgba(63, 98, 20, 0.26)');
    } else if (mapId === 'fc_road') {
      // Tree-lined FC Road boulevard with rain-slicked reflection sheen & banyan shade!
      ctx.save();
      ctx.translate(0, 60);
      ctx.rotate(-0.14);
      // Soft wet asphalt road strip
      ctx.fillStyle = 'rgba(51, 65, 85, 0.11)';
      ctx.fillRect(-1300, -108, 2600, 216);
      // Dashed lane dividers
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.5)';
      ctx.lineWidth = 4;
      ctx.setLineDash([36, 30]);
      ctx.beginPath();
      ctx.moveTo(-1300, 0); ctx.lineTo(1300, 0);
      ctx.stroke();
      ctx.setLineDash([]);
      // Rain puddle neon-pastel reflections
      for (const px of [-520, -140, 240, 620]) {
        const pg = ctx.createRadialGradient(px, 38, 6, px, 38, 62);
        pg.addColorStop(0, px % 4 === 0 ? 'rgba(244, 114, 182, 0.14)' : 'rgba(56, 189, 248, 0.15)');
        pg.addColorStop(1, 'rgba(255, 255, 255, 0)');
        ctx.fillStyle = pg;
        ctx.beginPath();
        ctx.ellipse(px, 38, 68, 26, 0, 0, Math.PI * 2);
        ctx.fill();
      }
      // Sidewalk curbs & banyan canopy shadows
      for (let tx = -900; tx <= 900; tx += 220) {
        ctx.fillStyle = 'rgba(22, 101, 52, 0.11)';
        ctx.beginPath();
        ctx.arc(tx, -142, 64, 0, Math.PI * 2);
        ctx.arc(tx + 90, 148, 58, 0, Math.PI * 2);
        ctx.fill();
      }
      // #अद्वितीय PUNE landmark sign plate along sidewalk
      ctx.fillStyle = 'rgba(15, 23, 42, 0.16)';
      ctx.beginPath();
      ctx.roundRect(-84, -158, 168, 34, 10);
      ctx.fill();
      ctx.fillStyle = 'rgba(190, 24, 93, 0.42)';
      ctx.font = '800 13px "Fredoka", sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('#अद्वितीय  PUNE', 0, -137);
      ctx.restore();
      this.drawDistrictBadge(ctx, -380, -290, 'CENTRAL · FC ROAD', 'rgba(15, 118, 110, 0.28)');
    } else if (mapId === 'streets_of_europe') {
      // Ornamental courtyard fountain plaza with concentric water rings!
      ctx.save();
      ctx.translate(0, -240);
      ctx.fillStyle = 'rgba(245, 158, 11, 0.11)';
      ctx.beginPath(); ctx.arc(0, 0, 185, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = 'rgba(180, 83, 9, 0.22)';
      ctx.lineWidth = 4;
      ctx.beginPath(); ctx.arc(0, 0, 162, 0, Math.PI * 2); ctx.stroke();
      ctx.fillStyle = 'rgba(56, 189, 248, 0.22)';
      ctx.strokeStyle = 'rgba(146, 64, 14, 0.3)';
      ctx.lineWidth = 6;
      ctx.beginPath(); ctx.arc(0, 0, 84, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      // Animated fountain ripples
      const r1 = 22 + ((t * 28) % 52);
      const r2 = 22 + ((t * 28 + 26) % 52);
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.52)';
      ctx.lineWidth = 2.5;
      ctx.beginPath(); ctx.arc(0, 0, r1, 0, Math.PI * 2); ctx.stroke();
      ctx.beginPath(); ctx.arc(0, 0, r2, 0, Math.PI * 2); ctx.stroke();
      ctx.fillStyle = 'rgba(255, 247, 237, 0.72)';
      ctx.beginPath(); ctx.arc(0, 0, 18, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      ctx.restore();
      this.drawDistrictBadge(ctx, 340, 220, 'PLAZA · STREETS OF EUROPE', 'rgba(180, 83, 9, 0.26)');
    } else if (mapId === 'phoenix_mall') {
      // Sweeping diagonal atrium skylight sunbeams & Liberty Square marble medallion!
      ctx.save();
      ctx.translate(0, 0);
      // Central atrium medallion ring
      ctx.strokeStyle = 'rgba(22, 109, 120, 0.22)';
      ctx.lineWidth = 5;
      ctx.beginPath(); ctx.arc(0, 0, 175, 0, Math.PI * 2); ctx.stroke();
      ctx.strokeStyle = 'rgba(251, 191, 36, 0.26)';
      ctx.lineWidth = 3;
      ctx.setLineDash([16, 12]);
      ctx.beginPath(); ctx.arc(0, 0, 148, 0, Math.PI * 2); ctx.stroke();
      ctx.setLineDash([]);
      // Soft skylight glass beam stripes drifting subtly
      ctx.rotate(-0.55);
      for (let bx = -900; bx <= 900; bx += 310) {
        const shift = Math.sin(t * 0.25 + bx * 0.01) * 18;
        ctx.fillStyle = 'rgba(255, 255, 255, 0.2)';
        ctx.fillRect(bx + shift, -1100, 96, 2200);
      }
      ctx.restore();
      this.drawDistrictBadge(ctx, -350, -320, 'EAST · VIMAN NAGAR ATRIUM', 'rgba(22, 109, 120, 0.26)');
    }
    ctx.restore();
  }

  private drawBhsCenterPlaza(ctx: CanvasRenderingContext2D, t: number): void {
    // Harmonious pastel watercolor cobblestone medallion so BHS spawn (0,0) feels rich like Europe & Phoenix!
    ctx.save();
    ctx.translate(0, 0);
    // Warm sunlit radial base glow
    const bg = ctx.createRadialGradient(0, 0, 18, 0, 0, 290);
    bg.addColorStop(0, 'rgba(243, 224, 248, 0.34)');
    bg.addColorStop(0.55, 'rgba(254, 235, 222, 0.22)');
    bg.addColorStop(1, 'rgba(254, 235, 222, 0)');
    ctx.fillStyle = bg;
    ctx.beginPath();
    ctx.arc(0, 0, 290, 0, Math.PI * 2);
    ctx.fill();

    // Outer scalloped stone ring + radiating cobblestone bricks
    const outerR = 232;
    ctx.strokeStyle = 'rgba(139, 92, 146, 0.28)';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(0, 0, outerR, 0, Math.PI * 2);
    ctx.stroke();

    ctx.strokeStyle = 'rgba(139, 92, 146, 0.16)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(0, 0, outerR - 18, 0, Math.PI * 2);
    ctx.stroke();

    for (let i = 0; i < 24; i++) {
      const a = (i / 24) * Math.PI * 2;
      ctx.strokeStyle = 'rgba(139, 92, 146, 0.18)';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(Math.cos(a) * (outerR - 18), Math.sin(a) * (outerR - 18));
      ctx.lineTo(Math.cos(a) * outerR, Math.sin(a) * outerR);
      ctx.stroke();
    }

    // Inner muted lavender-rose compass star ring
    ctx.fillStyle = 'rgba(255, 250, 246, 0.28)';
    ctx.strokeStyle = 'rgba(168, 120, 178, 0.26)';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.arc(0, 0, 118, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    ctx.setLineDash([10, 8]);
    ctx.strokeStyle = 'rgba(244, 114, 182, 0.28)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(0, 0, 102, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);

    // 8-point subtle pastel pavement compass petals
    ctx.fillStyle = 'rgba(216, 180, 232, 0.24)';
    ctx.strokeStyle = 'rgba(139, 92, 146, 0.2)';
    ctx.lineWidth = 1.5;
    for (let i = 0; i < 8; i++) {
      ctx.save();
      ctx.rotate((i / 8) * Math.PI * 2);
      ctx.beginPath();
      ctx.moveTo(0, -18);
      ctx.quadraticCurveTo(15, -52, 0, i % 2 === 0 ? -96 : -74);
      ctx.quadraticCurveTo(-15, -52, 0, -18);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    }

    // Center warm dot
    ctx.fillStyle = 'rgba(251, 191, 36, 0.26)';
    ctx.beginPath();
    ctx.arc(0, 0, 22, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Soft twinkling café-plaza fairy light bokeh points around the outer ring
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2 + 0.13;
      const lx = Math.cos(a) * (outerR + 20);
      const ly = Math.sin(a) * (outerR + 20);
      const pulse = 0.22 + 0.12 * Math.sin(t * 2.1 + i * 1.4);
      ctx.fillStyle = i % 2 === 0 ? `rgba(251, 191, 36, ${pulse})` : `rgba(244, 114, 182, ${pulse * 0.9})`;
      ctx.beginPath();
      ctx.arc(lx, ly, 6, 0, Math.PI * 2);
      ctx.fill();
    }

    // Subtle arched district lettering painted straight onto the pavers
    ctx.fillStyle = 'rgba(107, 68, 116, 0.34)';
    ctx.font = '700 11px "Fredoka", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('BALEWADI HIGH ST · PUNE', 0, 152);
    ctx.fillText('✦  BANER  ✦', 0, -152);
    ctx.restore();
  }

  private drawDistrictBadge(ctx: CanvasRenderingContext2D, x: number, y: number, label: string, color: string): void {
    ctx.save();
    ctx.translate(x, y);
    ctx.strokeStyle = color;
    ctx.fillStyle = color;
    ctx.lineWidth = 2;
    ctx.beginPath(); ctx.arc(0, 0, 18, 0, Math.PI * 2); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(0, -14); ctx.lineTo(4, 0); ctx.lineTo(0, 14); ctx.lineTo(-4, 0); ctx.closePath(); ctx.fill();
    ctx.font = '800 11px "Fredoka", sans-serif';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText(label, 26, 0);
    ctx.restore();
  }

  private drawWorldBounds(ctx: CanvasRenderingContext2D, accent: string): void {
    ctx.save();
    ctx.strokeStyle = this.ink;
    ctx.lineWidth = 14;
    ctx.globalAlpha = 0.25;
    ctx.strokeRect(-HALF_WORLD, -HALF_WORLD, WORLD_SIZE, WORLD_SIZE);
    ctx.globalAlpha = 1;
    ctx.strokeStyle = accent;
    ctx.lineWidth = 7;
    ctx.setLineDash([20, 12]);
    ctx.strokeRect(-HALF_WORLD, -HALF_WORLD, WORLD_SIZE, WORLD_SIZE);
    ctx.restore();
  }

  private drawProps(ctx: CanvasRenderingContext2D, engine: GameEngine, t: number): void {
    for (const pr of engine.props) {
      if (Math.abs(pr.x - engine.camX) > engine.viewW * 0.72 || Math.abs(pr.y - engine.camY) > engine.viewH * 0.72) continue;
      ctx.save();
      ctx.translate(pr.x, pr.y);
      if (pr.kind === 'jump_pad') {
        const cd = pr.cooldown ?? 0;
        const maxCd = pr.maxCooldown ?? 2.8;
        const recharging = cd > 0;
        const pulse = recharging ? 0.94 : 1 + Math.sin(t * 5 + pr.uid) * 0.06;
        ctx.scale(pulse, pulse);
        // Outer glow ring
        ctx.fillStyle = pr.color;
        ctx.globalAlpha = recharging ? 0.08 : 0.22;
        ctx.beginPath();
        ctx.arc(0, 0, pr.radius * 1.28, 0, Math.PI * 2);
        ctx.fill();
        ctx.globalAlpha = recharging ? 0.56 : 1;
        // 3D base rim
        ctx.fillStyle = 'rgba(36,20,48,0.28)';
        ctx.beginPath();
        ctx.ellipse(0, 7, pr.radius, pr.radius * 0.85, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = recharging ? '#cbd5e1' : pr.color;
        ctx.strokeStyle = this.ink;
        ctx.lineWidth = 3.2;
        ctx.beginPath();
        ctx.arc(0, 0, pr.radius, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        if (recharging) {
          // Crisp recharge arc showing when pad is bouncy again!
          const pct = 1 - Math.min(1, cd / maxCd);
          ctx.globalAlpha = 1;
          ctx.strokeStyle = pr.color;
          ctx.lineWidth = 4.5;
          ctx.beginPath();
          ctx.arc(0, 0, pr.radius - 5, -Math.PI / 2, -Math.PI / 2 + pct * Math.PI * 2);
          ctx.stroke();
        } else {
          // Gloss arc + double bounce chevron
          ctx.strokeStyle = 'rgba(255,255,255,0.65)';
          ctx.lineWidth = 3;
          ctx.beginPath();
          ctx.arc(0, 0, pr.radius - 7, Math.PI * 1.15, Math.PI * 1.75);
          ctx.stroke();
          const lift = Math.sin(t * 8 + pr.uid) * 2.5;
          ctx.strokeStyle = '#ffffff';
          ctx.lineWidth = 3.2;
          ctx.lineCap = 'round';
          ctx.lineJoin = 'round';
          ctx.beginPath();
          ctx.moveTo(-9, 6 + lift);
          ctx.lineTo(0, -4 + lift);
          ctx.lineTo(9, 6 + lift);
          ctx.moveTo(-6, -2 + lift);
          ctx.lineTo(0, -10 + lift);
          ctx.lineTo(6, -2 + lift);
          ctx.stroke();
        }
        ctx.globalAlpha = 1;
      } else if (pr.kind === 'static_rug') {
        const g = ctx.createLinearGradient(-pr.w / 2, -pr.h / 2, pr.w / 2, pr.h / 2);
        g.addColorStop(0, 'rgba(23, 102, 112, 0.28)');
        g.addColorStop(1, 'rgba(34, 211, 238, 0.16)');
        ctx.fillStyle = g;
        ctx.strokeStyle = '#176670';
        ctx.lineWidth = 3;
        ctx.setLineDash([8, 5]);
        ctx.beginPath();
        ctx.roundRect(-pr.w / 2, -pr.h / 2, pr.w, pr.h, 16);
        ctx.fill();
        ctx.stroke();
        ctx.setLineDash([]);
        // Tiny rug fringe ticks
        ctx.strokeStyle = '#176670';
        ctx.lineWidth = 2;
        for (let fx = -pr.h / 2 + 12; fx <= pr.h / 2 - 12; fx += 12) {
          ctx.beginPath();
          ctx.moveTo(-pr.w / 2, fx);
          ctx.lineTo(-pr.w / 2 - 6, fx);
          ctx.moveTo(pr.w / 2, fx);
          ctx.lineTo(pr.w / 2 + 6, fx);
          ctx.stroke();
        }
        ctx.fillStyle = '#0e7490';
        ctx.font = '800 11px "Fredoka", sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText('⚡ STATIC RUG', 0, 4);
      } else if (pr.kind === 'chalk_fog') {
        ctx.fillStyle = 'rgba(255, 255, 255, 0.56)';
        ctx.beginPath();
        ctx.arc(-20, 0, pr.radius * 0.6, 0, Math.PI * 2);
        ctx.arc(20, -6, pr.radius * 0.55, 0, Math.PI * 2);
        ctx.arc(0, 14, pr.radius * 0.5, 0, Math.PI * 2);
        ctx.fill();
      } else if (pr.kind === 'escalator') {
        ctx.rotate(Math.atan2(pr.dirY ?? 0, pr.dirX ?? 1));
        ctx.fillStyle = 'rgba(14, 116, 144, 0.16)';
        ctx.beginPath();
        ctx.roundRect(-pr.w / 2, -pr.h / 2 + 5, pr.w, pr.h, 11);
        ctx.fill();
        ctx.fillStyle = 'rgba(103, 232, 249, 0.4)';
        ctx.strokeStyle = '#0e7490';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.roundRect(-pr.w / 2, -pr.h / 2, pr.w, pr.h, 11);
        ctx.fill();
        ctx.stroke();
        const shift = ((t * 64) % 28) - 14;
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 3.2;
        for (let cx = -42; cx <= 42; cx += 28) {
          ctx.beginPath();
          ctx.moveTo(cx + shift - 8, -12);
          ctx.lineTo(cx + shift + 6, 0);
          ctx.lineTo(cx + shift - 8, 12);
          ctx.stroke();
        }
      } else if (pr.kind === 'nali_mist') {
        const w1 = Math.sin(t * 2 + pr.uid) * 4;
        ctx.fillStyle = 'rgba(132, 204, 22, 0.19)';
        ctx.beginPath();
        ctx.arc(-22 + w1, 0, pr.radius * 0.58, 0, Math.PI * 2);
        ctx.arc(22 - w1, -4, pr.radius * 0.52, 0, Math.PI * 2);
        ctx.arc(0, 12, pr.radius * 0.48, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = 'rgba(101, 163, 13, 0.65)';
        ctx.lineWidth = 2;
        ctx.setLineDash([7, 6]);
        ctx.beginPath();
        ctx.ellipse(0, 2, pr.radius * 0.96, pr.radius * 0.72, 0, 0, Math.PI * 2);
        ctx.stroke();
        ctx.setLineDash([]);
        ctx.fillStyle = '#3f6212';
        ctx.font = '800 10px "Fredoka", sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText('~ nali mist (+HAPPY)', 0, 5);
      } else if (pr.kind === 'bamboo_pillar') {
        ctx.fillStyle = 'rgba(36, 54, 14, 0.22)';
        ctx.beginPath();
        ctx.ellipse(0, 11, pr.radius * 1.05, pr.radius * 0.55, 0, 0, Math.PI * 2);
        ctx.fill();
        const bg = ctx.createLinearGradient(-14, 0, 14, 0);
        bg.addColorStop(0, '#eab308');
        bg.addColorStop(0.45, '#fef08a');
        bg.addColorStop(1, '#ca8a04');
        ctx.fillStyle = bg;
        ctx.strokeStyle = this.ink;
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.roundRect(-14, -38, 28, 50, 8);
        ctx.fill();
        ctx.stroke();
        ctx.strokeStyle = '#a16207';
        ctx.lineWidth = 2.2;
        ctx.beginPath();
        ctx.moveTo(-14, -20); ctx.lineTo(14, -20);
        ctx.moveTo(-14, -4); ctx.lineTo(14, -4);
        ctx.stroke();
        // Cute bamboo leaf sprig popping out top-right!
        ctx.fillStyle = '#65a30d';
        ctx.beginPath();
        ctx.ellipse(16, -34, 10, 4, -0.5, 0, Math.PI * 2);
        ctx.ellipse(14, -26, 8, 3.2, 0.35, 0, Math.PI * 2);
        ctx.fill();
        if (pr.uid % 3 === 0) {
          ctx.fillStyle = '#713f12';
          ctx.font = '800 8px "Fredoka", sans-serif';
          ctx.textAlign = 'center';
          ctx.fillText('VEER', 0, -25);
        }
      } else if (pr.kind === 'lantern_glow') {
        const g = ctx.createRadialGradient(0, 0, 8, 0, 0, pr.radius);
        g.addColorStop(0, 'rgba(251, 191, 36, 0.42)');
        g.addColorStop(1, 'rgba(251, 191, 36, 0)');
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(0, 0, pr.radius, 0, Math.PI * 2);
        ctx.fill();
        ctx.font = '20px sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText('🏮', 0, Math.sin(t * 2 + pr.uid) * 4);
      } else if (pr.kind === 'zebra_strip') {
        ctx.fillStyle = 'rgba(51, 65, 85, 0.14)';
        ctx.beginPath();
        ctx.roundRect(-pr.w / 2, -pr.h / 2, pr.w, pr.h, 8);
        ctx.fill();
        ctx.fillStyle = 'rgba(255, 255, 255, 0.62)';
        for (let sx = -pr.w / 2 + 12; sx < pr.w / 2 - 12; sx += 28) {
          ctx.beginPath();
          ctx.roundRect(sx, -pr.h / 2 + 6, 13, pr.h - 12, 3);
          ctx.fill();
        }
      } else if (pr.kind === 'speed_breaker') {
        ctx.fillStyle = 'rgba(36,20,48,0.14)';
        ctx.beginPath();
        ctx.roundRect(-pr.w / 2, -pr.h / 2 + 4, pr.w, pr.h, 10);
        ctx.fill();
        ctx.fillStyle = pr.color;
        ctx.globalAlpha = 0.88;
        ctx.strokeStyle = 'rgba(36,20,48,0.72)';
        ctx.lineWidth = 2.2;
        ctx.beginPath();
        ctx.roundRect(-pr.w / 2, -pr.h / 2, pr.w, pr.h, 10);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = 'rgba(255,255,255,0.82)';
        for (let sx = -pr.w / 2 + 14; sx < pr.w / 2 - 14; sx += 26) {
          ctx.beginPath();
          ctx.roundRect(sx, -pr.h / 2 + 5, 11, pr.h - 10, 3);
          ctx.fill();
        }
        ctx.globalAlpha = 1;
      } else {
        // Cozy painted planter / courtyard bench block that harmonizes with watercolor maps!
        ctx.fillStyle = 'rgba(54, 34, 62, 0.16)';
        ctx.beginPath();
        ctx.roundRect(-pr.w / 2 + 2, -pr.h / 2 + 6, pr.w, pr.h, 13);
        ctx.fill();
        ctx.fillStyle = pr.color;
        ctx.strokeStyle = 'rgba(36, 20, 48, 0.72)';
        ctx.lineWidth = 2.6;
        ctx.beginPath();
        ctx.roundRect(-pr.w / 2, -pr.h / 2, pr.w, pr.h, 13);
        ctx.fill();
        ctx.stroke();
        // Inner soil/cushion inset + subtle leaf tufts
        ctx.fillStyle = 'rgba(255, 250, 244, 0.42)';
        ctx.beginPath();
        ctx.roundRect(-pr.w / 2 + 6, -pr.h / 2 + 6, pr.w - 12, pr.h - 12, 8);
        ctx.fill();
        ctx.fillStyle = 'rgba(134, 197, 118, 0.72)';
        const rx = Math.max(8, pr.w * 0.19);
        const ry = Math.max(7, pr.h * 0.22);
        ctx.beginPath();
        ctx.arc(-pr.w * 0.2, 0, rx, 0, Math.PI * 2);
        ctx.arc(pr.w * 0.18, -2, ry, 0, Math.PI * 2);
        ctx.arc(0, 4, Math.min(rx, ry) * 0.9, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = 'rgba(255, 255, 255, 0.45)';
        ctx.beginPath();
        ctx.arc(-pr.w * 0.22, -3, rx * 0.38, 0, Math.PI * 2);
        ctx.arc(pr.w * 0.15, -5, ry * 0.38, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }
  }

  private drawPlatformsByTier(ctx: CanvasRenderingContext2D, engine: GameEngine, tier: 1 | 2 | 3, t: number): void {
    this.ensurePatterns(ctx);
    const sorted = engine.platforms
      .filter((p) => (p.tier ?? 1) === tier)
      .sort((a, b) => a.y + a.h / 2 - (b.y + b.h / 2));

    for (const pl of sorted) {
      if (
        Math.abs(pl.x - engine.camX) > engine.viewW * 0.8 + pl.w / 2 ||
        Math.abs(pl.y - engine.camY) > engine.viewH * 0.8 + pl.h / 2 + pl.height
      ) continue;

      const hw = pl.w / 2;
      const hh = pl.h / 2;
      const baseZ = pl.baseZ ?? 0;
      const topZ = pl.height;
      const wallH = Math.max(20, topZ - baseZ);
      const style = pl.style ?? 'cafe_awning';
      const shape = pl.shape ?? (style === 'bridge' ? 'arch_bridge' : 'rect');
      const texKey = pl.texture ?? (style === 'bamboo_deck' ? 'wood_planks' : style === 'brick_veranda' ? 'terracotta_brick' : style === 'glass_atrium' ? 'glass_grid' : 'cobble_paver');
      const texPat = this.patterns.get(texKey) ?? null;
      const awning = pl.awningColor ?? '#ff7aa8';
      const isTier3 = tier === 3;
      const playerOnThis =
        Math.abs(engine.player.groundZ - topZ) < 6 &&
        Math.abs(engine.player.x - pl.x) <= hw + 4 &&
        Math.abs(engine.player.y - pl.y) <= hh + 4;

      ctx.save();
      ctx.translate(pl.x, pl.y);

      // 1) Soft organic ground cast shadow matching the TRUE silhouette!
      ctx.save();
      ctx.translate(7, 10 - baseZ);
      ctx.fillStyle = baseZ > 0 ? 'rgba(54, 34, 48, 0.16)' : 'rgba(48, 36, 52, 0.2)';
      this.tracePlatformShape(ctx, shape, hw + 2, hh + 2);
      ctx.fill();
      ctx.restore();

      // 2) TRUE SHAPE-MATCHING 3D EXTRUDED WALL FACE (from -baseZ up to -topZ!)
      const wallTopY = hh - topZ;
      const wallBotY = hh - baseZ;
      const wallGrad = ctx.createLinearGradient(-hw, wallTopY, hw, wallBotY);
      wallGrad.addColorStop(0, pl.sideColor);
      wallGrad.addColorStop(1, 'rgba(62, 42, 58, 0.82)');

      ctx.save();
      ctx.beginPath();
      if (shape === 'circle' || shape === 'organic_slab') {
        // Curved cylindrical / boulder extrusion wrapping seamlessly from deck equator down!
        ctx.ellipse(0, -topZ, hw, hh, 0, 0, Math.PI, false);
        ctx.lineTo(-hw, -baseZ);
        ctx.ellipse(0, -baseZ, hw, hh, 0, Math.PI, 0, true);
        ctx.closePath();
      } else if (shape === 'octagon') {
        const cx = Math.min(hw * 0.42, 34);
        const cy = Math.min(hh * 0.42, 30);
        ctx.moveTo(-hw, hh - cy - topZ);
        ctx.lineTo(-hw + cx, hh - topZ);
        ctx.lineTo(hw - cx, hh - topZ);
        ctx.lineTo(hw, hh - cy - topZ);
        ctx.lineTo(hw, hh - cy - baseZ);
        ctx.lineTo(hw - cx, hh - baseZ);
        ctx.lineTo(-hw + cx, hh - baseZ);
        ctx.lineTo(-hw, hh - cy - baseZ);
        ctx.closePath();
      } else if (shape === 'diamond') {
        const dx = Math.min(hw * 0.34, 28);
        const dy = Math.min(hh * 0.34, 24);
        ctx.moveTo(-hw, -dy * 0.35 - topZ);
        ctx.lineTo(-hw + dx * 0.2, hh - dy * 0.3 - topZ);
        ctx.lineTo(-hw + dx, hh - topZ);
        ctx.lineTo(hw - dx, hh - topZ);
        ctx.lineTo(hw - dx * 0.2, hh - dy * 0.3 - topZ);
        ctx.lineTo(hw, -dy * 0.35 - topZ);
        ctx.lineTo(hw, -dy * 0.35 - baseZ);
        ctx.lineTo(hw - dx * 0.2, hh - dy * 0.3 - baseZ);
        ctx.lineTo(hw - dx, hh - baseZ);
        ctx.lineTo(-hw + dx, hh - baseZ);
        ctx.lineTo(-hw + dx * 0.2, hh - dy * 0.3 - baseZ);
        ctx.lineTo(-hw, -dy * 0.35 - baseZ);
        ctx.closePath();
      } else if (shape === 'arch_bridge') {
        ctx.moveTo(-hw, wallTopY - 2);
        ctx.quadraticCurveTo(0, wallTopY - 12, hw, wallTopY - 2);
        ctx.lineTo(hw, wallBotY + 2);
        ctx.lineTo(-hw, wallBotY + 2);
        ctx.closePath();
      } else {
        ctx.roundRect(-hw, wallTopY - 6, pl.w, wallH + 8, [0, 0, 10, 10]);
      }

      ctx.fillStyle = wallGrad;
      ctx.fill();
      ctx.save();
      ctx.clip();

      // Overlay tactile material pattern lightly across vertical wall!
      if (texPat) {
        ctx.globalAlpha = texKey === 'wood_planks' || texKey === 'terracotta_brick' ? 0.42 : 0.26;
        ctx.fillStyle = texPat;
        ctx.fillRect(-hw - 12, wallTopY - hh, pl.w + 24, hh * 2 + wallH + 16);
        ctx.globalAlpha = 1;
      }

      // Directional 3-face shading (left lit, right gently cooled!)
      ctx.fillStyle = 'rgba(255, 248, 232, 0.16)';
      ctx.fillRect(-hw - 4, wallTopY - 12, pl.w * 0.38, wallH + hh + 12);
      ctx.fillStyle = 'rgba(42, 24, 48, 0.18)';
      ctx.fillRect(hw * 0.32, wallTopY - 12, pl.w * 0.72, wallH + hh + 12);

      // Unique wall cutout architecture!
      if (shape === 'arch_bridge') {
        const spans = Math.max(3, Math.floor(pl.w / 92));
        const spanW = pl.w / spans;
        for (let i = 0; i < spans; i++) {
          const ax = -hw + i * spanW + spanW / 2;
          const ar = Math.min(28, spanW * 0.34);
          ctx.fillStyle = 'rgba(255, 249, 238, 0.46)';
          ctx.strokeStyle = this.terrainInk;
          ctx.lineWidth = 1.8;
          ctx.beginPath();
          ctx.arc(ax, wallBotY + 2, ar, Math.PI, 0);
          ctx.closePath();
          ctx.fill();
          ctx.stroke();
        }
      } else if (style === 'bamboo_deck') {
        ctx.strokeStyle = 'rgba(254, 240, 138, 0.46)';
        ctx.lineWidth = 2.6;
        for (let bx = -hw + 14; bx < hw - 10; bx += 14) {
          ctx.beginPath(); ctx.moveTo(bx, wallTopY - hh * 0.2); ctx.lineTo(bx, wallBotY + 8); ctx.stroke();
        }
        ctx.strokeStyle = 'rgba(77, 124, 15, 0.4)';
        ctx.lineWidth = 2;
        ctx.beginPath(); ctx.moveTo(-hw + 4, wallTopY + wallH * 0.48); ctx.lineTo(hw - 4, wallTopY + wallH * 0.48); ctx.stroke();
      } else if (style === 'brick_veranda') {
        const doorCount = Math.max(2, Math.floor(pl.w / 98));
        for (let i = 0; i < doorCount; i++) {
          const dx = -hw + ((i + 0.5) / doorCount) * pl.w;
          ctx.fillStyle = 'rgba(62, 34, 24, 0.46)';
          ctx.strokeStyle = 'rgba(255, 237, 213, 0.6)';
          ctx.lineWidth = 1.8;
          ctx.beginPath(); ctx.roundRect(dx - 13, wallBotY - 28, 26, 28, [13, 13, 0, 0]); ctx.fill(); ctx.stroke();
        }
      } else if (style === 'glass_atrium') {
        const winCount = Math.max(2, Math.floor(pl.w / 72));
        for (let i = 0; i < winCount; i++) {
          const wx = -hw + ((i + 0.5) / winCount) * pl.w;
          ctx.fillStyle = 'rgba(207, 250, 254, 0.52)';
          ctx.strokeStyle = 'rgba(14, 116, 144, 0.45)';
          ctx.lineWidth = 1.6;
          ctx.beginPath(); ctx.roundRect(wx - 17, wallTopY + 8, 34, Math.max(15, wallH - 18), 4); ctx.fill(); ctx.stroke();
          ctx.fillStyle = 'rgba(255, 255, 255, 0.48)';
          ctx.fillRect(wx - 12, wallTopY + 11, 6, Math.max(9, wallH - 24));
        }
      } else if (shape !== 'organic_slab') {
        const winCount = Math.max(2, Math.floor(pl.w / 82));
        for (let i = 0; i < winCount; i++) {
          const wx = -hw + ((i + 0.5) / winCount) * pl.w;
          ctx.fillStyle = style === 'step_tower' ? 'rgba(253, 224, 71, 0.55)' : 'rgba(254, 243, 199, 0.52)';
          ctx.strokeStyle = 'rgba(66, 42, 60, 0.36)';
          ctx.lineWidth = 1.6;
          ctx.beginPath(); ctx.roundRect(wx - 10, wallTopY + 10, 20, Math.max(14, Math.min(26, wallH - 18)), [10, 10, 3, 3]); ctx.fill(); ctx.stroke();
        }
      }

      // Soft ambient-occlusion shadow band directly beneath overhanging eaves!
      ctx.fillStyle = 'rgba(42, 24, 38, 0.22)';
      ctx.fillRect(-hw - 12, wallTopY - hh * 0.2, pl.w + 24, 10);

      ctx.restore();
      ctx.strokeStyle = this.terrainInk;
      ctx.lineWidth = 2.4;
      ctx.stroke();
      ctx.restore();

      // Organic hanging moss tufts drooping over stone slab lips!
      if (texKey === 'moss_stone') {
        ctx.fillStyle = 'rgba(116, 158, 72, 0.72)';
        for (let m = -hw * 0.65; m <= hw * 0.65; m += 38) {
          ctx.beginPath();
          ctx.ellipse(m + Math.sin(m) * 4, hh - topZ + 3, 11, 5, 0, 0, Math.PI * 2);
          ctx.fill();
        }
      }

      // Warm hanging glowing paper lanterns beneath pagoda eaves!
      if (shape === 'pagoda_eaves') {
        for (const lx of [-hw + 8, hw - 8]) {
          const swing = Math.sin(t * 2.4 + lx) * 2.2;
          ctx.strokeStyle = this.terrainInk;
          ctx.lineWidth = 1.4;
          ctx.beginPath(); ctx.moveTo(lx, hh - topZ + 2); ctx.lineTo(lx + swing, hh - topZ + 14); ctx.stroke();
          ctx.fillStyle = '#fef08a';
          ctx.beginPath(); ctx.arc(lx + swing, hh - topZ + 17, 5, 0, Math.PI * 2); ctx.fill();
          ctx.strokeStyle = '#d97706'; ctx.lineWidth = 1.2; ctx.stroke();
        }
      }

      // 3) MATERIAL-MATCHED CONNECTED STAIRCASE (-topZ cleanly down to -rampFromZ!)
      const rampLen = pl.rampLen ?? 46;
      const rampBaseZ = pl.rampFromZ ?? baseZ;
      if (pl.rampSide === 'south') {
        const cx = pl.rampOffsetX ?? 0;
        const rw = pl.rampWidth ?? pl.w * 0.52;
        const sTopY = hh - topZ;
        const sBotY = hh + rampLen - rampBaseZ;
        const sh = Math.max(24, sBotY - sTopY);

        ctx.save();
        ctx.beginPath();
        ctx.roundRect(cx - rw / 2, sTopY, rw, sh, [3, 3, 7, 7]);
        ctx.fillStyle = pl.topColor;
        ctx.fill();
        ctx.save();
        ctx.clip();
        if (texPat) {
          ctx.globalAlpha = 0.55;
          ctx.fillStyle = texPat;
          ctx.fillRect(cx - rw / 2, sTopY, rw, sh);
          ctx.globalAlpha = 1;
        }
        // Subtle gradient shading from lit top step to grounded bottom step
        const rg = ctx.createLinearGradient(0, sTopY, 0, sBotY);
        rg.addColorStop(0, 'rgba(255,255,255,0.22)');
        rg.addColorStop(1, 'rgba(42,24,48,0.24)');
        ctx.fillStyle = rg;
        ctx.fillRect(cx - rw / 2, sTopY, rw, sh);

        // Distinct stair treads matching material!
        const treadGap = texKey === 'moss_stone' ? 14 : 10;
        for (let sy = sTopY + treadGap; sy < sBotY - 5; sy += treadGap) {
          ctx.strokeStyle = texKey === 'wood_planks' ? 'rgba(92, 54, 28, 0.5)' : 'rgba(66, 42, 60, 0.36)';
          ctx.lineWidth = texKey === 'moss_stone' ? 2.2 : 1.6;
          ctx.beginPath();
          ctx.moveTo(cx - rw / 2 + 5, sy);
          ctx.lineTo(cx + rw / 2 - 5, sy);
          ctx.stroke();
          ctx.strokeStyle = 'rgba(255, 255, 255, 0.65)';
          ctx.lineWidth = 1.4;
          ctx.beginPath();
          ctx.moveTo(cx - rw / 2 + 6, sy + 1.8);
          ctx.lineTo(cx + rw / 2 - 6, sy + 1.8);
          ctx.stroke();
        }
        ctx.restore();
        ctx.strokeStyle = this.terrainInk;
        ctx.lineWidth = 2.2;
        ctx.stroke();

        // Side stair stringer handrails!
        const railCol = texKey === 'veined_marble' || texKey === 'glass_grid' ? '#eab308' : texKey === 'wood_planks' ? '#8c5a33' : pl.sideColor;
        ctx.fillStyle = railCol;
        ctx.fillRect(cx - rw / 2 - 3, sTopY, 6, sh + 2);
        ctx.fillRect(cx + rw / 2 - 3, sTopY, 6, sh + 2);
        ctx.strokeStyle = this.terrainInk;
        ctx.lineWidth = 1.6;
        ctx.strokeRect(cx - rw / 2 - 3, sTopY, 6, sh + 2);
        ctx.strokeRect(cx + rw / 2 - 3, sTopY, 6, sh + 2);
        ctx.restore();
      }

      // 4) TEXTURED TOP WALKABLE DECK shifted UP by -topZ!
      ctx.save();
      ctx.translate(0, -topZ);
      this.tracePlatformShape(ctx, shape, hw, hh);
      ctx.fillStyle = pl.topColor;
      ctx.fill();

      ctx.save();
      ctx.clip();
      // Paint the rich cached watercolor material texture across the deck!
      if (texPat) {
        ctx.globalAlpha = texKey === 'glass_grid' ? 0.85 : 0.72;
        ctx.fillStyle = texPat;
        ctx.fillRect(-hw - 16, -hh - 16, pl.w + 32, pl.h + 32);
        ctx.globalAlpha = 1;
      }

      // Soft warm sunlit wash from top-left for cohesive Ghibli lighting!
      const topLight = ctx.createLinearGradient(-hw, -hh, hw, hh);
      topLight.addColorStop(0, 'rgba(255, 252, 240, 0.28)');
      topLight.addColorStop(0.55, 'rgba(255, 255, 255, 0)');
      topLight.addColorStop(1, 'rgba(62, 42, 60, 0.12)');
      ctx.fillStyle = topLight;
      ctx.fillRect(-hw - 16, -hh - 16, pl.w + 32, pl.h + 32);

      // Unique miniature rooftop architectural storytelling details!
      if (style === 'cafe_awning' && shape !== 'pagoda_eaves') {
        const stripes = Math.max(6, Math.floor(pl.w / 24));
        const sw = (pl.w - 14) / stripes;
        for (let i = 0; i < stripes; i++) {
          ctx.fillStyle = i % 2 === 0 ? awning : '#fff9f2';
          ctx.beginPath();
          ctx.roundRect(-hw + 7 + i * sw, -hh, sw + 0.6, 20, [0, 0, 9, 9]);
          ctx.fill();
        }
        for (const ux of [-hw + 32, hw - 32]) {
          if (pl.w < 160 && ux > 0) continue;
          ctx.fillStyle = 'rgba(42,24,38,0.16)';
          ctx.beginPath(); ctx.arc(ux + 2, -hh + 44, 13, 0, Math.PI * 2); ctx.fill();
          ctx.fillStyle = awning;
          ctx.beginPath(); ctx.arc(ux, -hh + 42, 13, 0, Math.PI * 2); ctx.fill();
          ctx.strokeStyle = 'rgba(255,255,255,0.8)';
          ctx.lineWidth = 1.6;
          for (let sp = 0; sp < 6; sp++) {
            const a = (sp / 6) * Math.PI * 2;
            ctx.beginPath(); ctx.moveTo(ux, -hh + 42); ctx.lineTo(ux + Math.cos(a) * 12, -hh + 42 + Math.sin(a) * 12); ctx.stroke();
          }
        }
      } else if (shape === 'pagoda_eaves') {
        // Curved rooftop ridge spine + warm finial!
        ctx.strokeStyle = 'rgba(255, 244, 214, 0.72)';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.moveTo(-hw + 12, -hh + 12); ctx.lineTo(0, -hh * 0.25); ctx.lineTo(hw - 12, -hh + 12);
        ctx.stroke();
      } else if (style === 'step_tower') {
        // Ornate brass compass-star mosaic centerpiece!
        const mr = Math.min(hw, hh) * 0.62;
        ctx.strokeStyle = 'rgba(217, 119, 6, 0.5)';
        ctx.lineWidth = 2.4;
        ctx.beginPath(); ctx.arc(0, -2, mr, 0, Math.PI * 2); ctx.stroke();
        ctx.fillStyle = 'rgba(251, 191, 36, 0.28)';
        for (let i = 0; i < 8; i++) {
          ctx.save();
          ctx.translate(0, -2);
          ctx.rotate((i / 8) * Math.PI * 2);
          ctx.beginPath(); ctx.moveTo(0, -3); ctx.lineTo(5, -mr * 0.5); ctx.lineTo(0, -mr * 0.92); ctx.lineTo(-5, -mr * 0.5); ctx.closePath();
          ctx.fill();
          ctx.restore();
        }
      } else if (shape === 'arch_bridge') {
        // Dashed runner + glowing fairy-light railing posts!
        ctx.strokeStyle = awning;
        ctx.globalAlpha = 0.4;
        ctx.lineWidth = 2.8;
        ctx.setLineDash([12, 9]);
        ctx.beginPath(); ctx.moveTo(-hw + 18, 0); ctx.lineTo(hw - 18, 0); ctx.stroke();
        ctx.setLineDash([]);
        ctx.globalAlpha = 1;
        for (let px = -hw + 28; px <= hw - 28; px += 66) {
          ctx.fillStyle = 'rgba(253, 224, 71, 0.9)';
          ctx.strokeStyle = this.terrainInk; ctx.lineWidth = 1.4;
          ctx.beginPath(); ctx.arc(px, -hh + 6, 4.5, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
        }
      } else if (style === 'bamboo_deck') {
        // Glowing corner lanterns on warm timber
        for (const lx of [-hw + 16, hw - 16]) {
          for (const ly of [-hh + 16, hh - 16]) {
            ctx.fillStyle = 'rgba(251, 191, 36, 0.72)';
            ctx.strokeStyle = 'rgba(120, 70, 28, 0.6)'; ctx.lineWidth = 1.2;
            ctx.beginPath(); ctx.arc(lx, ly, 5.2, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
          }
        }
      } else if (style === 'brick_veranda') {
        // Potted fern clusters tucked in upper corners!
        for (const fx of [-hw + 18, hw - 18]) {
          ctx.fillStyle = 'rgba(154, 82, 54, 0.85)';
          ctx.beginPath(); ctx.arc(fx, -hh + 18, 10, 0, Math.PI * 2); ctx.fill();
          ctx.fillStyle = 'rgba(101, 163, 13, 0.82)';
          ctx.beginPath();
          ctx.arc(fx - 3, -hh + 16, 6, 0, Math.PI * 2);
          ctx.arc(fx + 4, -hh + 19, 5.5, 0, Math.PI * 2);
          ctx.fill();
        }
      } else if (style === 'sky_terrace') {
        // Wooden pergola beams + warm string lights!
        ctx.fillStyle = 'rgba(138, 92, 62, 0.24)';
        for (let px = -hw + 18; px < hw - 16; px += 22) ctx.fillRect(px, -hh + 9, 7, 22);
        for (let i = 0; i < 6; i++) {
          const lx = -hw + 18 + (i / 5) * (pl.w - 36);
          ctx.fillStyle = `rgba(251, 191, 36, ${0.55 + Math.sin(t * 3 + i) * 0.25})`;
          ctx.beginPath(); ctx.arc(lx, -hh + 8, 4.5, 0, Math.PI * 2); ctx.fill();
        }
      }
      ctx.restore();

      // Deck border stroke (soft warm watercolor ink; glowing gold when holding High Ground!)
      this.tracePlatformShape(ctx, shape, hw, hh);
      ctx.strokeStyle = playerOnThis || isTier3 ? '#f59e0b' : this.terrainInk;
      ctx.lineWidth = playerOnThis ? 4 : isTier3 ? 3.2 : 2.3;
      ctx.stroke();

      // Crisp inner highlight cornice lip
      ctx.save();
      ctx.scale((pl.w - 10) / pl.w, (pl.h - 10) / pl.h);
      this.tracePlatformShape(ctx, shape, hw, hh);
      ctx.strokeStyle = playerOnThis ? `rgba(251, 191, 36, ${0.62 + Math.sin(t * 7) * 0.2})` : 'rgba(255, 255, 255, 0.56)';
      ctx.lineWidth = 2;
      ctx.stroke();
      ctx.restore();

      // Subtle corner plaque badge so labels stay crisp, unclipped, and tactile!
      const compact = pl.w < 170;
      const bonusTxt = isTier3 ? (compact ? '+55% ★' : '+55% DMG ★') : compact ? '+35% ▲' : '+35% DMG';
      const badge = playerOnThis ? `${compact ? 'HIGH' : 'HIGH GROUND'} ${bonusTxt}` : pl.label ?? 'HIGH ▲';
      const badgeY = isTier3 ? -hh + 15 : shape === 'circle' || shape === 'octagon' ? -hh + 18 : hh - 15;
      const badgeX = pl.rampSide === 'south' && pl.rampOffsetX !== undefined && !isTier3 && shape === 'rect' ? -pl.rampOffsetX * 0.48 : 0;
      ctx.font = '800 9.5px "Fredoka", sans-serif';
      const bw = ctx.measureText(badge).width + 12;
      ctx.fillStyle = playerOnThis || isTier3 ? 'rgba(254, 243, 199, 0.92)' : 'rgba(255, 252, 246, 0.78)';
      ctx.strokeStyle = playerOnThis || isTier3 ? 'rgba(217, 119, 6, 0.75)' : 'rgba(66, 42, 60, 0.28)';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.roundRect(badgeX - bw / 2, badgeY - 7.5, bw, 15, 7);
      ctx.fill();
      ctx.stroke();
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = playerOnThis || isTier3 ? '#b45309' : 'rgba(66, 42, 60, 0.78)';
      ctx.fillText(badge, badgeX, badgeY + 0.5);

      ctx.restore();
      ctx.restore();
    }
  }

  private drawPillarTelegraphs(ctx: CanvasRenderingContext2D, engine: GameEngine, t: number): void {
    for (const pil of engine.pillars) {
      if (pil.state !== 'falling') continue;
      const pct = 1 - Math.max(0, pil.fallTimer / pil.fallDuration);
      ctx.save();
      ctx.translate(pil.x, pil.y);
      ctx.rotate(pil.fallAngle);
      ctx.fillStyle = `rgba(225, 29, 72, ${0.14 + pct * 0.28})`;
      ctx.strokeStyle = '#e11d48';
      ctx.lineWidth = 3;
      ctx.setLineDash([8, 6]);
      ctx.lineDashOffset = -t * 36;
      ctx.beginPath();
      ctx.roundRect(0, -48, pil.fallLength, 96, 12);
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    }
  }

  private drawPillar(ctx: CanvasRenderingContext2D, pil: GameEngine['pillars'][number], t: number): void {
    ctx.save();
    ctx.translate(pil.x, pil.y);
    const wobX = pil.wobble > 0 ? Math.sin(t * 48) * 4 * (pil.wobble / 0.28) : 0;
    const hpPct = Math.max(0, pil.hp / pil.maxHp);

    if (pil.state === 'broken') {
      const a = Math.max(0, pil.fadeTimer / 0.7);
      ctx.globalAlpha = a;
      ctx.rotate(pil.fallAngle);
      ctx.fillStyle = pil.color;
      ctx.strokeStyle = this.ink;
      ctx.lineWidth = 2.4;
      for (let i = 0; i < 4; i++) {
        ctx.beginPath();
        ctx.roundRect(22 + i * 32, (i % 2 === 0 ? -12 : 4), 22, 18, 5);
        ctx.fill();
        ctx.stroke();
      }
      ctx.restore();
      return;
    }

    // Cast ground shadow
    ctx.fillStyle = 'rgba(36, 20, 48, 0.2)';
    ctx.beginPath();
    ctx.ellipse(4, 10, pil.radius * 1.15, pil.radius * 0.56, 0, 0, Math.PI * 2);
    ctx.fill();

    if (pil.state === 'falling') {
      const pFall = 1 - Math.max(0, pil.fallTimer / pil.fallDuration);
      ctx.rotate(pil.fallAngle);
      const drawLen = pil.fallLength * (0.45 + pFall * 0.5);
      ctx.fillStyle = pil.color;
      ctx.strokeStyle = this.ink;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.roundRect(0, -pil.radius * 1.15, drawLen, pil.radius * 2.3, 10);
      ctx.fill();
      ctx.stroke();
      ctx.restore();
      return;
    }

    ctx.translate(wobX, 0);
    const colW = pil.radius * 1.9;
    const colH = pil.height;
    // Sculpted wider pedestal base!
    ctx.fillStyle = pil.accentColor;
    ctx.strokeStyle = this.terrainInk;
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.roundRect(-colW * 0.62, -6, colW * 1.24, 16, 6);
    ctx.fill();
    ctx.stroke();

    // Tall fluted 3D column shaft with left-lit / right-shaded gradient!
    const shGrad = ctx.createLinearGradient(-colW / 2, 0, colW / 2, 0);
    shGrad.addColorStop(0, pil.flash > 0 ? '#ffffff' : pil.capColor);
    shGrad.addColorStop(0.55, pil.flash > 0 ? '#ffffff' : pil.color);
    shGrad.addColorStop(1, pil.flash > 0 ? '#ffffff' : pil.accentColor);
    ctx.fillStyle = shGrad;
    ctx.strokeStyle = hpPct < 0.35 ? '#e11d48' : this.terrainInk;
    ctx.lineWidth = hpPct < 0.35 ? 3 : 2.3;
    ctx.beginPath();
    ctx.roundRect(-colW / 2, -colH + 10, colW, colH - 12, 4);
    ctx.fill();
    ctx.stroke();

    // Vertical architectural fluting ridges + carved collar bands!
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.42)';
    ctx.lineWidth = 1.6;
    for (const fx of [-colW * 0.25, 0, colW * 0.25]) {
      ctx.beginPath(); ctx.moveTo(fx, -colH + 18); ctx.lineTo(fx, -12); ctx.stroke();
    }
    ctx.fillStyle = pil.accentColor;
    ctx.globalAlpha = 0.45;
    ctx.fillRect(-colW / 2 + 1, -colH * 0.56, colW - 2, 7);
    ctx.fillRect(-colW / 2 + 1, -colH * 0.32, colW - 2, 5);
    ctx.globalAlpha = 1;

    // Ornate flared overhanging capital crown!
    ctx.fillStyle = pil.flash > 0 ? '#fff' : pil.capColor;
    ctx.strokeStyle = this.terrainInk;
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.roundRect(-colW * 0.62, -colH + 2, colW * 1.24, 12, 5);
    ctx.fill();
    ctx.stroke();
    ctx.beginPath();
    ctx.ellipse(0, -colH + 3, colW * 0.56, pil.radius * 0.42, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Cracks worsen as HP drops!
    if (hpPct < 0.85) {
      ctx.strokeStyle = hpPct < 0.35 ? '#e11d48' : '#475569';
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.moveTo(-4, -colH * 0.7);
      ctx.lineTo(5, -colH * 0.52);
      ctx.lineTo(-2, -colH * 0.34);
      if (hpPct < 0.48) {
        ctx.moveTo(6, -colH * 0.52);
        ctx.lineTo(13, -colH * 0.4);
        ctx.moveTo(-3, -colH * 0.34);
        ctx.lineTo(-12, -colH * 0.18);
      }
      ctx.stroke();
    }

    // Mini hit bar when damaged
    if (hpPct < 0.99) {
      ctx.fillStyle = 'rgba(36, 20, 48, 0.7)';
      ctx.fillRect(-20, -colH - 12, 40, 6);
      ctx.fillStyle = hpPct < 0.35 ? '#fb7185' : '#fbbf24';
      ctx.fillRect(-19, -colH - 11, 38 * hpPct, 4);
    }

    ctx.restore();
  }

  private drawUltTargetRing(ctx: CanvasRenderingContext2D, engine: GameEngine, t: number): void {
    const p = engine.player;
    ctx.save();
    ctx.translate(p.x, p.y - p.groundZ);
    const pulse = 1 + Math.sin(t * 18) * 0.05;
    ctx.fillStyle = 'rgba(251, 191, 36, 0.16)';
    ctx.strokeStyle = '#f59e0b';
    ctx.lineWidth = 4;
    ctx.setLineDash([12, 8]);
    ctx.lineDashOffset = -t * 48;
    ctx.beginPath();
    ctx.arc(0, 0, 265 * pulse, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.strokeStyle = '#ff4d8d';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(0, 0, 42, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }

  private drawTelegraphs(ctx: CanvasRenderingContext2D, engine: GameEngine, t: number): void {
    for (const tz of engine.telegraphs) {
      const pct = 1 - Math.max(0, tz.timer / tz.duration);
      ctx.save();
      if (tz.kind === 'circle') {
        ctx.fillStyle = tz.color;
        ctx.globalAlpha = 0.14 + pct * 0.22;
        ctx.beginPath();
        ctx.arc(tz.x, tz.y, tz.radius, 0, Math.PI * 2);
        ctx.fill();
        ctx.globalAlpha = 0.92;
        ctx.strokeStyle = tz.color;
        ctx.lineWidth = 3.5;
        ctx.setLineDash([8, 6]);
        ctx.lineDashOffset = -t * 32;
        ctx.beginPath();
        ctx.arc(tz.x, tz.y, tz.radius, 0, Math.PI * 2);
        ctx.stroke();
        ctx.setLineDash([]);
        // Closing danger ring
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.arc(tz.x, tz.y, Math.max(4, tz.radius * pct), 0, Math.PI * 2);
        ctx.stroke();
      } else if (tz.kind === 'line' && tz.x2 !== undefined && tz.y2 !== undefined) {
        ctx.strokeStyle = tz.color;
        ctx.globalAlpha = 0.22 + pct * 0.58;
        ctx.lineWidth = tz.radius * 1.4;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(tz.x, tz.y);
        ctx.lineTo(tz.x2, tz.y2);
        ctx.stroke();
      }
      ctx.restore();
    }
  }

  private getAltarIcon(label: string): string {
    return label === 'CARDIO'
      ? '🏋'
      : label === 'LIGHT'
      ? '🏮'
      : label === 'GRADE'
      ? '📝'
      : label === 'ℤ-PROOF'
      ? 'ℤ'
      : label === 'WRAP'
      ? '🎆'
      : '🔇';
  }

  private drawShrines(ctx: CanvasRenderingContext2D, engine: GameEngine, t: number): void {
    const iconMap = {
      charge: '✨',
      greed: '💎',
      curse: '🔔',
      anvil: '🔨',
      hot_choc: '🍫',
      tiffin_pod: '🍱',
      boss_portal: '🌀',
    };
    for (const s of engine.shrines) {
      if (s.used) continue;
      if (Math.abs(s.x - engine.camX) > engine.viewW * 0.72 || Math.abs(s.y - engine.camY) > engine.viewH * 0.72) continue;
      ctx.save();
      ctx.translate(s.x, s.y);

      const g = ctx.createRadialGradient(0, 0, 8, 0, 0, s.radius * 1.15);
      g.addColorStop(0, `${s.color}44`);
      g.addColorStop(1, `${s.color}00`);
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(0, 0, s.radius * 1.15, 0, Math.PI * 2);
      ctx.fill();

      ctx.strokeStyle = s.color;
      ctx.lineWidth = 4;
      ctx.setLineDash([10, 7]);
      ctx.beginPath();
      ctx.arc(0, 0, s.radius, t * 0.7, t * 0.7 + Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);

      if (s.progress > 0) {
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 8;
        ctx.beginPath();
        ctx.arc(0, 0, s.radius - 4, -Math.PI / 2, -Math.PI / 2 + s.progress * Math.PI * 2);
        ctx.stroke();
        ctx.strokeStyle = s.color;
        ctx.lineWidth = 4.5;
        ctx.beginPath();
        ctx.arc(0, 0, s.radius - 4, -Math.PI / 2, -Math.PI / 2 + s.progress * Math.PI * 2);
        ctx.stroke();
      }

      const bob = Math.sin(s.bob) * 5;
      ctx.fillStyle = 'rgba(36,20,48,0.22)';
      ctx.beginPath();
      ctx.ellipse(0, 12, 18, 8, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#ffffff';
      ctx.strokeStyle = this.ink;
      ctx.lineWidth = 3.2;
      ctx.beginPath();
      ctx.arc(0, -10 + bob, 21, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      ctx.font = '20px sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(s.isBossAltar ? this.getAltarIcon(s.label) : iconMap[s.kind], 0, -9 + bob);

      ctx.font = '800 10px "Nunito", sans-serif';
      const tw = ctx.measureText(s.label).width + 14;
      ctx.fillStyle = this.ink;
      ctx.beginPath();
      ctx.roundRect(-tw / 2, 16, tw, 18, 9);
      ctx.fill();
      ctx.fillStyle = '#ffffff';
      ctx.fillText(s.label, 0, 25.5);

      ctx.restore();
    }
  }

  private drawBossAltarTethers(ctx: CanvasRenderingContext2D, engine: GameEngine, t: number): void {
    for (const s of engine.shrines) {
      if (s.used || !s.isBossAltar || !s.bossUid) continue;
      const boss = engine.bosses.find((b) => b.uid === s.bossUid);
      if (!boss) continue;
      ctx.save();
      ctx.strokeStyle = BOSSES[boss.id].color;
      ctx.globalAlpha = 0.55;
      ctx.lineWidth = 3.5;
      ctx.setLineDash([8, 8]);
      ctx.lineDashOffset = -t * 42;
      ctx.beginPath();
      ctx.moveTo(s.x, s.y);
      ctx.lineTo(boss.x, boss.y);
      ctx.stroke();
      ctx.restore();
    }
  }

  private drawPickups(ctx: CanvasRenderingContext2D, engine: GameEngine, t: number): void {
    for (const pk of engine.pickups) {
      if (Math.abs(pk.x - engine.camX) > engine.viewW * 0.62 || Math.abs(pk.y - engine.camY) > engine.viewH * 0.62) continue;
      ctx.save();
      const bob = Math.sin(pk.bob) * 3;
      ctx.translate(pk.x, pk.y);
      ctx.fillStyle = 'rgba(36,20,48,0.18)';
      ctx.beginPath();
      ctx.ellipse(0, 5, pk.kind === 'chest' ? 16 : 6, 3.5, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.translate(0, -pk.z - bob);

      if (pk.kind === 'xp') {
        const big = pk.value >= 25;
        const r = big ? 10 : 7.5;
        ctx.fillStyle = pk.color;
        ctx.strokeStyle = this.ink;
        ctx.lineWidth = big ? 2.4 : 1.9;
        ctx.beginPath();
        ctx.moveTo(0, -r);
        ctx.lineTo(r * 0.85, 0);
        ctx.lineTo(0, r);
        ctx.lineTo(-r * 0.85, 0);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        // Facet sparkle
        ctx.fillStyle = 'rgba(255,255,255,0.65)';
        ctx.beginPath();
        ctx.moveTo(0, -r + 2);
        ctx.lineTo(r * 0.35, -1);
        ctx.lineTo(0, 0);
        ctx.lineTo(-r * 0.35, -1);
        ctx.closePath();
        ctx.fill();
      } else if (pk.kind === 'coin') {
        const big = pk.value >= 12;
        const r = big ? 9.5 : 7.2;
        ctx.fillStyle = big ? '#f59e0b' : '#fde047';
        ctx.strokeStyle = this.ink;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(0, 0, r, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = 'rgba(255,255,255,0.55)';
        ctx.beginPath();
        ctx.arc(-r * 0.25, -r * 0.28, r * 0.28, 0, Math.PI * 2);
        ctx.fill();
      } else if (pk.kind === 'heart') {
        ctx.font = '17px sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText('💗', 0, 0);
      } else if (pk.kind === 'chest') {
        const g = ctx.createRadialGradient(0, -1, 4, 0, -1, 28);
        g.addColorStop(0, 'rgba(251, 191, 36, 0.52)');
        g.addColorStop(1, 'rgba(251, 191, 36, 0)');
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(0, -1, 28, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = 'rgba(251, 191, 36, 0.8)';
        ctx.lineWidth = 2.8;
        ctx.beginPath();
        ctx.arc(0, -1, 20 + Math.sin(t * 6) * 4, 0, Math.PI * 2);
        ctx.stroke();
        const s = 1 + Math.sin(t * 7) * 0.08;
        ctx.scale(s, s);
        ctx.fillStyle = '#fbbf24';
        ctx.strokeStyle = this.ink;
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.roundRect(-14, -12, 28, 22, 6);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = '#ff6f9c';
        ctx.fillRect(-14, -4, 28, 6);
        ctx.fillStyle = '#fff';
        ctx.strokeStyle = this.ink;
        ctx.lineWidth = 1.5;
        ctx.fillRect(-4.5, -5.5, 9, 9);
        ctx.strokeRect(-4.5, -5.5, 9, 9);
      }
      ctx.restore();
    }
  }

  private drawPlayer(ctx: CanvasRenderingContext2D, engine: GameEngine, shadowColor: string, t: number): void {
    const p = engine.player;
    ctx.save();
    ctx.translate(p.x, p.y);

    const shScale = Math.max(0.42, 1 - Math.max(0, p.z - p.groundZ) / 260);
    ctx.save();
    ctx.translate(0, -p.groundZ);
    ctx.fillStyle = shadowColor;
    ctx.beginPath();
    ctx.ellipse(0, 8, p.radius * 1.2 * shScale, p.radius * 0.65 * shScale, 0, 0, Math.PI * 2);
    ctx.fill();
    if (p.highGround) {
      ctx.strokeStyle = `rgba(245, 158, 11, ${0.58 + Math.sin(t * 8) * 0.2})`;
      ctx.lineWidth = 2.8;
      ctx.setLineDash([6, 5]);
      ctx.beginPath();
      ctx.ellipse(0, 6, p.radius * 1.55, p.radius * 0.85, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);
    }
    ctx.restore();

    // Soft hero focus glow so she always reads cleanly inside chaotic swarms!
    const hg = ctx.createRadialGradient(0, -p.z - 10, 4, 0, -p.z - 10, 38);
    hg.addColorStop(0, 'rgba(255,255,255,0.48)');
    hg.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = hg;
    ctx.beginPath();
    ctx.arc(0, -p.z - 10, 38, 0, Math.PI * 2);
    ctx.fill();

    if (p.staticCharge >= 70) {
      ctx.strokeStyle = p.staticCharge >= 100 ? '#06b6d4' : 'rgba(6,182,212,0.58)';
      ctx.lineWidth = p.staticCharge >= 100 ? 4.2 : 2.5;
      ctx.beginPath();
      ctx.arc(0, -p.z - 8, p.radius + 10 + Math.sin(t * 16) * 3, 0, Math.PI * 2);
      ctx.stroke();
      // Animated mini static arcs crackling right around her!
      ctx.strokeStyle = '#a5f3fc';
      ctx.lineWidth = 2;
      for (let i = 0; i < (p.staticCharge >= 100 ? 4 : 2); i++) {
        const a = t * 8 + i * (Math.PI / 2);
        const r0 = p.radius + 6;
        const r1 = p.radius + 18 + Math.sin(t * 32 + i) * 4;
        ctx.beginPath();
        ctx.moveTo(Math.cos(a) * r0, -p.z - 8 + Math.sin(a) * r0);
        ctx.lineTo(Math.cos(a + 0.18) * (r0 + 7), -p.z - 8 + Math.sin(a + 0.18) * (r0 + 7));
        ctx.lineTo(Math.cos(a + 0.08) * r1, -p.z - 8 + Math.sin(a + 0.08) * r1);
        ctx.stroke();
      }
    }

    if ((p.relics.mandala_blessing ?? 0) > 0) {
      ctx.save();
      ctx.globalAlpha = 0.34;
      ctx.rotate(t * 0.5);
      const mand = this.getImg('./assets/cutouts/painting-mandala.jpg');
      if (mand) {
        ctx.beginPath();
        ctx.arc(0, 0, 34, 0, Math.PI * 2);
        ctx.clip();
        ctx.drawImage(mand, -34, -34, 68, 68);
      }
      ctx.restore();
    }

    if (p.hasHoldMyHand) {
      const hx = Math.cos(t * 3.1) * 40;
      const hy = Math.sin(t * 3.1) * 24 - p.z - 16;
      ctx.strokeStyle = '#fb7185';
      ctx.lineWidth = 3.2;
      ctx.beginPath();
      ctx.moveTo(0, -p.z - 14);
      ctx.lineTo(hx, hy);
      ctx.stroke();
      ctx.font = '18px sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('⚡', hx, hy);
      ctx.fillText('💗', hx + 1, hy - 10);
    }

    ctx.translate(0, -p.z);
    const moving = Math.hypot(p.vx, p.vy) > 25;
    const bounce = moving && p.z < 2 ? Math.abs(Math.sin(t * 13)) * 4.5 : 0;
    ctx.translate(0, -bounce);
    ctx.scale(1 / Math.sqrt(p.squash), p.squash);

    if (p.invulnTimer > 0 && Math.floor(t * 18) % 2 === 0 && p.dashTimer <= 0) {
      ctx.globalAlpha = 0.55;
    }

    const step = moving ? Math.sin(t * 13) * 5.5 : 0;
    ctx.fillStyle = '#334155';
    ctx.beginPath();
    ctx.ellipse(-7, 6 + step, 6, 4.2, 0, 0, Math.PI * 2);
    ctx.ellipse(7, 6 - step, 6, 4.2, 0, 0, Math.PI * 2);
    ctx.fill();

    // Body — actual Teal Knit Polo cutout when owned!
    const hasPolo = (p.relics.teal_polo ?? 0) > 0;
    const poloImg = hasPolo ? this.getImg('./assets/cutouts/teal-polo.png') : null;
    if (poloImg) {
      ctx.drawImage(poloImg, -21, -20, 42, 35);
    } else {
      ctx.fillStyle =
        p.flashTimer > 0
          ? '#fff'
          : engine.save.selectedHero === 'yellow_dress'
          ? '#fde047'
          : engine.save.selectedHero === 'rocket_hero'
          ? '#f87171'
          : engine.save.selectedHero === 'mikasa_sprinter'
          ? '#fecdd3'
          : engine.save.selectedHero === 'scooter_queen'
          ? '#5eead4'
          : '#8fd3a8';
      ctx.strokeStyle = this.ink;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.roundRect(-14, -14, 28, 22, 10);
      ctx.fill();
      ctx.stroke();
    }

    // Flowing maroon Mikasa Scarf around hero's neck when owned!
    if ((p.relics.mikasa_scarf ?? 0) > 0) {
      const wave = Math.sin(t * 8) * 5.5;
      ctx.fillStyle = '#9f1239';
      ctx.strokeStyle = this.ink;
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.roundRect(-14, -13, 28, 8.5, 4);
      ctx.fill();
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(-10, -8);
      ctx.quadraticCurveTo(-24, -2 + wave, -28, 9 + wave);
      ctx.lineTo(-20, 12 + wave);
      ctx.quadraticCurveTo(-16, 0 + wave, -5, -7);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    }

    // Head — cute chibi wavy dark hair + round glasses + glossy lens sheen!
    ctx.fillStyle = '#fde2cb';
    ctx.strokeStyle = this.ink;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(0, -22, 15.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#21152c';
    ctx.beginPath();
    ctx.arc(0, -25, 16.5, Math.PI * 0.96, Math.PI * 2.04);
    ctx.quadraticCurveTo(18.5, -16, 13.5, -10);
    ctx.quadraticCurveTo(10, -20, 6, -24);
    ctx.quadraticCurveTo(-2, -28, -9, -22);
    ctx.quadraticCurveTo(-12.5, -16, -15.5, -10);
    ctx.quadraticCurveTo(-19.5, -16, -15.5, -24);
    ctx.fill();
    // Hair rim highlight
    ctx.strokeStyle = 'rgba(255, 224, 240, 0.35)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(0, -26, 13, Math.PI * 1.2, Math.PI * 1.75);
    ctx.stroke();

    // Round glasses + lens gleam
    ctx.strokeStyle = '#5c4338';
    ctx.lineWidth = 1.7;
    ctx.beginPath();
    ctx.arc(-5.5, -21, 4.7, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(5.5, -21, 4.7, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = this.ink;
    ctx.beginPath();
    ctx.arc(-5.5, -21, 1.7, 0, Math.PI * 2);
    ctx.arc(5.5, -21, 1.7, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(-6.4, -22.2, 0.8, 0, Math.PI * 2);
    ctx.arc(4.6, -22.2, 0.8, 0, Math.PI * 2);
    ctx.fill();

    // Commemorative Dec 31 Midnight Crown halo!
    if (p.midnightCrown || engine.save.finaleSeen) {
      const crownBob = Math.sin(t * 4) * 2;
      ctx.save();
      ctx.translate(0, -45 + crownBob);
      ctx.fillStyle = '#fbbf24';
      ctx.strokeStyle = this.ink;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(-9, 3);
      ctx.lineTo(-10, -5);
      ctx.lineTo(-4, -1);
      ctx.lineTo(0, -7);
      ctx.lineTo(4, -1);
      ctx.lineTo(10, -5);
      ctx.lineTo(9, 3);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    }

    ctx.fillStyle = 'rgba(255, 111, 156, 0.55)';
    ctx.beginPath();
    ctx.ellipse(-9.5, -16, 3.2, 1.8, 0, 0, Math.PI * 2);
    ctx.ellipse(9.5, -16, 3.2, 1.8, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = this.ink;
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.arc(0, -17.5, 3, 0.15, Math.PI - 0.15);
    ctx.stroke();

    const clutchImg = this.getImg('./assets/cutouts/flower-clutch.png');
    if (clutchImg) {
      ctx.save();
      ctx.translate(hasPolo ? 0 : 12, hasPolo ? -6 : -32);
      ctx.rotate(Math.sin(t * 4) * 0.08);
      ctx.drawImage(clutchImg, -9.5, -8.5, 19, 17);
      ctx.restore();
    }

    ctx.restore();
  }

  // ---- FIERCE, EXPRESSIVE, SCARY-FUNNY MONSTERS ----
  private drawEnemy(ctx: CanvasRenderingContext2D, e: GameEngine['enemies'][number], shadowColor: string, t: number): void {
    const def = ENEMIES[e.id];
    const r = e.radius;
    const hit = e.flash > 0;
    const facingLeft = e.vx < -8;

    ctx.save();
    ctx.translate(e.x, e.y);

    // Menacing elite dark-gold flame ring under elites!
    if (e.elite) {
      const eg = ctx.createRadialGradient(0, 0, r * 0.4, 0, 0, r * 1.75);
      eg.addColorStop(0, 'rgba(250, 204, 21, 0.5)');
      eg.addColorStop(0.6, 'rgba(225, 29, 72, 0.28)');
      eg.addColorStop(1, 'rgba(225, 29, 72, 0)');
      ctx.fillStyle = eg;
      ctx.beginPath();
      ctx.arc(0, 0, r * 1.75, 0, Math.PI * 2);
      ctx.fill();
    }

    // Crisp contact shadow on actual ground/platform surface
    const shScale = Math.max(0.35, 1 - Math.max(0, e.z - e.groundZ) / 200);
    ctx.save();
    ctx.translate(0, -e.groundZ);
    ctx.fillStyle = shadowColor;
    ctx.beginPath();
    ctx.ellipse(0, r * 0.62, r * 0.95 * shScale, r * 0.44 * shScale, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    ctx.translate(0, -e.z);
    if (e.fallSpin) {
      ctx.rotate(Math.sin(t * 16 + e.uid) * Math.min(0.65, Math.abs(e.fallSpin) * 0.08));
    } else if (e.climbing) {
      ctx.rotate(Math.sin(t * 22 + e.uid) * 0.28);
    }
    const wob = Math.sin(e.phase * 1.25) * 0.1;
    const lunge = e.charging ? 1.18 : 1;
    ctx.scale((facingLeft ? -1 : 1) * (1 + wob) * lunge, (1 - wob) / Math.sqrt(lunge));

    const outline = e.elite ? '#facc15' : this.ink;
    const lw = e.elite ? 3.5 : 2.8;

    if (e.id === 'missed_homework') {
      // Crumpled furious notebook page devil with ruled lines & red margin!
      ctx.fillStyle = hit ? '#fff' : '#fff1f2';
      ctx.strokeStyle = outline;
      ctx.lineWidth = lw;
      // Scrambling stick legs
      const leg = Math.sin(e.phase * 3) * 4;
      ctx.beginPath();
      ctx.moveTo(-5, r * 0.65); ctx.lineTo(-8, r + leg);
      ctx.moveTo(5, r * 0.65); ctx.lineTo(8, r - leg);
      ctx.stroke();
      // Little torn corner horns
      ctx.fillStyle = hit ? '#fff' : '#fb7185';
      ctx.beginPath();
      ctx.moveTo(-r * 0.7, -r * 0.62); ctx.lineTo(-r * 0.92, -r * 1.18); ctx.lineTo(-r * 0.25, -r * 0.8);
      ctx.closePath(); ctx.fill(); ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(r * 0.7, -r * 0.62); ctx.lineTo(r * 0.92, -r * 1.18); ctx.lineTo(r * 0.25, -r * 0.8);
      ctx.closePath(); ctx.fill(); ctx.stroke();
      // Wrinkled notebook body
      ctx.fillStyle = hit ? '#fff' : '#fff7ed';
      ctx.beginPath();
      ctx.moveTo(-r * 0.86, -r * 0.78);
      ctx.lineTo(r * 0.86, -r * 0.74);
      ctx.lineTo(r * 0.78, r * 0.76);
      ctx.lineTo(0, r * 0.92);
      ctx.lineTo(-r * 0.82, r * 0.72);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      // Blue ruled lines + red margin
      ctx.strokeStyle = 'rgba(56, 189, 248, 0.55)';
      ctx.lineWidth = 1.2;
      for (const ly of [-0.35, 0.05, 0.45]) {
        ctx.beginPath(); ctx.moveTo(-r * 0.72, r * ly); ctx.lineTo(r * 0.72, r * ly); ctx.stroke();
      }
      ctx.strokeStyle = '#f43f5e';
      ctx.lineWidth = 1.6;
      ctx.beginPath(); ctx.moveTo(-r * 0.42, -r * 0.72); ctx.lineTo(-r * 0.42, r * 0.74); ctx.stroke();
      this.drawAngryEyes(ctx, 0, -r * 0.14, r * 0.34, '#fde047', '#9f1239', true);
      this.drawJaggedMouth(ctx, 0, r * 0.36, r * 0.48, 3);
    } else if (e.id === 'fraud_real') {
      // Jagged slime-monster wearing a crooked cracked gold crown!
      ctx.fillStyle = hit ? '#fff' : '#6b21a8';
      ctx.strokeStyle = outline;
      ctx.lineWidth = lw;
      ctx.beginPath();
      const spikes = 9;
      for (let i = 0; i < spikes * 2; i++) {
        const a = (i / (spikes * 2)) * Math.PI * 2 + Math.sin(e.phase * 0.7) * 0.08;
        const rad = i % 2 === 0 ? r * 1.06 : r * 0.84;
        const px = Math.cos(a) * rad;
        const py = Math.sin(a) * rad;
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      // Crooked fake crown
      ctx.save();
      ctx.translate(2, -r * 0.88);
      ctx.rotate(0.18);
      ctx.fillStyle = '#fbbf24';
      ctx.strokeStyle = this.ink;
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.moveTo(-10, 4); ctx.lineTo(-10, -8); ctx.lineTo(-4, -2); ctx.lineTo(0, -11); ctx.lineTo(5, -2); ctx.lineTo(10, -8); ctx.lineTo(10, 4);
      ctx.closePath(); ctx.fill(); ctx.stroke();
      ctx.restore();
      this.drawAngryEyes(ctx, 0, -r * 0.12, r * 0.28, '#fde047', '#dc2626', true);
      this.drawJaggedMouth(ctx, 0, r * 0.34, r * 0.48, 4);
      // Tiny ℝ brand on forehead
      ctx.fillStyle = '#e9d5ff';
      ctx.font = `900 ${Math.round(r * 0.42)}px "Fredoka", sans-serif`;
      ctx.textAlign = 'center';
      ctx.fillText('ℝ', 0, -r * 0.46);
    } else if (e.id === 'fraud_decimal') {
      // Tiny feral cyclops imp
      ctx.fillStyle = hit ? '#fff' : '#9333ea';
      ctx.strokeStyle = outline;
      ctx.lineWidth = lw;
      ctx.beginPath();
      ctx.arc(0, 0, r * 0.95, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      // Big angry cyclops eye
      ctx.fillStyle = '#fef08a';
      ctx.beginPath();
      ctx.arc(0, -2, r * 0.42, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#450a0a';
      ctx.beginPath();
      ctx.arc(1.5, -2, r * 0.16, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = this.ink;
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.moveTo(-r * 0.5, -r * 0.5); ctx.lineTo(r * 0.5, -r * 0.25);
      ctx.stroke();
      this.drawJaggedMouth(ctx, 0, r * 0.45, r * 0.36, 2);
    } else if (e.id === 'plain_milk') {
      // EVIL menacing Carton of Plain Milk!
      ctx.fillStyle = hit ? '#fff' : '#eff6ff';
      ctx.strokeStyle = outline;
      ctx.lineWidth = lw;
      ctx.beginPath();
      ctx.roundRect(-r * 0.72, -r * 0.85, r * 1.44, r * 1.8, 5);
      ctx.fill();
      ctx.stroke();
      // Angled gable roof flap
      ctx.fillStyle = hit ? '#fff' : '#2563eb';
      ctx.beginPath();
      ctx.moveTo(-r * 0.72, -r * 0.72); ctx.lineTo(-r * 0.35, -r * 1.32); ctx.lineTo(r * 0.35, -r * 1.32); ctx.lineTo(r * 0.72, -r * 0.72);
      ctx.closePath(); ctx.fill(); ctx.stroke();
      // Cursed dripping milk stripe
      ctx.fillStyle = '#1d4ed8';
      ctx.fillRect(-r * 0.68, -r * 0.72, r * 1.36, 6);
      this.drawAngryEyes(ctx, 0, -r * 0.12, r * 0.24, '#38bdf8', '#1e3a8a', true);
      this.drawJaggedMouth(ctx, 0, r * 0.4, r * 0.42, 3);
    } else if (e.id === 'macaque_bandit') {
      // Cheeky feral bamboo monkey with waving tail
      ctx.strokeStyle = '#78350f';
      ctx.lineWidth = 4;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(-r * 0.6, r * 0.3);
      ctx.quadraticCurveTo(-r * 1.5, -r * 0.2 + Math.sin(t * 10 + e.uid) * 6, -r * 1.1, -r * 0.9);
      ctx.stroke();
      ctx.fillStyle = hit ? '#fff' : '#92400e';
      ctx.strokeStyle = outline;
      ctx.lineWidth = lw;
      // Ears
      ctx.beginPath(); ctx.arc(-r * 0.85, -r * 0.18, r * 0.32, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      ctx.beginPath(); ctx.arc(r * 0.85, -r * 0.18, r * 0.32, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      // Head
      ctx.beginPath(); ctx.arc(0, 0, r * 0.88, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      ctx.fillStyle = '#fde68a';
      ctx.beginPath(); ctx.ellipse(0, r * 0.16, r * 0.62, r * 0.48, 0, 0, Math.PI * 2); ctx.fill();
      this.drawAngryEyes(ctx, 0, -r * 0.2, r * 0.24, '#fef08a', '#7f1d1d', true);
      this.drawJaggedMouth(ctx, 0, r * 0.3, r * 0.4, 3);
    } else if (e.id === 'late_assignment') {
      // Furious overdue manila assignment folder with waving paper arms & red stamp!
      ctx.strokeStyle = '#92400e';
      ctx.lineWidth = 3.5;
      ctx.beginPath();
      ctx.moveTo(-r * 0.82, 0); ctx.lineTo(-r * 1.32, Math.sin(e.phase * 2.5) * 6);
      ctx.moveTo(r * 0.82, 0); ctx.lineTo(r * 1.32, -Math.sin(e.phase * 2.5) * 6);
      ctx.stroke();
      // Folder top tab
      ctx.fillStyle = hit ? '#fff' : '#d97706';
      ctx.strokeStyle = outline;
      ctx.lineWidth = lw;
      ctx.beginPath();
      ctx.roundRect(-r * 0.88, -r * 0.96, r * 0.84, r * 0.44, 5);
      ctx.fill(); ctx.stroke();
      // Folder main pocket
      ctx.fillStyle = hit ? '#fff' : '#facc15';
      ctx.beginPath();
      ctx.roundRect(-r * 0.94, -r * 0.66, r * 1.88, r * 1.38, 8);
      ctx.fill();
      ctx.stroke();
      // Crimson overdue band
      ctx.fillStyle = '#dc2626';
      ctx.fillRect(-r * 0.88, -r * 0.62, r * 1.76, 6);
      this.drawAngryEyes(ctx, 0, -r * 0.1, r * 0.28, '#fef08a', '#991b1b', true);
      this.drawJaggedMouth(ctx, 0, r * 0.36, r * 0.4, 3);
    } else if (e.id === 'bhs_cone') {
      // Snarling hazard parking cone!
      ctx.fillStyle = hit ? '#fff' : '#ea580c';
      ctx.strokeStyle = outline;
      ctx.lineWidth = lw;
      ctx.beginPath();
      ctx.roundRect(-r * 1.05, r * 0.52, r * 2.1, r * 0.35, 5);
      ctx.fill(); ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(0, -r * 1.25);
      ctx.lineTo(r * 0.92, r * 0.56);
      ctx.lineTo(-r * 0.92, r * 0.56);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      // Reflective stripe
      ctx.fillStyle = '#ffedd5';
      ctx.beginPath();
      ctx.moveTo(-r * 0.35, -r * 0.42); ctx.lineTo(r * 0.35, -r * 0.42); ctx.lineTo(r * 0.5, -r * 0.1); ctx.lineTo(-r * 0.5, -r * 0.1);
      ctx.closePath(); ctx.fill();
      this.drawAngryEyes(ctx, 0, r * 0.08, r * 0.22, '#fef08a', '#7f1d1d', true);
      this.drawJaggedMouth(ctx, 0, r * 0.42, r * 0.38, 3);
    } else if (e.id === 'talking_backbench') {
      // Loud bulging chatter-bubble monster pulsing right before a hush ring!
      const bulge = 1 + Math.sin(t * 14 + e.uid) * 0.08;
      ctx.scale(bulge, bulge);
      ctx.fillStyle = hit ? '#fff' : '#38bdf8';
      ctx.strokeStyle = outline;
      ctx.lineWidth = lw;
      ctx.beginPath();
      ctx.ellipse(0, -r * 0.08, r * 0.98, r * 0.82, 0, 0, Math.PI * 2);
      ctx.fill(); ctx.stroke();
      // Speech bubble pointer tail
      ctx.beginPath();
      ctx.moveTo(-r * 0.25, r * 0.64);
      ctx.lineTo(-r * 0.65, r * 1.12);
      ctx.lineTo(r * 0.12, r * 0.72);
      ctx.closePath();
      ctx.fill(); ctx.stroke();
      this.drawAngryEyes(ctx, 0, -r * 0.24, r * 0.3, '#ffffff', '#0c4a6e', true);
      this.drawJaggedMouth(ctx, 0, r * 0.24, r * 0.52, 4);
    } else if (e.id === 'imaginary_i') {
      // Spectral floating phantom wraith!
      ctx.fillStyle = hit ? '#fff' : '#4338ca';
      ctx.strokeStyle = outline;
      ctx.lineWidth = lw;
      ctx.beginPath();
      ctx.arc(0, -r * 0.1, r * 0.82, Math.PI, 0);
      ctx.lineTo(r * 0.85, r * 0.75);
      ctx.lineTo(r * 0.42, r * 0.45);
      ctx.lineTo(0, r * 0.88);
      ctx.lineTo(-r * 0.42, r * 0.45);
      ctx.lineTo(-r * 0.85, r * 0.75);
      ctx.closePath();
      ctx.fill(); ctx.stroke();
      // Floating glowing phantom dot crown above i!
      ctx.fillStyle = '#67e8f9';
      ctx.beginPath();
      ctx.arc(0, -r * 1.25 + Math.sin(t * 9 + e.uid) * 3, r * 0.24, 0, Math.PI * 2);
      ctx.fill(); ctx.stroke();
      this.drawAngryEyes(ctx, 0, -r * 0.08, r * 0.24, '#a5f3fc', '#312e81', true);
    } else if (e.id === 'pop_quiz') {
      // Snapping winged paper mimic!
      const flap = Math.sin(t * 16 + e.uid) * 0.45;
      ctx.fillStyle = hit ? '#fff' : '#fef08a';
      ctx.strokeStyle = outline;
      ctx.lineWidth = lw;
      ctx.save(); ctx.rotate(-flap);
      ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(-r * 1.3, -r * 0.5); ctx.lineTo(-r * 0.9, r * 0.5); ctx.closePath(); ctx.fill(); ctx.stroke();
      ctx.restore();
      ctx.save(); ctx.rotate(flap);
      ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(r * 1.3, -r * 0.5); ctx.lineTo(r * 0.9, r * 0.5); ctx.closePath(); ctx.fill(); ctx.stroke();
      ctx.restore();
      ctx.beginPath();
      ctx.roundRect(-r * 0.68, -r * 0.82, r * 1.36, r * 1.56, 5);
      ctx.fill(); ctx.stroke();
      this.drawAngryEyes(ctx, 0, -r * 0.22, r * 0.22, '#fee2e2', '#dc2626', true);
      this.drawJaggedMouth(ctx, 0, r * 0.34, r * 0.44, 3);
    } else if (e.id === 'eps_delta') {
      // Spider-legged floating analysis drone!
      ctx.strokeStyle = this.ink;
      ctx.lineWidth = 3;
      for (const side of [-1, 1]) {
        const w = Math.sin(t * 12 + e.uid + side) * 4;
        ctx.beginPath();
        ctx.moveTo(side * r * 0.5, 0); ctx.lineTo(side * r * 1.15, -r * 0.5 + w); ctx.lineTo(side * r * 1.32, r * 0.2 + w);
        ctx.moveTo(side * r * 0.5, r * 0.3); ctx.lineTo(side * r * 1.05, r * 0.6 - w);
        ctx.stroke();
      }
      ctx.fillStyle = hit ? '#fff' : '#be185d';
      ctx.strokeStyle = outline;
      ctx.lineWidth = lw;
      ctx.beginPath(); ctx.arc(0, 0, r * 0.85, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      // Giant tracking eyeball
      ctx.fillStyle = '#fff';
      ctx.beginPath(); ctx.arc(0, 0, r * 0.44, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      ctx.fillStyle = '#dc2626';
      ctx.beginPath(); ctx.arc(2, 0, r * 0.22, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#000';
      ctx.beginPath(); ctx.arc(2.5, 0, r * 0.1, 0, Math.PI * 2); ctx.fill();
    } else if (e.id === 'fc_auto') {
      // Fierce charging yellow-green auto-rickshaw with glowing angry headlights!
      ctx.fillStyle = hit ? '#fff' : '#15803d';
      ctx.strokeStyle = outline;
      ctx.lineWidth = lw;
      ctx.beginPath();
      ctx.roundRect(-r * 1.05, -r * 0.72, r * 2.1, r * 1.48, 9);
      ctx.fill(); ctx.stroke();
      // Yellow roof canopy
      ctx.fillStyle = '#facc15';
      ctx.beginPath();
      ctx.roundRect(-r * 0.96, -r * 0.86, r * 1.92, r * 0.72, 8);
      ctx.fill(); ctx.stroke();
      // Slanted angry headlights glaring menacingly
      ctx.fillStyle = e.telegraph > 0 || e.charging ? '#ef4444' : '#fef08a';
      ctx.strokeStyle = this.ink;
      ctx.lineWidth = 2;
      ctx.beginPath(); ctx.ellipse(-r * 0.48, r * 0.3, 6, 4.5, 0.3, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      ctx.beginPath(); ctx.ellipse(r * 0.48, r * 0.3, 6, 4.5, -0.3, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      // Toothy chrome bumper grill
      this.drawJaggedMouth(ctx, 0, r * 0.56, r * 0.65, 4);
    } else if (e.id === 'matrix_bracket') {
      // Massive armored steel Matrix Golem with pincer brackets!
      ctx.fillStyle = hit ? '#fff' : '#334155';
      ctx.strokeStyle = outline;
      ctx.lineWidth = lw;
      ctx.beginPath();
      ctx.roundRect(-r * 0.96, -r * 0.92, r * 1.92, r * 1.84, 7);
      ctx.fill(); ctx.stroke();
      // Thick armored white [ ] bracket pincers
      ctx.strokeStyle = '#f8fafc';
      ctx.lineWidth = 4.5;
      ctx.beginPath();
      ctx.moveTo(-r * 0.45, -r * 0.7); ctx.lineTo(-r * 0.78, -r * 0.7); ctx.lineTo(-r * 0.78, r * 0.7); ctx.lineTo(-r * 0.45, r * 0.7);
      ctx.moveTo(r * 0.45, -r * 0.7); ctx.lineTo(r * 0.78, -r * 0.7); ctx.lineTo(r * 0.78, r * 0.7); ctx.lineTo(r * 0.45, r * 0.7);
      ctx.stroke();
      // Glowing crimson visor slit
      ctx.fillStyle = '#0f172a';
      ctx.fillRect(-r * 0.52, -r * 0.25, r * 1.04, 10);
      ctx.fillStyle = '#ef4444';
      ctx.fillRect(-r * 0.36, -r * 0.22, r * 0.28, 5);
      ctx.fillRect(r * 0.08, -r * 0.22, r * 0.28, 5);
      this.drawJaggedMouth(ctx, 0, r * 0.38, r * 0.42, 4);
    } else {
      ctx.fillStyle = hit ? '#fff' : def.color;
      ctx.strokeStyle = outline;
      ctx.lineWidth = lw;
      ctx.beginPath(); ctx.arc(0, 0, r, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      this.drawAngryEyes(ctx, 0, -r * 0.15, r * 0.26, '#fef08a', '#991b1b', true);
    }

    ctx.restore();

    // Upright overlays (un-flipped!): latched flower clutch & HP bar
    if (e.latchedTimer > 0) {
      const clutchImg = this.getImg('./assets/cutouts/flower-clutch.png');
      if (clutchImg) {
        ctx.drawImage(clutchImg, e.x - 10, e.y - e.z - r - 12 + Math.sin(t * 14) * 1.5, 20, 17);
      }
    }
    if (e.hp < e.maxHp) {
      const bw = r * 1.85;
      ctx.fillStyle = 'rgba(36,20,48,0.65)';
      ctx.beginPath();
      ctx.roundRect(e.x - bw / 2, e.y - e.z - r - 13, bw, 5, 3);
      ctx.fill();
      ctx.fillStyle = e.elite ? '#facc15' : '#ff4d8d';
      ctx.beginPath();
      ctx.roundRect(e.x - bw / 2 + 1, e.y - e.z - r - 12, (bw - 2) * Math.max(0, e.hp / e.maxHp), 3, 2);
      ctx.fill();
    }
  }

  private drawAngryEyes(
    ctx: CanvasRenderingContext2D,
    cx: number,
    cy: number,
    sep: number,
    iris: string,
    pupil: string,
    brows: boolean
  ): void {
    for (const side of [-1, 1]) {
      const ex = cx + side * sep;
      ctx.fillStyle = iris;
      ctx.strokeStyle = this.ink;
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.ellipse(ex, cy, 4.4, 3.8, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = pupil;
      ctx.beginPath();
      ctx.arc(ex + side * 0.4, cy + 0.4, 1.9, 0, Math.PI * 2);
      ctx.fill();
      if (brows) {
        ctx.strokeStyle = this.ink;
        ctx.lineWidth = 2.4;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(ex - side * 4.5, cy - 3.6);
        ctx.lineTo(ex + side * 3.8, cy - 6.2);
        ctx.stroke();
      }
    }
  }

  private drawJaggedMouth(ctx: CanvasRenderingContext2D, cx: number, cy: number, width: number, teeth: number): void {
    const hw = width / 2;
    ctx.fillStyle = '#3b0764';
    ctx.strokeStyle = this.ink;
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.roundRect(cx - hw, cy - 3.2, width, 6.4, 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#ffffff';
    const step = width / teeth;
    for (let i = 0; i < teeth; i++) {
      const tx = cx - hw + i * step + step * 0.15;
      ctx.beginPath();
      ctx.moveTo(tx, cy - 2.6);
      ctx.lineTo(tx + step * 0.35, cy + 1.4);
      ctx.lineTo(tx + step * 0.7, cy - 2.6);
      ctx.closePath();
      ctx.fill();
    }
  }

  // ---- DRAMATIC, MENACING, EXPRESSIVE BOSSES ----
  private drawBoss(ctx: CanvasRenderingContext2D, b: GameEngine['bosses'][number], shadowColor: string, t: number): void {
    const def = BOSSES[b.id];
    const r = b.radius;
    const hit = b.flash > 0;
    ctx.save();
    ctx.translate(b.x, b.y);

    // Ominous dark-colored boss ground aura!
    const aura = ctx.createRadialGradient(0, 0, r * 0.4, 0, 0, r * 1.9);
    aura.addColorStop(0, `${def.color}55`);
    aura.addColorStop(1, `${def.color}00`);
    ctx.fillStyle = aura;
    ctx.beginPath();
    ctx.arc(0, 0, r * 1.9, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = shadowColor;
    ctx.beginPath();
    ctx.ellipse(0, r * 0.56, r * 1.15, r * 0.55, 0, 0, Math.PI * 2);
    ctx.fill();

    const bob = Math.sin(t * 3.8) * 6;
    ctx.translate(0, -b.z + bob);

    // Shield bubble
    if (b.shielded) {
      ctx.fillStyle = 'rgba(255, 255, 255, 0.22)';
      ctx.strokeStyle = '#e11d48';
      ctx.lineWidth = 4.5;
      ctx.setLineDash([12, 8]);
      ctx.beginPath();
      ctx.arc(0, 0, r + 15, t * 2.2, t * 2.2 + Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.setLineDash([]);
    }

    if (b.id === 'dev') {
      // Curved devil horns emerging behind DEV's real head!
      ctx.fillStyle = '#4c0519';
      ctx.strokeStyle = this.ink;
      ctx.lineWidth = 3.5;
      for (const side of [-1, 1]) {
        ctx.beginPath();
        ctx.moveTo(side * r * 0.42, -r * 0.68);
        ctx.quadraticCurveTo(side * r * 1.15, -r * 1.18, side * r * 0.95, -r * 1.5);
        ctx.quadraticCurveTo(side * r * 0.5, -r * 1.18, side * r * 0.18, -r * 0.82);
        ctx.closePath();
        ctx.fill(); ctx.stroke();
      }
      // Dramatic crimson portrait ring + DEV's REAL face cutout!
      const bg = ctx.createRadialGradient(-r * 0.3, -r * 0.3, 6, 0, 0, r);
      bg.addColorStop(0, hit ? '#fff' : '#fb7185');
      bg.addColorStop(1, hit ? '#fff' : '#be123c');
      ctx.fillStyle = bg;
      ctx.beginPath(); ctx.arc(0, 0, r, 0, Math.PI * 2); ctx.fill(); ctx.stroke();

      const devImg = this.getImg('./assets/cutouts/dev-face.png');
      if (devImg) {
        ctx.save();
        ctx.beginPath();
        ctx.arc(0, 0, r - 4, 0, Math.PI * 2);
        ctx.clip();
        ctx.drawImage(devImg, -r + 2, -r + 2, (r - 2) * 2, (r - 2) * 2);
        if (hit) {
          ctx.fillStyle = 'rgba(255, 255, 255, 0.48)';
          ctx.fillRect(-r, -r, r * 2, r * 2);
        }
        ctx.restore();
        // Crooked villain sunglasses with glowing red glint aligned cleanly over his eyes!
        ctx.save();
        ctx.translate(0, -9);
        ctx.rotate(-0.07);
        ctx.fillStyle = 'rgba(15, 10, 25, 0.94)';
        ctx.strokeStyle = this.ink;
        ctx.lineWidth = 2.2;
        ctx.beginPath();
        ctx.moveTo(-24, -8); ctx.lineTo(-3, -4); ctx.lineTo(-6, 5); ctx.lineTo(-22, 3);
        ctx.closePath(); ctx.fill(); ctx.stroke();
        ctx.beginPath();
        ctx.moveTo(3, -4); ctx.lineTo(24, -8); ctx.lineTo(22, 3); ctx.lineTo(6, 5);
        ctx.closePath(); ctx.fill(); ctx.stroke();
        ctx.fillRect(-3, -4, 6, 3.2);
        ctx.fillStyle = '#ef4444';
        ctx.fillRect(-18, -3.2, 7, 2.2);
        ctx.fillRect(11, -3.2, 7, 2.2);
        ctx.restore();
      } else {
        this.drawJaggedMouth(ctx, 0, 12, 36, 5);
      }

      // Crisp name badge underneath his portrait
      ctx.fillStyle = '#4c0519';
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.roundRect(-24, r - 10, 48, 19, 9);
      ctx.fill(); ctx.stroke();
      ctx.fillStyle = '#ffffff';
      ctx.font = '900 11px "Fredoka", sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('DEV', 0, r);
    } else if (b.id === 'viral') {
      // Orbiting iron dumbbells spinning around the Budget Gym Bro!
      for (let i = 0; i < 2; i++) {
        const a = t * 2.4 + i * Math.PI;
        ctx.save();
        ctx.translate(Math.cos(a) * (r + 18), Math.sin(a) * (r + 18));
        ctx.rotate(a + Math.PI / 2);
        ctx.fillStyle = '#334155';
        ctx.strokeStyle = this.ink;
        ctx.lineWidth = 2.2;
        ctx.fillRect(-10, -2.5, 20, 5);
        ctx.fillStyle = '#0ea5e9';
        ctx.beginPath(); ctx.roundRect(-16, -9, 7, 18, 2.5); ctx.fill(); ctx.stroke();
        ctx.beginPath(); ctx.roundRect(9, -9, 7, 18, 2.5); ctx.fill(); ctx.stroke();
        ctx.restore();
      }
      // Gym-steel / protein-blue portrait ring + VIRAL's REAL face cutout!
      const bg = ctx.createRadialGradient(-r * 0.3, -r * 0.3, 6, 0, 0, r);
      bg.addColorStop(0, hit ? '#fff' : '#38bdf8');
      bg.addColorStop(1, hit ? '#fff' : '#0369a1');
      ctx.fillStyle = bg;
      ctx.strokeStyle = this.ink;
      ctx.lineWidth = 3.8;
      ctx.beginPath(); ctx.arc(0, 0, r, 0, Math.PI * 2); ctx.fill(); ctx.stroke();

      const viralImg = this.getImg('./assets/cutouts/viral-face.png');
      if (viralImg) {
        ctx.save();
        ctx.beginPath();
        ctx.arc(0, 0, r - 4, 0, Math.PI * 2);
        ctx.clip();
        ctx.drawImage(viralImg, -r + 2, -r + 2, (r - 2) * 2, (r - 2) * 2);
        // Classic gym-bro crimson sweatband across forehead!
        ctx.fillStyle = '#e11d48';
        ctx.fillRect(-r, -25, r * 2, 9);
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(-r, -22, r * 2, 2.5);
        if (hit) {
          ctx.fillStyle = 'rgba(255, 255, 255, 0.48)';
          ctx.fillRect(-r, -r, r * 2, r * 2);
        }
        ctx.restore();
      } else {
        this.drawAngryEyes(ctx, 0, -6, 14, '#fef08a', '#0c4a6e', true);
      }

      // Crisp name badge underneath his portrait
      ctx.fillStyle = '#0c4a6e';
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.roundRect(-29, r - 10, 58, 19, 9);
      ctx.fill(); ctx.stroke();
      ctx.fillStyle = '#ffffff';
      ctx.font = '900 11px "Fredoka", sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('VIRAL', 0, r);
    } else if (b.id === 'lantern_baron') {
      // Orbiting warm courtyard mini-lanterns!
      for (let i = 0; i < 4; i++) {
        const a = t * 1.8 + (i / 4) * Math.PI * 2;
        const lx = Math.cos(a) * (r + 20);
        const ly = Math.sin(a) * (r + 20);
        const lg = ctx.createRadialGradient(lx, ly, 2, lx, ly, 16);
        lg.addColorStop(0, 'rgba(253, 224, 71, 0.85)');
        lg.addColorStop(1, 'rgba(245, 158, 11, 0)');
        ctx.fillStyle = lg;
        ctx.beginPath(); ctx.arc(lx, ly, 16, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = '#f97316';
        ctx.strokeStyle = this.ink;
        ctx.lineWidth = 2;
        ctx.beginPath(); ctx.ellipse(lx, ly, 6, 8, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      }
      // Grand ornate golden-amber balloon lantern body!
      const bg = ctx.createRadialGradient(-r * 0.25, -r * 0.28, 6, 0, 0, r * 1.05);
      bg.addColorStop(0, hit ? '#fff' : '#fef08a');
      bg.addColorStop(0.55, hit ? '#fff' : '#f59e0b');
      bg.addColorStop(1, hit ? '#fff' : '#b45309');
      ctx.fillStyle = bg;
      ctx.strokeStyle = this.ink;
      ctx.lineWidth = 4.2;
      ctx.beginPath(); ctx.ellipse(0, -2, r * 0.94, r * 1.05, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      // Scalloped lantern vertical ribs
      ctx.strokeStyle = 'rgba(120, 53, 15, 0.35)';
      ctx.lineWidth = 2.4;
      for (const rx of [-r * 0.48, 0, r * 0.48]) {
        ctx.beginPath();
        ctx.ellipse(0, -2, Math.max(4, Math.abs(rx)), r * 1.02, 0, 0, Math.PI * 2);
        ctx.stroke();
      }
      // Top brass finial cap & dangling tassel basket
      ctx.fillStyle = '#78350f';
      ctx.strokeStyle = this.ink;
      ctx.lineWidth = 3;
      ctx.beginPath(); ctx.roundRect(-18, -r - 8, 36, 12, 5); ctx.fill(); ctx.stroke();
      ctx.beginPath(); ctx.roundRect(-14, r - 6, 28, 12, 4); ctx.fill(); ctx.stroke();
      this.drawAngryEyes(ctx, 0, -10, 15, '#fef08a', '#9a3412', true);
      this.drawJaggedMouth(ctx, 0, 14, 38, 5);
      ctx.fillStyle = '#78350f';
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 2.4;
      ctx.beginPath(); ctx.roundRect(-34, r - 2, 68, 18, 9); ctx.fill(); ctx.stroke();
      ctx.fillStyle = '#fef3c7';
      ctx.font = '900 10.5px "Fredoka", sans-serif';
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText('LANTERN', 0, r + 7);
    } else if (b.id === 'false_infinity') {
      // Orbiting corrupted shards
      for (let i = 0; i < 6; i++) {
        const a = t * 1.9 + (i / 6) * Math.PI * 2;
        ctx.fillStyle = '#e9d5ff';
        ctx.strokeStyle = this.ink;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(Math.cos(a) * (r + 14), Math.sin(a) * (r + 14), 6, 0, Math.PI * 2);
        ctx.fill(); ctx.stroke();
      }
      const bg = ctx.createRadialGradient(-r * 0.25, -r * 0.3, 6, 0, 0, r);
      bg.addColorStop(0, hit ? '#fff' : '#c084fc');
      bg.addColorStop(1, hit ? '#fff' : '#581c87');
      ctx.fillStyle = bg;
      ctx.strokeStyle = this.ink;
      ctx.lineWidth = 4.5;
      ctx.beginPath(); ctx.arc(0, 0, r, 0, Math.PI * 2); ctx.fill(); ctx.stroke();

      // Shattered golden fake crown
      ctx.save();
      ctx.translate(0, -r * 0.92);
      ctx.fillStyle = '#facc15';
      ctx.strokeStyle = this.ink;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(-22, 8); ctx.lineTo(-24, -14); ctx.lineTo(-9, -4); ctx.lineTo(0, -20); ctx.lineTo(9, -4); ctx.lineTo(24, -14); ctx.lineTo(22, 8);
      ctx.closePath(); ctx.fill(); ctx.stroke();
      ctx.restore();

      this.drawAngryEyes(ctx, 0, -10, 15, '#fde047', '#dc2626', true);
      ctx.fillStyle = '#ffffff';
      ctx.font = '900 26px "Fredoka", sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('∞?', 0, 16);
    } else if (b.id === 'exam_boss') {
      // Orbiting sharpened angry pencils around The Unfair Final!
      for (let i = 0; i < 4; i++) {
        const a = t * 2.1 + (i / 4) * Math.PI * 2;
        ctx.save();
        ctx.translate(Math.cos(a) * (r + 18), Math.sin(a) * (r + 18));
        ctx.rotate(a + Math.PI / 2);
        ctx.fillStyle = '#facc15';
        ctx.strokeStyle = this.ink;
        ctx.lineWidth = 2;
        ctx.fillRect(-14, -4, 24, 8);
        ctx.strokeRect(-14, -4, 24, 8);
        ctx.fillStyle = '#fca5a5';
        ctx.fillRect(-18, -4, 5, 8);
        ctx.fillStyle = '#fde68a';
        ctx.beginPath(); ctx.moveTo(10, -4); ctx.lineTo(19, 0); ctx.lineTo(10, 4); ctx.closePath(); ctx.fill(); ctx.stroke();
        ctx.restore();
      }
      // Giant fluttering Question Paper sheet
      ctx.save();
      ctx.rotate(Math.sin(t * 2.5) * 0.05);
      ctx.fillStyle = hit ? '#fff' : '#fffef5';
      ctx.strokeStyle = this.ink;
      ctx.lineWidth = 4.5;
      ctx.beginPath();
      ctx.roundRect(-r * 0.86, -r * 0.98, r * 1.72, r * 1.96, 8);
      ctx.fill(); ctx.stroke();
      // Teal top exam header stripe + ruled lines
      ctx.fillStyle = '#0f766e';
      ctx.fillRect(-r * 0.82, -r * 0.93, r * 1.64, 15);
      ctx.strokeStyle = 'rgba(15, 118, 110, 0.25)';
      ctx.lineWidth = 2;
      for (const ly of [-0.45, -0.1, 0.25, 0.6]) {
        ctx.beginPath(); ctx.moveTo(-r * 0.66, r * ly); ctx.lineTo(r * 0.66, r * ly); ctx.stroke();
      }
      // Big stamped crimson F! mark
      ctx.save();
      ctx.translate(r * 0.36, -r * 0.42);
      ctx.rotate(0.24);
      ctx.fillStyle = '#dc2626';
      ctx.font = '900 22px "Fredoka", sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('F!', 0, 0);
      ctx.restore();
      this.drawAngryEyes(ctx, -4, -6, 15, '#fee2e2', '#dc2626', true);
      this.drawJaggedMouth(ctx, 0, 20, 42, 5);
      ctx.restore();
    } else {
      // Gothic Dec 31 Midnight Clock with rotating gears!
      ctx.save();
      ctx.rotate(t * 0.6);
      ctx.fillStyle = '#78350f';
      ctx.strokeStyle = this.ink;
      ctx.lineWidth = 3.5;
      for (let i = 0; i < 12; i++) {
        ctx.rotate(Math.PI / 6);
        ctx.fillRect(-6, -r - 9, 12, 12);
        ctx.strokeRect(-6, -r - 9, 12, 12);
      }
      ctx.restore();

      const bg = ctx.createRadialGradient(0, 0, 6, 0, 0, r);
      bg.addColorStop(0, hit ? '#fff' : '#fef3c7');
      bg.addColorStop(0.75, hit ? '#fff' : '#f59e0b');
      bg.addColorStop(1, hit ? '#fff' : '#92400e');
      ctx.fillStyle = bg;
      ctx.strokeStyle = this.ink;
      ctx.lineWidth = 4.5;
      ctx.beginPath(); ctx.arc(0, 0, r, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      this.drawAngryEyes(ctx, 0, -21, 15, '#fee2e2', '#dc2626', true);
      ctx.strokeStyle = '#450a0a';
      ctx.lineWidth = 5;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(0, 4);
      ctx.lineTo(Math.cos(-Math.PI / 2 + t * 2.2) * 26, 4 + Math.sin(-Math.PI / 2 + t * 2.2) * 26);
      ctx.stroke();
      ctx.lineWidth = 6;
      ctx.beginPath();
      ctx.moveTo(0, 4);
      ctx.lineTo(Math.cos(-Math.PI / 2 + t * 0.4) * 16, 4 + Math.sin(-Math.PI / 2 + t * 0.4) * 16);
      ctx.stroke();
    }

    // Boss HP bar positioned cleanly above horns / crowns / Tesla spires / gears!
    const barY = b.id === 'dev' ? -r - 66 : b.id === 'viral' || b.id === 'lantern_baron' ? -r - 52 : -r - 44;
    const bw = 104;
    ctx.fillStyle = 'rgba(36,20,48,0.8)';
    ctx.beginPath();
    ctx.roundRect(-bw / 2, barY, bw, 11, 6);
    ctx.fill();
    ctx.fillStyle = b.shielded ? '#94a3b8' : '#ff4d8d';
    ctx.beginPath();
    ctx.roundRect(-bw / 2 + 1.5, barY + 1.5, (bw - 3) * Math.max(0, b.hp / b.maxHp), 8, 4);
    ctx.fill();

    ctx.restore();
  }

  private drawBossSpeechBubbles(ctx: CanvasRenderingContext2D, engine: GameEngine, t: number): void {
    for (const b of engine.bosses) {
      if (b.speechTimer <= 0 || !b.speechText) continue;
      const bob = Math.sin(t * 3.8) * 6;
      const baseTop = b.id === 'dev' ? -b.radius - 108 : b.id === 'viral' || b.id === 'lantern_baron' ? -b.radius - 94 : -b.radius - 86;
      ctx.save();
      ctx.font = '800 11.5px "Nunito", sans-serif';
      const label = b.speechText.slice(0, 34);
      const tw = Math.min(220, ctx.measureText(label).width + 22);
      const clampedX = Math.max(
        engine.camX - engine.viewW / 2 + tw / 2 + 12,
        Math.min(engine.camX + engine.viewW / 2 - tw / 2 - 12, b.x)
      );
      ctx.translate(clampedX, b.y - b.z + bob);
      ctx.fillStyle = '#ffffff';
      ctx.strokeStyle = this.ink;
      ctx.lineWidth = 2.8;
      ctx.beginPath();
      ctx.roundRect(-tw / 2, baseTop, tw, 27, 13);
      ctx.fill();
      ctx.stroke();
      const tailX = Math.max(-tw / 2 + 14, Math.min(tw / 2 - 14, b.x - clampedX));
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.moveTo(tailX - 6, baseTop + 26);
      ctx.lineTo(tailX, baseTop + 33);
      ctx.lineTo(tailX + 6, baseTop + 26);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = this.ink;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(label, 0, baseTop + 14);
      ctx.restore();
    }
  }

  private drawOrbitingWeapons(ctx: CanvasRenderingContext2D, engine: GameEngine, t: number): void {
    const p = engine.player;
    const hp = p.weapons.find((w) => w.id === 'headphones_bass');
    if (hp) {
      const img = this.getImg('./assets/cutouts/headphones.png');
      if (img) {
        const bx = Math.cos(t * 2.2) * 40;
        const by = Math.sin(t * 2.2) * 28 - p.z - 22;
        ctx.save();
        ctx.translate(p.x + bx, p.y + by);
        const s = 1 + Math.sin(t * 10) * 0.1;
        ctx.scale(s, s);
        ctx.drawImage(img, -19, -12, 38, 24);
        ctx.restore();
      }
    }

    const compass = p.weapons.find((w) => w.id === 'compass_orbit');
    if (!compass) return;
    const def = WEAPONS.compass_orbit;
    const count = def.baseCount + Math.floor(compass.level / 2);
    const orbitRad = def.baseRange * engine.getAreaMult() + compass.level * 8;
    for (let i = 0; i < count; i++) {
      const ang = compass.phase + (i / count) * Math.PI * 2;
      const ix = p.x + Math.cos(ang) * orbitRad;
      const iy = p.y + Math.sin(ang) * orbitRad - p.z - 10;
      ctx.save();
      ctx.translate(ix, iy);
      ctx.rotate(ang + Math.PI / 2);
      // Brass & steel hinged geometry compass!
      ctx.strokeStyle = this.ink;
      ctx.lineWidth = 5;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(0, -13); ctx.lineTo(-9, 11);
      ctx.moveTo(0, -13); ctx.lineTo(9, 11);
      ctx.stroke();
      ctx.strokeStyle = '#0ea5e9';
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.moveTo(0, -13); ctx.lineTo(-9, 11);
      ctx.stroke();
      ctx.strokeStyle = '#f8fafc';
      ctx.beginPath();
      ctx.moveTo(0, -13); ctx.lineTo(9, 11);
      ctx.stroke();
      // Top brass hinge knob
      ctx.fillStyle = '#facc15';
      ctx.strokeStyle = this.ink;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(0, -13, 4.2, 0, Math.PI * 2);
      ctx.fill(); ctx.stroke();
      ctx.restore();
    }
  }

  private drawProjectiles(ctx: CanvasRenderingContext2D, engine: GameEngine, t: number): void {
    for (const pr of engine.projectiles) {
      ctx.save();
      ctx.translate(pr.x, pr.y - pr.z);

      // Crisp tinted halo & thin velocity ribbon (keeps enemies readable, unique color per evolution!)
      if (!pr.fromEnemy) {
        const sp = Math.hypot(pr.vx, pr.vy);
        if (sp > 60) {
          const ang = Math.atan2(pr.vy, pr.vx);
          const streak = Math.min(22, sp * 0.042);
          ctx.save();
          ctx.rotate(ang);
          ctx.globalAlpha = pr.evolved ? 0.24 : 0.16;
          ctx.strokeStyle = pr.evolved ? pr.accent : pr.color;
          ctx.lineWidth = Math.max(3, Math.min(9, pr.radius * 0.55));
          ctx.lineCap = 'round';
          ctx.beginPath();
          ctx.moveTo(-streak, 0);
          ctx.lineTo(0, 0);
          ctx.stroke();
          ctx.restore();
        }
        if (pr.evolved) {
          // Unique crisp colored evolution ring (no blinding whiteout!)
          ctx.save();
          ctx.globalAlpha = 0.14;
          ctx.fillStyle = pr.color;
          ctx.beginPath();
          ctx.arc(0, 0, Math.min(26, pr.radius * 1.4), 0, Math.PI * 2);
          ctx.fill();
          ctx.globalAlpha = 0.72;
          ctx.strokeStyle = pr.color;
          ctx.lineWidth = 2.4;
          ctx.setLineDash([5, 4]);
          ctx.beginPath();
          ctx.arc(0, 0, Math.min(25, pr.radius * 1.32), t * 4, t * 4 + Math.PI * 2);
          ctx.stroke();
          ctx.setLineDash([]);
          ctx.restore();
        } else {
          ctx.save();
          ctx.globalAlpha = 0.13;
          ctx.fillStyle = pr.color;
          ctx.beginPath();
          ctx.arc(0, 0, Math.min(22, pr.radius * 1.24), 0, Math.PI * 2);
          ctx.fill();
          ctx.restore();
        }
      }

      const cutoutImg = this.getImg(pr.cutout);
      if (cutoutImg) {
        ctx.rotate(pr.rot);
        const sz = Math.min(44, pr.radius * 2.05);
        ctx.drawImage(cutoutImg, -sz / 2, -sz / 2, sz, sz);
      } else if (pr.fromEnemy) {
        const pulse = 1 + Math.sin(t * 16 + pr.uid) * 0.14;
        ctx.strokeStyle = 'rgba(225, 29, 72, 0.58)';
        ctx.lineWidth = 4;
        ctx.beginPath();
        ctx.arc(0, 0, pr.radius * 1.3 * pulse, 0, Math.PI * 2);
        ctx.stroke();
        ctx.fillStyle = '#be123c';
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.arc(0, 0, pr.radius, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        if (pr.label) {
          ctx.fillStyle = '#ffffff';
          ctx.font = `900 ${Math.round(pr.radius * 1.0)}px "Fredoka", sans-serif`;
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText(pr.label, 0, 1);
        }
      } else if (pr.weaponId === 'dandiya_twirl') {
        // Real painted red-gold patterned Navratri dandiya stick!
        ctx.rotate(pr.rot);
        ctx.fillStyle = '#dc2626';
        ctx.strokeStyle = this.ink;
        ctx.lineWidth = 2.2;
        ctx.beginPath();
        ctx.roundRect(-20, -4.5, 40, 9, 4);
        ctx.fill(); ctx.stroke();
        ctx.fillStyle = '#fde047';
        ctx.fillRect(-10, -3.5, 4, 7);
        ctx.fillRect(6, -3.5, 4, 7);
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(-2, -3.5, 4, 7);
      } else if (pr.weaponId === 'superman_rocket') {
        // Stylized red-and-white missile flying with flame!
        ctx.rotate(pr.rot);
        ctx.fillStyle = '#facc15';
        ctx.beginPath();
        ctx.moveTo(-22, -6); ctx.lineTo(-34 - Math.sin(t * 40) * 6, 0); ctx.lineTo(-22, 6);
        ctx.closePath(); ctx.fill();
        ctx.fillStyle = '#ffffff';
        ctx.strokeStyle = this.ink;
        ctx.lineWidth = 2.4;
        ctx.beginPath();
        ctx.roundRect(-20, -8, 32, 16, 4);
        ctx.fill(); ctx.stroke();
        ctx.fillStyle = '#dc2626';
        ctx.beginPath();
        ctx.moveTo(12, -8); ctx.lineTo(25, 0); ctx.lineTo(12, 8);
        ctx.closePath(); ctx.fill(); ctx.stroke();
        ctx.fillRect(-12, -8, 5, 16);
      } else if (pr.weaponId === 'red_pen_slash') {
        // Sleek red grading pen firing crisp check/X marks!
        ctx.rotate(pr.rot);
        ctx.fillStyle = 'rgba(244, 63, 94, 0.25)';
        ctx.fillRect(-32, -4, 34, 8);
        ctx.fillStyle = '#e11d48';
        ctx.strokeStyle = this.ink;
        ctx.lineWidth = 2.2;
        ctx.beginPath();
        ctx.roundRect(-16, -4.5, 26, 9, 4);
        ctx.fill(); ctx.stroke();
        ctx.fillStyle = '#ffffff';
        ctx.beginPath();
        ctx.moveTo(10, -4.2); ctx.lineTo(19, 0); ctx.lineTo(10, 4.2);
        ctx.closePath(); ctx.fill(); ctx.stroke();
      } else if (pr.weaponId === 'sine_wave_chalk') {
        // Glowing mint chalk wave orb with wavy chalk ribbon trail!
        ctx.save();
        ctx.rotate(pr.rot);
        ctx.strokeStyle = 'rgba(52, 211, 153, 0.65)';
        ctx.lineWidth = 4;
        ctx.lineCap = 'round';
        ctx.beginPath();
        for (let sx = -32; sx <= 0; sx += 4) {
          const sy = Math.sin(sx * 0.28 + t * 24) * 7;
          if (sx === -32) ctx.moveTo(sx, sy);
          else ctx.lineTo(sx, sy);
        }
        ctx.stroke();
        ctx.restore();
        ctx.fillStyle = pr.color;
        ctx.strokeStyle = this.ink;
        ctx.lineWidth = 2.4;
        ctx.beginPath();
        ctx.arc(0, 0, pr.radius, 0, Math.PI * 2);
        ctx.fill(); ctx.stroke();
        ctx.fillStyle = '#ffffff';
        ctx.font = `900 ${Math.round(pr.radius * 0.95)}px "Fredoka", sans-serif`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText('∿', 0, 1);
      } else if (pr.weaponId === 'laadla_stick') {
        // Wooden tapered stick plunging with orange shock!
        ctx.rotate(pr.rot);
        ctx.fillStyle = '#d97706';
        ctx.strokeStyle = this.ink;
        ctx.lineWidth = 2.2;
        ctx.beginPath();
        ctx.roundRect(-18, -4.5, 36, 9, 4);
        ctx.fill(); ctx.stroke();
        ctx.fillStyle = '#fde68a';
        ctx.fillRect(10, -3.5, 6, 7);
      } else {
        // Crisp glowing player orb with upright math symbol
        ctx.fillStyle = pr.color;
        ctx.strokeStyle = this.ink;
        ctx.lineWidth = 2.4;
        ctx.beginPath();
        ctx.arc(0, 0, pr.radius, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = 'rgba(255,255,255,0.4)';
        ctx.beginPath();
        ctx.arc(-pr.radius * 0.28, -pr.radius * 0.3, pr.radius * 0.28, 0, Math.PI * 2);
        ctx.fill();
        if (pr.label) {
          ctx.fillStyle = this.ink;
          ctx.font = `900 ${Math.round(pr.radius * 0.92)}px "Fredoka", sans-serif`;
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText(pr.label, 0, 1);
        }
      }
      ctx.restore();
    }
  }

  private drawArcs(ctx: CanvasRenderingContext2D, engine: GameEngine): void {
    for (const arc of engine.arcs) {
      const a = Math.max(0, arc.life / arc.maxLife);
      ctx.save();
      ctx.globalAlpha = a;
      ctx.strokeStyle = arc.color;
      ctx.lineWidth = arc.width + 1.5;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      const az = arc.z ?? 12;
      ctx.beginPath();
      arc.points.forEach((pt, idx) => {
        if (idx === 0) ctx.moveTo(pt.x, pt.y - az);
        else ctx.lineTo(pt.x, pt.y - az);
      });
      ctx.stroke();
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = arc.width * 0.5;
      ctx.stroke();
      ctx.restore();
    }
  }

  private drawParticles(ctx: CanvasRenderingContext2D, engine: GameEngine): void {
    for (const pt of engine.particles) {
      const a = Math.max(0, pt.life / pt.maxLife);
      ctx.save();
      ctx.globalAlpha = a;
      ctx.translate(pt.x, pt.y - pt.z);
      ctx.rotate(pt.rot);
      if (pt.shape === 'ring') {
        const expand = 1 - a;
        ctx.strokeStyle = pt.color;
        ctx.lineWidth = 6.5 * a + 1.2;
        ctx.beginPath();
        ctx.arc(0, 0, pt.size * (0.25 + expand * 0.78), 0, Math.PI * 2);
        ctx.stroke();
      } else if (pt.shape === 'confetti') {
        ctx.fillStyle = pt.color;
        ctx.fillRect(-pt.size / 2, -pt.size / 4, pt.size, pt.size * 0.55);
      } else if (pt.shape === 'square') {
        ctx.fillStyle = pt.color;
        ctx.strokeStyle = this.ink;
        ctx.lineWidth = 1.4;
        ctx.fillRect(-pt.size / 2, -pt.size / 2, pt.size, pt.size);
        ctx.strokeRect(-pt.size / 2, -pt.size / 2, pt.size, pt.size);
      } else if (pt.shape === 'heart') {
        ctx.font = `${Math.round(pt.size * 1.9)}px sans-serif`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText('💗', 0, 0);
      } else if (pt.shape === 'star') {
        const s = pt.size * (0.55 + a * 0.65);
        ctx.fillStyle = pt.color;
        ctx.beginPath();
        for (let i = 0; i < 8; i++) {
          const ang = (i / 8) * Math.PI * 2;
          const rad = i % 2 === 0 ? s * 1.35 : s * 0.48;
          if (i === 0) ctx.moveTo(Math.cos(ang) * rad, Math.sin(ang) * rad);
          else ctx.lineTo(Math.cos(ang) * rad, Math.sin(ang) * rad);
        }
        ctx.closePath();
        ctx.fill();
      } else {
        ctx.fillStyle = pt.color;
        ctx.beginPath();
        ctx.arc(0, 0, pt.size * (0.4 + a * 0.6), 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }
  }

  private drawFloatingTexts(ctx: CanvasRenderingContext2D, engine: GameEngine): void {
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    for (const f of engine.floats) {
      const a = Math.min(1, (f.life / f.maxLife) * 1.4);
      ctx.save();
      ctx.globalAlpha = a;
      ctx.font = `${f.isCrit ? 900 : 800} ${f.size}px "Fredoka", sans-serif`;
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = f.isCrit ? 4.2 : 3;
      ctx.strokeText(f.text, f.x, f.y - f.z);
      ctx.fillStyle = f.color;
      ctx.fillText(f.text, f.x, f.y - f.z);
      ctx.restore();
    }
  }

  private drawAtmosphere(ctx: CanvasRenderingContext2D, engine: GameEngine, w: number, h: number, t: number): void {
    ctx.save();
    // Subtle soft frame vignette to give arena real depth & focus
    const vig = ctx.createRadialGradient(w / 2, h / 2, Math.min(w, h) * 0.34, w / 2, h / 2, Math.max(w, h) * 0.72);
    vig.addColorStop(0, 'rgba(36, 20, 48, 0)');
    vig.addColorStop(1, 'rgba(36, 20, 48, 0.14)');
    ctx.fillStyle = vig;
    ctx.fillRect(0, 0, w, h);

    const count = engine.save.liteFx ? 4 : engine.mapId === 'phoenix_mall' ? 18 : 12;
    for (let i = 0; i < count; i++) {
      const px = ((i * 193 + t * (12 + (i % 4) * 5)) % (w + 40)) - 20;
      const py = ((i * 127 + t * (18 + (i % 3) * 8)) % (h + 40)) - 20;
      ctx.fillStyle =
        engine.mapId === 'bhs'
          ? 'rgba(255, 224, 150, 0.4)'
          : engine.mapId === 'fc_road'
          ? 'rgba(52, 211, 153, 0.28)'
          : engine.mapId === 'osho_garden'
          ? 'rgba(163, 230, 53, 0.34)'
          : engine.mapId === 'streets_of_europe'
          ? 'rgba(251, 191, 36, 0.38)'
          : ['#ff6f9c', '#fde047', '#67e8f9', '#c4b5fd'][i % 4]!;
      ctx.globalAlpha = engine.mapId === 'phoenix_mall' ? 0.36 : 0.48;
      ctx.beginPath();
      ctx.arc(px, py, engine.mapId === 'bhs' || engine.mapId === 'streets_of_europe' ? 4 + (i % 3) * 2.2 : 3, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  private drawIndicators(ctx: CanvasRenderingContext2D, engine: GameEngine, w: number, h: number): void {
    const minX = 24;
    const maxX = w - 24;
    const minY = 148;
    const maxY = h - 98;
    const cx = w / 2;
    const cy = (minY + maxY) / 2;

    const priority: Array<{ x: number; y: number; color: string; icon: string; dist: number; rank: number }> = [];
    for (const b of engine.bosses) {
      priority.push({ x: b.x, y: b.y, color: BOSSES[b.id].color, icon: '👑', dist: Math.hypot(b.x - engine.player.x, b.y - engine.player.y), rank: 0 });
    }
    for (const s of engine.shrines) {
      if (s.used) continue;
      priority.push({
        x: s.x,
        y: s.y,
        color: s.color,
        icon:
          s.isBossAltar
            ? this.getAltarIcon(s.label)
            : s.kind === 'charge'
            ? '✨'
            : s.kind === 'hot_choc'
            ? '🍫'
            : s.kind === 'greed'
            ? '💎'
            : s.kind === 'anvil'
            ? '🔨'
            : s.kind === 'tiffin_pod'
            ? '🍱'
            : s.kind === 'boss_portal'
            ? '🌀'
            : '🔔',
        dist: Math.hypot(s.x - engine.player.x, s.y - engine.player.y),
        rank: s.isBossAltar ? 1 : 2,
      });
    }
    priority.sort((a, b) => a.rank - b.rank || a.dist - b.dist);
    let regularShown = 0;
    for (const tg of priority) {
      if (tg.rank === 2 && regularShown >= 2) continue;
      const sx = w / 2 + (tg.x - engine.camX);
      const sy = h / 2 + (tg.y - engine.camY);
      if (sx >= minX && sx <= maxX && sy >= minY - 60 && sy <= maxY + 10) continue;
      if (tg.rank === 2) regularShown += 1;

      const dx = sx - cx;
      const dy = sy - cy;
      if (Math.abs(dx) < 0.01 && Math.abs(dy) < 0.01) continue;
      const tx = dx > 0 ? (maxX - cx) / dx : dx < 0 ? (minX - cx) / dx : Infinity;
      const ty = dy > 0 ? (maxY - cy) / dy : dy < 0 ? (minY - cy) / dy : Infinity;
      const t = Math.min(tx, ty);
      const edgeX = cx + dx * t;
      const edgeY = cy + dy * t;
      const ang = Math.atan2(dy, dx);

      ctx.save();
      ctx.translate(edgeX, edgeY);
      ctx.save();
      ctx.rotate(ang);
      ctx.fillStyle = this.ink;
      ctx.beginPath();
      ctx.moveTo(20, 0);
      ctx.lineTo(11, -6);
      ctx.lineTo(11, 6);
      ctx.closePath();
      ctx.fill();
      ctx.restore();

      ctx.fillStyle = tg.color;
      ctx.strokeStyle = this.ink;
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.arc(0, 0, 14, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.font = '13px sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(tg.icon, 0, 1);
      ctx.restore();
    }
  }

  private drawMiniMap(ctx: CanvasRenderingContext2D, engine: GameEngine, w: number, h: number, t: number): void {
    const r = h < 500 ? 32 : w < 520 ? 34 : 42;
    const mx = 14 + r;
    const feverPad = engine.combo >= 5 ? 24 : 0;
    const my = (h < 500 ? 118 : 132) + feverPad + r;
    const scale = r / 1150;
    const map = MAPS[engine.mapId];

    ctx.save();
    ctx.translate(mx, my);
    ctx.fillStyle = 'rgba(255, 250, 255, 0.78)';
    ctx.strokeStyle = this.ink;
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, Math.PI * 2);
    ctx.fill();

    ctx.save();
    ctx.beginPath();
    ctx.arc(0, 0, r - 2, 0, Math.PI * 2);
    ctx.clip();

    // Soft crosshairs
    ctx.strokeStyle = 'rgba(139, 92, 168, 0.16)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(-r, 0); ctx.lineTo(r, 0);
    ctx.moveTo(0, -r); ctx.lineTo(0, r);
    ctx.stroke();

    // Platforms
    for (const pl of engine.platforms) {
      const px = (pl.x - engine.player.x) * scale;
      const py = (pl.y - engine.player.y) * scale;
      ctx.fillStyle = (pl.tier ?? 1) >= 2 ? 'rgba(245, 158, 11, 0.42)' : 'rgba(139, 92, 168, 0.28)';
      ctx.fillRect(px - (pl.w * scale) / 2, py - (pl.h * scale) / 2, Math.max(2, pl.w * scale), Math.max(2, pl.h * scale));
    }

    // Active Shrines & Boss Altars
    for (const s of engine.shrines) {
      if (s.used) continue;
      const sx = (s.x - engine.player.x) * scale;
      const sy = (s.y - engine.player.y) * scale;
      ctx.fillStyle = s.isBossAltar ? '#ff4d8d' : s.color;
      ctx.beginPath();
      ctx.arc(sx, sy, s.isBossAltar ? 3.5 : 2.5, 0, Math.PI * 2);
      ctx.fill();
    }

    // Ground Chests (sparkling gold dots!)
    for (const pk of engine.pickups) {
      if (pk.kind !== 'chest') continue;
      const cx = (pk.x - engine.player.x) * scale;
      const cy = (pk.y - engine.player.y) * scale;
      ctx.fillStyle = '#facc15';
      ctx.strokeStyle = this.ink;
      ctx.lineWidth = 1;
      ctx.fillRect(cx - 2.5, cy - 2.5, 5, 5);
      ctx.strokeRect(cx - 2.5, cy - 2.5, 5, 5);
    }

    // Bosses (pulsing crown dot!)
    const pulse = 3.8 + Math.sin(t * 7) * 1.1;
    for (const b of engine.bosses) {
      const bx = Math.max(-r + 5, Math.min(r - 5, (b.x - engine.player.x) * scale));
      const by = Math.max(-r + 5, Math.min(r - 5, (b.y - engine.player.y) * scale));
      ctx.fillStyle = BOSSES[b.id].color;
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.arc(bx, by, pulse, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }

    // Player center dot
    ctx.fillStyle = map.accent;
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.arc(0, 0, 3.6, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    ctx.restore();
    // Crisp border ring drawn on top
    ctx.strokeStyle = this.ink;
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }
}
