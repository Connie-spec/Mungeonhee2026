// 데이터베이스 접근의 공통 모양.
// 연습 모드(PGlite)와 배포 모드(Vercel에 연결한 Postgres)가 같은 SQL과 같은 접근 규칙을 쓴다.

export interface Tx {
  query<T = Record<string, unknown>>(text: string, params?: unknown[]): Promise<T[]>;
}

// 누가 실행하는지: 학생(anon) 또는 로그인한 교사(authenticated)
export type Identity = { role: "anon" } | { role: "authenticated"; uid: string };

export interface Database {
  /** 한 트랜잭션 안에서 identity의 권한으로 실행한다. 접근 규칙(RLS)이 그대로 적용된다. */
  run<T>(identity: Identity, fn: (tx: Tx) => Promise<T>): Promise<T>;
}

/** 데이터베이스 오류에서 우리가 정한 코드(예: missing_prompt)를 꺼낸다. */
export function dbErrorCode(e: unknown): string {
  const msg = e instanceof Error ? e.message : String(e);
  return msg.trim();
}
