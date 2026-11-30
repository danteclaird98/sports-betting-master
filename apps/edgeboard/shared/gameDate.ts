export const DEFAULT_GAME_DATE_TIMEZONE = 'America/Los_Angeles';

export type GameDate = {
  /** Scheduled start, UTC ISO-8601; null when the source gave no usable start time. */
  startTimeUtc: string | null;
  /** Calendar date of the start in `timezone`, YYYY-MM-DD. */
  gameDate: string | null;
  timezone: string;
};

/** The calendar date a game is played on, in the board's timezone. */
export function gameDate(startTime: unknown, timezone = DEFAULT_GAME_DATE_TIMEZONE): GameDate {
  const parsed = typeof startTime === 'string' || typeof startTime === 'number' ? Date.parse(String(startTime)) : NaN;
  const ms = typeof startTime === 'number' ? startTime : parsed;
  if (!Number.isFinite(ms)) return { startTimeUtc: null, gameDate: null, timezone };
  const parts = Object.fromEntries(
    new Intl.DateTimeFormat('en-CA', { timeZone: timezone, year: 'numeric', month: '2-digit', day: '2-digit' })
      .formatToParts(ms)
      .map((part) => [part.type, part.value]),
  );
  return {
    startTimeUtc: new Date(ms).toISOString(),
    gameDate: `${parts.year}-${parts.month}-${parts.day}`,
    timezone,
  };
}
