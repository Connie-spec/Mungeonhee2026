// 학생 식별값 입력 도우미 (화면과 서버에서 함께 쓴다)

/** 붙여넣은 글에서 식별값 목록을 뽑는다. 줄바꿈, 쉼표, 탭으로 나눈다. */
export function parseStudentKeys(text: string): string[] {
  const keys = text
    .split(/[\r\n,\t]+/)
    .map((k) => k.trim())
    .filter((k) => k !== "");
  return [...new Set(keys)];
}

/** '10301'부터 '10330'까지처럼 번호 범위를 만든다. 앞자리 0도 유지한다. 잘못되면 null */
export function expandRange(from: string, to: string, max = 200): string[] | null {
  const a = from.trim();
  const b = to.trim();
  if (!/^\d{1,12}$/.test(a) || !/^\d{1,12}$/.test(b)) return null;
  const start = Number(a);
  const end = Number(b);
  if (end < start || end - start + 1 > max) return null;
  const width = a.length;
  const out: string[] = [];
  for (let n = start; n <= end; n++) out.push(String(n).padStart(width, "0"));
  return out;
}
