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

Deno.serve(async (req: Request) => {\n  console.info("match-h2h request received", { method: req.method });
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (req.method !== "POST") return json({ success: false, error: "Method not allowed." }, 405);

  try {
  console.info("match-h2h POST handler started");\n  const supabaseUrl = Deno.env.get("SUPABASE_URL");
  const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  const apiKey = Deno.env.get("API_FOOTBALL_KEY");
  if (!supabaseUrl || !serviceKey || !apiKey) {
    return json({ success: false, error: "The server-side football data provider is not configured." }, 503);
  }

  let body: { homeTeamId?: unknown; awayTeamId?: unknown; currentProviderMatchId?: unknown } = {};
  try { body = await req.json(); } catch { return json({ success: false, error: "A JSON request body is required." }, 400); }

  const homeTeamId = typeof body.homeTeamId === "string" ? body.homeTeamId.trim() : "";
  const awayTeamId = typeof body.awayTeamId === "string" ? body.awayTeamId.trim() : "";
  const currentProviderMatchId = typeof body.currentProviderMatchId === "string" ? body.currentProviderMatchId.trim() : "";
  if (!homeTeamId || !awayTeamId || homeTeamId === awayTeamId || homeTeamId.length > 128 || awayTeamId.length > 128) {
    return json({ success: false, error: "Choose two different valid teams." }, 400);
  }
  if (currentProviderMatchId && !/^\d+$/.test(currentProviderMatchId)) {
    return json({ success: false, error: "The selected match has an invalid provider ID." }, 400);
  }

  console.info("match-h2h configuration validated");\n  const admin = createClient(supabaseUrl, serviceKey, { auth: { persistSession: false, autoRefreshToken: false } });
  console.info("match-h2h resolving team mappings", { homeTeamId, awayTeamId });\n  const { data: teams, error: teamError } = await admin.from("teams")
    .select("id,name,api_football_id").in("id", [homeTeamId, awayTeamId]);
  if (teamError) return json({ success: false, error: "Could not resolve the selected teams." }, 500);
  const homeTeam = (teams ?? []).find((team: any) => team.id === homeTeamId);
  const awayTeam = (teams ?? []).find((team: any) => team.id === awayTeamId);
  if (!homeTeam || !awayTeam) return json({ success: false, error: "One or both teams are not in the verified GoalStream team catalogue." }, 404);
  if (!homeTeam.api_football_id || !awayTeam.api_football_id) {
    return json({ success: false, error: "Verified API-Football team mappings are not available for both clubs yet." }, 200);
  }

  console.info("match-h2h team mappings resolved", { homeProviderId: homeTeam.api_football_id, awayProviderId: awayTeam.api_football_id });\n  const { data: budget, error: budgetError } = await admin.rpc("claim_api_football_request", { p_daily_limit: 25 });
  if (budgetError) return json({ success: false, error: "Could not verify the daily football data request budget." }, 503);
  const budgetRow = Array.isArray(budget) ? budget[0] : budget;
  if (!budgetRow?.allowed) {
    return json({ success: false, error: "GoalStream has reached its daily football data request limit. Please try again tomorrow." }, 429);
  }

  console.info("match-h2h daily budget claimed", { allowed: Boolean(budgetRow?.allowed), used: budgetRow?.used });\n  const h2h = [homeTeam.api_football_id, awayTeam.api_football_id].join("-");
  const endpoint = new URL("https://v3.football.api-sports.io/fixtures/headtohead");
  endpoint.searchParams.set("h2h", h2h);
  endpoint.searchParams.set("last", "20");
  endpoint.searchParams.set("timezone", "Asia/Yangon");

  try {
    console.info("match-h2h calling API-Football", { endpoint: endpoint.toString() });\n    const response = await fetch(endpoint, { headers: { "x-apisports-key": apiKey } });\n    console.info("match-h2h provider responded", { status: response.status, ok: response.ok });
    const payload = await response.json().catch(() => ({}));
    if (!response.ok || (payload?.errors && Object.keys(payload.errors).length > 0)) {
      return json({ success: false, error: "API-Football could not return head-to-head history.", details: payload?.errors ?? payload?.message ?? response.statusText }, 502);
    }

    const fixtures = Array.isArray(payload?.response) ? payload.response : [];
    const current = currentProviderMatchId
      ? fixtures.find((item: any) => String(item?.fixture?.id ?? "") === currentProviderMatchId)
      : null;
    const finished = fixtures.filter((item: any) => {
      const id = String(item?.fixture?.id ?? "");
      const short = String(item?.fixture?.status?.short ?? "");
      return id !== currentProviderMatchId
        && ["FT", "AET", "PEN"].includes(short)
        && Number.isInteger(item?.goals?.home)
        && Number.isInteger(item?.goals?.away)
        && item?.teams?.home?.id
        && item?.teams?.away?.id;
    }).sort((a: any, b: any) => new Date(b.fixture.date).getTime() - new Date(a.fixture.date).getTime()).slice(0, 10);

    const meetings = finished.map((item: any) => {
      const homeProviderId = Number(item.teams.home.id);
      const homeTeamIdForMatch = homeProviderId === Number(homeTeam.api_football_id) ? homeTeam.id : awayTeam.id;
      const awayTeamIdForMatch = homeProviderId === Number(homeTeam.api_football_id) ? awayTeam.id : homeTeam.id;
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

    const currentFixture = current ? {
      status: statusFor(String(current.fixture.status?.short ?? "NS")),
      elapsed_minute: current.fixture.status?.elapsed ?? null,
      home_score: current.goals?.home ?? null,
      away_score: current.goals?.away ?? null,
    } : null;

    return json({
      success: true,
      provider: "API-Football",
      home_team: { id: homeTeam.id, name: homeTeam.name },
      away_team: { id: awayTeam.id, name: awayTeam.name },
      meetings,
      currentFixture,
      quota: {
        used: Number(budgetRow.used ?? 0),
        daily_limit: Number(budgetRow.daily_limit ?? 25),
      },
    });
  } catch (error) {
    console.error("match-h2h provider request failed", error instanceof Error ? { name: error.name, message: error.message, stack: error.stack } : error);
    return json({ success: false, error: "Could not reach API-Football.", details: error instanceof Error ? error.message : "Unknown provider error." }, 502);
  }
  } catch (error) {
    console.error("match-h2h unhandled error", error instanceof Error ? { name: error.name, message: error.message, stack: error.stack } : error);
    return json({ success: false, error: "The H2H service encountered an internal error.", details: error instanceof Error ? error.message : "Unknown internal error." }, 500);
  }
});
