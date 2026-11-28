// Run the production migration against an isolated PostgreSQL engine.
// No production users, files, or conversations are modified by these tests.
import { PGlite } from "@electric-sql/pglite";
import { readFileSync } from "node:fs";
import { beforeAll, afterAll, beforeEach, describe, expect, it } from "vitest";

const migration = readFileSync(
  "drizzle/migrations/0002_secure_selected_membership_ml_subscription_and_photo_policies.sql",
  "utf8",
);
const alice = "11111111-1111-4111-8111-111111111111";
const bob = "22222222-2222-4222-8222-222222222222";
const outsider = "33333333-3333-4333-8333-333333333333";
const conversation = "44444444-4444-4444-8444-444444444444";
const otherConversation = "55555555-5555-4555-8555-555555555555";
let db: PGlite;

async function asUser(userId: string) {
  await db.exec(`SET ROLE authenticated; SELECT set_config('request.jwt.claim.sub', '${userId}', false);`);
}

beforeAll(async () => {
  db = new PGlite();
  await db.exec(`
    CREATE ROLE anon;
    CREATE ROLE authenticated;
    CREATE ROLE service_role BYPASSRLS;
    CREATE SCHEMA auth;
    CREATE SCHEMA storage;
    GRANT USAGE ON SCHEMA public, auth, storage TO anon, authenticated, service_role;
    CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE AS
      $$ SELECT nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
    CREATE TABLE public.conversations (id uuid PRIMARY KEY DEFAULT gen_random_uuid());
    CREATE TABLE public.conversation_participants (
      id uuid PRIMARY KEY DEFAULT gen_random_uuid(), conversation_id uuid REFERENCES public.conversations,
      user_id uuid NOT NULL, joined_at timestamptz DEFAULT now(), last_read_at timestamptz DEFAULT now()
    );
    GRANT ALL ON public.conversations, public.conversation_participants TO anon, authenticated, service_role;
    ALTER TABLE public.conversation_participants ENABLE ROW LEVEL SECURITY;
    CREATE POLICY "Authenticated users can add participants" ON public.conversation_participants
      FOR INSERT WITH CHECK (auth.uid() IS NOT NULL);
    CREATE POLICY "Users can update their own participant record" ON public.conversation_participants
      FOR UPDATE USING (user_id = auth.uid());
    CREATE POLICY "Users can view participants of their conversations" ON public.conversation_participants
      FOR SELECT USING (EXISTS (SELECT 1 FROM public.conversation_participants cp
        WHERE cp.conversation_id = conversation_participants.conversation_id AND cp.user_id = auth.uid()));
    CREATE FUNCTION public.find_or_create_conversation(other_user_id uuid) RETURNS uuid
      LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
      DECLARE existing_conversation_id uuid; new_conversation_id uuid;
      BEGIN
        SELECT cp1.conversation_id INTO existing_conversation_id
        FROM public.conversation_participants cp1
        JOIN public.conversation_participants cp2 ON cp1.conversation_id = cp2.conversation_id
        WHERE cp1.user_id = auth.uid() AND cp2.user_id = other_user_id
          AND (SELECT count(*) FROM public.conversation_participants
            WHERE conversation_id = cp1.conversation_id) = 2 LIMIT 1;
        IF existing_conversation_id IS NOT NULL THEN RETURN existing_conversation_id; END IF;
        INSERT INTO public.conversations DEFAULT VALUES RETURNING id INTO new_conversation_id;
        INSERT INTO public.conversation_participants (conversation_id, user_id)
          VALUES (new_conversation_id, auth.uid()), (new_conversation_id, other_user_id);
        RETURN new_conversation_id;
      END $$;
    CREATE TABLE public.user_subscriptions (id integer PRIMARY KEY, user_id uuid, status text);
    GRANT ALL ON public.user_subscriptions TO anon, authenticated, service_role;
    ALTER TABLE public.user_subscriptions ENABLE ROW LEVEL SECURITY;
    CREATE POLICY "Service can update subscriptions" ON public.user_subscriptions FOR UPDATE USING (true);
    CREATE POLICY "Users can view own subscription" ON public.user_subscriptions FOR SELECT USING (user_id = auth.uid());
    CREATE TABLE storage.objects (id integer PRIMARY KEY, bucket_id text, name text, owner_id text, owner uuid);
    GRANT ALL ON storage.objects TO anon, authenticated, service_role;
    ALTER TABLE storage.objects ENABLE ROW LEVEL SECURITY;
    CREATE POLICY "Collection images are publicly accessible" ON storage.objects FOR SELECT
      USING (bucket_id = 'collection-images');
    CREATE POLICY "Users can update their own collection images" ON storage.objects FOR UPDATE
      USING (bucket_id = 'collection-images');
  `);
  for (const [table, label] of [
    ["ml_corrections", "corrections"],
    ["ml_prompt_variants", "variants"],
    ["ml_learned_patterns", "patterns"],
  ]) {
    await db.exec(`
      CREATE TABLE public.${table} (id integer PRIMARY KEY, value text);
      GRANT ALL ON public.${table} TO anon, authenticated, service_role;
      ALTER TABLE public.${table} ENABLE ROW LEVEL SECURITY;
      CREATE POLICY "Allow read for all" ON public.${table} FOR SELECT USING (true);
      CREATE POLICY "Service role can insert ${label}" ON public.${table} FOR INSERT WITH CHECK (true);
      CREATE POLICY "Service role can update ${label}" ON public.${table} FOR UPDATE USING (true);
    `);
  }
  await db.exec(migration);
}, 30_000);

beforeEach(async () => {
  await db.exec(`
    RESET ROLE;
    SELECT set_config('request.jwt.claim.sub', '', false);
    TRUNCATE public.conversation_participants, public.conversations;
    INSERT INTO public.conversations (id) VALUES ('${conversation}'), ('${otherConversation}');
    INSERT INTO public.conversation_participants (conversation_id, user_id)
      VALUES ('${conversation}', '${alice}'), ('${conversation}', '${bob}'), ('${otherConversation}', '${outsider}');
    TRUNCATE public.user_subscriptions, storage.objects, public.ml_corrections, public.ml_prompt_variants, public.ml_learned_patterns;
    INSERT INTO public.user_subscriptions VALUES (1, '${alice}', 'trial');
    INSERT INTO storage.objects VALUES
      (1, 'collection-images', '${alice}/photo.jpg', '${alice}', '${alice}'),
      (2, 'collection-images', '${bob}/photo.jpg', '${bob}', '${bob}'),
      (3, 'collection-images', '${alice}/legacy.jpg', NULL, '${alice}'),
      (4, 'post-images', '${alice}/post.jpg', '${alice}', '${alice}');
    INSERT INTO public.ml_corrections VALUES (1, 'original');
    INSERT INTO public.ml_prompt_variants VALUES (1, 'original');
    INSERT INTO public.ml_learned_patterns VALUES (1, 'original');
  `);
});

afterAll(async () => { await db?.close(); });

describe("Selected security policies", () => {
  it("blocks arbitrary membership inserts and moves while preserving private conversations and read timestamps", async () => {
    await asUser(alice);
    await expect(db.exec(`INSERT INTO public.conversation_participants (conversation_id, user_id)
      VALUES ('${otherConversation}', '${alice}')`)).rejects.toThrow(/permission denied/);
    await expect(db.exec(`UPDATE public.conversation_participants SET conversation_id = '${otherConversation}'
      WHERE user_id = '${alice}'`)).rejects.toThrow(/permission denied/);
    const participants = await db.query<{ user_id: string }>("SELECT user_id FROM public.conversation_participants ORDER BY user_id");
    expect(participants.rows.map(row => row.user_id)).toEqual([alice, bob]);
    await db.exec(`UPDATE public.conversation_participants SET last_read_at = '2026-11-28T19:00:00Z' WHERE user_id = '${alice}'`);
    const existing = await db.query<{ id: string }>(`SELECT public.find_or_create_conversation('${bob}') AS id`);
    expect(existing.rows[0]?.id).toBe(conversation);
    await asUser(outsider);
    const privateParticipants = await db.query<{ user_id: string }>("SELECT user_id FROM public.conversation_participants");
    expect(privateParticipants.rows.map(row => row.user_id)).toEqual([outsider]);
    const created = await db.query<{ id: string }>(`SELECT public.find_or_create_conversation('${bob}') AS id`);
    expect(created.rows[0]?.id).toEqual(expect.any(String));
    const newMembers = await db.query<{ user_id: string }>(`SELECT user_id FROM public.conversation_participants
      WHERE conversation_id = '${created.rows[0]?.id}' ORDER BY user_id`);
    expect(newMembers.rows.map(row => row.user_id)).toEqual([bob, outsider]);
    await db.exec("SET ROLE anon");
    await expect(db.query(`SELECT public.find_or_create_conversation('${alice}')`)).rejects.toThrow(/permission denied/);
  });

  it.each(["ml_corrections", "ml_prompt_variants", "ml_learned_patterns"])(
    "%s cannot be read or modified directly by clients; the service retains access", async table => {
      for (const role of ["anon", "authenticated"]) {
        await db.exec(`SET ROLE ${role}`);
        await expect(db.query(`SELECT * FROM public.${table}`)).rejects.toThrow(/permission denied/);
        await expect(db.exec(`INSERT INTO public.${table} VALUES (2, 'attack')`)).rejects.toThrow(/permission denied/);
        await expect(db.exec(`UPDATE public.${table} SET value = 'attack' WHERE id = 1`)).rejects.toThrow(/permission denied/);
      }
      await db.exec("SET ROLE service_role");
      await db.exec(`UPDATE public.${table} SET value = 'service update' WHERE id = 1`);
      const result = await db.query<{ value: string }>(`SELECT value FROM public.${table} WHERE id = 1`);
      expect(result.rows[0]?.value).toBe("service update");
    },
  );

  it("only the service can update subscriptions, while users still read their own status", async () => {
    await asUser(alice);
    await expect(db.exec("UPDATE public.user_subscriptions SET status = 'active' WHERE id = 1")).rejects.toThrow(/permission denied/);
    const own = await db.query<{ status: string }>("SELECT status FROM public.user_subscriptions");
    expect(own.rows[0]?.status).toBe("trial");
    await db.exec("SET ROLE anon");
    await expect(db.exec("UPDATE public.user_subscriptions SET status = 'active' WHERE id = 1")).rejects.toThrow(/permission denied/);
    await db.exec("SET ROLE service_role; UPDATE public.user_subscriptions SET status = 'active' WHERE id = 1;");
    const result = await db.query<{ status: string }>("SELECT status FROM public.user_subscriptions WHERE id = 1");
    expect(result.rows[0]?.status).toBe("active");
  });

  it("photo updates require the uploader on both old and new rows, including legacy ownership", async () => {
    await asUser(alice);
    const own = await db.query("UPDATE storage.objects SET name = 'changed.jpg' WHERE id = 1 RETURNING id");
    expect(own.rows).toHaveLength(1);
    const legacy = await db.query("UPDATE storage.objects SET name = 'legacy-changed.jpg' WHERE id = 3 RETURNING id");
    expect(legacy.rows).toHaveLength(1);
    const otherUser = await db.query("UPDATE storage.objects SET name = 'stolen.jpg' WHERE id = 2 RETURNING id");
    expect(otherUser.rows).toHaveLength(0);
    await expect(db.exec(`UPDATE storage.objects SET owner_id = '${bob}', owner = '${bob}' WHERE id = 1`)).rejects.toThrow(/row-level security/);
    await expect(db.exec("UPDATE storage.objects SET bucket_id = 'post-images' WHERE id = 1")).rejects.toThrow(/row-level security/);
    const otherBucket = await db.query("UPDATE storage.objects SET name = 'post-changed.jpg' WHERE id = 4 RETURNING id");
    expect(otherBucket.rows).toHaveLength(0);
    await asUser(bob);
    const original = await db.query<{ name: string }>("SELECT name FROM storage.objects WHERE id = 2");
    expect(original.rows[0]?.name).toBe(`${bob}/photo.jpg`);
  });
});