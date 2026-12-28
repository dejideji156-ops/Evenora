/** Return a YYYY-MM-DD key in the user's local timezone (not UTC). */
export function getLocalDateKey(date: Date): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}


export type ConsistencyStats = { currentStreak: number; bestStreak: number; activeDaysThisWeek: number };

/** Calculate a calm, completion-based streak from local calendar days. */
export function getConsistencyStats(completionTimestamps: string[], now = new Date()): ConsistencyStats {
  const completedDays = new Set(
    completionTimestamps
      .map((value) => new Date(value))
      .filter((date) => !Number.isNaN(date.getTime()))
      .map(getLocalDateKey),
  );

  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const todayKey = getLocalDateKey(today);
  const yesterday = new Date(today);
  yesterday.setDate(yesterday.getDate() - 1);
  const yesterdayKey = getLocalDateKey(yesterday);
  let cursor = completedDays.has(todayKey) ? new Date(today) : completedDays.has(yesterdayKey) ? new Date(yesterday) : null;
  let currentStreak = 0;
  while (cursor && completedDays.has(getLocalDateKey(cursor))) {
    currentStreak += 1;
    cursor.setDate(cursor.getDate() - 1);
  }

  const sortedDays = [...completedDays].sort();
  let bestStreak = 0;
  let run = 0;
  let previous: Date | null = null;
  for (const key of sortedDays) {
    const date = new Date(`${key}T00:00:00`);
    if (previous) {
      const diff = Math.round((date.getTime() - previous.getTime()) / 86_400_000);
      run = diff === 1 ? run + 1 : 1;
    } else run = 1;
    bestStreak = Math.max(bestStreak, run);
    previous = date;
  }

  const weekStart = new Date(today);
  weekStart.setDate(today.getDate() - 6);
  let activeDaysThisWeek = 0;
  for (let offset = 0; offset < 7; offset += 1) {
    const date = new Date(weekStart);
    date.setDate(weekStart.getDate() + offset);
    if (completedDays.has(getLocalDateKey(date))) activeDaysThisWeek += 1;
  }

  return { currentStreak, bestStreak, activeDaysThisWeek };
}
