import test from 'node:test';
import assert from 'node:assert/strict';
import { build } from 'esbuild';
import { PRICE_STALE_AFTER_SECONDS } from '../../apps/edgeboard/shared/priceAsOf.ts';
import { describeCaesars } from '../../apps/edgeboard/backend/caesarsFeed.ts';
import { stampSgoSnapshot } from '../../apps/edgeboard/backend/sportsGameOdds.ts';

async function bundle(relative: string) {
  const result = await build({
    entryPoints: [new URL(relative, import.meta.url).pathname],
    bundle: true, platform: 'node', format: 'esm', write: false, external: ['node:*'], logLevel: 'silent',
  });
  return import('data:text/javascript;base64,' + Buffer.from(result.outputFiles[0].text).toString('base64'));
}
const gameLines = await bundle('../../apps/edgeboard/backend/gameLines.ts');
const engine = await bundle('../../apps/edgeboard/backend/engine.ts');
const live = await bundle('../../apps/edgeboard/backend/liveResearch.ts');
const historical = await bundle('../../apps/edgeboard/backend/historicalNflOddsV4.ts');
const oddsBackend = await bundle('../../apps/edgeboard/backend/oddsBackend.ts');

const NOW = Date.parse('2026-12-04T01:00:00Z');
const iso = (ms: number) => new Date(ms).toISOString();
const asOfShape = (a: any) => {
  assert.equal(a.staleAfterSeconds, PRICE_STALE_AFTER_SECONDS);
  for (const key of ['sourceTimestamp', 'fetchedAt', 'ageSeconds', 'freshness', 'staleReasons', 'availableSize', 'availableSizeReported', 'evaluatedAt']) assert.ok(key in a, key);
};

function withEnvAndFetch(t: any, env: Record<string, string | undefined>, fake: typeof fetch) {
  const original = Object.fromEntries(Object.keys(env).map(k => [k, process.env[k]]));
  const originalFetch = globalThis.fetch;
  for (const [k, v] of Object.entries(env)) if (v === undefined) delete process.env[k]; else process.env[k] = v;
  globalThis.fetch = fake;
  t.after(() => {
    globalThis.fetch = originalFetch;
    for (const [k, v] of Object.entries(original)) if (v === undefined) delete process.env[k]; else process.env[k] = v;
  });
}

// ---------- KYM game lines ----------
test('KYM consensus as-of uses the oldest contributing book and the PT game date', () => {
  const r = gameLines.consensusAsOf([{ updatedAtMs: NOW - 30_000 }, { updatedAtMs: NOW - 90_000 }], iso(NOW - 5_000), '2026-12-05T01:15:00Z', NOW);
  asOfShape(r.asOf);
  assert.equal(r.asOf.sourceTimestamp, iso(NOW - 90_000));
  assert.equal(r.asOf.freshness, 'FRESH');
  assert.equal(r.asOf.availableSizeReported, false);
  assert.equal(r.date.gameDate, '2026-12-04'); // 5:15 PM PT Thursday, not the UTC date
});
test('KYM consensus is STALE at 121 s and when any book omits a timestamp', () => {
  const old = gameLines.consensusAsOf([{ updatedAtMs: NOW - 121_000 }, { updatedAtMs: NOW }], iso(NOW), undefined, NOW);
  assert.equal(old.asOf.freshness, 'STALE');
  assert.deepEqual(old.asOf.staleReasons, ['SOURCE_AGE_EXCEEDED']);
  assert.equal(old.date.gameDate, null);
  const edge = gameLines.consensusAsOf([{ updatedAtMs: NOW - 120_000 }, { updatedAtMs: NOW }], iso(NOW), null, NOW);
  assert.equal(edge.asOf.freshness, 'FRESH'); // exactly 120 s is still fresh
  const missing = gameLines.consensusAsOf([{ updatedAtMs: NOW }, { updatedAtMs: null }], iso(NOW), null, NOW);
  assert.equal(missing.asOf.sourceTimestamp, null);
  assert.deepEqual(missing.asOf.staleReasons, ['SOURCE_TIMESTAMP_MISSING']);
});
test('KYM scan stamps every scored game-line edge (stubbed ParlayAPI, no network)', async t => {
  const kickoff = Date.now() + 3 * 86_400_000;
  const updated = iso(Date.now() - 10_000);
  const book = (key: string, spread: number) => ({ key, title: key, last_update: updated, markets: [
    { key: 'spreads', outcomes: [{ name: 'Pittsburgh Steelers', point: spread }, { name: 'New England Patriots', point: -spread }] },
    { key: 'totals', outcomes: [{ name: 'Over', point: 40.5 }, { name: 'Under', point: 40.5 }] }] });
  withEnvAndFetch(t, { PARLAY_API_KEY: 'synthetic-test-key', ODDS_API_ENABLED: 'false', SHARPAPI_KEY: undefined, CLEARSPORTS_API_KEY: undefined, THE_ODDS_API_KEY: undefined }, (async (input: any) => {
    const url = new URL(String(input));
    if (url.hostname === 'parlay-api.com') return Response.json([{ id: 'g1', commence_time: iso(kickoff), away_team: 'Pittsburgh Steelers', home_team: 'New England Patriots', bookmakers: [book('draftkings', 2.5), book('fanduel', 2.5)] }]);
    if (url.hostname === 'cdn.espn.com') return Response.json({ events: [] });
    if (url.pathname.endsWith('/milestones')) return Response.json({ milestones: [] });
    return Response.json({});
  }) as typeof fetch);
  const result = await gameLines.scanNflKymGameLines({ mode: 'live' }, true);
  assert.ok(result.gameLineEdges.length >= 1, 'expected at least one baseline edge');
  for (const edge of result.gameLineEdges) {
    asOfShape(edge.asOf);
    assert.equal(edge.asOf.sourceTimestamp, updated);
    assert.equal(edge.asOf.freshness, 'FRESH');
    assert.match(edge.date.gameDate, /^\d{4}-\d{2}-\d{2}$/);
    assert.equal(edge.date.startTimeUtc, iso(kickoff));
  }
});

// ---------- Parlay / Kalshi scan modes ----------
test('Parlay edge as-of derives the source time from the reported age', () => {
  const r = engine.asOfFromAge(30, NOW, NOW - 2_000, '2026-12-05T01:15:00Z', NOW);
  asOfShape(r.asOf);
  assert.equal(r.asOf.sourceTimestamp, iso(NOW - 30_000));
  assert.equal(r.asOf.fetchedAt, iso(NOW - 2_000));
  assert.equal(r.asOf.freshness, 'FRESH');
  assert.equal(r.date.gameDate, '2026-12-04');
  assert.equal(engine.asOfFromAge(600, NOW, NOW, null, NOW).asOf.freshness, 'STALE');
  for (const bad of [null, -1, Number.NaN]) assert.deepEqual(engine.asOfFromAge(bad, NOW, NOW, null, NOW).asOf.staleReasons, ['SOURCE_TIMESTAMP_MISSING']);
});
test('Kalshi reference as-of uses updated_time and the smaller quoted size', () => {
  const both = engine.kalshiAsOf({ updated_time: iso(NOW - 10_000) }, NOW, '2026-12-05T01:15:00Z', true, true, 40, 15, NOW);
  asOfShape(both.asOf);
  assert.equal(both.asOf.availableSize, 15);
  assert.equal(both.asOf.availableSizeReported, true);
  assert.equal(both.date.gameDate, '2026-12-04');
  assert.equal(engine.kalshiAsOf({}, NOW, null, false, true, null, 7, NOW).asOf.availableSize, 7);
  const unknown = engine.kalshiAsOf({}, NOW, null, true, true, 3, null, NOW);
  assert.equal(unknown.asOf.availableSizeReported, false);
  assert.deepEqual(unknown.asOf.staleReasons, ['SOURCE_TIMESTAMP_MISSING']);
});
test('Parlay failure falls back to Kalshi with as-of on every reference', async t => {
  const updated = iso(Date.now() - 5_000);
  withEnvAndFetch(t, { PARLAY_API_KEY: 'synthetic-test-key' }, (async (input: any) => {
    const url = new URL(String(input));
    if (url.hostname === 'parlay-api.com') return new Response('upstream down', { status: 500 });
    if (url.pathname.endsWith('/milestones')) return Response.json({ milestones: [{ start_date: '2026-12-05T01:15:00Z', primary_event_tickers: ['KXNFLGAME-T'] }] });
    if (url.pathname.includes('/events/')) return Response.json({ event: { title: 'Fixture', markets: [{ ticker: 'M1', status: 'open', yes_bid_dollars: '0.40', yes_ask_dollars: '0.44', yes_bid_size_fp: '12.00', yes_ask_size_fp: '9.00', updated_time: updated }] } });
    throw Error('unexpected URL ' + url);
  }) as typeof fetch);
  const result = await engine.scanEdges({ sport: 'americanfootball_nfl', marketTiming: 'live' }, true);
  assert.equal(result.mode, 'kalshi-fallback');
  assert.equal(result.kalshiMarkets.length, 1);
  const ref = result.kalshiMarkets[0];
  asOfShape(ref.asOf);
  assert.equal(ref.asOf.sourceTimestamp, updated);
  assert.equal(ref.asOf.availableSize, 9);
  assert.equal(ref.asOf.freshness, 'FRESH');
  assert.equal(ref.date.gameDate, '2026-12-04');
});

// ---------- Caesars ----------
test('Caesars quotes carry as-of and game date; untimestamped and old quotes are STALE', () => {
  const quote = (oddsAt: string | null) => ({ eventId: 'e', event: 'A at B', startTime: '2026-12-05T01:15:00.000Z', player: null, market: 'h2h', selection: 'A', line: null, period: 'full-game', americanOdds: -110, oddsAt, sourceStatus: 'open', sportsbook: 'Caesars' as const, provider: 'ParlayAPI' as const });
  const feed = { retrievedAt: iso(NOW - 1_000), quotes: [quote(iso(NOW - 20_000)), quote(iso(NOW - 200_000)), quote(null)], rejectedRows: 0, sourceHealth: [], creditsRemaining: null, partialBoard: false };
  const out = describeCaesars(feed, NOW);
  out.quotes.forEach(q => asOfShape(q.asOf));
  assert.deepEqual(out.quotes.map(q => q.asOf.freshness), ['FRESH', 'STALE', 'STALE']);
  assert.deepEqual(out.quotes[2].asOf.staleReasons, ['SOURCE_TIMESTAMP_MISSING']);
  assert.equal(out.quotes[0].date.gameDate, '2026-12-04');
  assert.equal(out.freshCount, 1); // existing fresh flag unchanged
});

// ---------- SportsGameOdds ----------
test('SGO snapshots are stamped at response time, including movements; null passes through', () => {
  const q = (oddsAt: string | null) => ({ key: 'k', eventId: 'e', event: 'A @ B', startsAt: '2026-12-05T01:15:00.000Z', league: 'NFL', oddId: 'o', bookmaker: 'b', stat: 's', entityId: 'x', playerId: null, playerName: null, period: 'game', betType: 'ml', side: 'home', line: null, americanOdds: -110, decimalOdds: 1.91, oddsAt, retrievedAt: iso(NOW - 2_000), available: true });
  const snapshot: any = { quotes: [q(iso(NOW - 10_000)), q(null)], movements: [{ key: 'k', event: 'e', oddId: 'o', bookmaker: 'b', previous: q(iso(NOW - 600_000)), current: q(iso(NOW - 10_000)), lineChanged: false, priceChanged: true }] };
  const out: any = stampSgoSnapshot(snapshot, NOW);
  asOfShape(out.quotes[0].asOf);
  assert.equal(out.quotes[0].asOf.freshness, 'FRESH');
  assert.equal(out.quotes[1].asOf.freshness, 'STALE');
  assert.equal(out.movements[0].previous.asOf.freshness, 'STALE');
  assert.equal(out.movements[0].current.date.gameDate, '2026-12-04');
  assert.equal(snapshot.quotes[0].asOf, undefined, 'stored snapshot must not be mutated');
  assert.equal(stampSgoSnapshot(null, NOW), null);
});

// ---------- Live quotes ----------
test('live quotes use oddsAt, else retrievedAt minus provider age, else STALE', () => {
  const retrievedAt = iso(NOW - 1_000);
  assert.equal(live.liveQuoteAsOf({ oddsAt: iso(NOW - 20_000), retrievedAt, ageSeconds: 99 }, NOW).sourceTimestamp, iso(NOW - 20_000));
  const derived = live.liveQuoteAsOf({ oddsAt: null, retrievedAt, ageSeconds: 30 }, NOW);
  assert.equal(derived.sourceTimestamp, iso(NOW - 31_000));
  assert.equal(derived.freshness, 'FRESH');
  const none = live.liveQuoteAsOf({ oddsAt: null, retrievedAt, ageSeconds: null }, NOW);
  assert.deepEqual(none.staleReasons, ['SOURCE_TIMESTAMP_MISSING']);
  assert.equal(live.liveQuoteAsOf({ oddsAt: null, retrievedAt: 'garbage', ageSeconds: 5 }, NOW).freshness, 'STALE');
});

// ---------- Odds backend ----------
test('odds-backend rows report fetch time only and are flagged as missing a source time', async () => {
  const ready = { status: 'ok', service: 'marketedge-odds', contract_version: '1', execution_enabled: false, data_mode: 'mock' };
  const fetchedAt = iso(Date.now() - 3_000);
  const body = (path: string) => path.endsWith('/ready') ? ready
    : path.includes('/odds/latest') ? [{ selection_id: 3, bookmaker_id: 4, price_american: -110, fetched_at: fetchedAt }]
    : [{ id: 1, sport: 'football', league: 'nfl', home_team: 'h', away_team: 'a', start_time_utc: '2026-12-05T01:15:00Z' }];
  const gateway = oddsBackend.makeOddsGateway(async () => ({ baseUrl: 'https://odds.example.com', token: 'test-only-token-01234567890123456789' }),
    async (url: string) => new Response(JSON.stringify(body(url)), { headers: { 'X-MarketEdge-Data-Mode': 'mock' } }));
  const latest = await gateway('latest', { event_id: '1' });
  asOfShape(latest.body.data[0].asOf);
  assert.equal(latest.body.data[0].asOf.fetchedAt, fetchedAt);
  assert.deepEqual(latest.body.data[0].asOf.staleReasons, ['SOURCE_TIMESTAMP_MISSING']);
  const events = await gateway('events');
  assert.equal(events.body.data[0].date.gameDate, '2026-12-04');
});

// ---------- Historical archive ----------
test('archived NFL odds rows carry as-of (STALE by design) and game date', () => {
  const timestamp = '2025-10-01T15:00:00Z';
  const payload = { timestamp, data: { id: 'fixture', sport_key: 'americanfootball_nfl', away_team: 'Away', home_team: 'Home', commence_time: '2025-10-02T00:15:00Z',
    bookmakers: [{ key: 'draftkings', markets: [{ key: 'player_receptions', last_update: '2025-10-01T14:59:00Z',
      outcomes: [{ name: 'Over', description: 'Fixture Player', point: 4.5, price: -110 }, { name: 'Under', description: 'Fixture Player', point: 4.5, price: -110 }] }] }] } };
  const out = historical.readArchivedNflOdds({ oddsFormat: 'american', payload });
  const rows = out.quotesPreview;
  assert.equal(historical.archivedNflOddsFixture().status, 'PASS'); // existing self-test unaffected
  assert.ok(rows.length > 0);
  for (const row of rows) {
    asOfShape(row.asOf);
    assert.equal(row.asOf.freshness, 'STALE');
    assert.equal(row.asOf.sourceTimestamp, new Date(row.quoteAt).toISOString());
    assert.equal(row.asOf.fetchedAt, '2025-10-01T15:00:00.000Z');
    assert.equal(row.date.gameDate, '2025-10-01'); // 5:15 PM PT, UTC date would be 10-02
  }
  assert.equal(out.exportedQuotes[0].asOf.freshness, 'STALE');
});
