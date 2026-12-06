import type { ArcadeGameId } from './GameRegistry';

export interface ArcadeProgress {
  bestScores: Partial<Record<ArcadeGameId, number>>;
  plays: Partial<Record<ArcadeGameId, number>>;
  recent: ArcadeGameId[];
  favorites: ArcadeGameId[];
  totalStars: number;
}

const STORAGE_KEY = 'miniBattle.arcadeProgress.v2';

export function loadArcadeProgress(): ArcadeProgress {
  try {
    const raw = localStorage.getItem(STORAGE_KEY) || localStorage.getItem('miniBattle.arcadeProgress.v1');
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<ArcadeProgress>;
      return {
        bestScores: parsed.bestScores || {},
        plays: parsed.plays || {},
        recent: Array.isArray(parsed.recent) ? parsed.recent : [],
        favorites: Array.isArray(parsed.favorites) ? parsed.favorites : [],
        totalStars: parsed.totalStars || 0,
      };
    }
  } catch {
    // ignore
  }
  return { bestScores: {}, plays: {}, recent: [], favorites: [], totalStars: 0 };
}

function saveArcadeProgress(progress: ArcadeProgress): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(progress));
  } catch {
    // ignore
  }
}

export function markGamePlayed(gameId: ArcadeGameId): ArcadeProgress {
  const progress = loadArcadeProgress();
  progress.recent = [gameId, ...progress.recent.filter((id) => id !== gameId)].slice(0, 6);
  saveArcadeProgress(progress);
  return progress;
}

export function toggleFavoriteGame(gameId: ArcadeGameId): ArcadeProgress {
  const progress = loadArcadeProgress();
  if (progress.favorites.includes(gameId)) {
    progress.favorites = progress.favorites.filter((id) => id !== gameId);
  } else {
    progress.favorites = [gameId, ...progress.favorites];
  }
  saveArcadeProgress(progress);
  return progress;
}

export function recordArcadeScore(
  gameId: ArcadeGameId,
  score: number,
  earnedStar = false,
): { isNewBest: boolean; progress: ArcadeProgress } {
  const progress = loadArcadeProgress();
  const prevBest = progress.bestScores[gameId] ?? 0;
  const isNewBest = score > prevBest;
  if (isNewBest) {
    progress.bestScores[gameId] = score;
  }
  progress.plays[gameId] = (progress.plays[gameId] ?? 0) + 1;
  if (earnedStar || isNewBest) {
    progress.totalStars += isNewBest ? 2 : 1;
  }
  saveArcadeProgress(progress);
  return { isNewBest, progress };
}
