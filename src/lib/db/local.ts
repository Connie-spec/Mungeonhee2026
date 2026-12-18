// 연습 모드: 이 PC 안에서 PGlite(Postgres)를 띄우고 Supabase 마이그레이션을 그대로 실행한다.
import { PGlite } from "@electric-sql/pglite";
import { mkdirSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import type { Database, Identity, Tx } from "./types";

// Supabase가 원래 갖고 있는 것(auth 스키마, anon/authenticated 역할)만 흉내 낸다.
export const SUPABASE_STUB = `
  do $$ begin
    if not exists (select 1 from pg_roles where rolname = 'anon') then create role anon nologin; end if;
    if not exists (select 1 from pg_roles where rolname = 'authenticated') then create role authenticated nologin; end if;
  end $$;
  create schema if not exists auth;
  create table if not exists auth.users (id uuid primary key);
  create or replace function auth.uid() returns uuid language sql stable as $f$
    select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid
  $f$;
  grant usage on schema public to anon, authenticated;
  grant usage on schema auth to anon, authenticated;
  create schema if not exists local_meta;
  create table if not exists local_meta.applied (name text primary key, applied_at timestamptz default now());
`;

/** 연습 모드에서 쓰는 교사 계정 (구글 로그인 대신) */
export const PRACTICE_TEACHER_ID = "11111111-1111-4111-8111-111111111111";

// 사진 저장소(storage) 마이그레이션은 Supabase 전용이라 건너뛴다.
const SKIP = (name: string) => name.endsWith("_storage.sql");

export function migrationFiles(dir: string) {
  return readdirSync(dir)
    .filter((f) => f.endsWith(".sql") && !SKIP(f))
    .sort();
}

export async function bootstrap(pg: PGlite, migrationsDir: string) {
  await pg.exec(SUPABASE_STUB);
  for (const file of migrationFiles(migrationsDir)) {
    const done = await pg.query("select 1 from local_meta.applied where name = $1", [file]);
    if (done.rows.length) continue;
    await pg.transaction(async (tx) => {
      await tx.exec(readFileSync(join(migrationsDir, file), "utf8"));
      await tx.query("insert into local_meta.applied (name) values ($1)", [file]);
    });
  }
  await pg.query("insert into auth.users (id) values ($1) on conflict do nothing", [PRACTICE_TEACHER_ID]);
}

export function wrapPglite(pg: PGlite): Database {
  return {
    run<T>(identity: Identity, fn: (tx: Tx) => Promise<T>) {
      return pg.transaction(async (t) => {
        const uid = identity.role === "authenticated" ? identity.uid : "";
        await t.query("select set_config('request.jwt.claim.sub', $1, true)", [uid]);
        await t.exec(`set local role ${identity.role}`);
        return fn({
          async query<R>(text: string, params: unknown[] = []) {
            return (await t.query<R>(text, params)).rows;
          },
        });
      }) as Promise<T>;
    },
  };
}

/** dataDir가 없으면 메모리에만 만든다(자동 점검용). */
export async function createLocalDatabase(migrationsDir: string, dataDir?: string) {
  if (dataDir) mkdirSync(dataDir, { recursive: true });
  const pg = dataDir ? new PGlite(dataDir) : new PGlite();
  await bootstrap(pg, migrationsDir);
  return { pg, db: wrapPglite(pg) };
}
