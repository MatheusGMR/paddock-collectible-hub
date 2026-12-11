import { createClient } from "npm:@supabase/supabase-js@2";
import { corsHeaders } from "npm:@supabase/supabase-js@2/cors";
import { z } from "npm:zod@3";
import { isLearnableField, normalizeValue } from "../_shared/scannerLearningRules.ts";

const text = z.string().trim().max(200).optional().nullable();
const Payload = z.object({
  type: z.enum(["like", "error"]),
  item_id: z.string().uuid().optional().nullable(),
  variant_id: z.string().uuid().optional().nullable(),
  error_field: z.string().trim().max(40).optional().nullable(),
  original_value: text,
  corrected_value: text,
  visual_cues: z.string().trim().max(500).optional().nullable(),
  original_brand: text, original_model: text, original_manufacturer: text, original_scale: text, original_year: text,
});

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...corsHeaders, "Content-Type": "application/json" } });

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  try {
    const parsed = Payload.safeParse(await req.json().catch(() => null));
    if (!parsed.success) return json({ error: parsed.error.flatten().fieldErrors }, 400);
    const payload = parsed.data;

    const sb = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
    const token = (req.headers.get("authorization") ?? "").replace("Bearer ", "");
    const uid = token ? (await sb.auth.getUser(token)).data.user?.id ?? null : null;
    if (!uid) return json({ error: "Unauthorized" }, 401);

    const isError = payload.type === "error";
    const { error: feedbackError } = await sb.from("scan_feedback").insert({
      user_id: uid,
      item_id: payload.item_id || null,
      feedback_type: isError ? "error_report" : "like",
      error_field: payload.error_field || null,
      original_value: payload.original_value || null,
      error_correction: payload.corrected_value || null,
    });
    if (feedbackError) console.error("[ML] feedback insert:", feedbackError.message);

    // O retorno do colecionador avalia a variação de instrução usada na leitura.
    const { error: outcomeError } = await sb.rpc("resolve_scan_outcome", {
      p_user_id: uid, p_success: !isError, p_error_field: payload.error_field || null, p_variant_id: payload.variant_id || null,
    });
    if (outcomeError) console.error("[ML] outcome:", outcomeError.message);

    const field = payload.error_field;
    const original = payload.original_value?.trim();
    const corrected = payload.corrected_value?.trim();
    if (isError && isLearnableField(field) && original && corrected && normalizeValue(original) !== normalizeValue(corrected)) {
      const { data: existing } = await sb.from("ml_corrections")
        .select("id, validation_count, reporter_ids")
        .eq("corrected_field", field)
        .ilike(`original_${field}`, original)
        .ilike(`corrected_${field}`, corrected)
        .limit(1);
      if (existing?.length) {
        const reporters: string[] = existing[0].reporter_ids ?? [];
        await sb.from("ml_corrections").update({
          validation_count: (existing[0].validation_count ?? 1) + 1,
          reporter_ids: reporters.includes(uid) ? reporters : [...reporters, uid],
        }).eq("id", existing[0].id);
      } else {
        await sb.from("ml_corrections").insert({
          corrected_field: field,
          visual_cues: payload.visual_cues || null,
          original_brand: payload.original_brand || null,
          original_model: payload.original_model || null,
          original_manufacturer: payload.original_manufacturer || null,
          original_scale: payload.original_scale || null,
          original_year: payload.original_year || null,
          [`original_${field}`]: original,
          [`corrected_${field}`]: corrected,
          reporter_ids: [uid],
        });
      }
    }
    // As lições são criadas e testadas pela rotina semanal (ml-learn), não aqui.
    return json({ success: true });
  } catch (e) {
    console.error("[ML] feedback error:", e);
    return json({ error: "Feedback failed" }, 500);
  }
});
