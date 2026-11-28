import { createClient } from "npm:@supabase/supabase-js@2";
import { corsHeaders } from "npm:@supabase/supabase-js@2/cors";
import { z } from "npm:zod@3";
import { canManageSenn } from "../_shared/sennRules.ts";
import { profileExposures } from "../_shared/profileExposure.ts";
import { sennPageRange, sennReportSources } from "../_shared/sennAdminQuery.ts";

const schema = z.discriminatedUnion("action", [
  z.object({ action: z.literal("status") }),
  z.object({ action: z.literal("report"), report: z.enum(["readings", "alerts", "preferences", "wishes", "events"]), page: z.number().int().min(0).max(10000).default(0), page_size: z.number().int().min(1).max(100).default(25), search: z.string().max(120).default(""), user_id: z.string().uuid().optional(), group_id: z.string().uuid().optional(), from: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(), to: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional() }),
  z.object({ action: z.literal("settings"), instance_name: z.string().regex(/^[a-zA-Z0-9_-]{1,60}$/), paused: z.boolean() }),
  z.object({ action: z.literal("connect") }),
  z.object({ action: z.literal("profiles"), page: z.number().int().min(0).max(10000).default(0), search: z.string().max(60).default(""), filter: z.enum(["all", "exposed", "blocked"]).default("all") }),
  z.object({ action: z.literal("moderate"), user_id: z.string().uuid(), blocked: z.boolean(), reason: z.string().trim().max(200).default("") }),
  z.object({ action: z.literal("group"), id: z.string().uuid(), consent_confirmed: z.boolean(), enabled: z.boolean() }),
  z.object({ action: z.literal("membership"), group_id: z.string().uuid(), user_id: z.string().uuid(), verified: z.boolean() }),
]);

const reply = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { ...corsHeaders, "Content-Type": "application/json", "Cache-Control": "no-store" } });

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (req.method !== "POST") return reply({ error: "Método não permitido." }, 405);
  try {
    const url = Deno.env.get("SUPABASE_URL");
    const anon = Deno.env.get("SUPABASE_ANON_KEY");
    const service = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
    if (!url || !anon || !service) return reply({ error: "Serviço indisponível." }, 503);
    const bearer = req.headers.get("Authorization")?.match(/^Bearer (.+)$/i)?.[1];
    if (!bearer) return reply({ error: "Entre na sua conta." }, 401);
    const auth = createClient(url, anon, { auth: { persistSession: false } });
    const { data: identity, error: authError } = await auth.auth.getUser(bearer);
    if (authError || !identity.user) return reply({ error: "Sessão inválida." }, 401);
    const db = createClient(url, service, { auth: { persistSession: false } });
    const { data: operator, error: operatorError } = await db.from("senn_operators").select("user_id").eq("user_id", identity.user.id);
    if (operatorError) throw operatorError;
    if (!canManageSenn(identity.user.id, (operator ?? []).map((row) => row.user_id))) return reply({ error: "Gestão do Senn restrita ao proprietário do Paddock." }, 403);
    let body: unknown;
    try { body = await req.json(); } catch { return reply({ error: "Solicitação inválida." }, 400); }
    const parsed = schema.safeParse(body);
    if (!parsed.success) return reply({ error: "Confira os dados informados." }, 400);
    const input = parsed.data;
    if (input.action === "report") {
      if ((input.from && !Number.isFinite(Date.parse(input.from))) || (input.to && !Number.isFinite(Date.parse(input.to))) || (input.from && input.to && input.from > input.to)) return reply({ error: "Confira o período informado." }, 400);
      const source = sennReportSources[input.report];
      let query = db.from(source.table).select(source.columns, { count: "exact" }).order(source.date, { ascending: false }).order(input.report === "preferences" ? "user_id" : "id", { ascending: false });
      if (input.user_id && input.report !== "readings") query = query.eq(input.report === "events" ? "actor_user_id" : "user_id", input.user_id);
      if (input.group_id && ["readings", "alerts"].includes(input.report)) query = query.eq("group_id", input.group_id);
      if (input.search.trim()) query = query.ilike(source.search, `%${input.search.trim().replace(/[%_\\]/g, "")}%`);
      if (input.from) query = query.gte(source.date, input.from + "T00:00:00.000Z");
      if (input.to) query = query.lt(source.date, new Date(Date.parse(input.to + "T00:00:00Z") + 86400000).toISOString());
      const [start, end] = sennPageRange(input.page, input.page_size);
      const { data, error, count } = await query.range(start, end);
      if (error) throw error;
      return reply({ rows: data, total: count ?? 0, page: input.page, page_size: input.page_size });
    }
    if (input.action === "profiles") {
      const [{ data: people, error }, { data: moderation, error: modError }] = await Promise.all([
        db.from("profiles").select("user_id,username,avatar_url,bio,city,phone,document_number,address_street,address_zip,is_seller,created_at").order("created_at", { ascending: false }).limit(5000),
        db.from("user_moderation").select("user_id,blocked,reason,updated_at"),
      ]);
      if (error || modError) throw error ?? modError;
      const mods = new Map((moderation ?? []).map((row) => [row.user_id, row]));
      const term = input.search.trim().toLowerCase().replace(/^@/, "");
      const all = (people ?? []).map((person) => {
        const mod = mods.get(person.user_id);
        return { user_id: person.user_id, username: person.username, avatar_url: person.avatar_url, city: person.city, is_seller: person.is_seller, created_at: person.created_at, exposures: profileExposures(person), blocked: Boolean(mod?.blocked), reason: mod?.reason ?? null, moderated_at: mod?.updated_at ?? null };
      }).filter((row) => (!term || row.username.toLowerCase().includes(term)) && (input.filter === "all" || (input.filter === "blocked" ? row.blocked : row.exposures.length > 0)));
      const [start, end] = sennPageRange(input.page, 25);
      return reply({ rows: all.slice(start, end + 1), total: all.length, exposed: all.filter((row) => row.exposures.length && !row.blocked).length, page: input.page });
    }
    if (input.action === "status") {
      const results = await Promise.all([
        db.from("senn_settings").select("*").eq("id", 1).single(),
        db.from("senn_groups").select("*").order("created_at", { ascending: false }),
        db.from("senn_events").select("id,action,summary,created_at").order("created_at", { ascending: false }).limit(100),
        db.from("senn_group_memberships").select("id,user_id,group_id,verified_at"),
        db.from("profiles").select("user_id,username").order("username"),
        ...["senn_readings", "senn_alerts", "senn_preferences", "senn_wishes"].map(table => db.from(table).select("*", { count: "exact", head: true })),
      ]);
      const error = results.find((result) => result.error)?.error;
      if (error) throw error;
      return reply({ settings: results[0].data, groups: results[1].data, events: results[2].data, memberships: results[3].data, users: results[4].data, totals: { readings: results[5].count ?? 0, alerts: results[6].count ?? 0, preferences: results[7].count ?? 0, wishes: results[8].count ?? 0 }, connection: { configured: false, connected: false, reason: "Provedor WhatsApp ainda não conectado diretamente a este Paddock." } });
    }
    // Pairing is deliberately unavailable until the owner's actual provider is linked.
    // Never display a fabricated QR code or mark a WhatsApp session as connected.
    if (input.action === "connect") return reply({ error: "Conecte um provedor WhatsApp diretamente ao Paddock para gerar o QR Code." }, 503);
    let summary = "";
    if (input.action === "settings") {
      if (!input.paused) return reply({ error: "Conecte o WhatsApp do Senn antes de iniciar o monitoramento." }, 409);
      const { error } = await db.from("senn_settings").update({ instance_name: input.instance_name, paused: input.paused, updated_at: new Date().toISOString() }).eq("id", 1);
      if (error) throw error;
      summary = "Configuração da conexão atualizada; monitoramento pausado.";
    }
    if (input.action === "group") {
      if (input.enabled && !input.consent_confirmed) return reply({ error: "Confirme a autorização do administrador e a ciência dos participantes." }, 400);
      const { data, error } = await db.from("senn_groups").update({ consent_confirmed: input.consent_confirmed, enabled: input.enabled }).eq("id", input.id).select("name").single();
      if (error) throw error;
      summary = `${data.name}: ${input.enabled ? "habilitado" : "desabilitado"} para monitoramento autorizado.`;
    }
    if (input.action === "membership") {
      const { data: group, error: groupError } = await db.from("senn_groups").select("name,consent_confirmed").eq("id", input.group_id).single();
      if (groupError) throw groupError;
      if (!group.consent_confirmed && input.verified) return reply({ error: "Autorize o grupo antes de confirmar participantes." }, 400);
      const result = input.verified
        ? await db.from("senn_group_memberships").upsert({ user_id: input.user_id, group_id: input.group_id }, { onConflict: "user_id,group_id" })
        : await db.from("senn_group_memberships").delete().eq("user_id", input.user_id).eq("group_id", input.group_id);
      if (result.error) throw result.error;
      summary = `${group.name}: participação ${input.verified ? "confirmada" : "revogada"}.`;
    }
    if (input.action === "moderate") {
      if (input.user_id === identity.user.id) return reply({ error: "Você não pode bloquear o seu próprio perfil." }, 400);
      const { data: person, error: personError } = await db.from("profiles").select("username").eq("user_id", input.user_id).maybeSingle();
      if (personError) throw personError;
      if (!person) return reply({ error: "Perfil não encontrado." }, 404);
      const { error } = await db.from("user_moderation").upsert({ user_id: input.user_id, blocked: input.blocked, reason: input.reason || null, updated_by: identity.user.id, updated_at: new Date().toISOString() }, { onConflict: "user_id" });
      if (error) throw error;
      summary = `@${person.username}: perfil ${input.blocked ? "bloqueado" : "desbloqueado"}${input.reason ? ` (${input.reason})` : ""}.`;
    }
    const { error: auditError } = await db.from("senn_events").insert({ actor_user_id: identity.user.id, action: input.action, summary });
    if (auditError) throw auditError;
    return reply({ success: true });
  } catch (error) {
    console.error("[senn-control]", error instanceof Error ? error.message : "Falha de operação");
    return reply({ error: "Não foi possível concluir a operação do Senn. Tente novamente." }, 500);
  }
});