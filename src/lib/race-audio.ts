"use client";
// 문제 푸는 동안 흐르는 배경음악 (Morning at the Gate)
// - 문항 화면(/learn/문항)에서만 작게(30%) 반복 재생한다
// - 시작·완주 영상이 나오는 동안에는 멈춘다 (영상에 소리가 있다)
// - 끄기/켜기는 이 기기에 기억한다
// 브라우저는 사용자가 한 번도 누르지 않은 화면에서 소리를 막는다. 막히면 다음에 화면을 누를 때 다시 시도한다.

const SRC = "/sounds/bgm-morning-at-the-gate.mp3";
const MUTE_KEY = "bgm-muted";
const VOLUME = 0.3;

let audio: HTMLAudioElement | null = null;
let onQuestion = false;
let videos = 0;
let muted: boolean | null = null;
let waitingGesture = false;
const listeners = new Set<() => void>();

function readMuted() {
  if (muted === null) {
    try {
      muted = localStorage.getItem(MUTE_KEY) === "1";
    } catch {
      muted = false;
    }
  }
  return muted;
}

function element() {
  if (!audio) {
    audio = new Audio(SRC);
    audio.loop = true;
    audio.volume = VOLUME;
    audio.preload = "auto";
  }
  return audio;
}

function retryOnGesture() {
  if (waitingGesture) return;
  waitingGesture = true;
  const again = () => {
    waitingGesture = false;
    window.removeEventListener("pointerdown", again, true);
    window.removeEventListener("keydown", again, true);
    sync();
  };
  window.addEventListener("pointerdown", again, true);
  window.addEventListener("keydown", again, true);
}

function sync() {
  if (typeof window === "undefined") return;
  const shouldPlay = onQuestion && videos === 0 && !readMuted();
  if (!shouldPlay) {
    audio?.pause();
    return;
  }
  const a = element();
  if (!a.paused) return;
  a.play().catch(() => retryOnGesture());
}

function emit() {
  listeners.forEach((l) => l());
}

/** 지금 문항 화면인지 알려 준다 (학습 레이아웃이 주소를 보고 부른다) */
export function setOnQuestionPage(v: boolean) {
  onQuestion = v;
  sync();
}

/** 영상이 소리를 내는 동안 배경음악을 멈춘다. 돌려받은 함수를 부르면 다시 튼다 */
export function holdForVideo() {
  videos += 1;
  sync();
  let released = false;
  return () => {
    if (released) return;
    released = true;
    videos = Math.max(0, videos - 1);
    sync();
  };
}

export function isBgmMuted() {
  return readMuted();
}

export function setBgmMuted(v: boolean) {
  muted = v;
  try {
    localStorage.setItem(MUTE_KEY, v ? "1" : "0");
  } catch {}
  sync();
  emit();
}

export function subscribeBgm(l: () => void) {
  listeners.add(l);
  return () => {
    listeners.delete(l);
  };
}
