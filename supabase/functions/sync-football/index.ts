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
  if (["myanmar", "japan", "south korea", "china", "saudi arabia", "qatar", "united arab emirates", "australia", "india", "thailand", "indonesia", "malaysia", "vietnam"].includes(c)) return "Asia";
  if (["united states", "usa", "canada", "mexico"].includes(c)) return "North America";
  if (["brazil", "argentina", "chile", "colombia", "peru", "uruguay", "ecuador", "paraguay"].includes(c)) return "South America";
  if (["south africa", "egypt", "morocco", "tunisia", "algeria", "ghana", "nigeria", "senegal"].includes(c)) return "Africa";
  if (["new zealand", "fiji", "papua new guinea"].includes(c)) return "Oceania";
  return "Continental";
};

const statusFor = (short: string) => {
  // API-Football classifies INT (interrupted) as still in play; SUSP is suspended.
  if (["1H", "2H", "HT", "ET", "BT", "P", "LIVE", "INT"].includes(short)) return "live";
  if (["FT", "AET", "PEN"].includes(short)) return "finished";
  if (["PST", "SUSP"].includes(short)) return "postponed";
  if (["CANC", "ABD", "AWD", "WO"].includes(short)) return "cancelled";
  return "scheduled";
};

const yangonDate = (date: Date) => {
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone: "Asia/Yangon", year: "numeric", month: "2-digit", day: "2-digit",
  }).formatToParts(date);
  const part = (type: string) => parts.find((item) => item.type === type)?.value ?? "";
  return `${part("year")}-${part("month")}-${part("day")}`;
};

const shiftIsoDate = (value: string, days: number) => {
  const [year, month, day] = value.split("-").map(Number);
  return new Date(Date.UTC(year, month - 1, day + days)).toISOString().slice(0, 10);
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
  const claimApiRequest = async () => {
    const { data, error } = await admin.rpc("claim_api_football_request", { p_daily_limit: 25 });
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
    if (!["live", "logos", "events"].includes(mode)) return json({ error: "The scheduled credential cannot run this sync mode." }, 403);
  } else {
    if (!token) return json({ error: "Sign in as an authorised GoalStream admin first." }, 401);
    const { data: authData, error: authError } = await admin.auth.getUser(token);
    if (authError || !authData.user) return json({ error: "Your admin session is invalid. Please sign in again." }, 401);
    const { data: role, error: roleError } = await admin.from("user_roles")
      .select("role").eq("user_id", authData.user.id).maybeSingle();
    if (roleError || role?.role !== "admin") return json({ error: "Administrator permission is required." }, 403);
  }

  if (mode === "logos") {
    const { data: competitions, error: competitionsError } = await admin.from("competitions")
      .select("id,name,country,kind,api_football_id,logo_url").eq("is_active", true);
    if (competitionsError) return json({ error: "Could not load competitions for logo matching." }, 500);
    const { data: teams, error: teamsError } = await admin.from("teams")
      .select("id,name,country,competition_ids,api_football_id,crest_url").eq("is_active", true);
    if (teamsError) return json({ error: "Could not load teams for logo matching." }, 500);

    const normal = (value: string) => normalise(value)
      .replace(/^(fc|cf|afc|sc|ac|as|us|club) /, "")
      .replace(/ (fc|cf|afc|sc|ac)$/, "");
    const countryMatches = (a: string, b: string) => {
      const x = normal(a), y = normal(b);
      if (x === y) return true;
      const aliases: Record<string, string[]> = {
        "turkiye": ["turkey"], "turkey": ["turkiye"],
        "united states canada": ["usa", "united states", "canada"],
        "usa": ["united states"], "united states": ["usa"],
        "south korea": ["korea republic", "korea"],
        "myanmar": ["burma"], "czech republic": ["czechia"],
      };
      return (aliases[x] ?? []).includes(y) || (aliases[y] ?? []).includes(x);
    };

    const leagueAliases: Record<string, string> = {
      "A-League Men": "A-League",
      "AFC Champions League Elite": "AFC Champions League",
      "Algerian Ligue 1": "Ligue 1",
      "Austrian Bundesliga": "Bundesliga",
      "Belgian Pro League": "Jupiler Pro League",
      "Brasileirão Série A": "Serie A",
      "Brasileirão Série B": "Serie B",
      "Chinese Super League": "Super League",
      "CONCACAF Champions Cup": "CONCACAF Champions League",
      "Copa Libertadores": "CONMEBOL Libertadores",
      "Copa Sudamericana": "CONMEBOL Sudamericana",
      "EFL Championship": "Championship",
      "Egyptian Premier League": "Premier League",
      "Ghana Premier League": "Premier League",
      "La Liga": "Primera Division",
      "Qatar Stars League": "Stars League",
      "Scottish Premiership": "Premiership",
      "Segunda División": "LaLiga 2",
      "South African Premiership": "Premier Soccer League",
      "Süper Lig": "Super Lig",
      "Swiss Super League": "Super League",
      "Tunisian Ligue 1": "Ligue 1",
      "UAE Pro League": "Pro League",
      "UEFA Conference League": "UEFA Europa Conference League",
    };

    let requests = 0, updated = 0, unmatched = 0, skipped = 0;
    const details: Array<{ league: string; updated: number; unmatched: number; note?: string }> = [];
    const maxLogoRequestsPerRun = 10;
    for (const competition of competitions ?? []) {
      if (requests >= maxLogoRequestsPerRun) {
        skipped++;
        details.push({ league: competition.name, updated: 0, unmatched: 0, note: "Stopped at the 10-request safety limit; continue in a later run." });
        continue;
      }
      const leagueTeams = (teams ?? []).filter((team: any) =>
        Array.isArray(team.competition_ids) && team.competition_ids.includes(competition.id));
      const missing = leagueTeams.filter((team: any) => !team.crest_url);
      let leagueId = competition.api_football_id ? Number(competition.api_football_id) : null;
      let season = 2026;
      if (!leagueId) {
        const budget = await claimApiRequest();
        if (!budget.allowed) { skipped++; details.push({ league: competition.name, updated: 0, unmatched: missing.length, note: "Daily API safety budget reached." }); break; }
        const providerLeagueName = leagueAliases[competition.name] ?? competition.name;
        const lookupUrl = competition.kind === "domestic" && competition.country
          ? `https://v3.football.api-sports.io/leagues?country=${encodeURIComponent(competition.country)}&season=2026`
          : `https://v3.football.api-sports.io/leagues?search=${encodeURIComponent(providerLeagueName)}`;
        const lookup = await fetch(lookupUrl, {
          headers: { "x-apisports-key": apiKey },
        });
        requests++;
        const lookupPayload = await lookup.json().catch(() => ({}));
        const candidates = Array.isArray(lookupPayload.response) ? lookupPayload.response : [];
        const found = candidates.find((entry: any) =>
          normal(entry.league?.name ?? "") === normal(providerLeagueName) &&
          countryMatches(competition.country ?? "", entry.country?.name ?? ""));
        if (!found?.league?.id) {
          skipped++;
          details.push({ league: competition.name, updated: 0, unmatched: missing.length, note: "No exact league/country match from provider" });
          continue;
        }
        leagueId = Number(found.league.id);
        const currentSeason = (found.seasons ?? []).find((item: any) => item.current);
        season = Number(currentSeason?.year ?? 2026);
        await admin.from("competitions").update({
          api_football_id: leagueId,
          ...(found.league?.logo ? { logo_url: found.league.logo } : {}),
        }).eq("id", competition.id);
      }

      if (leagueId && !competition.logo_url) {
        await admin.from("competitions").update({
          logo_url: `https://media.api-sports.io/football/leagues/${leagueId}.png`,
        }).eq("id", competition.id);
      }
      if (!missing.length) continue;

      if (requests >= maxLogoRequestsPerRun) {
        skipped++;
        details.push({ league: competition.name, updated: 0, unmatched: missing.length, note: "Stopped at the 10-request safety limit; continue in a later run." });
        continue;
      }
      const budget = await claimApiRequest();
      if (!budget.allowed) { skipped++; details.push({ league: competition.name, updated: 0, unmatched: missing.length, note: "Daily API safety budget reached." }); break; }
      const response = await fetch(`https://v3.football.api-sports.io/teams?league=${leagueId}&season=${season}`, {
        headers: { "x-apisports-key": apiKey },
      });
      requests++;
      const payload = await response.json().catch(() => ({}));
      if (!response.ok || (payload.errors && Object.keys(payload.errors).length)) {
        skipped++;
        details.push({ league: competition.name, updated: 0, unmatched: missing.length, note: "Provider team lookup failed" });
        continue;
      }
      const providerTeams = Array.isArray(payload.response) ? payload.response : [];
      let leagueUpdated = 0, leagueUnmatched = 0;
      for (const team of missing) {
        const match = providerTeams.find((entry: any) => normal(entry.team?.name ?? "") === normal(team.name));
        if (!match?.team?.id || !match.team.logo) {
          leagueUnmatched++;
          continue;
        }
        const { error } = await admin.from("teams").update({
          crest_url: match.team.logo,
          api_football_id: team.api_football_id ?? match.team.id,
        }).eq("id", team.id);
        if (error) {
          leagueUnmatched++;
          continue;
        }
        leagueUpdated++;
      }
      updated += leagueUpdated;
      unmatched += leagueUnmatched;
      details.push({ league: competition.name, updated: leagueUpdated, unmatched: leagueUnmatched });
    }
    return json({
      success: true, mode, leagues_checked: details.length, logos_updated: updated,
      teams_still_unmatched: unmatched, leagues_skipped: skipped, requests, details,
    });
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
    // The live=all feed drops a fixture as soon as it finishes. If we only
    // upsert that feed, old rows remain marked live forever. Reconcile a
    // rolling Myanmar-time window with one provider request so live, finished,
    // yesterday's results and tomorrow's fixtures all receive current status.
    const today = yangonDate(new Date());
    const from = shiftIsoDate(today, -2);
    const to = shiftIsoDate(today, 7);
    const season = new Date().getUTCFullYear();
    endpoint = `https://v3.football.api-sports.io/fixtures?season=${season}&from=${from}&to=${to}&timezone=Asia%2FYangon`;
  } else if (mode === "date") {
    if (!body.date || !/^\d{4}-\d{2}-\d{2}$/.test(body.date)) return json({ error: "Provide a date in YYYY-MM-DD format." }, 400);
    endpoint = `https://v3.football.api-sports.io/fixtures?date=${body.date}&timezone=Asia%2FYangon`;
  } else {
    return json({ error: "Unsupported sync mode." }, 400);
  }

  const budget = await claimApiRequest();
  if (!budget.allowed) return json({ error: "GoalStream daily API safety budget reached. Try again after the UTC day resets.", quota: { app_used: budget.used, app_daily_limit: budget.limit } }, 429);
  const providerResponse = await fetch(endpoint, { headers: { "x-apisports-key": apiKey } });
  const remaining = providerResponse.headers.get("x-ratelimit-requests-remaining");
  const limit = providerResponse.headers.get("x-ratelimit-requests-limit");
  const providerPayload = await providerResponse.json().catch(() => ({}));
  if (!providerResponse.ok || (providerPayload.errors && Object.keys(providerPayload.errors).length)) {
    return json({ error: "API-Football request failed.", details: providerPayload.errors ?? providerPayload.message ?? providerResponse.statusText, quota: { remaining, limit } }, 502);
  }

  const fixtures = Array.isArray(providerPayload.response) ? providerPayload.response : [];
  const { data: competitionRows, error: competitionReadError } = await admin.from("competitions")
    .select("id,name,country,api_football_id");
  if (competitionReadError) return json({ error: "Could not load GoalStream competitions." }, 500);
  const { data: teamRows, error: teamReadError } = await admin.from("teams")
    .select("id,name,country,competition_ids,api_football_id,crest_url");
  if (teamReadError) return json({ error: "Could not load GoalStream teams." }, 500);
  const { data: existingMatches, error: matchReadError } = await admin.from("matches")
    .select("id,provider_match_id").not("provider_match_id", "is", null);
  if (matchReadError) return json({ error: "Could not load existing matches." }, 500);

  const competitionCache = competitionRows ?? [];
  const teamCache = teamRows ?? [];
  const matchCache = existingMatches ?? [];
  let inserted = 0;
  let updated = 0;
  let skipped = 0;
  const errors: string[] = [];

  for (const item of fixtures) {
    try {
      const fixture = item.fixture;
      const league = item.league;
      const home = item.teams?.home;
      const away = item.teams?.away;
      if (!fixture?.id || !league?.id || !home?.id || !away?.id || !home?.name || !away?.name) {
        skipped++;
        continue;
      }

      let competition = competitionCache.find((c: any) => Number(c.api_football_id) === Number(league.id));
      if (!competition) {
        competition = competitionCache.find((c: any) =>
          normalise(c.name) === normalise(league.name ?? "") &&
          (!c.country || !league.country || normalise(c.country) === normalise(league.country)));
      }
      if (!competition) {
        const id = `api-football-league-${league.id}`;
        const country = league.country ?? "International";
        const region = regionFor(country);
        const { data, error } = await admin.from("competitions").upsert({
          id, name: league.name, slug: id, country, region,
          tier: league.type ?? "Competition",
          flag: "🌍",
          kind: league.country ? "domestic" : "continental",
          data_status: "api-football",
          api_football_id: league.id,
          is_active: true,
        }, { onConflict: "id" }).select("id,name,country,api_football_id").single();
        if (error || !data) throw new Error(`Competition ${league.name}: ${error?.message ?? "save failed"}`);
        competition = data;
        competitionCache.push(data);
      } else if (!competition.api_football_id) {
        const { error } = await admin.from("competitions").update({ api_football_id: league.id }).eq("id", competition.id);
        if (error) throw error;
        competition.api_football_id = league.id;
      }

      const resolveTeam = async (providerTeam: any) => {
        let team = teamCache.find((t: any) => Number(t.api_football_id) === Number(providerTeam.id));
        if (!team) {
          team = teamCache.find((t: any) =>
            normalise(t.name) === normalise(providerTeam.name) &&
            (!t.country || !providerTeam.country || normalise(t.country) === normalise(providerTeam.country)));
        }
        if (!team) {
          const id = `api-football-team-${providerTeam.id}`;
          const { data, error } = await admin.from("teams").upsert({
            id, name: providerTeam.name, slug: id, country: providerTeam.country ?? league.country ?? "",
            competition_ids: [competition.id], api_football_id: providerTeam.id, crest_url: providerTeam.logo ?? `https://media.api-sports.io/football/teams/${providerTeam.id}.png`, is_active: true,
          }, { onConflict: "id" }).select("id,name,country,competition_ids,api_football_id,crest_url").single();
          if (error || !data) throw new Error(`Team ${providerTeam.name}: ${error?.message ?? "save failed"}`);
          teamCache.push(data);
          return data;
        }
        const logoUrl = providerTeam.logo ?? (providerTeam.id ? `https://media.api-sports.io/football/teams/${providerTeam.id}.png` : null);
        if (logoUrl && !team.crest_url) {
          const { error } = await admin.from("teams").update({ crest_url: logoUrl }).eq("id", team.id);
          if (error) throw error;
          team.crest_url = logoUrl;
        }
        if (!team.api_football_id) {
          const { error } = await admin.from("teams").update({ api_football_id: providerTeam.id }).eq("id", team.id);
          if (error) throw error;
          team.api_football_id = providerTeam.id;
        }
        const memberships = Array.isArray(team.competition_ids) ? team.competition_ids : [];
        if (!memberships.includes(competition.id)) {
          const { error } = await admin.from("teams").update({ competition_ids: [...memberships, competition.id] }).eq("id", team.id);
          if (error) throw error;
          team.competition_ids = [...memberships, competition.id];
        }
        return team;
      };

      const homeTeam = await resolveTeam(home);
      const awayTeam = await resolveTeam(away);
      const existing = matchCache.find((m: any) => String(m.provider_match_id) === String(fixture.id));
      const matchId = existing?.id ?? `api-football-match-${fixture.id}`;
      const status = statusFor(fixture.status?.short ?? "NS");
      const scoreHome = item.goals?.home ?? null;
      const scoreAway = item.goals?.away ?? null;
      const now = new Date().toISOString();
      const matchRecord = {
        id: matchId,
        competition_id: competition.id,
        home_team_id: homeTeam.id,
        away_team_id: awayTeam.id,
        kickoff_at: fixture.date,
        status,
        venue: fixture.venue?.name ?? null,
        home_score: scoreHome,
        away_score: scoreAway,
        elapsed_minute: fixture.status?.elapsed ?? null,
        score_updated_at: status === "live" || scoreHome !== null || scoreAway !== null ? now : null,
        data_provider: "API-Football",
        provider_match_id: String(fixture.id),
        last_synced_at: now,
      };
      const { error } = await admin.from("matches").upsert(matchRecord, { onConflict: "id" });
      if (error) throw error;
      if (existing) updated++; else inserted++;
      if (!existing) matchCache.push({ id: matchId, provider_match_id: String(fixture.id) });
    } catch (error) {
      errors.push(error instanceof Error ? error.message : "Unknown fixture sync error");
    }
  }

  return json({
    success: errors.length === 0,
    mode,
    received: fixtures.length,
    inserted,
    updated,
    skipped,
    errors: errors.slice(0, 5),
    quota: { remaining, limit },
    timezone: "Asia/Yangon",
  });
});