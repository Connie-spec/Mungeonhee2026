// 이 PC 안에서 Postgres(PGlite)를 띄워 Supabase 마이그레이션을 실행하는 점검 도구.
// Supabase가 원래 갖고 있는 auth 스키마와 anon/authenticated 역할만 흉내 낸다.
import { PGlite } from "@electric-sql/pglite";
import { readFileSync } from "node:fs";
import { join } from "node:path";

const MIGRATIONS_DIR = join(__dirname, "..", "..", "supabase", "migrations");

// Storage(사진 저장소) 마이그레이션은 Supabase 전용이라 제외한다.
const MIGRATIONS = ["20261218000001_schema.sql", "20261218000002_concepts.sql"];

const SUPABASE_STUB = `
  create role anon nologin;
  create role authenticated nologin;
  create schema auth;
  create table auth.users (id uuid primary key);
  create function auth.uid() returns uuid language sql stable as $$
    select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid
  $$;
  grant usage on schema public to anon, authenticated;
  grant usage on schema auth to anon, authenticated;
`;

export type Db = Awaited<ReturnType<typeof createDb>>;

export async function createDb() {
  const pg = new PGlite();
  await pg.exec(SUPABASE_STUB);
  for (const file of MIGRATIONS) {
    await pg.exec(readFileSync(join(MIGRATIONS_DIR, file), "utf8"));
  }

  async function switchTo(role: "super" | "anon" | "authenticated", uid = "") {
    await pg.exec("reset role");
    await pg.query("select set_config('request.jwt.claim.sub', $1, false)", [uid]);
    if (role !== "super") await pg.exec(`set role ${role}`);
  }

  async function rows<T = Record<string, unknown>>(sql: string, params: unknown[] = []) {
    return (await pg.query<T>(sql, params)).rows;
  }

  return {
    pg,
    rows,
    asSuper: () => switchTo("super"),
    asAnon: () => switchTo("anon"),
    asTeacher: (uid: string) => switchTo("authenticated", uid),
    async addTeacher(uid: string) {
      await switchTo("super");
      await pg.query("insert into auth.users (id) values ($1)", [uid]);
    },
  };
}

// 오류 메시지만 뽑아 비교하기 쉽게
export async function errorOf(p: Promise<unknown>): Promise<string> {
  try {
    await p;
  } catch (e) {
    return (e as Error).message;
  }
  return "(no error)";
}
