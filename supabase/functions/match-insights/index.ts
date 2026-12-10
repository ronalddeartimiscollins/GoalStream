import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "npm:@supabase/supabase-js@2";
const corsHeaders = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type", "Access-Control-Allow-Methods": "POST, OPTIONS" };
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { ...corsHeaders, "Content-Type": "application/json", "Cache-Control": "no-store" } });
type DataType = "events" | "lineups" | "statistics" | "predictions";
const endpointFor: Record<DataType, string> = { events: "fixtures/events", lineups: "fixtures/lineups", statistics: "fixtures/statistics", predictions: "predictions" };
const eventTypeFor = (type: string, detail: string): string => {
  const t = type.toLowerCase(), d = detail.toLowerCase();
  if (t === "goal") return d.includes("missed") ? "penalty_missed" : d.includes("own goal") ? "own_goal" : d.includes("penalty") ? "penalty_goal" : "goal";
  if (t === "card") return d.includes("second") ? "second_yellow" : d.includes("red") ? "red_card" : "yellow_card";
  if (t === "subst" || t === "substitution") return "substitution";
  if (t === "var") return "var";
  return "";
};
Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (req.method !== "POST") return json({ success: false, error: "Method not allowed." }, 405);
  const supabaseUrl = Deno.env.get("SUPABASE_URL"), serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY"), apiKey = Deno.env.get("API_FOOTBALL_KEY");
  if (!supabaseUrl || !serviceKey || !apiKey) return json({ success: false, error: "The server-side football data service is not configured." }, 503);
  let body: { matchId?: unknown; type?: unknown } = {};
  try { body = await req.json(); } catch { return json({ success: false, error: "A JSON request body is required." }, 400); }
  const matchId = typeof body.matchId === "string" ? body.matchId.trim() : "", type = body.type as DataType;
  if (!matchId || matchId.length > 128 || !Object.hasOwn(endpointFor, type)) return json({ success: false, error: "Choose a valid match and match-data type." }, 400);
  const admin = createClient(supabaseUrl, serviceKey, { auth: { persistSession: false, autoRefreshToken: false } });
  const { data: match, error: matchError } = await admin.from("matches").select("id,provider_match_id,status,kickoff_at").eq("id", matchId).maybeSingle();
  if (matchError) return json({ success: false, error: "Could not load the selected fixture." }, 500);
  if (!match) return json({ success: false, error: "The selected fixture was not found." }, 404);
  const fixtureId = Number(match.provider_match_id);
  if (!Number.isSafeInteger(fixtureId) || fixtureId <= 0) return json({ success: false, error: "This fixture has no verified API-Football mapping yet." }, 409);
  const now = new Date();
  const { data: cached, error: cacheError } = await admin.from("match_insights_cache").select("payload,fetched_at,expires_at").eq("match_id", matchId).eq("data_type", type).gt("expires_at", now.toISOString()).maybeSingle();
  if (cacheError) console.warn("match-insights cache read failed", cacheError.message);
  if (cached?.payload) return json({ success: true, type, data: cached.payload, cache: { hit: true, fetched_at: cached.fetched_at, expires_at: cached.expires_at } });
  const { data: budgetRows, error: budgetError } = await admin.rpc("claim_api_football_request", { p_daily_limit: 25 });
  if (budgetError) return json({ success: false, error: "Could not verify the daily football data request budget." }, 503);
  const budget = Array.isArray(budgetRows) ? budgetRows[0] : budgetRows;
  if (!budget?.allowed) return json({ success: false, error: "GoalStream has reached its daily football data request limit. Please try again after the daily reset." }, 429);
  const url = new URL("https://v3.football.api-sports.io/" + endpointFor[type]);
  url.searchParams.set("fixture", String(fixtureId));
  try {
    const response = await fetch(url, { headers: { "x-apisports-key": apiKey } });
    const provider = await response.json().catch(() => ({}));
    if (!response.ok || (provider?.errors && Object.keys(provider.errors).length > 0)) {
      console.error("match-insights provider error", { type, status: response.status, errors: provider?.errors });
      return json({ success: false, error: "The football provider could not return " + type + " for this fixture." }, 502);
    }
    const rows = Array.isArray(provider?.response) ? provider.response : [];
    let payload: any = rows.length ? { available: true, response: rows } : { available: false, response: [], message: type === "events" ? "No verified match events have been published yet." : type === "lineups" ? "Verified lineups have not been published for this fixture yet." : type === "statistics" ? "Verified match statistics are not available for this fixture yet." : "The provider has not published a prediction for this fixture." };
    if (type === "events" && rows.length) {
      const providerTeamIds = [...new Set(rows.map((event: any) => Number(event?.team?.id)).filter((id: number) => Number.isSafeInteger(id) && id > 0))];
      const { data: mappedTeams, error: teamMapError } = providerTeamIds.length
        ? await admin.from("teams").select("id,api_football_id").in("api_football_id", providerTeamIds)
        : { data: [], error: null };
      if (teamMapError) console.warn("match-insights team mapping read failed", teamMapError.message);
      const teamIdByProviderId = new Map((mappedTeams ?? []).map((team: any) => [Number(team.api_football_id), team.id]));
      const records = rows.map((event: any, index: number) => {
        const rawType = String(event?.type ?? ""), detail = String(event?.detail ?? ""), eventType = eventTypeFor(rawType, detail);
        if (!eventType) return null;
        return {
          match_id: matchId, event_type: eventType,
          minute: Number.isFinite(Number(event?.time?.elapsed)) ? Number(event.time.elapsed) : null,
          added_time: Number.isFinite(Number(event?.time?.extra)) ? Number(event.time.extra) : null,
          team_id: teamIdByProviderId.get(Number(event?.team?.id)) ?? null,
          player_name: event?.player?.name ? String(event.player.name) : null,
          related_player_name: event?.assist?.name ? String(event.assist.name) : null,
          detail, data_provider: "API-Football",
          provider_event_id: String(event?.time?.elapsed ?? "x") + ":" + String(event?.time?.extra ?? "") + ":" + String(event?.team?.id ?? "") + ":" + String(index),
        };
      }).filter(Boolean);
      if (records.length) {
        const { error: eventWriteError } = await admin.from("match_events").upsert(records, { onConflict: "match_id,data_provider,provider_event_id" });
        if (eventWriteError) console.warn("match-insights event persistence failed", eventWriteError.message);
      }
      payload = { ...payload, stored_events: records.length };
    }
    const isLive = match.status === "live", isFinished = match.status === "finished";
    const untilKickoffMs = new Date(match.kickoff_at).getTime() - Date.now();
    // Negative cache entries prevent repeatedly spending provider requests on data
    // that has not been published yet. Recheck live match data more frequently.
    const noDataTtlMs = isFinished ? 7 * 86400000
      : type === "predictions" ? 12 * 3600000
      : type === "lineups" ? (isLive ? 12 * 3600000 : untilKickoffMs > 6 * 3600000 ? 6 * 3600000 : 60 * 60 * 1000)
      : isLive ? 2 * 60 * 1000
      : untilKickoffMs > 6 * 3600000 ? 6 * 3600000 : 10 * 60 * 1000;
    const ttlMs = !payload.available ? noDataTtlMs
      : isFinished ? 7 * 86400000
      : (type === "statistics" || type === "events") ? (isLive ? 60 * 1000 : 10 * 60 * 1000)
      : 6 * 3600000;
    const expiresAt = new Date(Date.now() + ttlMs).toISOString();
    const { error: writeError } = await admin.from("match_insights_cache").upsert({ match_id: matchId, data_type: type, payload, data_provider: "API-Football", fetched_at: new Date().toISOString(), expires_at: expiresAt }, { onConflict: "match_id,data_type" });
    if (writeError) console.warn("match-insights cache write failed", writeError.message);
    return json({ success: true, type, data: payload, cache: { hit: false, expires_at: expiresAt }, quota: { used: Number(budget.used ?? 0), limit: Number(budget.daily_limit ?? 25) } });
  } catch (error) {
    console.error("match-insights request failed", error instanceof Error ? error.message : error);
    return json({ success: false, error: "Could not reach the football data provider." }, 502);
  }
});
