// 실제 모드: Supabase Postgres에 직접 연결한다.
// 서버가 트랜잭션마다 역할(anon/authenticated)과 사용자 id를 정하므로 접근 규칙(RLS)이 그대로 적용된다.
import postgres from "postgres";
import type { Database, Identity, Tx } from "./types";

export function createRemoteDatabase(url: string): Database {
  // Supabase 연결 풀러(트랜잭션 모드)는 미리 준비된 문장을 지원하지 않는다.
  const sql = postgres(url, { prepare: false, max: 5 });
  return {
    async run<T>(identity: Identity, fn: (tx: Tx) => Promise<T>) {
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
