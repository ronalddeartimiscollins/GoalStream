export type ProviderLeagueEntry = {
  league?: { id?: number | string; name?: string; type?: string; logo?: string };
  country?: { name?: string; code?: string | null };
  seasons?: Array<{ year?: number; current?: boolean; [key: string]: unknown }>;
};

export type ExistingCompetition = {
  id: string;
  name: string;
  country?: string | null;
  api_football_id?: number | string | null;
  [key: string]: unknown;
};

/**
 * API-Football returns one /leagues row per league-season. Collapse those
 * rows before matching/upserting so one provider ID can never produce
 * multiple competition records in a single catalogue import.
 */
export function dedupeProviderLeagues(entries: ProviderLeagueEntry[]): ProviderLeagueEntry[] {
  const grouped = new Map<string, ProviderLeagueEntry>();

  for (const entry of entries) {
    const id = Number(entry?.league?.id);
    const name = String(entry?.league?.name ?? "").trim();
    if (!Number.isSafeInteger(id) || id <= 0 || !name) continue;

    const key = String(id);
    const previous = grouped.get(key);
    if (!previous) {
      grouped.set(key, { ...entry, seasons: [...(entry.seasons ?? [])] });
      continue;
    }

    const seasons = new Map<number, { year?: number; current?: boolean; [key: string]: unknown }>();
    for (const season of [...(previous.seasons ?? []), ...(entry.seasons ?? [])]) {
      const year = Number(season?.year);
      if (!Number.isInteger(year) || year < 1900 || year > 2200) continue;
      const old = seasons.get(year);
      seasons.set(year, old ? { ...old, ...season, current: Boolean(old.current || season.current) } : { ...season });
    }

    const previousCurrent = (previous.seasons ?? []).some((season) => season.current === true);
    const entryCurrent = (entry.seasons ?? []).some((season) => season.current === true);
    const previousLatest = Math.max(0, ...(previous.seasons ?? []).map((season) => Number(season.year) || 0));
    const entryLatest = Math.max(0, ...(entry.seasons ?? []).map((season) => Number(season.year) || 0));
    const preferred = entryCurrent && !previousCurrent || entryCurrent === previousCurrent && entryLatest > previousLatest
      ? entry
      : previous;

    grouped.set(key, {
      ...preferred,
      league: { ...previous.league, ...entry.league, ...preferred.league },
      country: preferred.country?.name ? preferred.country : previous.country,
      seasons: [...seasons.values()].sort((a, b) => Number(a.year) - Number(b.year)),
    });
  }

  return [...grouped.values()].sort((a, b) => Number(a.league?.id) - Number(b.league?.id));
}

export function indexExistingCompetitions(rows: ExistingCompetition[]): Map<string, ExistingCompetition> {
  const byProviderId = new Map<string, ExistingCompetition>();
  for (const row of rows) {
    if (row.api_football_id === null || row.api_football_id === undefined || row.api_football_id === "") continue;
    const key = String(row.api_football_id);
    const previous = byProviderId.get(key);
    if (previous && previous.id !== row.id) {
      throw new Error(`Duplicate existing API-Football competition ID ${key} on records ${previous.id} and ${row.id}`);
    }
    byProviderId.set(key, row);
  }
  return byProviderId;
}

/** Only match a seeded/name-based row when its provider ID is unassigned or identical. */
export function resolveExistingCompetition(
  providerId: string,
  seededId: string | undefined,
  byProviderId: Map<string, ExistingCompetition>,
  byId: Map<string, ExistingCompetition>,
  byNameCountry: Map<string, ExistingCompetition[]>,
  nameCountryKey: string,
  usedExisting: Set<string>,
): ExistingCompetition | undefined {
  const seeded = seededId ? byId.get(seededId) : undefined;
  if (seeded && !usedExisting.has(seeded.id) &&
      (seeded.api_football_id == null || String(seeded.api_football_id) === providerId)) return seeded;

  const providerMatch = byProviderId.get(providerId);
  if (providerMatch && !usedExisting.has(providerMatch.id)) return providerMatch;

  return (byNameCountry.get(nameCountryKey) ?? []).find((row) =>
    !usedExisting.has(row.id) && row.api_football_id == null
  );
}
