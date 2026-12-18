// 배포 상태 점검: /api/health
// 데이터베이스 주소·교사 비밀번호가 설정되었는지, 데이터베이스에 실제로 접속되는지 알려 준다.
// 비밀값(주소, 비밀번호)은 보여 주지 않는다.
import { existsSync } from "node:fs";
import { connection } from "next/server";
import { appMode, databaseUrl, teacherPassword } from "@/lib/config";
import { getDatabase } from "@/lib/db";
import { MIGRATIONS_DIR, migrationFiles } from "@/lib/db/migrate";

/** 오류 문장에서 접속 주소처럼 보이는 부분을 가린다 */
function safe(text: string) {
  return text.replace(/postgres(ql)?:\/\/\S+/gi, "[주소 숨김]").slice(0, 500);
}

export async function GET() {
  await connection();
  const report: Record<string, unknown> = {
    databaseUrl: databaseUrl() ? "있음" : "없음",
    teacherPassword: teacherPassword() ? "있음" : "없음",
  };

  try {
    report.mode = appMode();
  } catch (e) {
    report.mode = "오류";
    report.modeError = safe(e instanceof Error ? e.message : String(e));
  }

  try {
    const dir = MIGRATIONS_DIR();
    report.migrationFiles = existsSync(dir) ? migrationFiles(dir).length : "폴더 없음";
  } catch (e) {
    report.migrationFiles = safe(e instanceof Error ? e.message : String(e));
  }

  if (report.mode !== "오류") {
    try {
      const db = await getDatabase();
      const [row] = await db.run({ role: "anon" }, (tx) => tx.query<{ n: number }>("select count(*)::int as n from concepts"));
      report.database = `접속됨 (조형 요소·원리 ${row.n}개)`;
    } catch (e) {
      const err = e as { message?: string; code?: string };
      report.database = "접속 실패";
      report.databaseError = safe(`${err.code ? `[${err.code}] ` : ""}${err.message ?? String(e)}`);
    }
  }

  const ok = report.database && String(report.database).startsWith("접속됨") && report.teacherPassword === "있음";
  return Response.json({ ok, ...report }, { headers: { "Cache-Control": "no-store" } });
}
