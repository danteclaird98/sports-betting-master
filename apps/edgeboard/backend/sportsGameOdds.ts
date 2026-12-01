import { secrets } from '../../../runtime/sdk.ts';
import { createLocalSgoStore } from './sportsGameOddsSqlite.ts';
import { createSgoService, SGO_FLAGS, SGO_INTERVAL, SGO_LEAGUES, type SgoLeague, type SgoMode, type SgoQuote, type SgoSnapshot } from './sportsGameOddsCore.ts';
import { priceAsOf } from '../shared/priceAsOf.ts';
import { gameDate } from '../shared/gameDate.ts';

/** Response-time as-of stamp; stored snapshots are left exactly as saved. */
export function stampSgoQuote(q: SgoQuote, now = Date.now()) {
    return { ...q, asOf: priceAsOf({ sourceTimestamp: q.oddsAt, fetchedAt: q.retrievedAt, availableSize: null }, now), date: gameDate(q.startsAt) };
}
export function stampSgoSnapshot<T extends SgoSnapshot | null | undefined>(snapshot: T, now = Date.now()) {
    if (!snapshot) return snapshot;
    return { ...snapshot,
        quotes: snapshot.quotes.map(q => stampSgoQuote(q, now)),
        movements: (snapshot.movements ?? []).map(m => ({ ...m, previous: stampSgoQuote(m.previous, now), current: stampSgoQuote(m.current, now) })) };
}
export async function sportsGameOddsStatus() {
    const configured = (await secrets.listSecretNames()).includes('SPORTSGAMEODDS_KEY');
    return { ...SGO_FLAGS, configured, provider: 'SportsGameOdds', providerRequestsUsed: 0,
        minimumRefreshSeconds: SGO_INTERVAL / 1000, automaticTrackingDefault: false,
        action: configured ? 'Sign in and confirm one request. Manual refresh is recommended for free plans.' : 'Store SPORTSGAMEODDS_KEY using the secure setup form.',
        coverage: 'Entitlement and live coverage are not verified by a configuration check.' };
}
export async function refreshSportsGameOdds(body: unknown, userId: string) {
    const store = await createLocalSgoStore(userId);
    try { const result = await createSgoService({ store, fetch, key: async () => {
            if (!(await secrets.listSecretNames()).includes('SPORTSGAMEODDS_KEY'))
                return null;
            return (await secrets.readSecret('SPORTSGAMEODDS_KEY')).trim() || null;
        } }).refresh(body);
        return { ...result, snapshot: stampSgoSnapshot(result.snapshot) }; } finally { store.close(); }
}
export async function sportsGameOddsHistory(userId: string, league: string, mode: string, token?: string) {
    if (!SGO_LEAGUES.includes(league as SgoLeague) || !['upcoming', 'live'].includes(mode) || (token && token.length > 3000))
        throw Error('INVALID_HISTORY_QUERY');
    const store=await createLocalSgoStore(userId);
    try { const page = await store.history(league as SgoLeague, mode as SgoMode, token);
      const now = Date.now();
      return { ...SGO_FLAGS, ...page, items: page.items.map(item => ({ ...item, snapshot: stampSgoSnapshot(item.snapshot, now) })), providerRequestsUsed: 0 };
    } finally { store.close(); }
}
