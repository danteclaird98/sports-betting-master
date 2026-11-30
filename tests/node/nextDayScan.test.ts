import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { loadEdgeboardHandler } from './helpers/edgeboardHandler.ts';

const ZONE = 'America/Los_Angeles';
const DAY_MS = 86_400_000;
const pacificDate = (ms: number) => new Intl.DateTimeFormat('en-CA', { timeZone: ZONE, year: 'numeric', month: '2-digit', day: '2-digit' }).format(ms);
const today = pacificDate(Date.now());
const tomorrowDate = pacificDate(Date.parse(`${today}T12:00:00Z`) + DAY_MS);
// 20:00 UTC is midday Pacific (PST or PDT), so it always falls on tomorrow's Pacific date.
const tipoff = `${tomorrowDate}T20:00:00.000Z`;

const underdogBoard = {
  games: [{ id: 'g1', full_team_names_title: 'Visitors at Hosts', scheduled_at: tipoff, sport_id: 'NBA' }],
  appearances: [{ id: 'a1', player_id: 'p1', match_id: 'g1' }],
  players: [{ id: 'p1', first_name: 'Test', last_name: 'Player', sport_id: 'NBA' }],
  over_under_lines: [{
    id: 'line-1',
    stat_value: 20.5,
    status: 'active',
    line_type: 'balanced',
    over_under: { appearance_stat: { appearance_id: 'a1', stat: 'points', display_stat: 'Points' } },
    options: [
      { choice: 'higher', decimal_price: 1.85, status: 'active' },
      { choice: 'lower', decimal_price: 1.95, status: 'active' },
    ],
  }],
};

let handler: Awaited<ReturnType<typeof loadEdgeboardHandler>>;
const realFetch = globalThis.fetch;
before(async () => {
  globalThis.fetch = (async (input: string | URL | Request) => {
    const url = String(input instanceof Request ? input.url : input);
    const body = url.includes('underdogfantasy.com') ? underdogBoard : { events: [], markets: [] };
    return new Response(JSON.stringify(body), { status: 200, headers: { 'content-type': 'application/json' } });
  }) as typeof fetch;
  handler = await loadEdgeboardHandler();
});
after(() => { globalThis.fetch = realFetch; });

test('POST /api/scan for tomorrow returns 200 with tomorrow\'s line', async () => {
  const window = await handler({ method: 'GET', path: '/api/all-sports-report', query: { date: tomorrowDate, timezone: ZONE } });
  assert.equal(window.status, 200, JSON.stringify(window.data));
  const tomorrow = window.data.requested as { from: string; to: string };
  const response = await handler({
    method: 'POST', path: '/api/scan', query: {},
    body: { sport: 'basketball_nba', mode: 'live', marketTiming: 'auto', commenceTimeFrom: tomorrow.from, commenceTimeTo: tomorrow.to },
  });
  assert.equal(response.status, 200, JSON.stringify(response.data));
  assert.equal(response.data.edges.length, 2);
  assert.ok(response.data.edges.every((edge: { commenceTime: string }) => edge.commenceTime === tipoff));
});

test('GET /api/all-sports-report and assistant-report dated tomorrow return 200', async () => {
  const all = await handler({ method: 'GET', path: '/api/all-sports-report', query: { date: tomorrowDate, timezone: ZONE } });
  assert.equal(all.status, 200, JSON.stringify(all.data));
  assert.equal(all.data.requested.date, tomorrowDate);
  assert.equal(all.data.sports.length, 8);
  const nba = await handler({ method: 'GET', path: '/api/assistant-report', query: { sport: 'basketball_nba', date: tomorrowDate, timezone: ZONE } });
  assert.equal(nba.status, 200, JSON.stringify(nba.data));
  assert.equal(nba.data.requested.date, tomorrowDate);
  assert.ok(nba.data.propPriceSamples.some((sample: { startTime: string }) => sample.startTime === tipoff));
});

test('edge case: tomorrow in UTC and a window that crosses UTC midnight still return 200', async () => {
  const utc = await handler({ method: 'GET', path: '/api/all-sports-report', query: { date: tomorrowDate, timezone: 'UTC' } });
  assert.equal(utc.status, 200, JSON.stringify(utc.data));
  const scan = await handler({ method: 'GET', path: '/api/assistant-scan', query: { sport: 'basketball_nba', hours: '72' } });
  assert.equal(scan.status, 200, JSON.stringify(scan.data));
});

test('failure case: an unparseable next-day date is a 400, never a 500', async () => {
  const response = await handler({ method: 'GET', path: '/api/all-sports-report', query: { date: 'tomorrow', timezone: ZONE } });
  assert.equal(response.status, 400);
  assert.match(response.data.error, /YYYY-MM-DD/);
  const badZone = await handler({ method: 'GET', path: '/api/assistant-report', query: { date: tomorrowDate, timezone: 'Mars/Base' } });
  assert.equal(badZone.status, 400);
});
