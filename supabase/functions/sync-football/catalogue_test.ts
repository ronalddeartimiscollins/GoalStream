import {
  dedupeProviderLeagues,
  indexExistingCompetitions,
  resolveExistingCompetition,
} from "./catalogue.ts";

Deno.test("collapses multiple season rows for one provider league ID", () => {
  const rows = dedupeProviderLeagues([
    { league: { id: 39, name: "Premier League" }, country: { name: "England" }, seasons: [{ year: 2023, current: false }] },
    { league: { id: 39, name: "Premier League" }, country: { name: "England" }, seasons: [{ year: 2025, current: true }] },
    { league: { id: 140, name: "La Liga" }, country: { name: "Spain" }, seasons: [{ year: 2025, current: true }] },
  ]);

  if (rows.length !== 2) throw new Error(`Expected 2 unique leagues, got ${rows.length}`);
  const premierLeague = rows.find((row) => row.league?.id === 39);
  if (!premierLeague || premierLeague.seasons?.length !== 2) throw new Error("Expected merged seasons for league 39");
  if (!premierLeague.seasons?.some((season) => season.year === 2025 && season.current)) {
    throw new Error("Expected current season to be preserved");
  }
});

Deno.test("ignores malformed provider rows", () => {
  const rows = dedupeProviderLeagues([
    { league: { id: 0, name: "Invalid" } },
    { league: { id: "not-a-number", name: "Invalid" } },
    { league: { id: 2, name: "" } },
  ]);
  if (rows.length !== 0) throw new Error("Malformed rows must be ignored");
});

Deno.test("fails preflight on duplicate provider IDs already in the database", () => {
  let threw = false;
  try {
    indexExistingCompetitions([
      { id: "seed-a", name: "A", api_football_id: 39 },
      { id: "seed-b", name: "B", api_football_id: 39 },
    ]);
  } catch (error) {
    threw = error instanceof Error && error.message.includes("Duplicate existing API-Football competition ID 39");
  }
  if (!threw) throw new Error("Expected duplicate database provider IDs to fail preflight");
});

Deno.test("does not assign a seeded row already linked to a different provider ID", () => {
  const conflictingSeed = { id: "comp-001", name: "Other League", api_football_id: 999 };
  const providerMatch = { id: "provider-39", name: "Premier League", api_football_id: 39 };
  const byProvider = new Map([["39", providerMatch]]);
  const byId = new Map([[conflictingSeed.id, conflictingSeed]]);
  const byName = new Map([["premier league|england", [{ id: "name-match", name: "Premier League", country: "England", api_football_id: null }]]]);

  const result = resolveExistingCompetition(
    "39", "comp-001", byProvider, byId, byName,
    "premier league|england", new Set(),
  );
  if (result?.id !== "provider-39") throw new Error("Expected exact provider-ID match to win over conflicting seed mapping");
});

Deno.test("does not name-match a competition that already has another provider ID", () => {
  const occupied = { id: "occupied", name: "Premier League", country: "England", api_football_id: 999 };
  const byName = new Map([["premier league|england", [occupied]]]);
  const result = resolveExistingCompetition(
    "39", undefined, new Map(), new Map(), byName,
    "premier league|england", new Set(),
  );
  if (result) throw new Error("Must not reuse a name match with a different provider ID");
});
