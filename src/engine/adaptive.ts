import { AdaptiveProfile, ArenaId, SaveProgress, SkinId } from '../types';
import { SKINS } from '../data/skins';

const ADAPTIVE_KEY = 'jagoan-nusantara-adaptive-v1';
const SAVE_KEY = 'jagoan-nusantara-save-v1';

const DEFAULT_ADAPTIVE: AdaptiveProfile = {
  wins: 0,
  losses: 0,
  winStreak: 0,
  lossStreak: 0,
  skillRating: 0.92,
  rankLabel: 'PENDEKAR MUDA',
};

const DEFAULT_SAVE: SaveProgress = {
  unlockedSkins: ['garuda', 'betawi'],
  unlockedBooks: [],
  clearedArenas: [],
  bestSurvivalWave: 0,
  selectedSkin: 'garuda',
  soundEnabled: true,
  bgmEnabled: true,
};

function computeRankLabel(rating: number): string {
  if (rating < 0.8) return 'LATIHAN SANTAI';
  if (rating < 0.98) return 'PENDEKAR MUDA';
  if (rating < 1.15) return 'JAWARA KOTA';
  if (rating < 1.32) return 'KESATRIA UTAMA';
  return 'GRANDMASTER 8-BIT';
}

export function loadAdaptiveProfile(): AdaptiveProfile {
  try {
    const raw = localStorage.getItem(ADAPTIVE_KEY);
    if (!raw) return { ...DEFAULT_ADAPTIVE };
    const parsed = JSON.parse(raw) as Partial<AdaptiveProfile>;
    const rating = Math.max(0.65, Math.min(1.45, parsed.skillRating ?? 0.92));
    return {
      wins: parsed.wins ?? 0,
      losses: parsed.losses ?? 0,
      winStreak: parsed.winStreak ?? 0,
      lossStreak: parsed.lossStreak ?? 0,
      skillRating: rating,
      rankLabel: computeRankLabel(rating),
    };
  } catch {
    return { ...DEFAULT_ADAPTIVE };
  }
}

export function recordAdaptiveMatch(won: boolean, hpRatioRemaining: number): AdaptiveProfile {
  const cur = loadAdaptiveProfile();
  if (won) {
    cur.wins += 1;
    cur.winStreak += 1;
    cur.lossStreak = 0;
    const bonus = hpRatioRemaining > 0.6 ? 0.08 : 0.05;
    cur.skillRating = Math.min(1.45, +(cur.skillRating + bonus + Math.min(cur.winStreak, 4) * 0.015).toFixed(3));
  } else {
    cur.losses += 1;
    cur.lossStreak += 1;
    cur.winStreak = 0;
    const ease = cur.lossStreak >= 2 ? 0.09 : 0.055;
    cur.skillRating = Math.max(0.65, +(cur.skillRating - ease).toFixed(3));
  }
  cur.rankLabel = computeRankLabel(cur.skillRating);
  try {
    localStorage.setItem(ADAPTIVE_KEY, JSON.stringify(cur));
  } catch {
    // ignore storage errors
  }
  return cur;
}

export function loadSaveProgress(): SaveProgress {
  try {
    const raw = localStorage.getItem(SAVE_KEY);
    if (!raw) return { ...DEFAULT_SAVE };
    const parsed = JSON.parse(raw) as Partial<SaveProgress>;
    const unlockedSkins = Array.isArray(parsed.unlockedSkins)
      ? Array.from(new Set<SkinId>(['garuda', 'betawi', ...parsed.unlockedSkins]))
      : (['garuda', 'betawi'] as SkinId[]);
    return {
      unlockedSkins,
      unlockedBooks: Array.isArray(parsed.unlockedBooks) ? parsed.unlockedBooks : [],
      clearedArenas: Array.isArray(parsed.clearedArenas) ? parsed.clearedArenas : [],
      bestSurvivalWave: parsed.bestSurvivalWave ?? 0,
      selectedSkin: unlockedSkins.includes(parsed.selectedSkin as SkinId) ? (parsed.selectedSkin as SkinId) : 'garuda',
      soundEnabled: parsed.soundEnabled ?? true,
      bgmEnabled: parsed.bgmEnabled ?? true,
    };
  } catch {
    return { ...DEFAULT_SAVE };
  }
}

export function persistSaveProgress(save: SaveProgress): void {
  try {
    localStorage.setItem(SAVE_KEY, JSON.stringify(save));
  } catch {
    // ignore storage errors
  }
}

export function unlockSkinsForWins(save: SaveProgress, totalWins: number): SkinId | null {
  let newlyUnlocked: SkinId | null = null;
  for (const skin of SKINS) {
    if (totalWins >= skin.unlockWins && !save.unlockedSkins.includes(skin.id)) {
      save.unlockedSkins.push(skin.id);
      if (!newlyUnlocked) newlyUnlocked = skin.id;
    }
  }
  persistSaveProgress(save);
  return newlyUnlocked;
}

export function markArenaCleared(save: SaveProgress, arenaId: ArenaId): void {
  if (!save.clearedArenas.includes(arenaId)) {
    save.clearedArenas.push(arenaId);
    persistSaveProgress(save);
  }
}
