/**
 * Every price EdgeBoard shows or returns carries its own "as of" evidence:
 * when the source says the price was set, when EdgeBoard fetched it, and how
 * much size was available. A price with an unverifiable or old timestamp is
 * STALE; nothing here relaxes a research or model threshold.
 */
export const PRICE_STALE_AFTER_SECONDS = 120;
/** Source clocks ahead of ours by more than this are treated as unverifiable. */
export const MAX_SOURCE_CLOCK_SKEW_SECONDS = 5;

export type PriceStaleReason =
  | 'SOURCE_TIMESTAMP_MISSING'
  | 'SOURCE_TIMESTAMP_IN_FUTURE'
  | 'SOURCE_AGE_EXCEEDED'
  | 'FETCH_TIMESTAMP_MISSING'
  | 'FETCH_AGE_EXCEEDED';

export type PriceAsOf = {
  /** Time the source says this price was set, UTC ISO-8601; null when the source does not expose it. */
  sourceTimestamp: string | null;
  sourceTimestampReported: boolean;
  /** Time EdgeBoard retrieved the price from the source, UTC ISO-8601. */
  fetchedAt: string | null;
  /** Age at `evaluatedAt`, measured from the source timestamp when present, else from the fetch. */
  ageSeconds: number | null;
  evaluatedAt: string;
  staleAfterSeconds: typeof PRICE_STALE_AFTER_SECONDS;
  freshness: 'FRESH' | 'STALE';
  staleReasons: PriceStaleReason[];
  /** Size available at this price; null with availableSizeReported=false when the source does not provide it. */
  availableSize: number | null;
  availableSizeReported: boolean;
};

/** Parses a timestamp that carries an explicit zone (or epoch ms) into UTC ISO-8601. */
export function toUtcIso(value: unknown): string | null {
  if (typeof value === 'number') {
    return Number.isFinite(value) && value > 0 ? new Date(value).toISOString() : null;
  }
  if (typeof value !== 'string' || !value.trim()) return null;
  // A wall-clock string without a zone cannot be placed in UTC without guessing.
  if (!/(?:Z|[+-]\d{2}:?\d{2})$/i.test(value.trim())) return null;
  const parsed = Date.parse(value);
  return Number.isFinite(parsed) ? new Date(parsed).toISOString() : null;
}

function sizeOrNull(value: unknown): number | null {
  return typeof value === 'number' && Number.isFinite(value) && value >= 0 ? value : null;
}

export function priceAsOf(
  input: { sourceTimestamp?: unknown; fetchedAt?: unknown; availableSize?: unknown },
  now = Date.now(),
): PriceAsOf {
  const sourceTimestamp = toUtcIso(input.sourceTimestamp);
  const fetchedAt = toUtcIso(input.fetchedAt);
  const reasons: PriceStaleReason[] = [];
  const ageFrom = (iso: string) => (now - Date.parse(iso)) / 1000;

  if (!sourceTimestamp) reasons.push('SOURCE_TIMESTAMP_MISSING');
  else if (ageFrom(sourceTimestamp) < -MAX_SOURCE_CLOCK_SKEW_SECONDS) reasons.push('SOURCE_TIMESTAMP_IN_FUTURE');
  else if (ageFrom(sourceTimestamp) > PRICE_STALE_AFTER_SECONDS) reasons.push('SOURCE_AGE_EXCEEDED');

  if (!fetchedAt) reasons.push('FETCH_TIMESTAMP_MISSING');
  else if (ageFrom(fetchedAt) > PRICE_STALE_AFTER_SECONDS) reasons.push('FETCH_AGE_EXCEEDED');

  const ageBasis = sourceTimestamp ?? fetchedAt;
  const availableSize = sizeOrNull(input.availableSize);
  return {
    sourceTimestamp,
    sourceTimestampReported: sourceTimestamp !== null,
    fetchedAt,
    ageSeconds: ageBasis === null ? null : Math.max(0, Math.round(ageFrom(ageBasis))),
    evaluatedAt: new Date(now).toISOString(),
    staleAfterSeconds: PRICE_STALE_AFTER_SECONDS,
    freshness: reasons.length ? 'STALE' : 'FRESH',
    staleReasons: reasons,
    availableSize,
    availableSizeReported: availableSize !== null,
  };
}
