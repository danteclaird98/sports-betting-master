import { test } from 'node:test';
import assert from 'node:assert/strict';
import { classifyFeedEvents } from '../../apps/edgeboard/shared/feedFreshness.ts';
import { loadEdgeboardHandler } from './helpers/edgeboardHandler.ts';

// Monday Nov 30 2026, 11:00 AM PT.
const NOW = Date.parse('2026-11-30T19:00:00Z');

test('events dated today or later make the feed CURRENT', () => {
  const feed = classifyFeedEvents(['2026-12-01T01:15:00Z', '2026-11-20T01:15:00Z'], NOW, 'America/Los_Angeles');
  assert.equal(feed.status, 'CURRENT');
  assert.equal(feed.today, '2026-11-30');
  assert.equal(feed.currentOrFutureEvents, 1);
  assert.equal(feed.pastEvents, 1);
  assert.equal(feed.latestEventDate, '2026-11-30');
});

test('a feed with only past-dated events is STALE_SOURCE, not no games', () => {
  const feed = classifyFeedEvents(['2026-10-16T00:15:00Z', '2026-11-29T03:00:00Z'], NOW, 'America/Los_Angeles');
  assert.equal(feed.status, 'STALE_SOURCE');
  assert.equal(feed.latestEventDate, '2026-11-28');
  assert.equal(feed.currentOrFutureEvents, 0);
});

test('an empty feed is NO_EVENTS; undated events cannot prove the feed is current', () => {
  assert.equal(classifyFeedEvents([], NOW).status, 'NO_EVENTS');
  const undated = classifyFeedEvents([null, 'garbage'], NOW);
  assert.equal(undated.status, 'STALE_SOURCE');
  assert.equal(undated.undatedEvents, 2);
  assert.equal(undated.latestEventDate, null);
});

test('the pinned TNF route reports STALE_SOURCE once its game date has passed', async () => {
  const realFetch = globalThis.fetch;
  globalThis.fetch = (async () => new Response(JSON.stringify({ over_under_lines: [], appearances: [], games: [], players: [] }), {
    status: 200,
    headers: { 'content-type': 'application/json' },
  })) as typeof fetch;
  try {
    const handler = await loadEdgeboardHandler();
    const response = await handler({ method: 'GET', path: '/api/tnf-underdog-lines', query: {} });
    assert.equal(response.status, 200);
    assert.equal(response.data.feedStatus, 'STALE_SOURCE');
    assert.equal(response.data.date.gameDate, '2026-10-15');
    assert.match(response.data.feedNote, /STALE_SOURCE/);
    assert.equal(response.data.gameLinesCount, 0);
  } finally {
    globalThis.fetch = realFetch;
  }
});
