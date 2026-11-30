/**
 * One canonical sport key per league. Canonical keys follow the provider-style
 * keys already used across EdgeBoard (`basketball_nba`, `icehockey_nhl`, ...).
 * Aliases are matched case-insensitively; hyphens, spaces and dots count as `_`.
 */
export const CANONICAL_SPORTS = [
  'baseball_mlb',
  'baseball_kbo',
  'baseball_npb',
  'americanfootball_nfl',
  'americanfootball_ncaaf',
  'basketball_nba',
  'basketball_wnba',
  'basketball_ncaab',
  'icehockey_nhl',
  'tennis',
  'mma',
  'soccer',
  'golf_pga',
  'esports_cs2',
  'esports_lol',
  'esports_valorant',
  'motorsport_f1',
] as const;

export type CanonicalSport = (typeof CANONICAL_SPORTS)[number];

const ALIASES: Record<string, CanonicalSport> = {
  mlb: 'baseball_mlb',
  kbo: 'baseball_kbo',
  npb: 'baseball_npb',
  nfl: 'americanfootball_nfl',
  football_nfl: 'americanfootball_nfl',
  ncaaf: 'americanfootball_ncaaf',
  cfb: 'americanfootball_ncaaf',
  college_football: 'americanfootball_ncaaf',
  ncaa_football: 'americanfootball_ncaaf',
  football_ncaaf: 'americanfootball_ncaaf',
  nba: 'basketball_nba',
  wnba: 'basketball_wnba',
  ncaab: 'basketball_ncaab',
  cbb: 'basketball_ncaab',
  college_basketball: 'basketball_ncaab',
  ncaa_basketball: 'basketball_ncaab',
  ncaam: 'basketball_ncaab',
  nhl: 'icehockey_nhl',
  hockey_nhl: 'icehockey_nhl',
  ice_hockey_nhl: 'icehockey_nhl',
  ufc: 'mma',
  mma_mixed_martial_arts: 'mma',
  pga: 'golf_pga',
  cs: 'esports_cs2',
  cs2: 'esports_cs2',
  lol: 'esports_lol',
  val: 'esports_valorant',
  valorant: 'esports_valorant',
  f1: 'motorsport_f1',
};

/** Aliases that name more than one league must be disambiguated by the caller. */
const AMBIGUOUS: Record<string, CanonicalSport[]> = {
  ncaa: ['americanfootball_ncaaf', 'basketball_ncaab'],
  college: ['americanfootball_ncaaf', 'basketball_ncaab'],
  football: ['americanfootball_nfl', 'americanfootball_ncaaf'],
  basketball: ['basketball_nba', 'basketball_wnba', 'basketball_ncaab'],
  baseball: ['baseball_mlb', 'baseball_kbo', 'baseball_npb'],
};

const MAX_SPORT_INPUT_LENGTH = 60;

export class UnknownSportError extends Error {
  readonly code: 'UNKNOWN_SPORT_ALIAS' | 'AMBIGUOUS_SPORT_ALIAS';
  readonly input: string;
  readonly candidates: readonly string[];
  constructor(input: string, candidates?: readonly CanonicalSport[]) {
    const shown = input.slice(0, MAX_SPORT_INPUT_LENGTH);
    super(
      candidates
        ? `Ambiguous sport "${shown}". Use one of: ${candidates.join(', ')}.`
        : `Unknown sport "${shown}". Supported sports: ${CANONICAL_SPORTS.join(', ')} (short aliases such as nba, nfl, nhl, mlb, ncaaf, ncaab are accepted).`,
    );
    this.name = 'UnknownSportError';
    this.code = candidates ? 'AMBIGUOUS_SPORT_ALIAS' : 'UNKNOWN_SPORT_ALIAS';
    this.input = shown;
    this.candidates = candidates ?? CANONICAL_SPORTS;
  }
}

const canonicalSet = new Set<string>(CANONICAL_SPORTS);

/** Returns the canonical sport key or throws UnknownSportError. Never returns an unknown key. */
export function normalizeSport(input: unknown): CanonicalSport {
  if (typeof input !== 'string') throw new UnknownSportError(String(input));
  const key = input.trim().toLowerCase().replace(/[\s.-]+/g, '_');
  if (!key || key.length > MAX_SPORT_INPUT_LENGTH) throw new UnknownSportError(input);
  if (canonicalSet.has(key)) return key as CanonicalSport;
  if (ALIASES[key]) return ALIASES[key];
  if (AMBIGUOUS[key]) throw new UnknownSportError(input, AMBIGUOUS[key]);
  throw new UnknownSportError(input);
}

/** Like normalizeSport, but `undefined`/empty uses the route default and `all` is preserved when allowed. */
export function normalizeSportParam(
  input: unknown,
  fallback: CanonicalSport | 'all',
  { allowAll = false }: { allowAll?: boolean } = {},
): CanonicalSport | 'all' {
  if (input === undefined || input === null || input === '') return fallback;
  if (allowAll && typeof input === 'string' && input.trim().toLowerCase() === 'all') return 'all';
  return normalizeSport(input);
}
