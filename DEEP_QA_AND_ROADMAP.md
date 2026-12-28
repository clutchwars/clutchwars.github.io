# CLUTCHWARS: Mod 365 — Deep QA, Stress Test, Bug Audit & Feature Roadmap

> **Scope:** Read-only deep dive conducted across 4 parallel streams (Live Playwright E2E & FPS, Node Stress/Invariant Harness, Line-by-Line Code Audit, and VS/Megabonk/PWA Research). **Zero repo files were modified**, and your local `localStorage` save (`53/60` Codex, `11/11` Vault, `9` runs, `599` coins) was backed up and restored intact.

---

## Executive Summary

| Stream | Result | Highlight |
| :--- | :--- | :--- |
| **Live Browser FPS** | **136.1 FPS** normal / **132.6 FPS** max stress | `avg 7.54 ms`, `p95 9.8 ms` at `165` enemies + `3` bosses + `4` evolved weapons + `APEX SLAM`! |
| **Node Mass Stress Test** | **0 NaN / Infinity** across `36,000` ticks | Even at **500 simultaneous monsters**: `1.47 ms/tick` avg (`2.46 ms` p95)! |
| **Weapon Direction & Accuracy** | **9/9 aimed weapons `minDot = 1.000`** | All 13 weapons + 6 evolutions pass 0-enemy & exact-overlap (`dx=dy=0`) edge cases + 4/4 wrap edges. |
| **Codebase Bug Audit** | **27 verified bugs** (`4 P0` · `13 P1` · `7 P2` · `3 P3`) | #1 killer caught live by *both* Auditor and Stress Tester: **walking UP stairs never lifts `player.z`**! |
| **Playwright E2E Flow** | All 7 Codex tabs, Shop, Vault, Rollers, Pause, Game Over pass | Zero 404s, `30/30` assets valid, zero console errors. Found landscape Title fold clipping + Space blocked in roast `<input>`. |
| **VS / Megabonk Roadmap** | **19 genuinely missing features** | Ranked pre–Dec 31 build order (Combo/Gold Fever, Grimoire, Skip/Banish/Lock, Secret Codes, Heroes, Dec 31 Finale, PWA, DPS Share Card). |

---

## 1. Critical & Major Bugs Found (Fix Before Dec 31!)

> [!CAUTION]
> **The #1 gameplay bug (`P0-1`) was independently reproduced by BOTH the Code Auditor and the Stress Tester.** Because `updatePlayer()` only snaps `p.z = p.groundZ` when *descending*, walking **UP** stairs leaves `player.z` stuck at `0`, causing you to sink under the 3D deck, miss the `+35% / +55%` high-ground bonus, take hits from ground mobs, and get ejected back down the ramp!

### P0 — Critical Blockers (Fix First!)
1. **Ascending stairs never raises `player.z` (or `enemy.z`)** — `src/game/engine.ts:1548-1565`, `engine.ts:3024-3027`.
   - *Repro:* Walk north up BHS `BREWERY DECK ▲` south ramp → `groundZ = 50.0, z = 0.0, highGroundMult(0) = 1.0` → ejected south at `y = 34.8`. Continuous `Ground → T1 → T2 → T3` left `z = 0.0` on all 5 maps.
   - *Fix:* When grounded/not launching (`vz <= 0 && !ultActiveAir && !slamming`), snap `z = groundZ` upward as well when `groundZ - z <= 22` (mirror for enemies).
2. **`importSaveCode()` bypasses sanitization (Stored XSS + permanent save-brick crash)** — `src/game/save.ts:199-213`, `src/game/ui.ts:882-919`.
   - *Impact:* Malformed/malicious backup codes execute HTML in Codex History (`bossesKilled` / `mapId`) or throw `TypeError` on reload (`difficulty: "bad"`, `metaLevels: null`, `devRoastsCustom: [123]`). Also `roast-chip` only escapes `<`. `loadSave()` doesn't clamp negative `coins` or `metaLevels.hp = 999`.
   - *Fix:* Route both `loadSave()` and `importSaveCode()` through one strict `sanitizeSave()` helper + full `escapeHtml()`.
3. **Global `keydown` blocks `Space` and Arrow keys inside Roast Editor `<input>` fields** — `src/main.ts:161-190`.
   - *Impact:* You literally cannot type spaces or move the cursor while writing custom `DEV`/`VIRAL` roast lines, and typed keys accumulate in `keys`.
   - *Fix:* Return early when `e.target` is an `HTMLInputElement`, `HTMLTextAreaElement`, or `isContentEditable`.
4. **Mobile touch scrolling blocked in Title, Codex, Shop & Vault** — `src/styles.css:23-35`.
   - *Impact:* `html, body, #app { touch-action: none; }` is never overridden on `.screen-overlay`, `.panel-card`, or `.map-grid`.
   - *Fix:* Set `touch-action: pan-y; -webkit-overflow-scrolling: touch;` on scrollable modal/list containers.

### P1 — Major Gameplay, Terrain, Audio & UI Bugs
| # | Area | Exact Finding | File & Line |
| :--- | :--- | :--- | :--- |
| 5 | **Shrines under buildings & ignoring Z** | `ANVIL` at `(0,-470)` spawns inside `streets_of_europe`'s Belltower and `phoenix_mall`'s `NORTH CATWALK ▲`; `bhs` `GREED ×2` (`-250,-220`) overlaps `METRO LINE 3` / `CONCOURSE`; idling on `3F` silently charges a `z=0` shrine underneath! | `engine.ts:1223-1229, 1764-1878` |
| 6 | **3F stair overhangs & impassable steps** | Every map's 3F south stair overhangs T2 by `4–12px` (`osho_garden` & `streets_of_europe` 3F stairs overlap 2F stairs; `osho` `MEDITATION ▲` overhangs onto `z=0`). `fc_road` `WEST/EAST STAIR → FC SKYWALK` (`42→64`, `dz=22`) & `bhs` `CONCOURSE → METRO` (`42→66`, `dz=24`) exceed the `20px` walk-up lip and block walking! | `engine.ts:344-732` |
| 7 | **Props spawning inside buildings** | `tryPlaceProp()` and `nearPads` don't check `this.platforms`, hiding solid obstacles, escalators, and jump pads under buildings (e.g. `osho` pad inside `STREAM BRIDGE`/`LOTUS BRIDGE`, `phoenix` pads inside `BOUTIQUE`/`SOUTH CATWALK`). | `engine.ts:1098-1221` |
| 8 | **Rectangular hitboxes on round/diamond/organic shapes** | Physics treat `circle`, `octagon`, `diamond`, `organic_slab`, `pagoda_eaves`, and `arch_bridge` as sharp rectangles; `west`/`east` ramp logic exists in engine while renderer draws only `south`. | `engine.ts:806-813, 1526-1540` · `renderer.ts:1399` |
| 9 | **`midnight_clock` `0s` does nothing** | Countdown clamps at `0` with zero penalty, enrage, or wrap event despite lore promising defeat before `00:00:00`. | `engine.ts:3114-3116` |
| 10 | **Double-counted rewards after `KEEP LOOPING (∞)`** | Victory banks rewards & creates a `history` entry; dying later after continuing calls `onRunEnd()` again with cumulative totals. | `engine.ts:3426-3431, 3477-3479` |
| 11 | **Modal overwrite, `if` XP, & >4 weapon bypass** | Touching 2 XP gems or XP + chest in one frame overwrites the first modal (no `break`/queue). Merged XP gems only level up once (`if` instead of `while`). `triple`/`double` rolls bypass the 4-weapon cap. | `engine.ts:3562-3585, 3684-3765, 3883-3890` |
| 12 | **iOS Safari `'interrupted'` Audio & music jitter** | `audio.ts` only resumes `'suspended'`, never `'interrupted'`. Music runs during `paused`/`hidden` and restarts off-beat on every modal close. | `audio.ts:95-190` · `main.ts:68-75, 259-263` |
| 13 | **Space/Enter closes spinning Chest reel early** | `main.ts` dismisses `chest` after `350ms` even while spinning (`#chest-frame.spinning`), hiding what relic/jackpot you won! | `main.ts:172-174` |
| 14 | **Stuck keys & frozen joystick on blur/modal** | `keys` and `joyPointerId`/DOM knob aren't cleared on `blur`, `visibilitychange`, or mode changes away from `playing`. | `main.ts:159-192, 248-263` |
| 15 | **Duplicated CSS in `@media` + missing `100dvh` & landscape** | Lines `1347-1535` copy-paste keyframes/chest/roast/history styles inside `@media (min-width: 760px)`. On `844×390` landscape phones, `PLAY` button sits below fold (`y=504 > 390`). Missing `env(safe-area-inset-left/right)`. | `styles.css:27, 60, 1347-1535` |
| 16 | **Enemy wall-pinning, separation OOB & stacking bug** | `blockedByWall` skips both X/Y (no sliding); separation pushes enemies into walls/OOB; `stackHostUid` never increments `host.stackLevel` (up to `18` riders overlap identically on 1 host); `cliffFallDrop` only fires to `z <= 4` (misses `3F→2F` & `2F→1F` drops). | `engine.ts:2835-2858, 2996-3095` |
| 17 | **Milestones not persisted immediately** | `discoveredEvolutions`, `synergyUnlocked`, `hitLevel31`, and `intMaxTriggered` skip `persistSave()` until run end; `buildSummary` reports global `save.intMaxTriggered` instead of per-run. | `engine.ts:3465, 3568, 3822, 3914` |

### P2 — Moderate Combat, Hitbox, Copy & Data Mismatches
- **`eigen_arrow` homing boomerangs toward player** (`engine.ts:2485-2498`): Searches nearest target from `(p.x, p.y)` instead of `(pr.x, pr.y)`.
- **`sine_wave_chalk` frame-1 sideways kick** (`engine.ts:2500-2506`): Uses `Math.cos(pr.life * 22)` instead of elapsed time `Math.sin((pr.maxLife - pr.life) * 22)`.
- **`chalk_barrage` lands at `z <= 0`** (`engine.ts:2385-2464`): Overshoots from 3F rooftops (+48% distance) and passes through decks.
- **Weapon edge imbalances** (`engine.ts:1920-1934, 2508-2615, 3377, 3448, 3473`):
  - `cyclic_ring`/`zero_supernova` wrap against viewport size (strong on `390px` phones, far weaker on `1920px` desktops).
  - `zero_supernova` `wrapExplode`, `superman_rocket` AoE, `compass_orbit`, and `static_arc` miss bosses and/or pillars; `damageBoss` lacks `if (b.hp <= 0) return;`.
  - `damagePlayer(0)` deals `1` damage; `int_max_key` divides knockback by literal `100`.
- **Falling pillar visual half of hitbox** (`renderer.ts:1627-1672`): Visual shaft ~`92×39px` vs hitbox `152×96px`. Respawn loop skips shrines/jump pads.
- **Boss radial shots & telegraphs ignore elevation** (`engine.ts:2551, 3249`): Standing on any `1F–3F` deck makes you immune to boss shots even when the boss is on the same deck; `drawArcs` hardcodes `y - 12`.
- **Copy/UI drift:**
  - Vault Letter #04 says *"Finish 1 run"* (actually requires beating DEV / BHS Lv 10 / 2:30 / winning BHS).
  - Map unlock hints omit the time-based unlocks (`2:30–4:00`).
  - `tome_bell` (`-9%` vs `-8%`), `modulo` (`+12%` vs `+10%`), `topology` (`+18%` vs `+12%`), `maskawala_hc` (`30` vs `25`), `strict_teacher_glare` (*Sturdy Stance* unused), `cold_hands_glove` (extra stacks don't scale pulse).
  - `save.ts:105-106` migration resets `devRoastsCustom` if user keeps only `"Bro wait listen to my opinion—"`.
  - `renderChest` plays `'chest'` SFX twice; `clipboard?.writeText` says `'Copied!'` even when blocked; `drawBossSpeechBubbles` can clip wide roasts; `painting-lotus-pot.jpg` missing from preload list; `flower-clutch.png` is `67×59` (slightly soft in `88×88` chest reel).
  - Dead fields: `save.cursedRunSurvived`, `pr.waveOriginY`, `pendingInput.jumpHeld`, `.joystick-zone`, duplicate `bestLoop` vs `bestLoopEver`, internal `chaiSpeedTimer` (rename to `hotChocSpeedTimer`!).

### P3 — Performance & Polish
- **Lazy-load map art** (`main.ts:35-39`): Eagerly decoding all 5 `1024×1024` JPEGs consumes ~`20 MB` GPU bitmap memory on startup when only `bhs` is unlocked initially.
- **Reduce per-frame GC** (`engine.ts:2789, 3040, 4131-4154`): Reuse spatial-grid `Map`/arrays and use in-place compaction instead of `.filter()`/`.sort()` every tick.
- `MAX_GROUND_PICKUPS (90)` soft-cap exceeded slightly on `fc_road` (`93`) and mass stress (`91–92`) due to hearts/chests/magnetized items bypassing the merge check.
- `ui.ts:813`: `#end-retry` uses `this.selectedMap` instead of `this.engine.mapId`.
- `renderer.ts:1628`: `performBonkSlam` shockwave ring spawns at `z: 3` instead of `p.groundZ + 3` (hidden under elevated decks).
- `renderer.ts:533`: Procedural fallback for Europe uses even `step = 72` (`(x+y)&1` yields 1 flat color).

---

## 2. Stress Test & Benchmark Results

> Standalone script saved at [stress_test.ts](file:///Users/apple/.gemini/antigravity-cli/brain/e2d6df91-3690-499e-a581-9405bcd2aff6/scratch/stress_test.ts) (`378` checks run, `1m08s`). Zero repo files touched.

### Mass Monster Stress (60 runs: 5 maps × 3 difficulties × 4 counts, `600` ticks each)
| Monsters | Avg ms/tick | Avg p95 ms | Worst Max ms | Max Heap Δ | Peak Enemies | Peak Particles | Peak Floats | Peak Pickups | NaN / Inf |
| ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| **50** | `0.251 ms` | `0.595 ms` | `3.102 ms` | `14.38 MB` | 78 | 300 | 64 | 91 | **0** |
| **150** | `0.501 ms` | `0.928 ms` | `15.468 ms` | `23.91 MB` | 165 | 300 | 64 | 92 | **0** |
| **300** | `0.856 ms` | `1.401 ms` | `18.554 ms` | `52.64 MB` | 300 | 300 | 64 | 86 | **0** |
| **500** | `1.466 ms` | `2.462 ms` | `18.157 ms` | `44.43 MB` | 500 | 300 | 64 | 92 | **0** |

### 10 Virtual Minutes Endurance (`18,000` ticks × 5 maps)
- All 5 maps stayed strictly bounded on `enemies (165)`, `particles (300)`, `floats (64)`, `chests (<=3)`, **zero NaN/Inf**, reaching `Lv 22–27` and `1,898–5,783` kills (`fc_road` hit `pkPkp=93`, soft-cap note above).

### Weapon Accuracy (13 Base + 6 Evolutions × 8 Compass Directions)
- **9/9 aimed weapons** (`chafa_clutch`, `lotus_lure`, `laadla_stick`, `superman_rocket`, `red_pen_slash`, `chalk_barrage`, `sine_wave_chalk`, `collar_storm`, `final_verdict`): **`8/8` fired, `8/8` hit, `minDot = 1.000`**!
- **Omni/orbital (`8/8` hit)**: `headphones_bass`, `static_arc`, `compass_orbit`, `auto_horn`, `garba_vortex`, `zero_supernova`, `monsoon_tesla`, `concert_drop`.
- **Intentional rotating sprays (Lv 1, 2-angle)**: `dandiya_twirl` (`4/8`), `cyclic_ring` (`6/8`).
- **0-enemy fire & exact `dx=dy=0` overlap**: `19/19` PASS (zero NaN/crash).
- **4-edge screen wrap (`390×844`)**: `cyclic_ring` & `zero_supernova` **4/4 PASS** (`damage × 1.18`, `hitIds` cleared, `wrapExplode` hits!).

### Elevation, Stacking, Pillars & Bosses
- **20 simultaneous elite cliff drops (all 5 maps):** `20/20` damaged, `cliffDrops=20`, `0` NaN.
- **60 enemies climbing 3-story towers:** `maxClimbers=6` (cap held), `60/60` reach T1 & T3 across all 5 maps.
- **100 overlapping dense enemies (stacking):** `maxStackCount=18`, `cycle=false`, `0` orphans after carrier kill or `APEX SLAM`.
- **All 7 pillars shattered simultaneously in 100-enemy horde:** `37–41` crushes/map, `0` NaN, clean respawn.
- **6 simultaneous bosses + 12 altars:** `0` NaN, `0` orphan altars on kill, clean `victory` trigger.
- **Assets:** `30/30` referenced paths exist on disk.

---

## 3. Feature & Production-Readiness Roadmap (VS / Megabonk / Brotato / PWA)

> Filtered strictly against what CLUTCHWARS already ships (no duplicates!). Respects all guardrails: no coffee/tea/chai/milk as positive items, clutches (never hairpins), respectful art-reference charms, `teal_polo` static-shock centerpiece, `YoUttsu` / `CLUTCHWARS` branding.

### Tier A — Quick High-Impact Wins (1–3 hrs each)
1. **Live Combo / "MOD-365 FEVER" Meter** *(from VS Gold Fever)* — Hook up already-tracked `combo` (`engine.ts:148`) on the HUD; hit `25× / 50× / 100×` for gold rim, sparkle audio & 2× coins!
2. **Pause-Screen Evolution Grimoire ("Lesson Plan Pairs")** *(from VS Grim Grimoire)* — Show owned/ready/silhouette Weapon + Tome pairs right inside Pause.
3. **Skip / Banish / Lock on Level-Up** *(from Brotato & VS)* — *Leave on Read* (`+20%` XP skip), *Send to Backbench* (`2/run` banish), *Clip It!* (`1/run` yellow clutch lock into next roll).
4. **Vault Secret Spell Codes** *(from VS Forbidden Scrolls)* — Hidden input (tap floating clutch 5× or bottom of Vault) for codes like `MOD365`, `MEOWGHOP`, `NOMILK`, `TEALPOLO`, `MASKAWALA`, `YOUTTSU`!
5. **Run Modifiers: Hurry / Hyper / Inverse** *(from VS)* — *Hurry* (2× clock sprint), *Hyper* (+25% speed/+50% coins), *Inverse* (`−ℤ` flipped palette, +60% HP, +1 reroll/banish).
6. **Multi-Item 1 / 3 / 5 Treasure Chests** *(from VS)* — Luck-scaled Triple/5-Slot Jackpot Rain chest fanfares.
7. **Circular Corner Mini-Map Radar** *(from Megabonk)* — `92×92` pastel radar showing platforms, shrines, dropped chests, bosses & active altars.

### Tier B — Big Replayability Upgrades (Half-day–1 day each)
8. **4+ Playable Hero Variants ("Eras of Her")** *(from Megabonk)* — *Teal Polo Duo* (`chafa_clutch`), *Yellow Dress* (`dandiya_twirl` + Luck/lantern slow), *Mikasa Scarf Sprinter* (`laadla_stick` + dash haste), *Rocket-Lifting Hero* (`superman_rocket` + +35% APEX SLAM), plus secret *Stationary Scooter Queen*!
9. **Sticky-Note Arcanas (3 rule-bending blessings per run)** *(from VS)* — Pick at `0:00`, `2:00`, `4:00`: *No Plain Milk Allowed* (overheal burst), *Static Season* (dash lightning), *Proof by Vibes* (+2 wraps/+crit), *Baner Downhill* (bunnyhop speed), *Art Class Sketchbook* (+40% museum charm auras), *Ghop Ghop Ghop* (echo stun slams).
10. **Dynamic In-Run Mini-Events & Supply Pods** *(from DRG: Survivor)* — *FC Road Rush Hour* auto wave, parachuting *Home Tiffin Drop Pod*, *Lotus Bloom* coin-pinata macaques, *DEV Mic-Drop Ambush* for a free Anvil.
11. **Remaining 7 Evolutions + Weapon Unions + 4th Art Charm** *(from VS)* — Evolve `lotus_lure`, `laadla_stick`, `superman_rocket`, `compass_orbit`, `auto_horn`, `chalk_barrage`, `sine_wave_chalk`; add slot-freeing Unions (*Lake-Day Rescue Bouquet*, *MEOW Missile Plunger*, *Fourier Mod-365 Harmony*); wire unused `painting-lotus-pot.jpg` into a positive **Floral Vase Charm** relic.
12. **Item Tags & Set Bonuses + Extra Synergies** *(from Brotato)* — Tags (`CLUTCH`, `MATH`, `PUNE`, `ART`, `FESTIVE`) + 3/3 mini bonuses (*Gallery Aura*, *Q.E.D. Mastery*, *Local Legend*) + *Full Belly Buff* (`home_tiffin` + `maskawala_hc`).
13. **Bunnyhop / Ramp-Surf Momentum & Boss Portals** *(from Megabonk)* — Timed hops chain `+12%` speed (up to 3×) + optional portal after boss kill to jump straight to the next Pune map keeping your build!
14. **Mod-365 Challenge Contracts** *(from Megabonk)* — 6 stamp-card challenges awarding permanent `+2%` coin gain each.
15. **Limit Break Post-Max Scaling** *(from VS)* — Infinite `★+N` overflow upgrades for evolved weapons.

### Tier C — Production Polish & Dec 31 Anniversary Finale
16. **Dec 31 Real-Time IST Countdown & Midnight Finale** — Live twinkling countdown pill (`Xd Yh Zm to Mod-365 Wrap`) transforming on Dec 31 / Jan 1 into watercolor fireworks, `23:59:50 → 00:00:00` countdown burst, and commemorative **Midnight Crown** halo (with *Replay Finale* unlock!).
17. **True Offline PWA (`manifest.webmanifest` + Service Worker + iOS icons)** — Cache-first SW honoring `base: './'` for GitHub Pages (`dist/` is only `4.4 MB`!), `180×180` apple-touch-icon, standalone portrait install prompt.
18. **Post-Run Per-Weapon DPS Chart & Polaroid PNG Share Card** — Track `damageByWeapon` (wire up existing hidden `RunSummary` stats!), render horizontal DPS % bars, and generate a `1080×1350` Polaroid PNG handed to `navigator.share({ files })` (native WhatsApp/IG Story sheet on phones!).
19. **Mobile Comfort Pack** — Haptics (`navigator.vibrate`, guarded for iOS), Screen Wake Lock during active runs, **Battery/Lite FX Mode** (DPR `1.0`, fewer particles), **Reduced Motion** (respecting `prefers-reduced-motion`), and lefty thumb-zone flip.

---

## 4. Suggested Action Plan (When You're Back)
1. **Batch 1 — Critical Stability & Bug Squash (Highest ROI, ~1.5–2 hrs):** Fix ALL 4 P0s (ramp-up `z` snap, `sanitizeSave` + `escapeHtml`, `keydown` input guard, `touch-action: pan-y`) + top P1s (3F stair overhangs, `FC SKYWALK`/`METRO` step heights, overlapping shrines/props + Z-check, `midnight_clock` `0s` event, `KEEP LOOPING` double-bank, `levelup`/`chest` queue + 4-weapon cap, iOS `'interrupted'` audio, stuck keys/joystick, `landscape` CSS & duplicate `@media` cleanup, `stackHostUid` rider cap + wall-sliding, `discoveredEvolutions` persistence).
2. **Batch 2 — Pre–Dec 31 Dopamine & Gift Magic:** `#1` Live Combo / Fever · `#2` Pause Recipe Grimoire · `#3` Skip/Banish/Lock · `#4` Vault Secret Codes · `#16` Dec 31 Finale Countdown · `#18` DPS Chart + Polaroid PNG Share Card.
3. **Batch 3 — PWA & Mobile Polish:** `#17` Offline PWA + Icons · `#19` Haptics / Wake Lock / Reduced Motion / Lite FX · `#6` 1/3/5 Chests · `#7` Mini-Map Radar.
4. **Post–Dec 31 (Mod 365 v1.1):** Heroes, Arcanas, Dynamic Events, Remaining Evolutions & Unions, Bunnyhop/Portals, Challenges, Limit Break.

> Reply with which batch(es) you want built first (e.g., *"fix all P0 + P1 bugs"* or *"do Batch 1 + Dec 31 finale"*), and I'll jump straight in!
