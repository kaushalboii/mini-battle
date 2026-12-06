import { SchoolProgressData } from '../types';

const STORAGE_KEY = 'schoolDays.progress.v1';

const DEFAULT_PROGRESS: SchoolProgressData = {
  stars: 0,
  penFightWins: 0,
  paperWins: 0,
  capBestScore: 0,
  classicTrophies: 0,
};

export function loadSchoolProgress(): SchoolProgressData {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return { ...DEFAULT_PROGRESS };
    const parsed = JSON.parse(raw) as Partial<SchoolProgressData>;
    return {
      stars: Number.isFinite(parsed.stars) ? Math.max(0, Number(parsed.stars)) : 0,
      penFightWins: Number.isFinite(parsed.penFightWins) ? Math.max(0, Number(parsed.penFightWins)) : 0,
      paperWins: Number.isFinite(parsed.paperWins) ? Math.max(0, Number(parsed.paperWins)) : 0,
      capBestScore: Number.isFinite(parsed.capBestScore) ? Math.max(0, Number(parsed.capBestScore)) : 0,
      classicTrophies: Number.isFinite(parsed.classicTrophies) ? Math.max(0, Number(parsed.classicTrophies)) : 0,
    };
  } catch {
    return { ...DEFAULT_PROGRESS };
  }
}

export function saveSchoolProgress(data: SchoolProgressData): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
  } catch {
    // Ignore storage errors
  }
}

export function addSchoolStars(delta: number, update?: Partial<SchoolProgressData>): SchoolProgressData {
  const current = loadSchoolProgress();
  const next: SchoolProgressData = {
    ...current,
    ...update,
    stars: current.stars + Math.max(0, delta),
  };
  saveSchoolProgress(next);
  return next;
}
