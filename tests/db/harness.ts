// 이 PC 안에서 Postgres(PGlite)를 띄워 Supabase 마이그레이션을 실행하는 점검 도구.
// 웹앱의 연습 모드와 같은 준비 과정(src/lib/db/local.ts)을 쓴다.
import { PGlite } from "@electric-sql/pglite";
import { join } from "node:path";
import { bootstrap, wrapPglite } from "../../src/lib/db/local";

export const MIGRATIONS_DIR = join(__dirname, "..", "..", "supabase", "migrations");

export type Db = Awaited<ReturnType<typeof createDb>>;

export async function createDb() {
  const pg = new PGlite();
  await bootstrap(pg, MIGRATIONS_DIR);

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
    /** 웹앱과 같은 방식(트랜잭션 + 역할)으로 실행하는 접근 계층 */
    app: wrapPglite(pg),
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
