import { gameDate, DEFAULT_GAME_DATE_TIMEZONE } from './gameDate.ts';

export type FeedStatus = 'CURRENT' | 'STALE_SOURCE' | 'NO_EVENTS';

export type FeedFreshness = {
  status: FeedStatus;
  /** Today's date in `timezone`, YYYY-MM-DD, that event dates were compared against. */
  today: string;
  timezone: string;
  eventCount: number;
  currentOrFutureEvents: number;
  pastEvents: number;
  undatedEvents: number;
  latestEventDate: string | null;
};

/**
 * Compares each event's date with today. A feed that returns events but none
 * dated today or later is pointing at old games: that is STALE_SOURCE, not
 * "no games". Only a feed that returns no events at all is NO_EVENTS.
 */
export function classifyFeedEvents(
  startTimes: ReadonlyArray<string | null | undefined>,
  now = Date.now(),
  timezone = DEFAULT_GAME_DATE_TIMEZONE,
): FeedFreshness {
  const today = gameDate(now, timezone).gameDate!;
  const dates = startTimes.map((start) => gameDate(start ?? null, timezone).gameDate);
  const dated = dates.filter((date): date is string => date !== null);
  const currentOrFutureEvents = dated.filter((date) => date >= today).length;
  const pastEvents = dated.length - currentOrFutureEvents;
  const undatedEvents = dates.length - dated.length;
  return {
    status: dates.length === 0 ? 'NO_EVENTS' : currentOrFutureEvents > 0 ? 'CURRENT' : 'STALE_SOURCE',
    today,
    timezone,
    eventCount: dates.length,
    currentOrFutureEvents,
    pastEvents,
    undatedEvents,
    latestEventDate: dated.length ? dated.reduce((a, b) => (a > b ? a : b)) : null,
  };
}
