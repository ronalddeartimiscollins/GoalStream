import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "npm:@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), {
  status,
  headers: { ...corsHeaders, "Content-Type": "application/json", "Cache-Control": "no-store" },
});

const statusFor = (short: string) => {
  if (["1H", "2H", "HT", "ET", "BT", "P", "LIVE", "INT"].includes(short)) return "live";
  if (["FT", "AET", "PEN"].includes(short)) return "finished";
  if (["PST", "SUSP"].includes(short)) return "postponed";
  if (["CANC", "ABD", "AWD", "WO"].includes(short)) return "cancelled";
  return "scheduled";
};


const providerTeamCache = new Map<string, { id: number; expiresAt: number }>();
const normalizeTeamName = (value: string) => value.normalize("NFKD")
  .replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/&/g, "and")
  .replace(/[^a-z0-9]+/g, " ").trim().replace(/\s+/g, " ");
const normalizeCountry = (value: string) => normalizeTeamName(value);

async function claimProviderRequest(admin: any) {
  const { data, error } = await admin.rpc("claim_api_football_request", { p_daily_limit: 25 });
  if (error) return { allowed: false as const, error: "Could not verify the daily football data request budget." };
  const row = Array.isArray(data) ? data[0] : data;
  return row?.allowed
    ? { allowed: true as const, used: Number(row.used ?? 0), dailyLimit: Number(row.daily_limit ?? 25) }
    : { allowed: false as const, error: "GoalStream has reached its daily football data request limit. Please try again after the daily reset." };
}

async function resolveProviderTeamId(
  team: { id: string; name: string; country?: string | null; api_football_id?: number | null },
  admin: any,
  apiKey: string,
): Promise<{ id?: number; cached?: boolean; error?: string; quota?: boolean }> {
  if (team.api_football_id) return { id: Number(team.api_football_id), cached: true };
  const cacheKey = normalizeTeamName(team.name) + "|" + normalizeCountry(team.country ?? "");
  const cached = providerTeamCache.get(cacheKey);
  if (cached && cached.expiresAt > Date.now()) return { id: cached.id, cached: true };

  const budget = await claimProviderRequest(admin);
  if (!budget.allowed) return { error: budget.error, quota: true };
  const endpoint = new URL("https://v3.football.api-sports.io/teams");
  endpoint.searchParams.set("name", team.name);
  endpoint.searchParams.set("country", team.country ?? "");
  const response = await fetch(endpoint, { headers: { "x-apisports-key": apiKey } });
  const payload = await response.json().catch(() => ({}));
  if (!response.ok || (payload?.errors && Object.keys(payload.errors).length > 0)) {
    console.error("match-h2h team search failed", { status: response.status, errors: payload?.errors });
    return { error: "The football provider could not verify this team mapping." };
  }

  const expectedName = normalizeTeamName(team.name);
  const expectedCountry = normalizeCountry(team.country ?? "");
  const candidates = (Array.isArray(payload?.response) ? payload.response : []).filter((item: any) => {
    const providerName = normalizeTeamName(String(item?.team?.name ?? ""));
    const providerCountry = normalizeCountry(String(item?.team?.country ?? ""));
    const hasId = Number.isInteger(Number(item?.team?.id)) && Number(item.team.id) > 0;
    const nameMatches = providerName === expectedName;
    const countryMatches = !expectedCountry || providerCountry === expectedCountry;
    return hasId && nameMatches && countryMatches;
  });
  const uniqueIds: number[] = Array.from(new Set<number>(candidates.map((item: any) => Number(item.team.id))));
  if (uniqueIds.length !== 1) {
    return { error: uniqueIds.length > 1
      ? "More than one provider team matched this club. The mapping needs manual verification."
      : "A verified API-Football team mapping was not found for this club." };
  }
  const id = uniqueIds[0];
  providerTeamCache.set(cacheKey, { id, expiresAt: Date.now() + 24 * 60 * 60 * 1000 });
  return { id, cached: false };
}


async function persistVerifiedTeamMapping(team: { id: string; api_football_id?: number | null }, providerId: number, admin: any) {
  if (team.api_football_id) return;
  const { data: existing, error: lookupError } = await admin.from("teams")
    .select("id").eq("api_football_id", providerId).neq("id", team.id).limit(1);
  if (lookupError) {
    console.warn("match-h2h verified mapping persistence lookup failed", { teamId: team.id });
    return;
  }
  if ((existing ?? []).length > 0) return;
  const { error: updateError } = await admin.from("teams")
    .update({ api_football_id: providerId }).eq("id", team.id).is("api_football_id", null);
  if (updateError) {
    console.warn("match-h2h verified mapping persistence failed", { teamId: team.id });
    return;
  }
  console.info("match-h2h verified team mapping persisted", { teamId: team.id, providerId });
}

Deno.serve(async (req: Request) => {
  console.info("match-h2h request received", { method: req.method });
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (req.method !== "POST") return json({ success: false, error: "Method not allowed." }, 405);

  try {
  console.info("match-h2h POST handler started");
  const supabaseUrl = Deno.env.get("SUPABASE_URL");
  const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  const apiKey = Deno.env.get("API_FOOTBALL_KEY");
  if (!supabaseUrl || !serviceKey || !apiKey) {
    return json({ success: false, error: "The server-side football data provider is not configured." }, 503);
  }

  let body: { homeTeamId?: unknown; awayTeamId?: unknown } = {};
  try { body = await req.json(); } catch { return json({ success: false, error: "A JSON request body is required." }, 400); }

  const homeTeamId = typeof body.homeTeamId === "string" ? body.homeTeamId.trim() : "";
  const awayTeamId = typeof body.awayTeamId === "string" ? body.awayTeamId.trim() : "";
  if (!homeTeamId || !awayTeamId || homeTeamId === awayTeamId || homeTeamId.length > 128 || awayTeamId.length > 128) {
    return json({ success: false, error: "Choose two different valid teams." }, 400);
  }
  if (currentProviderMatchId && !/^\d+$/.test(currentProviderMatchId)) {
    return json({ success: false, error: "The selected match has an invalid provider ID." }, 400);
  }

  console.info("match-h2h configuration validated");
  const admin = createClient(supabaseUrl, serviceKey, { auth: { persistSession: false, autoRefreshToken: false } });
  console.info("match-h2h resolving team mappings", { homeTeamId, awayTeamId });
  const { data: teams, error: teamError } = await admin.from("teams")
    .select("id,name,country,api_football_id").in("id", [homeTeamId, awayTeamId]);
  if (teamError) return json({ success: false, error: "Could not resolve the selected teams." }, 500);
  const homeTeam = (teams ?? []).find((team: any) => team.id === homeTeamId);
  const awayTeam = (teams ?? []).find((team: any) => team.id === awayTeamId);
  if (!homeTeam || !awayTeam) return json({ success: false, error: "One or both teams are not in the verified GoalStream team catalogue." }, 404);
  const cacheHomeId = [homeTeam.id, awayTeam.id].sort()[0];
  const cacheAwayId = [homeTeam.id, awayTeam.id].sort()[1];
  const { data: cachedH2H, error: cacheReadError } = await admin.from("h2h_cache")
    .select("payload,expires_at")
    .eq("home_team_id", cacheHomeId)
    .eq("away_team_id", cacheAwayId)
    .gt("expires_at", new Date().toISOString())
    .maybeSingle();
  if (cacheReadError) {
    console.warn("match-h2h cache read failed; continuing to provider", { message: cacheReadError.message });
  } else if (cachedH2H?.payload) {
    console.info("match-h2h persistent cache hit", { homeTeamId, awayTeamId });
    return json({ ...cachedH2H.payload, cache: { hit: true, expires_at: cachedH2H.expires_at } });
  }
  const [homeMapping, awayMapping] = await Promise.all([
    resolveProviderTeamId(homeTeam, admin, apiKey),
    resolveProviderTeamId(awayTeam, admin, apiKey),
  ]);
  if (!homeMapping.id || !awayMapping.id) {
    const quotaExceeded = Boolean(homeMapping.quota || awayMapping.quota);
    return json({ success: false, error: homeMapping.error ?? awayMapping.error ?? "Verified provider team mappings are unavailable." }, quotaExceeded ? 429 : 200);
  }

  console.info("match-h2h team mappings resolved", {
    homeProviderId: homeMapping.id, awayProviderId: awayMapping.id,
    homeMappingCached: homeMapping.cached, awayMappingCached: awayMapping.cached,
  });
  const budget = await claimProviderRequest(admin);
  if (!budget.allowed) return json({ success: false, error: budget.error }, 429);
  console.info("match-h2h daily budget claimed", { used: budget.used, dailyLimit: budget.dailyLimit });
  const h2h = [homeMapping.id, awayMapping.id].join("-");
  const endpoint = new URL("https://v3.football.api-sports.io/fixtures/headtohead");
  endpoint.searchParams.set("h2h", h2h);
  endpoint.searchParams.set("timezone", "Asia/Yangon");

  try {
    console.info("match-h2h calling API-Football", { endpoint: endpoint.toString() });
    const response = await fetch(endpoint, { headers: { "x-apisports-key": apiKey } });
    console.info("match-h2h provider responded", { status: response.status, ok: response.ok });
    const payload = await response.json().catch(() => ({}));
    if (!response.ok || (payload?.errors && Object.keys(payload.errors).length > 0)) {
      return json({ success: false, error: "API-Football could not return head-to-head history.", details: payload?.errors ?? payload?.message ?? response.statusText }, 502);
    }

    await Promise.all([
      persistVerifiedTeamMapping(homeTeam, homeMapping.id, admin),
      persistVerifiedTeamMapping(awayTeam, awayMapping.id, admin),
    ]);

    const fixtures = Array.isArray(payload?.response) ? payload.response : [];
    const finished = fixtures.filter((item: any) => {
      const id = String(item?.fixture?.id ?? "");
      const short = String(item?.fixture?.status?.short ?? "");
      const homeProviderId = Number(item?.teams?.home?.id);
      const awayProviderId = Number(item?.teams?.away?.id);
      const isSelectedPair = (homeProviderId === homeMapping.id && awayProviderId === awayMapping.id)
        || (homeProviderId === awayMapping.id && awayProviderId === homeMapping.id);
      return isSelectedPair
        && ["FT", "AET", "PEN"].includes(short)
        && Number.isInteger(item?.goals?.home)
        && Number.isInteger(item?.goals?.away);
    }).sort((a: any, b: any) => new Date(b.fixture.date).getTime() - new Date(a.fixture.date).getTime());

    const meetings = finished.map((item: any) => {
      const homeProviderId = Number(item.teams.home.id);
      const homeTeamIdForMatch = homeProviderId === homeMapping.id ? homeTeam.id : awayTeam.id;
      const awayTeamIdForMatch = homeProviderId === homeMapping.id ? awayTeam.id : homeTeam.id;
      return {
        id: String(item.fixture.id),
        kickoff_at: item.fixture.date,
        status: statusFor(String(item.fixture.status.short)),
        home_score: item.goals.home,
        away_score: item.goals.away,
        home_team_id: homeTeamIdForMatch,
        away_team_id: awayTeamIdForMatch,
        home_team_name: String(item.teams.home.name),
        away_team_name: String(item.teams.away.name),
        competition_name: String(item.league?.name ?? "Football"),
      };
    });

    const resultPayload = {
      success: true,
      provider: "API-Football",
      home_team: { id: homeTeam.id, name: homeTeam.name },
      away_team: { id: awayTeam.id, name: awayTeam.name },
      meetings,
      currentFixture: null,
      quota: {
        used: budget.used,
        daily_limit: budget.dailyLimit,
      },
    };
    const expiresAt = new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString();
    const { error: cacheWriteError } = await admin.from("h2h_cache").upsert({
      home_team_id: cacheHomeId,
      away_team_id: cacheAwayId,
      payload: resultPayload,
      fetched_at: new Date().toISOString(),
      expires_at: expiresAt,
    }, { onConflict: "home_team_id,away_team_id" });
    if (cacheWriteError) {
      console.warn("match-h2h persistent cache write failed", { message: cacheWriteError.message });
    } else {
      console.info("match-h2h persistent cache stored", { homeTeamId, awayTeamId, expiresAt });
    }
    return json({ ...resultPayload, cache: { hit: false, expires_at: expiresAt } });
  } catch (error) {
    console.error("match-h2h provider request failed", error instanceof Error ? { name: error.name, message: error.message, stack: error.stack } : error);
    return json({ success: false, error: "Could not reach API-Football.", details: error instanceof Error ? error.message : "Unknown provider error." }, 502);
  }
  } catch (error) {
    console.error("match-h2h unhandled error", error instanceof Error ? { name: error.name, message: error.message, stack: error.stack } : error);
    return json({ success: false, error: "The H2H service encountered an internal error.", details: error instanceof Error ? error.message : "Unknown internal error." }, 500);
  }
});
