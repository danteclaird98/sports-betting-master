import { test } from 'node:test';
import assert from 'node:assert/strict';
import { PRICE_STALE_AFTER_SECONDS, priceAsOf, toUtcIso } from '../../apps/edgeboard/shared/priceAsOf.ts';
import { gameDate } from '../../apps/edgeboard/shared/gameDate.ts';
import { parseDailyReport } from '../../apps/edgeboard/shared/dailyReport.ts';

const NOW = Date.parse('2026-11-30T20:00:00.000Z');
const ago = (seconds: number) => new Date(NOW - seconds * 1000).toISOString();

test('stale threshold is the named 120-second constant', () => {
  assert.equal(PRICE_STALE_AFTER_SECONDS, 120);
});

test('a price with a recent source and fetch timestamp is FRESH and reports size', () => {
  const asOf = priceAsOf({ sourceTimestamp: ago(30), fetchedAt: ago(5), availableSize: 250 }, NOW);
  assert.equal(asOf.freshness, 'FRESH');
  assert.deepEqual(asOf.staleReasons, []);
  assert.equal(asOf.sourceTimestamp, ago(30));
  assert.equal(asOf.fetchedAt, ago(5));
  assert.equal(asOf.ageSeconds, 30);
  assert.equal(asOf.availableSize, 250);
  assert.equal(asOf.availableSizeReported, true);
  assert.equal(asOf.evaluatedAt, '2026-11-30T20:00:00.000Z');
});

test('exactly 120 s is still FRESH; 121 s is STALE', () => {
  assert.equal(priceAsOf({ sourceTimestamp: ago(120), fetchedAt: ago(0) }, NOW).freshness, 'FRESH');
  const stale = priceAsOf({ sourceTimestamp: ago(121), fetchedAt: ago(0) }, NOW);
  assert.equal(stale.freshness, 'STALE');
  assert.deepEqual(stale.staleReasons, ['SOURCE_AGE_EXCEEDED']);
  const oldFetch = priceAsOf({ sourceTimestamp: ago(10), fetchedAt: ago(121) }, NOW);
  assert.deepEqual(oldFetch.staleReasons, ['FETCH_AGE_EXCEEDED']);
});

test('missing source timestamp or size is explicit, never assumed fresh', () => {
  const asOf = priceAsOf({ sourceTimestamp: null, fetchedAt: ago(1) }, NOW);
  assert.equal(asOf.freshness, 'STALE');
  assert.deepEqual(asOf.staleReasons, ['SOURCE_TIMESTAMP_MISSING']);
  assert.equal(asOf.sourceTimestampReported, false);
  assert.equal(asOf.ageSeconds, 1);
  assert.equal(asOf.availableSize, null);
  assert.equal(asOf.availableSizeReported, false);
});

test('zone-less, invalid and future timestamps are rejected as unverifiable', () => {
  assert.equal(toUtcIso('2026-11-30T12:00:00'), null);
  assert.equal(toUtcIso('not a date'), null);
  assert.equal(toUtcIso('2026-11-30T12:00:00-08:00'), '2026-11-30T20:00:00.000Z');
  const future = priceAsOf({ sourceTimestamp: ago(-60), fetchedAt: ago(0) }, NOW);
  assert.deepEqual(future.staleReasons, ['SOURCE_TIMESTAMP_IN_FUTURE']);
  const nothing = priceAsOf({}, NOW);
  assert.deepEqual(nothing.staleReasons, ['SOURCE_TIMESTAMP_MISSING', 'FETCH_TIMESTAMP_MISSING']);
  assert.equal(nothing.ageSeconds, null);
  assert.equal(priceAsOf({ sourceTimestamp: ago(1), fetchedAt: ago(1), availableSize: -5 }, NOW).availableSizeReported, false);
});

test('game date uses the board timezone, not the UTC calendar day', () => {
  // Monday Night Football: 5:15 PM PT on Nov 30 is already Dec 1 in UTC.
  assert.deepEqual(gameDate('2026-12-01T01:15:00Z', 'America/Los_Angeles'), {
    startTimeUtc: '2026-12-01T01:15:00.000Z', gameDate: '2026-11-30', timezone: 'America/Los_Angeles',
  });
  assert.equal(gameDate('2026-12-01T01:15:00Z', 'UTC').gameDate, '2026-12-01');
  assert.deepEqual(gameDate(null), { startTimeUtc: null, gameDate: null, timezone: 'America/Los_Angeles' });
});

test('daily report parser rejects a malformed as-of block', () => {
  const sample = {
    sport: 'baseball_mlb', sportName: 'MLB', event: 'A at B', startTime: '2099-01-01T00:00:00Z', type: 'game',
    player: null, market: 'moneyline', selection: 'A', line: null, source: 'ESPN', americanOdds: 120,
    publicDecimalPrice: null, retrievedAt: null, offeredOddsTimestampVerified: false, accountVerified: false,
    estimatedEv: null, researchStatus: 'WATCH_ONLY', reason: 'fixture',
  };
  const report = (row: unknown) => ({
    generatedAt: '2099-01-01T00:00:00Z', requested: { date: '2099-01-01', timezone: 'UTC' }, paidProviderRequests: 0,
    status: 'NO_APPROVED_LIVE_MODEL', caution: 'fixture', sports: [], reviewQueue: [row], qualifyingOpportunities: [],
  });
  assert.doesNotThrow(() => parseDailyReport(report({ ...sample, asOf: priceAsOf({ fetchedAt: ago(1) }, NOW), date: gameDate(sample.startTime) })));
  assert.doesNotThrow(() => parseDailyReport(report(sample)));
  assert.throws(() => parseDailyReport(report({ ...sample, asOf: { freshness: 'MAYBE' } })));
  assert.throws(() => parseDailyReport(report({ ...sample, date: { gameDate: 'tomorrow', timezone: 'UTC', startTimeUtc: null } })));
});
