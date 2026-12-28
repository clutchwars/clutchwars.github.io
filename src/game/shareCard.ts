import { HEROES } from './data/extras.ts';
import { MAPS } from './data/maps.ts';
import { WEAPONS } from './data/weapons.ts';
import type { HeroId, RunSummary, WeaponId } from './types.ts';

function formatTime(sec: number): string {
  const s = Math.floor(sec);
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}

function loadImage(src?: string): Promise<HTMLImageElement | null> {
  if (!src) return Promise.resolve(null);
  return new Promise((resolve) => {
    let settled = false;
    const done = (v: HTMLImageElement | null) => {
      if (settled) return;
      settled = true;
      resolve(v);
    };
    const img = new Image();
    img.onload = () => done(img);
    img.onerror = () => done(null);
    img.src = src;
    setTimeout(() => done(null), 2000);
  });
}

function roundRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number): void {
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, r);
}

export async function sharePolaroidRunCard(summary: RunSummary, heroId: HeroId): Promise<'shared' | 'downloaded' | 'failed'> {
  try {
    const W = 1080;
    const H = 1350;
    const canvas = document.createElement('canvas');
    canvas.width = W;
    canvas.height = H;
    const ctx = canvas.getContext('2d');
    if (!ctx) return 'failed';

    const map = MAPS[summary.mapId];
    const hero = HEROES[heroId] ?? HEROES.teal_polo_duo;
    const [thumb, clutch] = await Promise.all([
      loadImage(map.thumbnail),
      loadImage('./assets/cutouts/flower-clutch.png'),
    ]);

    // Pastel backdrop
    const bg = ctx.createLinearGradient(0, 0, W, H);
    bg.addColorStop(0, '#ffdce8');
    bg.addColorStop(0.5, '#f6ecff');
    bg.addColorStop(1, '#dcf5ee');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, W, H);

    // Outer Polaroid frame
    ctx.fillStyle = '#fff9f2';
    ctx.strokeStyle = '#241430';
    ctx.lineWidth = 10;
    roundRect(ctx, 74, 74, W - 148, H - 148, 38);
    ctx.fill();
    ctx.stroke();

    // Top badge
    ctx.fillStyle = summary.victory ? '#f59e0b' : '#ff4d8d';
    roundRect(ctx, W / 2 - 230, 118, 460, 56, 28);
    ctx.fill();
    ctx.strokeStyle = '#241430';
    ctx.lineWidth = 5;
    ctx.stroke();
    ctx.fillStyle = '#ffffff';
    ctx.font = '800 28px "Fredoka", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(summary.victory ? 'MOD 365 WRAPPED · DEC 31!' : 'CLUTCHWARS · MOD 365', W / 2, 146);

    // Title & Map
    ctx.fillStyle = '#241430';
    ctx.font = '700 62px "Fredoka", sans-serif';
    ctx.fillText(map.name, W / 2, 232);
    ctx.font = '800 28px "Nunito", sans-serif';
    ctx.fillStyle = '#6c567d';
    ctx.fillText(`${hero.icon} ${hero.name}  ·  ${summary.victory ? 'Victory' : 'Run Summary'}`, W / 2, 282);

    // Hero map photo window
    const px = 128;
    const py = 326;
    const pw = W - 256;
    const ph = 320;
    ctx.save();
    roundRect(ctx, px, py, pw, ph, 26);
    ctx.clip();
    if (thumb) {
      const sc = Math.max(pw / thumb.width, ph / thumb.height);
      const dw = thumb.width * sc;
      const dh = thumb.height * sc;
      ctx.drawImage(thumb, px + (pw - dw) / 2, py + (ph - dh) / 2, dw, dh);
    } else {
      ctx.fillStyle = map.bgPrimary;
      ctx.fillRect(px, py, pw, ph);
    }
    ctx.restore();
    ctx.strokeStyle = '#241430';
    ctx.lineWidth = 7;
    roundRect(ctx, px, py, pw, ph, 26);
    ctx.stroke();

    if (clutch) {
      ctx.save();
      ctx.translate(W - 150, 326);
      ctx.rotate(0.28);
      ctx.drawImage(clutch, -70, -60, 140, 120);
      ctx.restore();
    }

    // 4 Stat boxes
    const stats = [
      ['TIME', formatTime(summary.timeSec)],
      ['LEVEL / LOOP', `Lv ${summary.level} · ↻${summary.loopNumber}`],
      ['BONKED', String(summary.kills)],
      ['ℤ WRAPS', String(summary.wrapsCount)],
    ];
    for (let i = 0; i < 4; i++) {
      const col = i % 2;
      const row = Math.floor(i / 2);
      const bx = 128 + col * 424;
      const by = 684 + row * 126;
      ctx.fillStyle = '#ffffff';
      ctx.strokeStyle = '#241430';
      ctx.lineWidth = 5;
      roundRect(ctx, bx, by, 400, 106, 20);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#6c567d';
      ctx.font = '900 22px "Nunito", sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(stats[i]![0]!, bx + 200, by + 34);
      ctx.fillStyle = '#241430';
      ctx.font = '700 40px "Fredoka", sans-serif';
      ctx.fillText(stats[i]![1]!, bx + 200, by + 74);
    }

    // Weapon DPS bars
    const entries = Object.entries(summary.damageByWeapon ?? {})
      .filter(([, v]) => (v ?? 0) > 0)
      .sort((a, b) => (b[1] ?? 0) - (a[1] ?? 0))
      .slice(0, 4);
    const totalDmg = entries.reduce((s, [, v]) => s + (v ?? 0), 0) || 1;
    let dy = 964;
    ctx.textAlign = 'left';
    ctx.font = '700 24px "Fredoka", sans-serif';
    ctx.fillStyle = '#241430';
    ctx.fillText('Top Weapons', 132, dy - 16);
    for (const [wId, dmg] of entries) {
      const def = WEAPONS[wId as WeaponId];
      const pct = Math.round(((dmg ?? 0) / totalDmg) * 100);
      ctx.fillStyle = '#241430';
      ctx.font = '800 22px "Nunito", sans-serif';
      ctx.fillText(`${def?.icon ?? '✨'} ${def?.name ?? wId}`, 132, dy + 22);
      ctx.fillStyle = '#efe6f5';
      roundRect(ctx, 470, dy + 8, 390, 26, 13);
      ctx.fill();
      ctx.fillStyle = def?.color ?? '#ff6f9c';
      roundRect(ctx, 470, dy + 8, Math.max(24, (390 * pct) / 100), 26, 13);
      ctx.fill();
      ctx.strokeStyle = '#241430';
      ctx.lineWidth = 3;
      roundRect(ctx, 470, dy + 8, 390, 26, 13);
      ctx.stroke();
      ctx.fillStyle = '#241430';
      ctx.textAlign = 'right';
      ctx.fillText(`${pct}%`, W - 132, dy + 22);
      ctx.textAlign = 'left';
      dy += 48;
    }

    // Footer Polaroid caption
    ctx.textAlign = 'center';
    ctx.fillStyle = '#ff4d8d';
    ctx.font = '700 32px "Fredoka", sans-serif';
    ctx.fillText('Happy 31st December · Integers Wrap Forever ℤ', W / 2, H - 128);

    const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/png'));
    if (!blob) return 'failed';
    const file = new File([blob], 'clutchwars-mod365.png', { type: 'image/png' });

    const isMobile = /iPhone|iPad|iPod|Android/i.test(navigator.userAgent);
    if (isMobile && navigator.canShare && navigator.canShare({ files: [file] }) && navigator.share) {
      await navigator.share({
        title: 'CLUTCHWARS: Mod 365',
        text: `${map.name} · ${formatTime(summary.timeSec)} · Lv ${summary.level}!`,
        files: [file],
      });
      return 'shared';
    }

    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'clutchwars-mod365.png';
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1500);
    return 'downloaded';
  } catch {
    return 'failed';
  }
}
