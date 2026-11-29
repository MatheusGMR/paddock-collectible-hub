import { PGlite } from '@electric-sql/pglite';
import { readFileSync } from 'node:fs';
import { beforeAll, afterAll, beforeEach, describe, expect, it } from 'vitest';

const alice = '11111111-1111-4111-8111-111111111111';
const bob = '22222222-2222-4222-8222-222222222222';
let db: PGlite;

beforeAll(async () => {
  db = new PGlite();
  await db.exec(`
    CREATE ROLE anon; CREATE ROLE authenticated; CREATE ROLE service_role BYPASSRLS;
    CREATE SCHEMA auth;
    GRANT USAGE ON SCHEMA public, auth TO anon, authenticated, service_role;
    CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE AS
      $$ SELECT nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
    CREATE TABLE public.posts(id integer PRIMARY KEY, visible boolean, likes_count integer);
    CREATE TABLE public.post_likes(id integer PRIMARY KEY, post_id integer REFERENCES public.posts, user_id uuid);
    CREATE TABLE public.post_comments(id integer PRIMARY KEY, post_id integer REFERENCES public.posts, user_id uuid, content text);
    GRANT ALL ON public.posts, public.post_likes, public.post_comments TO anon, authenticated, service_role;
    ALTER TABLE public.posts ENABLE ROW LEVEL SECURITY;
    ALTER TABLE public.post_likes ENABLE ROW LEVEL SECURITY;
    ALTER TABLE public.post_comments ENABLE ROW LEVEL SECURITY;
    CREATE POLICY visible_posts ON public.posts FOR SELECT USING (visible);
    CREATE POLICY "Anyone can view likes" ON public.post_likes FOR SELECT USING (true);
    CREATE POLICY "Anyone can view comments" ON public.post_comments FOR SELECT USING (true);
    CREATE POLICY own_likes_insert ON public.post_likes FOR INSERT WITH CHECK (auth.uid() = user_id);
    CREATE POLICY own_likes_delete ON public.post_likes FOR DELETE USING (auth.uid() = user_id);
    CREATE POLICY own_comments_insert ON public.post_comments FOR INSERT WITH CHECK (auth.uid() = user_id);
    CREATE POLICY own_comments_update ON public.post_comments FOR UPDATE USING (auth.uid() = user_id);
    CREATE POLICY own_comments_delete ON public.post_comments FOR DELETE USING (auth.uid() = user_id);
  `);
  await db.exec(readFileSync('drizzle/migrations/0007_restrict_social_interaction_reads.sql', 'utf8'));
}, 30000);

beforeEach(async () => {
  await db.exec(`RESET ROLE; SELECT set_config('request.jwt.claim.sub', '', false);
    TRUNCATE public.post_likes, public.post_comments, public.posts;
    INSERT INTO public.posts VALUES (1, true, 2), (2, false, 1);
    INSERT INTO public.post_likes VALUES (1, 1, '${alice}'), (2, 1, '${bob}');
    INSERT INTO public.post_comments VALUES (1, 1, '${alice}', 'Meu carrinho'), (2, 1, '${bob}', 'Bela coleção'), (3, 2, '${bob}', 'Oculto');`);
});
afterAll(async () => { await db?.close(); });

async function signIn() {
  await db.exec(`SET ROLE authenticated; SELECT set_config('request.jwt.claim.sub', '${alice}', false);`);
}

describe('privacidade de curtidas e comentários', () => {
  it.each(['post_likes', 'post_comments'])('nega leitura pública de %s', async table => {
    await db.exec('SET ROLE anon');
    await expect(db.query(`SELECT * FROM public.${table}`)).rejects.toThrow(/permission denied/);
  });

  it('mostra somente as curtidas da própria pessoa conectada', async () => {
    await signIn();
    expect((await db.query<{ user_id: string }>('SELECT user_id FROM public.post_likes')).rows).toEqual([{ user_id: alice }]);
  });

  it('mantém comentários de posts visíveis e oculta os de posts bloqueados', async () => {
    await signIn();
    expect((await db.query<{ id: number }>('SELECT id FROM public.post_comments ORDER BY id')).rows).toEqual([{ id: 1 }, { id: 2 }]);
  });

  it('preserva totais públicos sem revelar pessoas que curtiram', async () => {
    await db.exec('SET ROLE anon');
    expect((await db.query<{ likes_count: number }>('SELECT likes_count FROM public.posts WHERE id=1')).rows).toEqual([{ likes_count: 2 }]);
  });

  it('preserva curtida, descurtida e edição própria sem alterar outra pessoa', async () => {
    await signIn();
    await db.exec(`INSERT INTO public.post_likes VALUES (4,1,'${alice}');`);
    expect((await db.query('SELECT id FROM public.post_likes WHERE id=4')).rows).toEqual([{ id: 4 }]);
    await db.exec('DELETE FROM public.post_likes WHERE id=4');
    expect((await db.query('SELECT id FROM public.post_likes WHERE id=4')).rows).toEqual([]);
    await db.exec("UPDATE public.post_comments SET content='Atualizado' WHERE id=1");
    expect((await db.query('SELECT content FROM public.post_comments WHERE id=1')).rows).toEqual([{ content: 'Atualizado' }]);
    expect((await db.query("UPDATE public.post_comments SET content='Ataque' WHERE id=2 RETURNING id")).rows).toEqual([]);
    await expect(db.exec(`INSERT INTO public.post_likes VALUES (5,1,'${bob}')`)).rejects.toThrow(/row-level security/);
  });
});