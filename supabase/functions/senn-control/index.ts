import { createClient } from "npm:@supabase/supabase-js@2";
import { corsHeaders } from "npm:@supabase/supabase-js@2/cors";
import { z } from "npm:zod@3";
import { canManageSenn } from "../_shared/sennRules.ts";

const schema = z.discriminatedUnion("action", [
  z.object({ action: z.literal("status") }),
  z.object({ action: z.literal("settings"), instance_name: z.string().regex(/^[a-zA-Z0-9_-]{1,60}$/), paused: z.boolean() }),
  z.object({ action: z.literal("connect") }),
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
    if (input.action === "status") {
      const results = await Promise.all([
        db.from("senn_settings").select("*").eq("id", 1).single(),
        db.from("senn_groups").select("*").order("created_at", { ascending: false }),
        db.from("senn_events").select("id,action,summary,created_at").order("created_at", { ascending: false }).limit(100),
        db.from("senn_group_memberships").select("id,user_id,group_id,verified_at"),
        db.from("profiles").select("user_id,username").order("username"),
      ]);
      const error = results.find((result) => result.error)?.error;
      if (error) throw error;
      return reply({ settings: results[0].data, groups: results[1].data, events: results[2].data, memberships: results[3].data, users: results[4].data, connection: { configured: false, connected: false, reason: "Conexão Evolution API ainda não vinculada ao Paddock." } });
    }
    // Pairing is deliberately unavailable until the owner's actual provider is linked.
    // Never display a fabricated QR code or mark a WhatsApp session as connected.
    if (input.action === "connect") return reply({ error: "Vincule o serviço Evolution API do Senn para gerar o QR Code." }, 503);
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
    const { error: auditError } = await db.from("senn_events").insert({ actor_user_id: identity.user.id, action: input.action, summary });
    if (auditError) throw auditError;
    return reply({ success: true });
  } catch (error) {
    console.error("[senn-control]", error instanceof Error ? error.message : "Falha de operação");
    return reply({ error: "Não foi possível concluir a operação do Senn. Tente novamente." }, 500);
  }
});