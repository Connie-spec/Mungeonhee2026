// 연습 모드: 이 PC 안에서 PGlite(Postgres)를 띄우고 설정 파일을 그대로 적용한다.
import { PGlite } from "@electric-sql/pglite";
import { mkdirSync } from "node:fs";
import { applyMigrations } from "./migrate";
import type { Database, Identity, Tx } from "./types";

export async function bootstrap(pg: PGlite, migrationsDir: string) {
  await pg.transaction(async (t) => {
    await applyMigrations(
      {
        exec: async (sql) => void (await t.exec(sql)),
        query: async (sql, params) => (await t.query(sql, params)).rows,
      },
      migrationsDir,
    );
  });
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
