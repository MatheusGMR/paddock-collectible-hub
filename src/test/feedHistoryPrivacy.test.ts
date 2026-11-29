import { PGlite } from '@electric-sql/pglite';
import { readFileSync } from 'node:fs';
import { beforeAll, afterAll, describe, it, expect } from 'vitest';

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
    CREATE TABLE public.profiles(user_id uuid PRIMARY KEY);
    INSERT INTO public.profiles VALUES ('${alice}'), ('${bob}');
  `);
  await db.exec(readFileSync('drizzle/migrations/0006_private_feed_history.sql', 'utf8'));
}, 30000);
afterAll(async () => { await db?.close(); });

describe('histórico privado do feed', () => {
  it('salva visualizações e reforça interesse sem duplicar conteúdo', async () => {
    await db.exec(`SET ROLE authenticated; SELECT set_config('request.jwt.claim.sub','${alice}',false);
      SELECT public.record_feed_view('post:1', ARRAY['brand:ferrari'], 1);
      SELECT public.record_feed_view('post:1', ARRAY['brand:ferrari'], 5);
      SELECT public.record_feed_view('post:1', ARRAY['brand:ferrari'], 1);`);
    const result = await db.query<{history: {key: string; interest: number}[]}>('SELECT public.get_feed_history() AS history');
    expect(result.rows[0].history).toHaveLength(1);
    expect(result.rows[0].history[0].interest).toBe(5);
  });
  it('não permite ler, modificar ou inserir histórico de outra pessoa', async () => {
    await db.exec(`SET ROLE authenticated; SELECT set_config('request.jwt.claim.sub','${bob}',false);`);
    expect((await db.query<{history: unknown[]}>('SELECT public.get_feed_history() AS history')).rows[0].history).toEqual([]);
    expect((await db.query(`UPDATE public.feed_history SET interest=1 WHERE user_id='${alice}' RETURNING content_key`)).rows).toEqual([]);
    await expect(db.exec(`INSERT INTO public.feed_history(user_id,content_key) VALUES ('${alice}','post:2')`)).rejects.toThrow(/row-level security/);
  });
  it('nega acesso anônimo ao histórico', async () => {
    await db.exec('RESET ROLE; SET ROLE anon;');
    await expect(db.query('SELECT * FROM public.feed_history')).rejects.toThrow(/permission denied/);
    await expect(db.query('SELECT public.get_feed_history()')).rejects.toThrow(/permission denied/);
  });
  it('remove histórico na exclusão do perfil', async () => {
    await db.exec(`RESET ROLE; DELETE FROM public.profiles WHERE user_id='${alice}'`);
    expect((await db.query(`SELECT * FROM public.feed_history WHERE user_id='${alice}'`)).rows).toEqual([]);
  });
});