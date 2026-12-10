import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "npm:@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });

const normalise = (value: string) =>
  value.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase()
    .replace(/[^a-z0-9]+/g, " ").trim();

const regionFor = (country: string) => {
  const c = normalise(country);
  if (["england", "scotland", "wales", "northern ireland", "spain", "italy", "germany", "france", "netherlands", "portugal", "belgium", "turkey", "russia", "austria", "switzerland", "ukraine", "poland", "greece", "denmark", "sweden", "norway", "ireland"].includes(c)) return "Europe";
  if (["myanmar", "japan", "south korea", "china", "saudi arabia", "qatar", "united arab emirates", "india", "thailand", "indonesia", "malaysia", "vietnam", "laos", "cambodia", "philippines", "singapore", "iran", "iraq", "uzbekistan", "bahrain", "kuwait", "oman"].includes(c)) return "Asia";
  if (["australia", "new zealand", "fiji", "papua new guinea"].includes(c)) return "Oceania";
  if (["united states", "usa", "canada", "mexico"].includes(c)) return "North America";
  if (["brazil", "argentina", "chile", "colombia", "peru", "uruguay", "ecuador", "paraguay"].includes(c)) return "South America";
  if (["south africa", "egypt", "morocco", "tunisia", "algeria", "ghana", "nigeria", "senegal"].includes(c)) return "Africa";
  if (["new zealand", "fiji", "papua new guinea"].includes(c)) return "Oceania";
  return "Continental";
};

const statusFor = (short: string) => {
  if (["1H", "2H", "HT", "ET", "BT", "P", "LIVE", "INT"].includes(short)) return "live";
  if (["FT", "AET", "PEN"].includes(short)) return "finished";
  if (["PST", "SUSP"].includes(short)) return "postponed";
  if (["CANC", "ABD", "AWD", "WO"].includes(short)) return "cancelled";
  return "scheduled";
};

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (req.method !== "POST") return json({ error: "Method not allowed" }, 405);

  const supabaseUrl = Deno.env.get("SUPABASE_URL");
  const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  const apiKey = Deno.env.get("API_FOOTBALL_KEY");
  if (!supabaseUrl || !serviceKey) return json({ error: "Supabase server configuration is missing." }, 500);
  if (!apiKey) return json({ error: "API_FOOTBALL_KEY is not configured yet." }, 503);

  const authHeader = req.headers.get("Authorization") ?? "";
  const token = authHeader.replace(/^Bearer\s+/i, "").trim();
  const admin = createClient(supabaseUrl, serviceKey, { auth: { persistSession: false, autoRefreshToken: false } });
  const claimApiRequest = async (background = false) => {
    const { data, error } = await admin.rpc(
      background ? "claim_api_football_background_request" : "claim_api_football_request",
      { p_daily_limit: 25 },
    );
    if (error) throw new Error("Could not verify the daily API safety budget.");
    const row = Array.isArray(data) ? data[0] : data;
    return { allowed: Boolean(row?.allowed), used: Number(row?.used ?? 0), limit: Number(row?.daily_limit ?? 25) };
  };

  let body: { mode?: string; date?: string; fixtureId?: string } = {};
  try { body = await req.json(); } catch { return json({ error: "A JSON request body is required." }, 400); }
  const mode = body.mode ?? "live";
  const cronSecret = req.headers.get("x-goalstream-cron-secret") ?? "";
  let isCron = false;
  if (!token && cronSecret) {
    const { data: cronAllowed, error: cronError } = await admin.rpc("is_goalstream_cron_secret", { p_secret: cronSecret });
    isCron = !cronError && cronAllowed === true;
  }

  if (isCron) {
    if (!["live", "logos", "events", "upcoming"].includes(mode)) return json({ error: "The scheduled credential cannot run this sync mode." }, 403);
  } else {
    if (!token) return json({ error: "Sign in as an authorised GoalStream admin first." }, 401);
    const { data: authData, error: authError } = await admin.auth.getUser(token);
    if (authError || !authData.user) return json({ error: "Your admin session is invalid. Please sign in again." }, 401);
    const { data: role, error: roleError } = await admin.from("user_roles")
      .select("role").eq("user_id", authData.user.id).maybeSingle();
    if (roleError || role?.role !== "admin") return json({ error: "Administrator permission is required." }, 403);
  }

  if (mode === "logos") {
    // The daily "logos" job now maintains the full global directory. The first run
    // imports the provider catalogue; later runs add clubs for up to 10 leagues.
    // Directory/logo enrichment is deliberately capped to one provider call per day.
    // Live and upcoming fixture syncs retain their reserved daily budget.
    const maxRequestsPerRun = 1;
    let requests = 0;
    let catalogueImported = false;
    let catalogueCount = 0;
    let leaguesSynced = 0;
    let teamsAdded = 0;
    let teamsUpdated = 0;
    let teamsSkipped = 0;
    const details: Array<{ league: string; teams: number; note?: string }> = [];

    const requestProvider = async (url: string) => {
      if (requests >= maxRequestsPerRun) return { ok: false, limited: true, payload: null as any, remaining: null, limit: null };
      const budget = await claimApiRequest(true);
      if (!budget.allowed) return { ok: false, limited: true, payload: null as any, remaining: null, limit: null };
      const response = await fetch(url, { headers: { "x-apisports-key": apiKey } });
      requests++;
      const payload = await response.json().catch(() => ({}));
      const hasErrors = payload?.errors && Object.keys(payload.errors).length > 0;
      return {
        ok: response.ok && !hasErrors,
        limited: false,
        payload,
        remaining: response.headers.get("x-ratelimit-requests-remaining"),
        limit: response.headers.get("x-ratelimit-requests-limit"),
      };
    };
    const readAll = async (table: string, columns: string, activeOnly = true) => {
      const rows: any[] = [];
      for (let from = 0; ; from += 1000) {
        let query = admin.from(table).select(columns);
        if (activeOnly) query = query.eq("is_active", true);
        const { data, error } = await query.order("id").range(from, from + 999);
        if (error) throw error;
        const batch = data ?? [];
        rows.push(...batch);
        if (batch.length < 1000) break;
      }
      return rows;
    };
    const normalName = (value: string) => {
      const normalized = normalise(value)
        .replace(/^(fc|cf|afc|sc|ac|as|us|club) /, "")
        .replace(/ (fc|cf|afc|sc|ac)$/, "");
      const aliases: Record<string, string> = {
        "afc bournemouth": "bournemouth",
        "coventry city": "coventry",
        "ipswich town": "ipswich",
        "leeds united": "leeds",
        "tottenham hotspur": "tottenham",
      };
      return aliases[normalized] ?? normalized;
    };
    const seededCompetitionByProviderId: Record<string, string> = {
      "39":"comp-001","40":"comp-002","140":"comp-003","141":"comp-004","135":"comp-005","136":"comp-006",
      "78":"comp-007","79":"comp-008","61":"comp-009","62":"comp-010","88":"comp-011","94":"comp-012",
      "144":"comp-013","179":"comp-014","203":"comp-015","235":"comp-016","218":"comp-017","207":"comp-018",
      "98":"comp-019","292":"comp-020","169":"comp-021","307":"comp-022","305":"comp-023","301":"comp-024",
      "188":"comp-025","262":"comp-026","253":"comp-027",
      "255":"comp-028","71":"comp-030","72":"comp-031","128":"comp-032","239":"comp-033","265":"comp-034",
      "281":"comp-035","288":"comp-036","233":"comp-037","200":"comp-038","202":"comp-039","186":"comp-040",
      "2":"comp-043","3":"comp-044","848":"comp-045","12":"comp-047","16":"comp-048","13":"comp-049","11":"comp-050",
    };
    const regionFromCountry = (country: string, code: string | null) => {
      const iso = String(code ?? "").split("-")[0].toUpperCase();
      const groups: Record<string, string[]> = {
        Europe: "AD AL AT AX BA BE BG BY CH CY CZ DE DK EE ES FI FO FR GB GI GR HR HU IE IS IT LI LT LU LV MC MD ME MK MT NL NO PL PT RO RS RU SE SI SK SM UA VA XK".split(" "),
        Asia: "AE AF AM AZ BD BH BN BT CN GE HK ID IL IN IQ IR JO JP KG KH KP KR KW KZ LA LB LK MM MN MO MV MY NP OM PH PK PS QA SA SG SY TH TJ TL TM TR TW UZ VN YE".split(" "),
        Africa: "AO BF BI BJ BW CD CF CG CI CM CV DJ DZ EG ER ET GA GH GM GN GQ GW KE KM LR LS LY MA MG ML MR MU MW MZ NA NE NG RW SC SD SL SN SO SS ST SZ TD TG TN TZ UG ZA ZM ZW".split(" "),
        "North America": "AG AI AW BB BL BM BQ BS BZ CA CR CU CW DM DO GD GL GP GT HN HT JM KN KY LC MF MQ MS MX NI PA PM PR SV SX TC TT US VC VG VI".split(" "),
        "South America": "AR BO BR CL CO EC FK GF GY PE PY SR UY VE".split(" "),
        Oceania: "AS AU CK FJ FM GU KI MH MP NC NF NR NU NZ PF PG PW SB TO TV VU WF WS".split(" "),
      };
      for (const [region, codes] of Object.entries(groups)) if (codes.includes(iso)) return region;
      const c = normalise(country);
      if (["world", "europe", "asia", "africa", "north america", "south america", "oceania"].includes(c)) return "Continental";
      return "Continental";
    };
    const flagFromCode = (code: string | null, country: string) => {
      const value = String(code ?? "").split("-")[0].toUpperCase();
      if (value === "GB" && /england/i.test(country)) return "🏴";
      if (value === "GB" && /scotland/i.test(country)) return "🏴";
      if (value === "GB" && /wales/i.test(country)) return "🏴";
      if (!/^[A-Z]{2}$/.test(value)) return "🌍";
      return String.fromCodePoint(...[...value].map(char => 127397 + char.charCodeAt(0)));
    };
    const seasonFor = (entry: any) => {
      const seasons = Array.isArray(entry?.seasons) ? entry.seasons : [];
      const current = seasons.find((item: any) => item?.current === true);
      const latest = [...seasons].sort((a: any, b: any) => Number(b?.year ?? 0) - Number(a?.year ?? 0))[0];
      const year = Number(current?.year ?? latest?.year ?? 0);
      return Number.isInteger(year) && year >= 1900 && year <= 2200 ? year : 0;
    };

    try {
      let competitions = await readAll("competitions", "id,name,country,kind,api_football_id,logo_url,slug,data_status,updated_at");
      catalogueCount = competitions.filter((row: any) => String(row.data_status ?? "").startsWith("api-football-directory:")).length;
      const readyMarker = competitions.find((row: any) => String(row.data_status ?? "").startsWith("api-football-directory:ready:"));
      const markerAgeMs = readyMarker?.updated_at ? Date.now() - new Date(readyMarker.updated_at).getTime() : Number.POSITIVE_INFINITY;
      const refreshCatalogue = !readyMarker || !Number.isFinite(markerAgeMs) || markerAgeMs > 30 * 24 * 60 * 60 * 1000;
      if (refreshCatalogue) {
        const catalogue = await requestProvider("https://v3.football.api-sports.io/leagues");
        if (!catalogue.ok) {
          const status = catalogue.limited ? 429 : 502;
          return json({ error: catalogue.limited ? "Daily API-Football safety budget reached before the global catalogue could be imported." : "API-Football global league catalogue request failed.", requests, quota: { remaining: catalogue.remaining, limit: catalogue.limit } }, status);
        }
        const providerLeagues = Array.isArray(catalogue.payload?.response) ? catalogue.payload.response : [];
        if (!providerLeagues.length) return json({ error: "API-Football returned an empty league catalogue; existing records were left unchanged." }, 502);

        const byProviderId = new Map<string, any>();
        const byNameCountry = new Map<string, any[]>();
        for (const row of competitions) {
          if (row.api_football_id) byProviderId.set(String(row.api_football_id), row);
          const key = normalName(row.name) + "|" + normalise(row.country ?? "");
          const group = byNameCountry.get(key) ?? [];
          group.push(row);
          byNameCountry.set(key, group);
        }
        const usedExisting = new Set<string>();
        const catalogueRows: any[] = [];
        for (const entry of providerLeagues) {
          const league = entry?.league;
          if (!Number.isInteger(Number(league?.id)) || !league?.name) continue;
          const country = String(entry?.country?.name ?? "World");
          const code = typeof entry?.country?.code === "string" ? entry.country.code : null;
          const providerId = String(league.id);
          const key = normalName(String(league.name)) + "|" + normalise(country);
          const seededId = seededCompetitionByProviderId[providerId];
          let existing = seededId ? competitions.find((row: any) => row.id === seededId) : byProviderId.get(providerId);
          if (!existing || usedExisting.has(existing.id)) existing = byProviderId.get(providerId);
          if (!existing || usedExisting.has(existing.id)) {
            existing = (byNameCountry.get(key) ?? []).find((row: any) => !usedExisting.has(row.id));
          }
          const id = existing?.id ?? "api-football-league-" + providerId;
          usedExisting.add(id);
          const season = seasonFor(entry);
          const existingStatus = String(existing?.data_status ?? "");
          const existingSeason = Number(existingStatus.match(/:(\d{4})$/)?.[1] ?? 0);
          const alreadySynced = season > 0 && existingSeason === season && existingStatus.includes(":complete:");
          const noSeasonAlreadyHandled = season === 0 && existingStatus.endsWith(":complete:no-season");
          const preservedStatus = season === 0
            ? noSeasonAlreadyHandled ? existingStatus : "api-football-directory:complete:no-season"
            : alreadySynced ? existingStatus : "api-football-directory:pending:" + season;
          const kind = country !== "World" && country ? "domestic" : /world cup|fifa/i.test(String(league.name)) ? "international" : "continental";
          const logo = league.logo || "https://media.api-sports.io/football/leagues/" + providerId + ".png";
          catalogueRows.push({
            id,
            name: String(league.name),
            slug: existing?.slug || id,
            country,
            region: regionFromCountry(country, code),
            tier: String(league.type ?? "Competition"),
            flag: flagFromCode(code, country),
            kind,
            data_status: preservedStatus,
            api_football_id: Number(league.id),
            logo_url: logo,
            is_active: true,
          });
        }
        if (!catalogueRows.length) return json({ error: "No valid competitions were found in the provider catalogue." }, 502);
        catalogueCount = catalogueRows.length;
        for (let offset = 0; offset < catalogueRows.length; offset += 100) {
          const { error } = await admin.from("competitions").upsert(catalogueRows.slice(offset, offset + 100), { onConflict: "id" });
          if (error) return json({ error: "Could not save the global competition catalogue.", details: error.message, saved_before_error: offset, expected: catalogueRows.length }, 500);
        }
        const preferredSentinel = readyMarker ? catalogueRows.find((row: any) => row.id === readyMarker.id) : null;
        const sentinel = preferredSentinel ?? catalogueRows.find((row: any) => /:\d{4}$/.test(row.data_status)) ?? catalogueRows[0];
        const sentinelSeason = Number(String(sentinel.data_status).match(/:(\d{4})$/)?.[1] ?? 0);
        const sentinelIsComplete = String(sentinel.data_status).includes(":complete:");
        const sentinelStatus = sentinelIsComplete
          ? sentinelSeason ? "api-football-directory:ready:complete:" + sentinelSeason : "api-football-directory:ready:complete:no-season"
          : sentinelSeason ? "api-football-directory:ready:pending:" + sentinelSeason : "api-football-directory:ready:complete:no-season";
        const { error: markerError } = await admin.from("competitions")
          .update({ data_status: sentinelStatus, updated_at: new Date().toISOString() })
          .eq("id", sentinel.id);
        if (markerError) return json({ error: "Catalogue was saved, but its completion marker could not be written.", details: markerError.message }, 500);
        if (readyMarker && readyMarker.id !== sentinel.id) {
          const { error: oldMarkerError } = await admin.from("competitions")
            .update({ data_status: "api-football-directory:retired-marker" }).eq("id", readyMarker.id);
          if (oldMarkerError) return json({ error: "Catalogue was refreshed, but its previous checkpoint could not be retired.", details: oldMarkerError.message }, 500);
        }
        catalogueImported = true;
        competitions = await readAll("competitions", "id,name,country,kind,api_football_id,logo_url,slug,data_status,updated_at");
        catalogueCount = catalogueRows.length;
      }

      const teams = await readAll("teams", "id,name,country,competition_ids,api_football_id,crest_url,logo_url,slug,is_active", false);
      const byTeamProviderId = new Map<string, any>();
      const byTeamNameCountry = new Map<string, any[]>();
      for (const team of teams) {
        if (team.api_football_id) byTeamProviderId.set(String(team.api_football_id), team);
        const key = normalName(team.name) + "|" + normalise(team.country ?? "");
        const group = byTeamNameCountry.get(key) ?? [];
        group.push(team);
        byTeamNameCountry.set(key, group);
      }

      const pending = competitions
        .filter((row: any) => String(row.data_status ?? "").includes(":pending:"))
        .sort((a: any, b: any) => String(a.name).localeCompare(String(b.name)));
      for (const competition of pending) {
        if (requests >= maxRequestsPerRun) break;
        const leagueId = Number(competition.api_football_id);
        const seasonMatch = String(competition.data_status).match(/:(\d{4})$/);
        const season = Number(seasonMatch?.[1] ?? 0);
        if (!Number.isInteger(leagueId) || leagueId <= 0) {
          teamsSkipped++;
          details.push({ league: competition.name, teams: 0, note: "Missing verified API-Football league ID; left pending for review." });
          continue;
        }
        if (!season) {
          const { error } = await admin.from("competitions")
            .update({ data_status: "api-football-directory:complete:no-season" }).eq("id", competition.id);
          if (error) return json({ error: "Could not mark a competition with no available season.", details: error.message }, 500);
          details.push({ league: competition.name, teams: 0, note: "Provider has no season available yet." });
          continue;
        }
        const result = await requestProvider("https://v3.football.api-sports.io/teams?league=" + leagueId + "&season=" + season);
        if (!result.ok) {
          if (result.limited) break;
          teamsSkipped++;
          details.push({ league: competition.name, teams: 0, note: "Provider team lookup failed; will retry on a later run." });
          continue;
        }
        const providerTeams = Array.isArray(result.payload?.response) ? result.payload.response : [];
        const teamRecords = new Map<string, any>();
        const newTeamIds = new Set<string>();
        for (const item of providerTeams) {
          const providerTeam = item?.team;
          const teamId = Number(providerTeam?.id);
          const teamName = String(providerTeam?.name ?? "").trim();
          if (!Number.isInteger(teamId) || teamId <= 0 || !teamName) {
            teamsSkipped++;
            continue;
          }
          const providerKey = String(teamId);
          let existing = byTeamProviderId.get(providerKey);
          if (!existing) {
            const key = normalName(teamName) + "|" + normalise(providerTeam.country ?? competition.country ?? "");
            // A seeded club may carry an obsolete provider ID. Reuse it only when
            // the normalised club name + country identifies exactly one candidate.
            const candidates = (byTeamNameCountry.get(key) ?? []).filter((row: any) =>
              !row.api_football_id || String(row.api_football_id) === providerKey
            );
            existing = candidates.length === 1 ? candidates[0] : undefined;
          }
          const id = existing?.id ?? "api-football-team-" + providerKey;
          if (!existing) newTeamIds.add(id);
          const currentMemberships = Array.isArray(existing?.competition_ids) ? existing.competition_ids : [];
          const competitionIds = currentMemberships.includes(competition.id)
            ? currentMemberships
            : [...currentMemberships, competition.id];
          const crest = existing?.crest_url || providerTeam.logo || "https://media.api-sports.io/football/teams/" + providerKey + ".png";
          const record = {
            id,
            name: existing?.name || teamName,
            slug: existing?.slug || id,
            country: existing?.country || providerTeam.country || competition.country || "",
            competition_ids: competitionIds,
            api_football_id: teamId,
            crest_url: crest,
            logo_url: existing?.logo_url || crest,
            is_active: true,
          };
          teamRecords.set(id, record);
          const cached = { ...(existing ?? {}), ...record };
          byTeamProviderId.set(providerKey, cached);
          const key = normalName(cached.name) + "|" + normalise(cached.country ?? "");
          const group = byTeamNameCountry.get(key) ?? [];
          if (!group.some((row: any) => row.id === id)) group.push(cached);
          byTeamNameCountry.set(key, group);
        }
        const records = [...teamRecords.values()];
        if (records.length) {
          const { error } = await admin.from("teams").upsert(records, { onConflict: "id" });
          if (error) {
            teamsSkipped += records.length;
            details.push({ league: competition.name, teams: 0, note: "Could not save club records; will retry on a later run." });
            continue;
          }
        }
        const completeStatus = competition.data_status.startsWith("api-football-directory:ready:")
          ? "api-football-directory:ready:complete:" + season
          : "api-football-directory:complete:" + season;
        const { error: statusError } = await admin.from("competitions")
          .update({ data_status: completeStatus }).eq("id", competition.id);
        if (statusError) return json({ error: "Clubs were saved, but the competition sync state could not be updated.", details: statusError.message }, 500);
        leaguesSynced++;
        teamsAdded += newTeamIds.size;
        teamsUpdated += records.length - newTeamIds.size;
        details.push({ league: competition.name, teams: records.length, note: providerTeams.length === 0 ? "Provider currently reports no participating clubs for this competition." : undefined });
      }
      const remainingPending = competitions.filter((row: any) => String(row.data_status ?? "").includes(":pending:")).length
        - leaguesSynced - details.filter(item => item.note === "Provider has no season available yet.").length;
      const quota = await admin.from("api_request_usage").select("request_count").eq("usage_date", new Date().toISOString().slice(0, 10)).maybeSingle();
      return json({
        success: true,
        mode,
        catalogue_imported: catalogueImported,
        catalogue_competitions: catalogueCount,
        team_leagues_synced: leaguesSynced,
        teams_added: teamsAdded,
        teams_updated: teamsUpdated,
        teams_skipped: teamsSkipped,
        pending_leagues: Math.max(0, remainingPending),
        requests,
        quota: { app_used: quota.data?.request_count ?? null, app_daily_limit: 25 },
        details,
      });
    } catch (error) {
      return json({ error: "Global football directory sync failed.", details: error instanceof Error ? error.message : "Unknown error", requests }, 500);
    }
  }

  if (mode === "events") {
    const fixtureId = String((body as { fixtureId?: string }).fixtureId ?? "").trim();
    if (!/^\d+$/.test(fixtureId)) return json({ error: "Choose a synced match with a valid provider fixture ID." }, 400);
    const budget = await claimApiRequest();
    if (!budget.allowed) return json({ error: "GoalStream daily API safety budget reached. Try again after the UTC day resets.", quota: { app_used: budget.used, app_daily_limit: budget.limit } }, 429);
    const { data: match, error: matchError } = await admin.from("matches")
      .select("id,home_team_id,away_team_id").eq("provider_match_id", fixtureId).maybeSingle();
    if (matchError || !match) return json({ error: "The selected match was not found in GoalStream. Sync its fixtures first." }, 404);
    const { data: matchTeams, error: teamError } = await admin.from("teams")
      .select("id,api_football_id").in("id", [match.home_team_id, match.away_team_id]);
    if (teamError) return json({ error: "Could not resolve the match teams." }, 500);
    const teamByProviderId = new Map((matchTeams ?? []).map((team: any) => [String(team.api_football_id), team.id]));
    const response = await fetch(`https://v3.football.api-sports.io/fixtures/events?fixture=${fixtureId}`, {
      headers: { "x-apisports-key": apiKey },
    });
    const remaining = response.headers.get("x-ratelimit-requests-remaining");
    const limit = response.headers.get("x-ratelimit-requests-limit");
    const payload = await response.json().catch(() => ({}));
    if (!response.ok || (payload.errors && Object.keys(payload.errors).length)) {
      return json({ error: "API-Football events request failed.", details: payload.errors ?? payload.message ?? response.statusText }, 502);
    }
    const events = Array.isArray(payload.response) ? payload.response : [];
    const records = events.map((event: any) => {
      const providerType = normalise(String(event.type ?? ""));
      const detail = normalise(String(event.detail ?? ""));
      let eventType: string | null = null;
      if (providerType === "goal") {
        eventType = detail.includes("own goal") ? "own_goal" : detail.includes("penalty") ? "penalty_goal" : "goal";
      } else if (providerType === "card") {
        eventType = detail.includes("second yellow") ? "second_yellow" : detail.includes("red") ? "red_card" : "yellow_card";
      } else if (providerType === "subst" || providerType === "substitution") {
        eventType = "substitution";
      } else if (providerType === "var") {
        eventType = "var";
      } else if (providerType === "period") {
        eventType = detail.includes("kick off") ? "kickoff" : detail.includes("half time") || detail.includes("halftime") ? "half_time" : detail.includes("full time") || detail.includes("fulltime") ? "full_time" : null;
      }
      if (!eventType) return null;
      const minute = event.time?.elapsed ?? null;
      const added = event.time?.extra ?? null;
      const providerEventId = [fixtureId, minute ?? "", added ?? "", event.team?.id ?? "", event.player?.id ?? "", event.type ?? "", event.detail ?? ""].join(":");
      return {
        id: crypto.randomUUID(),
        match_id: match.id,
        event_type: eventType,
        minute,
        added_time: added,
        team_id: teamByProviderId.get(String(event.team?.id ?? "")) ?? null,
        player_name: event.player?.name ?? null,
        related_player_name: event.assist?.name ?? null,
        detail: event.detail ?? null,
        data_provider: "API-Football",
        provider_event_id: providerEventId,
      };
    }).filter(Boolean);
    if (records.length) {
      const { error: saveError } = await admin.from("match_events").upsert(records, { onConflict: "data_provider,provider_event_id" });
      if (saveError) return json({ error: "Could not save match events.", details: saveError.message }, 500);
    }
    return json({ success: true, mode, fixture_id: fixtureId, received: events.length, saved: records.length, quota: { remaining, limit } });
  }

  let endpoint: string;
  if (mode === "live") {
    endpoint = "https://v3.football.api-sports.io/fixtures?live=all&timezone=Asia%2FYangon";
  } else if (mode === "upcoming") {
    // One quota-aware global request retrieves every provider fixture in the next 30 calendar days.
    // This avoids one API request per league or per date while keeping the full provider response.
    const fromDate = new Intl.DateTimeFormat("en-CA", {
      timeZone: "Asia/Yangon", year: "numeric", month: "2-digit", day: "2-digit",
    }).format(new Date());
    const toDate = new Date(`${fromDate}T00:00:00.000Z`);
    toDate.setUTCDate(toDate.getUTCDate() + 30);
    const throughDate = toDate.toISOString().slice(0, 10);
    endpoint = `https://v3.football.api-sports.io/fixtures?from=${fromDate}&to=${throughDate}&timezone=Asia%2FYangon`;
  } else if (mode === "date") {
    if (!body.date || !/^\d{4}-\d{2}-\d{2}$/.test(body.date)) return json({ error: "Provide a date in YYYY-MM-DD format." }, 400);
    endpoint = `https://v3.football.api-sports.io/fixtures?date=${body.date}&timezone=Asia%2FYangon`;
  } else {
    return json({ error: "Unsupported sync mode." }, 400);
  }

  const budget = await claimApiRequest(mode === "live" || mode === "upcoming");
  if (!budget.allowed) return json({ error: "GoalStream daily API safety budget reached. Try again after the UTC day resets.", quota: { app_used: budget.used, app_daily_limit: budget.limit } }, 429);
  const providerResponse = await fetch(endpoint, { headers: { "x-apisports-key": apiKey } });
  const remaining = providerResponse.headers.get("x-ratelimit-requests-remaining");
  const limit = providerResponse.headers.get("x-ratelimit-requests-limit");
  const providerPayload = await providerResponse.json().catch(() => ({}));
  if (!providerResponse.ok || (providerPayload.errors && Object.keys(providerPayload.errors).length)) {
    return json({ error: "API-Football request failed.", details: providerPayload.errors ?? providerPayload.message ?? providerResponse.statusText, quota: { remaining, limit } }, 502);
  }

  const fixtures = Array.isArray(providerPayload.response) ? providerPayload.response : [];
  // Load only catalogue rows referenced by this provider response. Scanning the full
  // global teams/competitions/matches tables made the 30-day sync unnecessarily slow.
  const readMatchingRows = async (table: string, columns: string, column: string, values: Array<string | number>) => {
    const unique = [...new Set(values.filter(value => value !== null && value !== undefined && String(value) !== "").map(String))];
    if (!unique.length) return [] as any[];
    const chunks: string[][] = [];
    for (let offset = 0; offset < unique.length; offset += 100) chunks.push(unique.slice(offset, offset + 100));
    const results = await Promise.all(chunks.map(chunk => admin.from(table).select(columns).in(column, chunk)));
    const rows = new Map<string, any>();
    for (const result of results) {
      if (result.error) throw result.error;
      for (const row of (result.data ?? []) as any[]) rows.set(String(row.id), row);
    }
    return [...rows.values()];
  };
  const mergeRows = (...groups: any[][]) =>
    [...new Map(groups.flat().map(row => [String(row.id), row])).values()];
  const providerLeagueIds = fixtures.map((item: any) => item?.league?.id).filter(Boolean);
  const providerTeamIds = fixtures.flatMap((item: any) => [item?.teams?.home?.id, item?.teams?.away?.id]).filter(Boolean);
  const providerFixtureIds = fixtures.map((item: any) => item?.fixture?.id).filter(Boolean).map(String);
  const leagueNames = fixtures.map((item: any) => item?.league?.name).filter(Boolean);
  const teamNames = fixtures.flatMap((item: any) => [item?.teams?.home?.name, item?.teams?.away?.name]).filter(Boolean);
  const [competitionProviderRows, competitionNameRows, teamProviderRows, teamNameRows, existingMatches] = await Promise.all([
    readMatchingRows("competitions", "id,name,country,api_football_id", "api_football_id", providerLeagueIds),
    readMatchingRows("competitions", "id,name,country,api_football_id", "name", leagueNames),
    readMatchingRows("teams", "id,name,country,competition_ids,api_football_id,crest_url", "api_football_id", providerTeamIds),
    readMatchingRows("teams", "id,name,country,competition_ids,api_football_id,crest_url", "name", teamNames),
    readMatchingRows("matches", "id,provider_match_id", "provider_match_id", providerFixtureIds),
  ]);
  const competitionRows = mergeRows(competitionProviderRows, competitionNameRows);
  const teamRows = mergeRows(teamProviderRows, teamNameRows);
  const competitionCache = competitionRows;
  const teamCache = teamRows;
  const matchByProviderId = new Map<string, any>(
    existingMatches.filter((match: any) => match.provider_match_id)
      .map((match: any) => [String(match.provider_match_id), match])
  );
  const competitionByProviderId = new Map<string, any>();
  const teamByProviderId = new Map<string, any>();
  const competitionByName = new Map<string, any[]>();
  const teamByName = new Map<string, any[]>();
  const competitionUpserts = new Map<string, any>();
  const teamUpserts = new Map<string, any>();
  const matchUpserts = new Map<string, any>();
  const mappingReviewUpserts = new Map<string, any>();
  let exactTeamMappings = 0;
  let ambiguousTeamMappings = 0;
  let exactCompetitionMappings = 0;
  let ambiguousCompetitionMappings = 0;
  const recordMappingReview = (entry: any) => {
    const key = entry.entity_type + ":" + entry.provider_entity_id;
    const previous = mappingReviewUpserts.get(key);
    mappingReviewUpserts.set(key, {
      ...previous,
      ...entry,
      source_fixture_ids: [...new Set([...(previous?.source_fixture_ids ?? []), ...(entry.source_fixture_ids ?? [])])],
    });
  };
  const normalName = (value: unknown) => normalise(String(value ?? ""));
  const keyFor = (name: unknown, country: unknown) => normalName(name) + "|" + normalName(country);
  for (const row of competitionCache) {
    if (row.api_football_id) competitionByProviderId.set(String(row.api_football_id), row);
    const key = keyFor(row.name, row.country);
    competitionByName.set(key, [...(competitionByName.get(key) ?? []), row]);
  }
  for (const row of teamCache) {
    if (row.api_football_id) teamByProviderId.set(String(row.api_football_id), row);
    const key = keyFor(row.name, row.country);
    teamByName.set(key, [...(teamByName.get(key) ?? []), row]);
  }

  let inserted = 0;
  let updated = 0;
  let skipped = 0;
  const errors: string[] = [];
  const now = new Date().toISOString();

  for (const item of fixtures) {
    try {
      const fixture = item.fixture;
      const league = item.league;
      const home = item.teams?.home;
      const away = item.teams?.away;
      if (!fixture?.id || !league?.id || !home?.id || !away?.id || !home?.name || !away?.name || !fixture?.date) {
        skipped++;
        continue;
      }

      let competition = competitionByProviderId.get(String(league.id));
      if (!competition) {
        const exact = (competitionByName.get(keyFor(league.name, league.country)) ?? []).filter((row: any) => !row.api_football_id);
        if (exact.length === 1) {
          competition = exact[0];
          exactCompetitionMappings++;
          recordMappingReview({
            entity_type: "competition", provider_entity_id: Number(league.id),
            provider_name: String(league.name), provider_country: String(league.country ?? ""),
            candidate_goalstream_ids: [competition.id], matched_goalstream_id: competition.id,
            status: "auto_mapped", source_fixture_ids: [String(fixture.id)], updated_at: now,
          });
        } else if (exact.length > 1) {
          ambiguousCompetitionMappings++;
          recordMappingReview({
            entity_type: "competition", provider_entity_id: Number(league.id),
            provider_name: String(league.name), provider_country: String(league.country ?? ""),
            candidate_goalstream_ids: exact.map((row: any) => row.id),
            status: "pending", source_fixture_ids: [String(fixture.id)], updated_at: now,
          });
          throw new Error(`Ambiguous competition mapping queued for review: ${league.name}`);
        } else {
          const sameName = competitionCache.filter((row: any) =>
            !row.api_football_id && normalName(row.name) === normalName(league.name));
          if (sameName.length) {
            recordMappingReview({
              entity_type: "competition", provider_entity_id: Number(league.id),
              provider_name: String(league.name), provider_country: String(league.country ?? ""),
              candidate_goalstream_ids: sameName.map((row: any) => row.id),
              status: "pending", source_fixture_ids: [String(fixture.id)], updated_at: now,
            });
            throw new Error(`Competition identity needs country verification; queued for admin review: ${league.name}`);
          }
        }
      }
      if (!competition) {
        const id = `api-football-league-${league.id}`;
        competition = {
          id, name: league.name, country: league.country ?? "International",
          api_football_id: Number(league.id),
        };
        competitionCache.push(competition);
        competitionByProviderId.set(String(league.id), competition);
        competitionUpserts.set(id, {
          id, name: league.name, slug: id, country: league.country ?? "International",
          region: regionFor(league.country ?? "International"),
          tier: league.type ?? "Competition", flag: "🌍",
          kind: league.country ? "domestic" : "continental",
          data_status: "api-football", api_football_id: Number(league.id), is_active: true,
        });
      } else if (!competition.api_football_id) {
        competition.api_football_id = Number(league.id);
        competitionByProviderId.set(String(league.id), competition);
        competitionUpserts.set(competition.id, { id: competition.id, api_football_id: Number(league.id) });
      }

      const resolveTeam = (providerTeam: any) => {
        const providerId = String(providerTeam.id);
        let team = teamByProviderId.get(providerId);
        if (!team) {
          const providerCountry = providerTeam.country ?? league.country ?? "";
          const exact = (teamByName.get(keyFor(providerTeam.name, providerCountry)) ?? []).filter((row: any) => !row.api_football_id);
          if (exact.length === 1) {
            team = exact[0];
            exactTeamMappings++;
            recordMappingReview({
              entity_type: "team", provider_entity_id: Number(providerTeam.id),
              provider_name: String(providerTeam.name), provider_country: String(providerCountry),
              candidate_goalstream_ids: [team.id], matched_goalstream_id: team.id,
              status: "auto_mapped", source_fixture_ids: [String(fixture.id)], updated_at: now,
            });
          } else if (exact.length > 1) {
            ambiguousTeamMappings++;
            recordMappingReview({
              entity_type: "team", provider_entity_id: Number(providerTeam.id),
              provider_name: String(providerTeam.name), provider_country: String(providerCountry),
              candidate_goalstream_ids: exact.map((row: any) => row.id),
              status: "pending", source_fixture_ids: [String(fixture.id)], updated_at: now,
            });
            throw new Error(`Ambiguous team mapping queued for review: ${providerTeam.name}`);
          } else {
            const sameName = teamCache.filter((row: any) =>
              !row.api_football_id && normalName(row.name) === normalName(providerTeam.name));
            if (sameName.length) {
              recordMappingReview({
                entity_type: "team", provider_entity_id: Number(providerTeam.id),
                provider_name: String(providerTeam.name), provider_country: String(providerCountry),
                candidate_goalstream_ids: sameName.map((row: any) => row.id),
                status: "pending", source_fixture_ids: [String(fixture.id)], updated_at: now,
              });
              throw new Error(`Team identity needs country verification; queued for admin review: ${providerTeam.name}`);
            }
          }
        }
        if (!team) {
          const id = `api-football-team-${providerId}`;
          team = {
            id, name: providerTeam.name, country: providerTeam.country ?? league.country ?? "",
            competition_ids: [], api_football_id: Number(providerTeam.id),
            crest_url: providerTeam.logo ?? `https://media.api-sports.io/football/teams/${providerId}.png`,
          };
          teamCache.push(team);
          teamByProviderId.set(providerId, team);
          teamByName.set(keyFor(team.name, team.country), [...(teamByName.get(keyFor(team.name, team.country)) ?? []), team]);
          teamUpserts.set(id, {
            id, name: team.name, slug: id, country: team.country,
            competition_ids: [competition.id], api_football_id: Number(providerTeam.id),
            crest_url: team.crest_url, logo_url: team.crest_url, is_active: true,
          });
          team.competition_ids = [competition.id];
          return team;
        }

        const memberships = Array.isArray(team.competition_ids) ? team.competition_ids : [];
        const nextMemberships = memberships.includes(competition.id) ? memberships : [...memberships, competition.id];
        const patch: any = { id: team.id };
        if (!team.api_football_id) {
          team.api_football_id = Number(providerTeam.id);
          teamByProviderId.set(providerId, team);
          patch.api_football_id = Number(providerTeam.id);
        }
        if (!memberships.includes(competition.id)) {
          team.competition_ids = nextMemberships;
          patch.competition_ids = nextMemberships;
        }
        if (!team.crest_url && providerTeam.logo) {
          team.crest_url = providerTeam.logo;
          patch.crest_url = providerTeam.logo;
          patch.logo_url = providerTeam.logo;
        }
        if (Object.keys(patch).length > 1) teamUpserts.set(team.id, { ...(teamUpserts.get(team.id) ?? {}), ...patch });
        return team;
      };

      const homeTeam = resolveTeam(home);
      const awayTeam = resolveTeam(away);
      const providerFixtureId = String(fixture.id);
      const existing = matchByProviderId.get(providerFixtureId);
      const matchId = existing?.id ?? `api-football-match-${providerFixtureId}`;
      matchUpserts.set(matchId, {
        id: matchId,
        competition_id: competition.id,
        home_team_id: homeTeam.id,
        away_team_id: awayTeam.id,
        kickoff_at: fixture.date,
        status: statusFor(fixture.status?.short ?? "NS"),
        venue: fixture.venue?.name ?? null,
        home_score: item.goals?.home ?? null,
        away_score: item.goals?.away ?? null,
        elapsed_minute: fixture.status?.elapsed ?? null,
        score_updated_at: statusFor(fixture.status?.short ?? "NS") === "live" || item.goals?.home != null || item.goals?.away != null ? now : null,
        data_provider: "API-Football",
        provider_match_id: providerFixtureId,
        last_synced_at: now,
      });
      if (existing) updated++; else inserted++;
      matchByProviderId.set(providerFixtureId, { id: matchId, provider_match_id: providerFixtureId });
    } catch (error) {
      skipped++;
      errors.push(error instanceof Error ? error.message : "Unknown fixture sync error");
    }
  }

  const upsertInBatches = async (table: string, records: any[]) => {
    for (let offset = 0; offset < records.length; offset += 100) {
      const { error } = await admin.from(table).upsert(records.slice(offset, offset + 100), { onConflict: "id" });
      if (error) throw new Error(`Could not save ${table}: ${error.message}`);
    }
  };

  try {
    await upsertInBatches("competitions", [...competitionUpserts.values()]);
    await upsertInBatches("teams", [...teamUpserts.values()]);
    await upsertInBatches("matches", [...matchUpserts.values()]);
    const mappingReviews = [...mappingReviewUpserts.values()];
    const terminalMappingKeys = new Set<string>();
    for (const entityType of ["team", "competition"]) {
      const ids = mappingReviews.filter((row: any) => row.entity_type === entityType).map((row: any) => row.provider_entity_id);
      if (!ids.length) continue;
      const { data: existingReviews, error: reviewReadError } = await admin.from("team_mapping_reviews")
        .select("entity_type,provider_entity_id,status")
        .eq("entity_type", entityType).in("provider_entity_id", ids);
      if (reviewReadError) throw new Error(`Could not inspect existing mapping decisions: ${reviewReadError.message}`);
      for (const row of existingReviews ?? []) {
        if (["approved", "rejected"].includes(row.status)) terminalMappingKeys.add(row.entity_type + ":" + row.provider_entity_id);
      }
    }
    const writableReviews = mappingReviews.filter((row: any) =>
      !terminalMappingKeys.has(row.entity_type + ":" + row.provider_entity_id));
    for (let offset = 0; offset < writableReviews.length; offset += 100) {
      const { error } = await admin.from("team_mapping_reviews").upsert(writableReviews.slice(offset, offset + 100), {
        onConflict: "entity_type,provider_entity_id",
      });
      if (error) throw new Error(`Could not save mapping review queue: ${error.message}`);
    }
  } catch (error) {
    return json({
      error: "Fixture sync could not persist the complete provider response.",
      details: error instanceof Error ? error.message : "Unknown persistence error",
      received: fixtures.length,
      prepared: matchUpserts.size,
    }, 500);
  }

  let reconciledFinished = 0;
  let correctedFuture = 0;
  if (mode === "live") {
    const activeProviderIds = new Set(fixtures.map((item: any) => String(item?.fixture?.id ?? "")).filter(Boolean));
    const staleCutoff = new Date(Date.now() - 4 * 60 * 60 * 1000).toISOString();
    const { data: staleLiveRows, error: staleReadError } = await admin.from("matches")
      .select("id,provider_match_id,home_score,away_score")
      .eq("status", "live")
      .lt("kickoff_at", staleCutoff)
      .not("provider_match_id", "is", null)
      .limit(2000);
    if (staleReadError) return json({ error: "Could not reconcile stale live fixtures.", details: staleReadError.message }, 500);
    const staleIds = (staleLiveRows ?? [])
      .filter((row: any) => row.home_score !== null && row.away_score !== null && !activeProviderIds.has(String(row.provider_match_id)))
      .map((row: any) => row.id);
    for (let offset = 0; offset < staleIds.length; offset += 100) {
      const { error } = await admin.from("matches")
        .update({ status: "finished", last_synced_at: now })
        .in("id", staleIds.slice(offset, offset + 100))
        .eq("status", "live");
      if (error) return json({ error: "Could not close completed live fixtures.", details: error.message }, 500);
    }
    reconciledFinished = staleIds.length;

    const futureCutoff = new Date(Date.now() + 10 * 60 * 1000).toISOString();
    const { data: futureLiveRows, error: futureReadError } = await admin.from("matches")
      .select("id")
      .eq("status", "live")
      .gt("kickoff_at", futureCutoff)
      .limit(500);
    if (futureReadError) return json({ error: "Could not reconcile future live fixtures.", details: futureReadError.message }, 500);
    const futureIds = (futureLiveRows ?? []).map((row: any) => row.id);
    for (let offset = 0; offset < futureIds.length; offset += 100) {
      const { error } = await admin.from("matches")
        .update({ status: "scheduled", elapsed_minute: null, last_synced_at: now })
        .in("id", futureIds.slice(offset, offset + 100))
        .eq("status", "live");
      if (error) return json({ error: "Could not correct future fixture statuses.", details: error.message }, 500);
    }
    correctedFuture = futureIds.length;
  }

  return json({
    success: errors.length === 0,
    mode,
    reconciliation: mode === "live" ? { finished: reconciledFinished, future_scheduled: correctedFuture } : undefined,
    received: fixtures.length,
    inserted,
    updated,
    skipped,
    errors: errors.slice(0, 10),
    quota: { remaining, limit },
    timezone: "Asia/Yangon",
    window_days: mode === "upcoming" ? 30 : undefined,
    mapping: mode === "upcoming" ? {
      exact_team_mappings: exactTeamMappings,
      ambiguous_team_mappings_queued: ambiguousTeamMappings,
      exact_competition_mappings: exactCompetitionMappings,
      ambiguous_competition_mappings_queued: ambiguousCompetitionMappings,
      reviews_written: mappingReviewUpserts.size,
    } : undefined,
  });
});