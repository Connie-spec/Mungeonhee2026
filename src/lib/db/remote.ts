// 배포 모드: Vercel에서 연결한 Postgres(Neon 등)에 직접 연결한다.
// 서버가 트랜잭션마다 역할(anon/authenticated)과 사용자 id를 정하므로 접근 규칙(RLS)이 그대로 적용된다.
import postgres from "postgres";
import { applyMigrations } from "./migrate";
import type { Database, Identity, Tx } from "./types";

// 여러 서버가 동시에 처음 켜져도 설정 파일은 한 번만 적용되도록 잠근다
const MIGRATION_LOCK = 72_400_123;

export function createRemoteDatabase(url: string, migrationsDir: string): Database {
  // 연결 풀러(트랜잭션 모드)는 미리 준비된 문장을 지원하지 않는다.
  const sql = postgres(url, { prepare: false, max: 5 });

  let ready: Promise<void> | null = null;
  const prepare = () => {
    ready ??= sql
      .begin(async (t) => {
        await t.unsafe("select pg_advisory_xact_lock($1)", [MIGRATION_LOCK]);
        await applyMigrations(
          {
            exec: async (text) => void (await t.unsafe(text)),
            query: async (text, params) => (await t.unsafe(text, params as never[])) as unknown as unknown[],
          },
          migrationsDir,
        );
      })
      .then(() => undefined)
      .catch((e) => {
        ready = null; // 다음 요청에서 다시 시도한다
        throw e;
      });
    return ready;
  };

  return {
    async run<T>(identity: Identity, fn: (tx: Tx) => Promise<T>) {
      await prepare();
      const result = await sql.begin(async (t) => {
        const uid = identity.role === "authenticated" ? identity.uid : "";
        await t.unsafe("select set_config('request.jwt.claim.sub', $1, true)", [uid]);
        await t.unsafe(`set local role ${identity.role}`);
        return fn({
          async query<R>(text: string, params: unknown[] = []) {
            return (await t.unsafe(text, params as never[])) as unknown as R[];
          },
        });
      });
      return result as T;
    },
  };
}
