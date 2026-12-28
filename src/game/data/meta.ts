import type { MetaUpgradeDef, SaveData, VaultLetterDef } from '../types.ts';

export const STICKY_NOTE_MESSAGES: string[] = [
  'drink water 💛',
  'no milk allowed.',
  'maskawala hot chocolate soon? 🍫',
  'baner hills or baneshwar? 🌿',
  'maka laadle meow 🐱',
  'you are literally superman 🚀',
  'still smiling in nali ki baas 😌',
  'keep clutching my collars 🌼',
  'proud of you always ✨',
  'integers wrap forever ℤ',
  "don't wade into deep lakes!! 🪷",
  'dandiya rematch when? 🥢',
];

export interface GalleryMemory {
  id: string;
  title: string;
  caption: string;
  image: string;
  tag: string;
}

export const GALLERY_MEMORIES: GalleryMemory[] = [
  { id: 'mall', title: 'Phoenix Mall · Dec', caption: 'Went in "as friends", left holding hands thanks to static wool shocks.', image: './assets/cutouts/mall-polaroid.jpg', tag: 'ORIGIN' },
  { id: 'clutch', title: 'Collar Clutch', caption: 'The exact yellow flower clutch clipped on his deep-teal knit polo.', image: './assets/cutouts/dmart-clutch-polaroid.jpg', tag: 'CUTOUT' },
  { id: 'trio', title: 'Us, DEV & Viral', caption: 'Left: me · Middle: DEV (boss!) · Right: Viral.', image: './assets/cutouts/trio-friends.jpg', tag: 'SQUAD' },
  { id: 'europe', title: 'Streets of Europe', caption: 'Yellow dress under the glowing hot-air-balloon lanterns.', image: './assets/cutouts/europe-polaroid.jpg', tag: 'DATE' },
  { id: 'lake', title: 'Quarry Lake · Maka Laadle', caption: 'Holding hands right where "Main keha laadle… MEOW! Ghop ghop ghop!" happened.', image: './assets/cutouts/lake-hands-polaroid.jpg', tag: 'MEME' },
  { id: 'navratri', title: 'Navratri Dandiya', caption: 'Bandhani pillars, coconut lights, and spinning dandiya sticks.', image: './assets/cutouts/navratri-polaroid.jpg', tag: 'FESTIVAL' },
  { id: 'mikasa', title: 'Mikasa Scarf', caption: 'Maroon knitted Attack on Titan scarf looking way too cozy.', image: './assets/cutouts/mikasa-polaroid.jpg', tag: 'GIFT' },
  { id: 'scooter', title: "Hippie@ Retro 70's Scooter", caption: 'Totally stationary bar scooter, maximum fake-driving attitude.', image: './assets/cutouts/scooter-polaroid.jpg', tag: 'NIGHT OUT' },
  { id: 'glare', title: "Driver's License Denied", caption: 'Zero motion, 100% intensity.', image: './assets/cutouts/scooter-glare.jpg', tag: 'MEME' },
  { id: 'superman', title: 'Rocket-Lifting Hero', caption: 'Casually holding up a whole missile for the camera.', image: './assets/cutouts/superman-rocket.jpg', tag: 'LEGENDARY' },
  { id: 'tiffin', title: 'Home-Cooked Tiffin', caption: 'Blue steel bowls of aloo sabzi + roti she cooked for him.', image: './assets/cutouts/tiffin-polaroid.jpg', tag: 'FOOD' },
  { id: 'bhs', title: 'BHS Nights Skyline', caption: 'Cohesity lights & the glowing Baner Metro viaduct.', image: './assets/cutouts/bhs-night-view.jpg', tag: 'MAP' },
  { id: 'osho', title: 'Osho Garden', caption: 'Nali ki baas aate hue bhi khush hote hue hum.', image: './assets/cutouts/osho-garden.jpg', tag: 'MAP' },
  { id: 'fc', title: '#अद्वितीय PUNE · FC Road', caption: 'Rain-slicked zebra crossings, banyan shade, and Shivajinagar days.', image: './assets/cutouts/fc-road-pune.jpg', tag: 'MAP' },
  { id: 'mandala', title: 'Art Ref · Gold Mandala', caption: 'Museum rosette reference saved for her paintings.', image: './assets/cutouts/painting-mandala.jpg', tag: 'PAINTING' },
  { id: 'pot', title: 'Art Ref · Floral Vase', caption: 'Hand-painted botanical panel inspiration.', image: './assets/cutouts/painting-lotus-pot.jpg', tag: 'PAINTING' },
  { id: 'krishna', title: 'Art Ref · Flute & Peacock', caption: 'Traditional swing painting saved for her sketchbook.', image: './assets/cutouts/painting-krishna.jpg', tag: 'PAINTING' },
  { id: 'hanuman', title: 'Art Ref · Mace Panel', caption: 'Bold museum artwork reference.', image: './assets/cutouts/painting-hanuman.jpg', tag: 'PAINTING' },
];

export const META_UPGRADES: MetaUpgradeDef[] = [
  {
    id: 'hp',
    name: 'Hot Cocoa Shield',
    icon: '🍫',
    desc: 'Maskawala & Co fueled max HP',
    maxLevel: 6,
    baseCost: 25,
    costStep: 25,
    perLevelLabel: '+15 HP',
  },
  {
    id: 'damage',
    name: 'Clutch Sharpness',
    icon: '🌼',
    desc: 'Stronger all-weapon bonks',
    maxLevel: 6,
    baseCost: 30,
    costStep: 30,
    perLevelLabel: '+8% DMG',
  },
  {
    id: 'speed',
    name: 'Baner Hills Pace',
    icon: '👟',
    desc: 'Faster sprints & scooter slides',
    maxLevel: 5,
    baseCost: 25,
    costStep: 28,
    perLevelLabel: '+6% SPD',
  },
  {
    id: 'jump',
    name: 'Air Bonk Spring',
    icon: '🦘',
    desc: 'Higher jumps & bigger slams',
    maxLevel: 5,
    baseCost: 25,
    costStep: 25,
    perLevelLabel: '+12% SLAM',
  },
  {
    id: 'xp',
    name: 'Sticky Note Wisdom',
    icon: '📝',
    desc: 'Level up faster every run',
    maxLevel: 5,
    baseCost: 30,
    costStep: 35,
    perLevelLabel: '+10% XP',
  },
  {
    id: 'luck',
    name: 'Mod-365 Luck',
    icon: '🍀',
    desc: 'Higher Epic/Mythic odds',
    maxLevel: 5,
    baseCost: 35,
    costStep: 40,
    perLevelLabel: '+10% LUCK',
  },
  {
    id: 'static',
    name: 'Dry December Air',
    icon: '⚡',
    desc: 'Build static charge faster',
    maxLevel: 5,
    baseCost: 30,
    costStep: 30,
    perLevelLabel: '+18% ESD',
  },
  {
    id: 'magnet',
    name: 'Sticker Magnet',
    icon: '🧲',
    desc: 'Grab XP gems from afar',
    maxLevel: 5,
    baseCost: 20,
    costStep: 25,
    perLevelLabel: '+18% RNG',
  },
];

export const VAULT_LETTERS: VaultLetterDef[] = [
  {
    id: 'welcome_mod365',
    title: 'Note #00 · Welcome to CLUTCHWARS',
    conditionLabel: 'Unlocked immediately',
    icon: '💌',
    polaroid: './assets/cutouts/mall-polaroid.jpg',
    body: `Happy 31st December.\n\nNo boring photo-collage timeline this time. Instead, I built you a chaotic little infinite universe where integers wrap forever, fake reals & plain milk get bonked, yellow flower clutches clip onto everything, Maskawala hot chocolate heals the soul, and Dev literally appears as a horned boss you can mute.\n\nUnlock all 10 sealed notes below by playing, discovering relics, and surviving the year.`,
    check: () => true,
  },
  {
    id: 'dev_muted',
    title: 'Note #01 · Successfully Muted DEV',
    conditionLabel: 'Defeat Boss: DEV',
    icon: '🔇',
    polaroid: './assets/cutouts/trio-friends.jpg',
    body: `Congratulations, you officially silenced Dev before he could finish his sentence.\n\n(Viral stayed out of trouble right beside him.) Whenever life gets noisy, remember you've got a glowing little MUTE pad ready.`,
    check: (s: SaveData) => s.devDefeated > 0,
  },
  {
    id: 'hold_my_hand',
    title: 'Note #02 · That Teal Polo Evening',
    conditionLabel: 'Trigger "HOLD MY HAND" synergy',
    icon: '⚡',
    polaroid: './assets/cutouts/dmart-clutch-polaroid.jpg',
    body: `Walking into Phoenix Mall "just as friends" wearing that ridiculous teal knit polo was genuinely the smartest accidental decision of my life.\n\nThank you for getting shocked, holding my hand anyway, and still pinning yellow flower clutches onto my collars in random aisles.`,
    check: (s: SaveData) => s.synergyUnlocked,
  },
  {
    id: 'true_infinity',
    title: 'Note #03 · Proof That ℤ Wraps',
    conditionLabel: 'Trigger INT_MAX wrap OR hit Level 31',
    icon: 'ℤ',
    polaroid: './assets/cutouts/lake-hands-polaroid.jpg',
    body: `Theorem: The best things wrap around instead of ending.\n\nProof:\n1. Dec 31 wraps right back to Jan 1 (mod 365).\n2. Baner/BHS, Baner Hills, Baneshwar, Osho Garden & FC Road all loop seamlessly.\n3. Even a quarry boulder stick becomes "Main keha laadle… MEOW! Ghop ghop ghop!"\n\nTherefore, ℝ and ℂ can stay mad. Us = cyclic infinite group. Q.E.D. ∎`,
    check: (s: SaveData) => s.intMaxTriggered || s.hitLevel31,
  },
  {
    id: 'osho_happy',
    title: 'Note #04 · Still Smiling in Nali Ki Baas',
    conditionLabel: 'Finish 1 run (or reach Lv 6)',
    icon: '🌿',
    polaroid: './assets/cutouts/osho-garden.jpg',
    body: `Somehow you turned a bamboo trail smelling mildly of Koregaon Park nali into one of the happiest walks ever.\n\nThat's honestly my favorite superpower of yours — you make literally every random detour feel like a core memory.`,
    check: (s: SaveData) => s.totalRuns >= 1 || s.bestLevel >= 6,
  },
  {
    id: 'hot_choc_tiffin',
    title: 'Note #05 · Maskawala & Steel Bowls',
    conditionLabel: 'Find Maskawala HC OR Home Tiffin',
    icon: '🍫',
    polaroid: './assets/cutouts/tiffin-polaroid.jpg',
    body: `Strict house rules recorded forever:\n• NO plain milk.\n• NO coffee.\n• NO tea.\n• YES Maskawala & Co hot chocolate.\n• YES blue steel bowls of aloo sabzi & roti cooked with way too much love.\n\nSeriously, thank you for feeding me and brightening ordinary weekdays.`,
    check: (s: SaveData) => s.discoveredRelics.includes('maskawala_hc') || s.discoveredRelics.includes('home_tiffin'),
  },
  {
    id: 'yellow_dress_date',
    title: 'Note #06 · Yellow Dress & Lanterns',
    conditionLabel: 'Reach Level 10 OR discover 15 Codex entries',
    icon: '🏮',
    polaroid: './assets/cutouts/europe-polaroid.jpg',
    body: `Still not over how pretty you looked in that yellow dress under the hot-air-balloon lanterns at Streets of Europe.\n\nHere's to way more dressed-up dates, unhurried walks, and pretending Pune corners are tiny movie sets.`,
    check: (s: SaveData) =>
      s.bestLevel >= 10 ||
      s.discoveredWeapons.length + s.discoveredTomes.length + s.discoveredRelics.length >= 15,
  },
  {
    id: 'dandiya_mikasa',
    title: 'Note #07 · Dandiya & Maroon Knit',
    conditionLabel: 'Find Mikasa Scarf OR Dandiya Twirl',
    icon: '🧣',
    polaroid: './assets/cutouts/mikasa-polaroid.jpg',
    body: `From spinning dandiya sticks at Navratri to wrapping yourself up in the maroon Mikasa scarf like a mischievous anime protagonist — you pull off every era effortlessly.\n\n(Also yes, the scarf still looks 10x better on you.)`,
    check: (s: SaveData) => s.discoveredRelics.includes('mikasa_scarf') || s.discoveredWeapons.includes('dandiya_twirl'),
  },
  {
    id: 'scooter_superman',
    title: 'Note #08 · Zero License, Full Missile Power',
    conditionLabel: 'Find Hippie@ Scooter OR Superman Mode',
    icon: '🛵',
    polaroid: './assets/cutouts/scooter-glare.jpg',
    body: `Only you could look dead-serious fake-driving a parked turquoise bar scooter AND casually lift an entire giant rocket in the same calendar year.\n\nNever stop being this effortlessly funny.`,
    check: (s: SaveData) => s.discoveredRelics.includes('retro_scooter') || s.discoveredRelics.includes('superman_mode'),
  },
  {
    id: 'midnight_wrap',
    title: 'Note #09 · Dec 31 → Jan 1 (Forever)',
    conditionLabel: 'Defeat Midnight Clock OR win Phoenix Mall',
    icon: '🎆',
    polaroid: './assets/cutouts/fc-road-pune.jpg',
    body: `One full loop around the calendar since that static-shock evening.\n\nYou switched branches to chase teaching, kept painting, kept laughing at dumb jokes, kept wading dangerously close to lake lotuses, and somehow made every month brighter than the last.\n\nHere's to Loop 2, Loop 3, and every chaotic integer after this. Happy Anniversary.`,
    check: (s: SaveData) => s.bossesDefeated.includes('midnight_clock') || s.mapsWon.includes('phoenix_mall'),
  },
  {
    id: 'viral_cardio',
    title: 'Note #10 · VIRAL Skipped Leg Day',
    conditionLabel: 'Defeat Boss: VIRAL',
    icon: '🏋',
    polaroid: './assets/cutouts/viral-face.png',
    body: `You officially out-ran a guy whose entire budget goes into bike servicing, gym memberships, and ₹2000 protein tubs.\n\nStill waiting for someone to fulfill his only request: "ek ladki milva do achhi."`,
    check: (s: SaveData) => s.bossesDefeated.includes('viral'),
  },
];

export interface SecretCodeDef {
  code: string;
  label: string;
  coins: number;
  unlockWeapon?: 'laadla_stick';
  unlockRelic?: 'teal_polo' | 'maskawala_hc';
  note: string;
}

export const SECRET_CODES: SecretCodeDef[] = [
  { code: 'MOD365', label: 'Happy Mod-365!', coins: 100, note: 'Dec 31 loops straight back to Jan 1!' },
  { code: 'MEOWGHOP', label: 'Maka Laadle Meow!', coins: 50, unlockWeapon: 'laadla_stick', note: 'Quarry lake stick unlocked in Codex!' },
  { code: 'NOMILK', label: 'Zero Plain Milk Policy', coins: 50, unlockRelic: 'maskawala_hc', note: 'Maskawala Hot Chocolate unlocked!' },
  { code: 'TEALPOLO', label: 'Phoenix Mall Static!', coins: 50, unlockRelic: 'teal_polo', note: 'Teal Knit Polo logged in Codex!' },
  { code: 'MASKAWALA', label: 'Extra Marshmallows!', coins: 60, note: 'Thick hot chocolate bonus coins!' },
  { code: 'YOUTTSU', label: 'Builder Secret!', coins: 75, note: 'Made with zero sleep & lots of love!' },
];
