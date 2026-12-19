// Recebe a denúncia de um conteúdo, registra com o dono verificado no servidor e avisa os administradores.
import { corsHeaders } from "npm:@supabase/supabase-js@2/cors";
import { z } from "npm:zod@3";
import { admin, sendToUsers } from "../_shared/push.ts";

const Payload = z.object({
  content_type: z.enum(["post", "comment", "profile", "listing", "message"]),
  content_id: z.string().uuid(),
  reason: z.enum(["spam", "inappropriate", "fraud", "harassment", "intellectual_property", "other"]),
  details: z.string().trim().max(500).nullable().optional(),
  block: z.boolean().default(false),
});

const REASONS: Record<string, string> = {
  spam: "Spam", inappropriate: "Conteúdo impróprio", fraud: "Golpe ou fraude", harassment: "Assédio",
  intellectual_property: "Propriedade intelectual", other: "Outro",
};
const TYPES: Record<string, string> = { post: "publicação", comment: "comentário", profile: "perfil", listing: "anúncio", message: "mensagem" };

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...corsHeaders, "Content-Type": "application/json" } });
const clip = (value: unknown) => (typeof value === "string" && value.trim() ? value.trim().slice(0, 600) : null);

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  try {
    const db = admin();
    const token = (req.headers.get("authorization") ?? "").replace("Bearer ", "");
    const reporter = token ? (await db.auth.getUser(token)).data.user?.id ?? null : null;
    if (!reporter) return json({ error: "Unauthorized" }, 401);

    const parsed = Payload.safeParse(await req.json().catch(() => null));
    if (!parsed.success) return json({ error: parsed.error.flatten().fieldErrors }, 400);
    const input = parsed.data;
    if (input.reason === "other" && (input.details ?? "").length < 5) return json({ error: { details: ["Descreva o problema"] } }, 400);

    // O dono e o trecho do conteúdo vêm do banco, nunca do aplicativo.
    let owner: string | null = null;
    let snapshot: string | null = null;
    if (input.content_type === "post") {
      const { data } = await db.from("posts").select("user_id, caption, image_url").eq("id", input.content_id).maybeSingle();
      if (!data) return json({ error: "Conteúdo não encontrado" }, 404);
      owner = data.user_id; snapshot = [clip(data.caption), clip(data.image_url)].filter(Boolean).join("\n") || null;
    } else if (input.content_type === "comment") {
      const { data } = await db.from("post_comments").select("user_id, content").eq("id", input.content_id).maybeSingle();
      if (!data) return json({ error: "Conteúdo não encontrado" }, 404);
      owner = data.user_id; snapshot = clip(data.content);
    } else if (input.content_type === "profile") {
      const { data } = await db.from("profiles").select("user_id, username, bio, avatar_url").eq("user_id", input.content_id).maybeSingle();
      if (!data) return json({ error: "Conteúdo não encontrado" }, 404);
      owner = data.user_id; snapshot = [`@${data.username}`, clip(data.bio), clip(data.avatar_url)].filter(Boolean).join("\n");
    } else if (input.content_type === "listing") {
      const { data } = await db.from("listings").select("user_id, title, description, image_url").eq("id", input.content_id).maybeSingle();
      if (!data) return json({ error: "Conteúdo não encontrado" }, 404);
      owner = data.user_id; snapshot = [clip(data.title), clip(data.description), clip(data.image_url)].filter(Boolean).join("\n") || null;
    } else {
      const { data } = await db.from("messages").select("sender_id, content, conversation_id").eq("id", input.content_id).maybeSingle();
      if (!data) return json({ error: "Conteúdo não encontrado" }, 404);
      // Só quem participa da conversa pode denunciar uma mensagem dela.
      const { data: member } = await db.from("conversation_participants").select("id")
        .eq("conversation_id", data.conversation_id).eq("user_id", reporter).maybeSingle();
      if (!member) return json({ error: "Conteúdo não encontrado" }, 404);
      owner = data.sender_id; snapshot = clip(data.content);
    }
    if (owner === reporter) return json({ error: "Você não pode denunciar o próprio conteúdo" }, 400);

    const { data: created, error } = await db.from("content_reports").insert({
      reporter_id: reporter, content_type: input.content_type, content_id: input.content_id,
      reported_user_id: owner, reason: input.reason, details: input.details || null, content_snapshot: snapshot,
    }).select("id").maybeSingle();
    // A mesma pessoa denunciando de novo o mesmo conteúdo não cria outra denúncia.
    if (error && error.code !== "23505") throw error;

    if (input.block && owner) {
      const { error: blockError } = await db.from("user_blocks").insert({ blocker_id: reporter, blocked_id: owner });
      if (blockError && blockError.code !== "23505") console.error("[report-content] block:", blockError.message);
    }

    if (created?.id) {
      try {
        const { data: admins } = await db.from("user_roles").select("user_id").eq("role", "admin");
        for (const row of admins ?? []) {
          await sendToUsers([row.user_id], {
            title: "Nova denúncia",
            body: `${REASONS[input.reason]} em ${TYPES[input.content_type]}. Analise em até 24 horas.`,
            url: "/admin?tab=reports", tag: "content-report",
          }, { triggerKey: "content_report", refKey: `${created.id}:${row.user_id}` });
        }
      } catch (pushError) {
        console.error("[report-content] push:", pushError);
      }
    }
    return json({ ok: true, reported_user_id: owner });
  } catch (error) {
    console.error("[report-content]", error);
    return json({ error: "Não foi possível registrar a denúncia" }, 500);
  }
});
