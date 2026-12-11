// Rotina semanal: transforma correções repetidas em lições testadas, aposenta instruções ruins
// e amplia o catálogo de fabricantes. Só o agendador a chama.
import { createClient } from "npm:@supabase/supabase-js@2";
import { authenticateCronRequest } from "../_shared/cron-auth.ts";
import {
  answersMatch, groupCorrections, lessonPrompt, normalizeValue, passesSafetyCheck,
  qualifiesAsLesson, shouldDisableLesson, shouldRetireVariant, type CorrectionGroup, type CorrectionRow,
} from "../_shared/scannerLearningRules.ts";

const EVAL_PHOTOS = 8;
const MAX_NEW_LESSONS_PER_RUN = 2;
const UNKNOWN = ["", "desconhecido", "unknown", "n a", "nao identificado"];

// deno-lint-ignore no-explicit-any
type Sb = any;
interface EvalPhoto { image: string; brand: string; manufacturer: string }

const toBase64 = (bytes: Uint8Array) => {
  let out = "";
  for (let i = 0; i < bytes.length; i += 0x8000) out += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(out);
};

async function loadEvalSet(sb: Sb): Promise<EvalPhoto[]> {
  const { data } = await sb.from("user_collection")
    .select("image_url, item:items!inner(real_car_brand, collectible_manufacturer)")
    .not("image_url", "is", null)
    .order("created_at", { ascending: true })
    .limit(60);
  const photos: EvalPhoto[] = [];
  for (const row of data ?? []) {
    if (photos.length >= EVAL_PHOTOS) break;
    const brand = row.item?.real_car_brand, manufacturer = row.item?.collectible_manufacturer;
    if (UNKNOWN.includes(normalizeValue(brand)) || UNKNOWN.includes(normalizeValue(manufacturer))) continue;
    const url = String(row.image_url).includes("/storage/v1/object/public/")
      ? `${String(row.image_url).replace("/storage/v1/object/public/", "/storage/v1/render/image/public/")}?width=1024&quality=75`
      : String(row.image_url);
    try {
      const res = await fetch(url, { signal: AbortSignal.timeout(15000) });
      if (!res.ok || !(res.headers.get("content-type") ?? "").startsWith("image/")) continue;
      photos.push({ image: `data:image/jpeg;base64,${toBase64(new Uint8Array(await res.arrayBuffer()))}`, brand, manufacturer });
    } catch { /* foto indisponível: usa a próxima */ }
  }
  return photos;
}

async function accuracy(photos: EvalPhoto[], lessons: string[]): Promise<number | null> {
  const url = `${Deno.env.get("SUPABASE_URL")}/functions/v1/analyze-collectible`;
  let points = 0, total = 0;
  const run = async (photo: EvalPhoto) => {
    try {
      const res = await fetch(url, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-scanner-eval": Deno.env.get("LOVABLE_CRON_SECRET") ?? "",
          Authorization: `Bearer ${Deno.env.get("SUPABASE_ANON_KEY") ?? ""}`,
        },
        body: JSON.stringify({ imageBase64: photo.image, evalLessons: lessons, skipFallback: true }),
        signal: AbortSignal.timeout(60000),
      });
      if (!res.ok) return;
      const item = (await res.json())?.items?.[0];
      total += 2;
      if (answersMatch(photo.brand, item?.realCar?.brand)) points += 1;
      if (answersMatch(photo.manufacturer, item?.collectible?.manufacturer)) points += 1;
    } catch { /* leitura que falhou não entra na conta */ }
  };
  for (let i = 0; i < photos.length; i += 4) await Promise.all(photos.slice(i, i + 4).map(run));
  return total >= photos.length ? points / total : null; // exige ao menos metade das leituras
}

Deno.serve(async (request) => {
  const authFailure = authenticateCronRequest(request);
  if (authFailure) return authFailure;

  const sb: Sb = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
  const { data: run } = await sb.from("ml_learning_runs").insert({}).select("id").single();
  const summary: Record<string, unknown> = {};
  try {
    const [{ data: corrections }, { data: lessons }, { data: variants }, { data: catalog }] = await Promise.all([
      sb.from("ml_corrections").select("*"),
      sb.from("ml_learned_patterns").select("*").not("source_field", "is", null),
      sb.from("ml_prompt_variants").select("id, name, is_active, is_control, successful_identifications, error_reports, accuracy_rate"),
      sb.from("scanner_reference_catalog").select("manufacturer, aliases"),
    ]);
    const rows = (corrections ?? []) as CorrectionRow[];
    const groups = groupCorrections(rows);
    const keyOf = (g: Pick<CorrectionGroup, "field" | "original" | "corrected">) => `${g.field}|${normalizeValue(g.original)}|${normalizeValue(g.corrected)}`;
    const known = new Set((lessons ?? []).map((l: Sb) => keyOf({ field: l.source_field, original: l.original_value, corrected: l.corrected_value })));

    // 1. Lições novas, testadas contra fotos já confirmadas antes de entrar em uso
    const candidates = groups.filter((g) => qualifiesAsLesson(g) && !known.has(keyOf(g)))
      .sort((a, b) => b.corrections - a.corrections).slice(0, MAX_NEW_LESSONS_PER_RUN);
    const activated: string[] = [], rejected: string[] = [];
    if (candidates.length) {
      const photos = await loadEvalSet(sb);
      const baseline = photos.length >= 4 ? await accuracy(photos, []) : null;
      summary.eval_photos = photos.length;
      summary.baseline_accuracy = baseline;
      for (const g of candidates) {
        const prompt = lessonPrompt(g);
        const tested = baseline == null ? null : await accuracy(photos, [prompt]);
        const ok = baseline != null && tested != null && passesSafetyCheck(baseline, tested);
        await sb.from("ml_learned_patterns").insert({
          pattern_type: `${g.field}_confusion`, trigger_condition: `"${g.original}" confundido com "${g.corrected}"`,
          correction_prompt: prompt, examples: [{ original: g.original, corrected: g.corrected }],
          occurrence_count: g.corrections, distinct_reporters: g.reporters, last_occurrence: new Date().toISOString(),
          source_field: g.field, original_value: g.original, corrected_value: g.corrected,
          baseline_accuracy: baseline, eval_accuracy: tested, is_active: ok,
          activated_at: ok ? new Date().toISOString() : null,
          disabled_at: ok ? null : new Date().toISOString(),
          disabled_reason: ok ? null : baseline == null || tested == null ? "Prova de segurança indisponível" : "Piorou o acerto na prova de segurança",
        });
        (ok ? activated : rejected).push(`${g.original} → ${g.corrected}`);
      }
    }
    summary.lessons_activated = activated;
    summary.lessons_rejected = rejected;

    // 2. Lições ativas que passaram a ser contrariadas são desligadas
    const disabled: string[] = [];
    for (const l of (lessons ?? []).filter((x: Sb) => x.is_active)) {
      const contrary = rows.filter((r) => r.corrected_field === l.source_field
        && normalizeValue(r[`original_${l.source_field}`]) === normalizeValue(l.corrected_value)
        && l.activated_at && String(r.created_at) > String(l.activated_at))
        .reduce((sum, r) => sum + Math.max(1, r.validation_count ?? 1), 0);
      const group = groups.find((g) => keyOf(g) === keyOf({ field: l.source_field, original: l.original_value, corrected: l.corrected_value }));
      if (shouldDisableLesson(contrary)) {
        await sb.from("ml_learned_patterns").update({ is_active: false, disabled_at: new Date().toISOString(), disabled_reason: "Colecionadores passaram a corrigir o valor ensinado", updated_at: new Date().toISOString() }).eq("id", l.id);
        disabled.push(`${l.original_value} → ${l.corrected_value}`);
      } else if (group && group.corrections !== l.occurrence_count) {
        await sb.from("ml_learned_patterns").update({ occurrence_count: group.corrections, distinct_reporters: group.reporters, last_occurrence: new Date().toISOString(), updated_at: new Date().toISOString() }).eq("id", l.id);
      }
    }
    summary.lessons_disabled = disabled;

    // 3. Variações de instrução com acerto bem abaixo do controle saem de uso
    const control = (variants ?? []).find((v: Sb) => v.is_control);
    const retired: string[] = [];
    for (const v of (variants ?? []).filter((x: Sb) => x.is_active)) {
      const rated = (v.successful_identifications ?? 0) + (v.error_reports ?? 0);
      if (shouldRetireVariant({ isControl: v.is_control, rated, accuracy: v.accuracy_rate == null ? null : Number(v.accuracy_rate) }, control?.accuracy_rate == null ? null : Number(control.accuracy_rate))) {
        await sb.from("ml_prompt_variants").update({ is_active: false }).eq("id", v.id);
        retired.push(v.name);
      }
    }
    summary.variants_retired = retired;

    // 4. Fabricantes novos confirmados por correções entram no catálogo de referência
    const names = new Set((catalog ?? []).flatMap((c: Sb) => [c.manufacturer, ...(c.aliases ?? [])]).map(normalizeValue));
    const added: string[] = [];
    for (const g of groups.filter((x) => x.field === "manufacturer" && x.corrections >= 2)) {
      const name = g.corrected.trim();
      if (name.length < 2 || name.length > 40 || names.has(normalizeValue(name))) continue;
      const { error } = await sb.from("scanner_reference_catalog").insert({ manufacturer: name, source: "learned" });
      if (!error) { names.add(normalizeValue(name)); added.push(name); }
    }
    summary.catalog_added = added;

    // 5. Onde o scanner mais erra
    summary.problem_values = groups.sort((a, b) => b.corrections - a.corrections).slice(0, 8)
      .map((g) => ({ field: g.field, original: g.original, corrected: g.corrected, corrections: g.corrections }));
    const since = new Date(Date.now() - 30 * 864e5).toISOString();
    const { data: recent } = await sb.from("items").select("collectible_manufacturer").gte("created_at", since).limit(2000);
    summary.recent_items = recent?.length ?? 0;
    summary.unknown_manufacturer = (recent ?? []).filter((i: Sb) => UNKNOWN.includes(normalizeValue(i.collectible_manufacturer))).length;
    summary.corrections_total = rows.length;

    await sb.from("ml_learning_runs").update({ status: "done", finished_at: new Date().toISOString(), summary }).eq("id", run?.id);
    return Response.json({ success: true, summary });
  } catch (e) {
    console.error("[ml-learn]", e);
    await sb.from("ml_learning_runs").update({ status: "failed", finished_at: new Date().toISOString(), summary: { ...summary, error: e instanceof Error ? e.message : "erro" } }).eq("id", run?.id);
    return Response.json({ success: false }, { status: 500 });
  }
});
