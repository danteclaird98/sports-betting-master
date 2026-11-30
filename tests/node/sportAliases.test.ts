import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  CANONICAL_SPORTS,
  normalizeSport,
  normalizeSportParam,
  UnknownSportError,
} from '../../apps/edgeboard/shared/sportAliases.ts';
import { loadEdgeboardHandler } from './helpers/edgeboardHandler.ts';

test('short league aliases and canonical keys resolve to one canonical name', () => {
  const cases: Array<[string, string]> = [
    ['nba', 'basketball_nba'],
    ['basketball_nba', 'basketball_nba'],
    ['NBA', 'basketball_nba'],
    [' nfl ', 'americanfootball_nfl'],
    ['americanfootball_nfl', 'americanfootball_nfl'],
    ['nhl', 'icehockey_nhl'],
    ['icehockey_nhl', 'icehockey_nhl'],
    ['mlb', 'baseball_mlb'],
    ['ncaaf', 'americanfootball_ncaaf'],
    ['cfb', 'americanfootball_ncaaf'],
    ['ncaab', 'basketball_ncaab'],
    ['college-basketball', 'basketball_ncaab'],
    ['wnba', 'basketball_wnba'],
    ['ufc', 'mma'],
  ];
  for (const [input, expected] of cases) assert.equal(normalizeSport(input), expected, input);
  for (const sport of CANONICAL_SPORTS) assert.equal(normalizeSport(sport), sport);
});

test('unknown and ambiguous aliases throw an explicit error instead of resolving', () => {
  assert.throws(() => normalizeSport('curling'), (e: unknown) =>
    e instanceof UnknownSportError && e.code === 'UNKNOWN_SPORT_ALIAS' && /Unknown sport "curling"/.test(e.message));
  assert.throws(() => normalizeSport('ncaa'), (e: unknown) =>
    e instanceof UnknownSportError && e.code === 'AMBIGUOUS_SPORT_ALIAS'
    && e.candidates.includes('americanfootball_ncaaf') && e.candidates.includes('basketball_ncaab'));
  assert.throws(() => normalizeSport(''), UnknownSportError);
  assert.throws(() => normalizeSport('x'.repeat(500)), (e: unknown) =>
    e instanceof UnknownSportError && e.input.length <= 60);
  assert.throws(() => normalizeSport(42), UnknownSportError);
});

test('route parameters keep their defaults and only allow "all" where requested', () => {
  assert.equal(normalizeSportParam(undefined, 'baseball_mlb'), 'baseball_mlb');
  assert.equal(normalizeSportParam('', 'baseball_mlb'), 'baseball_mlb');
  assert.equal(normalizeSportParam('ALL', 'all', { allowAll: true }), 'all');
  assert.throws(() => normalizeSportParam('all', 'baseball_mlb'), UnknownSportError);
});

test('API routes answer an unknown sport alias with 400 and never call a provider', async () => {
  const realFetch = globalThis.fetch;
  let providerCalls = 0;
  globalThis.fetch = (async () => {
    providerCalls += 1;
    throw new Error('provider fetch must not run for an unknown sport');
  }) as typeof fetch;
  try {
    const handler = await loadEdgeboardHandler();
    const gets = ['/api/v1/game-odds', '/api/free-source-health', '/api/assistant-scan', '/api/research-pipeline', '/api/assistant-report', '/api/v1/underdog', '/api/caesars-feed'];
    for (const path of gets) {
      const response = await handler({ method: 'GET', path, query: { sport: 'curling' } });
      assert.equal(response.status, 400, path);
      assert.equal(response.data.code, 'UNKNOWN_SPORT_ALIAS', path);
      assert.match(response.data.error, /Unknown sport "curling"/, path);
    }
    const scan = await handler({ method: 'POST', path: '/api/scan', query: {}, body: { sport: 'ncaa', mode: 'demo' } });
    assert.equal(scan.status, 400);
    assert.equal(scan.data.code, 'AMBIGUOUS_SPORT_ALIAS');
    assert.equal(providerCalls, 0);
  } finally {
    globalThis.fetch = realFetch;
  }
});

test('API scan normalizes a short alias before scanning', async () => {
  const handler = await loadEdgeboardHandler();
  const response = await handler({ method: 'POST', path: '/api/scan', query: {}, body: { sport: 'nba', mode: 'demo' } });
  assert.equal(response.status, 200);
  assert.equal(response.data.sport, 'basketball_nba');
});
