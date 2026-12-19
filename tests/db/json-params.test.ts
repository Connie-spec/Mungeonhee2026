import { readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

// 배포 서버의 postgres.js 는 jsonb 자리에 넣은 문자열을 한 번 더 JSON 으로 감싼다.
// 그래서 JSON.stringify 한 값은 반드시 `$n::text::jsonb` 로 보내야 한다(연습 모드에서는 드러나지 않음).
function files(dir: string): string[] {
  return readdirSync(dir).flatMap((f) => {
    const p = join(dir, f);
    return statSync(p).isDirectory() ? files(p) : /\.tsx?$/.test(f) ? [p] : [];
  });
}

describe("JSON 매개변수", () => {
  it("SQL 매개변수는 ::jsonb 로 바로 넘기지 않는다", () => {
    const bad = files(join(__dirname, "../../src")).flatMap((f) =>
      [...readFileSync(f, "utf8").matchAll(/\$\d+::jsonb/g)].map((m) => `${f}: ${m[0]}`),
    );
    expect(bad).toEqual([]);
  });
});
