// 데이터베이스 준비: 연습 모드(PGlite)와 배포(Vercel의 Postgres)가 같은 순서로 준비한다.
//  1) Supabase가 원래 갖고 있던 것(auth 스키마, anon/authenticated 역할)을 흉내 낸다
//  2) supabase/migrations 안의 설정 파일을 이름 순서대로, 아직 적용하지 않은 것만 적용한다
//  3) 교사 계정을 만든다
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";

export const DB_STUB = `
  do $$ begin
    if not exists (select 1 from pg_roles where rolname = 'anon') then create role anon nologin; end if;
    if not exists (select 1 from pg_roles where rolname = 'authenticated') then create role authenticated nologin; end if;
  end $$;
  -- 앱이 트랜잭션마다 학생(anon)·교사(authenticated) 권한으로 바꿔 실행하려면 두 역할의 구성원이어야 한다
  do $$ begin
    execute format('grant anon, authenticated to %I', current_user);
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

/** 교사 계정 id. 교사는 한 명이다(연습 모드: 연습용 교사, 배포: 비밀번호로 들어오는 교사). */
export const TEACHER_ID = "11111111-1111-4111-8111-111111111111";

export const MIGRATIONS_DIR = () => join(process.cwd(), "supabase", "migrations");

// 사진 저장소(storage) 설정은 Supabase 전용이라 건너뛴다(사진은 question_images 표에 저장한다).
const SKIP = (name: string) => name.endsWith("_storage.sql");

export function migrationFiles(dir: string) {
  return readdirSync(dir)
    .filter((f) => f.endsWith(".sql") && !SKIP(f))
    .sort();
}

export const readMigration = (dir: string, file: string) => readFileSync(join(dir, file), "utf8");

/** 한 트랜잭션 안에서 SQL을 실행하는 최소한의 모양 */
export interface MigrationTx {
  exec(sql: string): Promise<void>;
  query(sql: string, params: unknown[]): Promise<unknown[]>;
}

/** 아직 적용하지 않은 설정 파일을 적용하고 교사 계정을 만든다. tx는 이미 시작된 트랜잭션. */
export async function applyMigrations(tx: MigrationTx, dir: string) {
  await tx.exec(DB_STUB);
  for (const file of migrationFiles(dir)) {
    const done = await tx.query("select 1 from local_meta.applied where name = $1", [file]);
    if (done.length) continue;
    await tx.exec(readMigration(dir, file));
    await tx.query("insert into local_meta.applied (name) values ($1)", [file]);
  }
  await tx.query("insert into auth.users (id) values ($1) on conflict do nothing", [TEACHER_ID]);
}
