// 유튜브 링크 다루기 (교사 화면·학생 화면·서버가 함께 쓴다)

/** 여러 모양의 유튜브 주소에서 영상 id(11자)와 링크에 든 시작 시간(t=)을 꺼낸다 */
export function parseYoutube(input: string): { id: string; start: number | null } | null {
  const text = input.trim();
  if (/^[A-Za-z0-9_-]{11}$/.test(text)) return { id: text, start: null };
  let url: URL;
  try {
    url = new URL(/^https?:\/\//i.test(text) ? text : `https://${text}`);
  } catch {
    return null;
  }
  const host = url.hostname.replace(/^(www|m|music)\./, "");
  let id: string | null = null;
  if (host === "youtu.be") {
    id = url.pathname.split("/")[1] ?? null;
  } else if (host === "youtube.com" || host === "youtube-nocookie.com") {
    if (url.pathname === "/watch") id = url.searchParams.get("v");
    else {
      const m = /^\/(embed|shorts|live|v)\/([^/?#]+)/.exec(url.pathname);
      if (m) id = m[2];
    }
  }
  if (!id || !/^[A-Za-z0-9_-]{11}$/.test(id)) return null;
  const t = url.searchParams.get("t") ?? url.searchParams.get("start");
  return { id, start: t ? parseTime(t.replace(/s$/, "")) : null };
}

/** '1:20', '01:02:03', '80', '1m20s' → 초. 알아볼 수 없으면 null */
export function parseTime(input: string): number | null {
  const text = input.trim();
  if (text === "") return null;
  if (/^\d+$/.test(text)) return Number(text);
  const hms = /^(?:(\d+)h)?(?:(\d+)m)?(?:(\d+)s?)?$/.exec(text);
  if (hms && (hms[1] || hms[2] || hms[3]) && /[hm]/.test(text)) {
    return Number(hms[1] ?? 0) * 3600 + Number(hms[2] ?? 0) * 60 + Number(hms[3] ?? 0);
  }
  const parts = text.split(":");
  if (parts.length > 3 || parts.some((p) => !/^\d+$/.test(p))) return null;
  const nums = parts.map(Number);
  if (nums.slice(1).some((n) => n >= 60)) return null;
  return nums.reduce((acc, n) => acc * 60 + n, 0);
}

/** 초 → '1:20' 또는 '1:02:03' */
export function formatTime(sec: number | null | undefined): string {
  if (sec == null) return "";
  const h = Math.floor(sec / 3600);
  const m = Math.floor((sec % 3600) / 60);
  const s = Math.floor(sec % 60);
  const pad = (n: number) => String(n).padStart(2, "0");
  return h > 0 ? `${h}:${pad(m)}:${pad(s)}` : `${m}:${pad(s)}`;
}

/** 학생 화면에 넣는 재생기 주소. 개인정보를 덜 남기는 youtube-nocookie 주소를 쓴다 */
export function youtubeEmbedUrl(m: { id: string; start: number | null; end: number | null }): string {
  const q = new URLSearchParams({ rel: "0", modestbranding: "1", playsinline: "1" });
  if (m.start != null) q.set("start", String(m.start));
  if (m.end != null) q.set("end", String(m.end));
  return `https://www.youtube-nocookie.com/embed/${m.id}?${q}`;
}

export function youtubeWatchUrl(m: { id: string; start: number | null }): string {
  return `https://www.youtube.com/watch?v=${m.id}${m.start ? `&t=${m.start}s` : ""}`;
}

/** 유튜브 미리보기 그림 주소(큰 것부터). 큰 그림은 없는 영상도 있다 */
export function youtubeThumbnailUrls(id: string): string[] {
  return ["maxresdefault", "sddefault", "hqdefault"].map((n) => `https://i.ytimg.com/vi/${id}/${n}.jpg`);
}
