export type ArenaId =
  | 'monas'
  | 'pasar-malam'
  | 'sunda-kelapa'
  | 'stasiun-malam'
  | 'candi-merapi'
  | 'ampera'
  | 'raja-ampat'
  | 'bromo';

export type SkinId =
  | 'garuda'
  | 'betawi'
  | 'majapahit'
  | 'cyber'
  | 'pinisi'
  | 'petir'
  | 'pasar'
  | 'wayang';

export type FightStyle = 'rushdown' | 'zoner' | 'tank' | 'trickster' | 'boss';

export type GameMode = 'arena' | 'survival';

export type ScreenState =
  | 'title'
  | 'arena-select'
  | 'skin-select'
  | 'book-vault'
  | 'fighting'
  | 'match-result';

export type FighterAction =
  | 'idle'
  | 'walk'
  | 'jump'
  | 'block'
  | 'punch'
  | 'kick'
  | 'garuda'
  | 'silat'
  | 'skin-special'
  | 'ulti'
  | 'hit'
  | 'ko'
  | 'victory';

export interface ArenaDef {
  id: ArenaId;
  name: string;
  subtitle: string;
  region: string;
  skyTop: string;
  skyMid: string;
  skyBot: string;
  groundTop: string;
  groundBot: string;
  accent: string;
  ambientGlow: string;
  stageIndex: number;
}

export interface SkinPalette {
  skin: string;
  skinShade: string;
  hair: string;
  outfitMain: string;
  outfitShade: string;
  outfitTrim: string;
  pants: string;
  belt: string;
  aura: string;
  auraCore: string;
}

export interface SkinDef {
  id: SkinId;
  name: string;
  title: string;
  jurusName: string;
  jurusDesc: string;
  jurusType: 'wave' | 'dash-slash' | 'beam' | 'laser' | 'tidal' | 'lightning' | 'meteor' | 'shadow';
  headgear: 'headband' | 'peci' | 'crown' | 'visor' | 'pirate' | 'hood' | 'bandana' | 'wayang';
  unlockWins: number;
  palette: SkinPalette;
}

export interface OpponentDef {
  id: string;
  name: string;
  title: string;
  arenaId: ArenaId;
  style: FightStyle;
  maxHp: number;
  power: number;
  speed: number;
  taunt: string;
  bodyType: 'normal' | 'bulky' | 'agile' | 'tall';
  accessory: 'none' | 'hardhat' | 'fedora' | 'jester' | 'bandana' | 'tricorn' | 'cap' | 'goggles' | 'stone-helm' | 'horns' | 'scarf' | 'mist-hood' | 'shark-helm' | 'gold-suit' | 'antenna' | 'dark-crown';
  palette: SkinPalette;
  isBoss?: boolean;
}

export interface BookChapter {
  number: number;
  title: string;
  content: string;
}

export interface BookDef {
  id: string;
  title: string;
  originalTitle: string;
  author: string;
  year: number;
  category: 'Bela Diri' | 'Strategi' | 'Sejarah' | 'Kepemimpinan';
  isbn: string;
  coverAccent: string;
  summary: string;
  chapters: BookChapter[];
}

export interface FighterState {
  isPlayer: boolean;
  name: string;
  x: number;
  y: number;
  vx: number;
  vy: number;
  facing: 1 | -1;
  hp: number;
  maxHp: number;
  ghostHp: number;
  energy: number;
  action: FighterAction;
  actionTimer: number;
  actionDuration: number;
  attackHitDone: boolean;
  comboStep: number;
  comboCount: number;
  comboResetTimer: number;
  blockCount: number;
  invulnTimer: number;
  flashTimer: number;
  animTick: number;
  speedBuffTimer: number;
  attackBuffTimer: number;
  armorBuffTimer: number;
  palette: SkinPalette;
  headgear: string;
  bodyType: 'normal' | 'bulky' | 'agile' | 'tall';
  skinId?: SkinId;
  jurusType?: SkinDef['jurusType'];
}

export interface Projectile {
  id: number;
  fromPlayer: boolean;
  x: number;
  y: number;
  vx: number;
  vy: number;
  w: number;
  h: number;
  damage: number;
  color: string;
  coreColor: string;
  kind: 'wave' | 'beam' | 'tidal' | 'lightning' | 'shadow' | 'enemy-orb' | 'ulti-wave';
  life: number;
  maxLife: number;
  hitsRemaining: number;
}

export interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  color: string;
  life: number;
  maxLife: number;
  gravity: number;
}

export interface FloatingText {
  x: number;
  y: number;
  vy: number;
  text: string;
  color: string;
  life: number;
  maxLife: number;
  big?: boolean;
}

export interface AfterImage {
  x: number;
  y: number;
  facing: 1 | -1;
  action: FighterAction;
  color: string;
  life: number;
  maxLife: number;
  bodyType: FighterState['bodyType'];
}

export interface AdaptiveProfile {
  wins: number;
  losses: number;
  winStreak: number;
  lossStreak: number;
  skillRating: number; // 0.65 (ramah) to 1.45 (master)
  rankLabel: string;
}

export interface SaveProgress {
  unlockedSkins: SkinId[];
  unlockedBooks: string[];
  clearedArenas: ArenaId[];
  bestSurvivalWave: number;
  selectedSkin: SkinId;
  soundEnabled: boolean;
  bgmEnabled: boolean;
}

export interface MatchSummary {
  won: boolean;
  mode: GameMode;
  arena: ArenaDef;
  opponent: OpponentDef;
  playerRounds: number;
  enemyRounds: number;
  maxCombo: number;
  damageDealt: number;
  survivalWave: number;
  rewardBook: BookDef;
  isNewBook: boolean;
  isConsolation: boolean;
  newlyUnlockedSkin: SkinDef | null;
}
