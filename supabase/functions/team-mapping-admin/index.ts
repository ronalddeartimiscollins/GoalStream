import { createClient } from "npm:@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, apikey, x-client-info, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...corsHeaders, "Content-Type": "application/json", "Cache-Control": "no-store" } });

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (req.method !== "POST") return json({ error: "Method not allowed." }, 405);

  try {
    const url = Deno.env.get("SUPABASE_URL") ?? "";
    const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "";
    const apiKey = req.headers.get("apikey") ?? "";
    const authHeader = req.headers.get("Authorization") ?? "";
    const token = authHeader.replace(/^Bearer\\s+/i, "").trim();
    if (!url || !serviceKey || !apiKey || !token) return json({ error: "A signed-in administrator session is required." }, 401);

    const callerClient = createClient(url, apiKey, {
      auth: { persistSession: false, autoRefreshToken: false },
      global: { headers: { Authorization: authHeader } },
    });
    const { data: authData, error: authError } = await callerClient.auth.getUser(token);
    if (authError || !authData.user) return json({ error: "Your administrator session is invalid." }, 401);

    const admin = createClient(url, serviceKey, { auth: { persistSession: false, autoRefreshToken: false } });
    const { data: role, error: roleError } = await admin.from("user_roles")
      .select("role").eq("user_id", authData.user.id).maybeSingle();
    if (roleError || role?.role !== "admin") return json({ error: "Administrator permission is required." }, 403);

    const body = await req.json().catch(() => ({}));
    const action = String(body?.action ?? "");

    if (action === "list_pending") {
      const { data: reviews, error } = await admin.from("team_mapping_reviews")
        .select("*").eq("status", "pending").order("updated_at", { ascending: false }).limit(100);
      if (error) throw error;
      const rows = reviews ?? [];
      const candidates = new Map<string, any>();
      const idsByType = {
        team: [...new Set(rows.filter((r: any) => r.entity_type === "team").flatMap((r: any) => r.candidate_goalstream_ids ?? []))],
        competition: [...new Set(rows.filter((r: any) => r.entity_type === "competition").flatMap((r: any) => r.candidate_goalstream_ids ?? []))],
      };
      for (const [type, ids] of Object.entries(idsByType)) {
        if (!ids.length) continue;
        const table = type === "team" ? "teams" : "competitions";
        const { data, error: lookupError } = await admin.from(table).select("id,name,country,api_football_id").in("id", ids);
        if (lookupError) throw lookupError;
        for (const row of data ?? []) candidates.set(type + ":" + row.id, row);
      }
      return json({
        reviews: rows.map((review: any) => ({
          ...review,
          candidates: (review.candidate_goalstream_ids ?? [])
            .map((id: string) => candidates.get(review.entity_type + ":" + id))
            .filter(Boolean),
        })),
      });
    }

    if (action === "resolve") {
      const entityType = body?.entity_type;
      const providerId = Number(body?.provider_entity_id);
      const targetId = String(body?.goalstream_entity_id ?? "").trim();
      if (!["team", "competition"].includes(entityType) || !Number.isSafeInteger(providerId) || providerId <= 0 || !targetId) {
        return json({ error: "A valid entity type, provider ID and GoalStream record are required." }, 400);
      }
      const { data: review, error: reviewError } = await admin.from("team_mapping_reviews")
        .select("*").eq("entity_type", entityType).eq("provider_entity_id", providerId).eq("status", "pending").maybeSingle();
      if (reviewError) throw reviewError;
      if (!review) return json({ error: "This mapping review is no longer pending. Refresh the queue." }, 409);
      if (!(review.candidate_goalstream_ids ?? []).includes(targetId)) {
        return json({ error: "The selected record is not one of the verified review candidates." }, 400);
      }
      const table = entityType === "team" ? "teams" : "competitions";
      const { data: duplicate, error: duplicateError } = await admin.from(table)
        .select("id").eq("api_football_id", providerId).neq("id", targetId).limit(1);
      if (duplicateError) throw duplicateError;
      if ((duplicate ?? []).length) return json({ error: "This provider ID is already assigned to another GoalStream record." }, 409);

      const { data: target, error: targetError } = await admin.from(table)
        .select("id,api_football_id").eq("id", targetId).maybeSingle();
      if (targetError) throw targetError;
      if (!target) return json({ error: "The selected GoalStream record no longer exists." }, 404);
      if (target.api_football_id != null && Number(target.api_football_id) !== providerId) {
        return json({ error: "The selected GoalStream record already has a different provider ID." }, 409);
      }
      if (target.api_football_id == null) {
        const { error: updateError } = await admin.from(table).update({ api_football_id: providerId })
          .eq("id", targetId).is("api_football_id", null);
        if (updateError) throw updateError;
      }
      const { error: markError } = await admin.from("team_mapping_reviews").update({
        status: "approved", matched_goalstream_id: targetId,
        reviewed_at: new Date().toISOString(), reviewed_by: authData.user.id, updated_at: new Date().toISOString(),
      }).eq("id", review.id).eq("status", "pending");
      if (markError) throw markError;
      return json({ success: true, entity_type: entityType, provider_entity_id: providerId, goalstream_entity_id: targetId });
    }

    if (action === "reject") {
      const entityType = body?.entity_type;
      const providerId = Number(body?.provider_entity_id);
      if (!["team", "competition"].includes(entityType) || !Number.isSafeInteger(providerId) || providerId <= 0) {
        return json({ error: "A valid entity type and provider ID are required." }, 400);
      }
      const { data, error } = await admin.from("team_mapping_reviews").update({
        status: "rejected", reviewed_at: new Date().toISOString(),
        reviewed_by: authData.user.id, updated_at: new Date().toISOString(),
      }).eq("entity_type", entityType).eq("provider_entity_id", providerId).eq("status", "pending")
        .select("id").maybeSingle();
      if (error) throw error;
      if (!data) return json({ error: "This mapping review is no longer pending. Refresh the queue." }, 409);
      return json({ success: true });
    }

    return json({ error: "Unknown action." }, 400);
  } catch (error) {
    console.error("team-mapping-admin error", error);
    return json({ error: error instanceof Error ? error.message : "Unexpected server error." }, 500);
  }
});
