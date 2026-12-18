"use client";
// 학생이 '들어가기'로 입장에 성공하면 시작 음성을 한 번 재생한다.
// 브라우저는 사용자가 누르기 전의 소리를 막으므로,
//  1) '들어가기'를 누르는 순간 소리를 소리 없이 한 번 틀어 '재생 허락'을 받아 두고(prime)
//  2) 입장에 성공해 시작 화면이 열리면 같은 소리를 처음부터 재생한다(playIfPending).
// 코드가 틀려 들어가지 못하면 재생하지 않는다(cancel).

const SRC = "/sounds/start.wav";
const FLAG = "start-sound-pending";

let audio: HTMLAudioElement | null = null;
let wanted = false;

export function primeStartSound() {
  try {
    sessionStorage.setItem(FLAG, "1");
    wanted = false;
    audio = new Audio(SRC);
    audio.preload = "auto";
    audio.muted = true;
    audio
      .play()
      .then(() => {
        if (!audio || wanted) return; // 그 사이 시작 화면이 열려 이미 재생 중이면 건드리지 않는다
        audio.pause();
        audio.currentTime = 0;
        audio.muted = false;
      })
      .catch(() => {});
  } catch {
    // 소리는 학습에 꼭 필요하지 않으므로 실패해도 넘어간다
  }
}

export function cancelStartSound() {
  try {
    sessionStorage.removeItem(FLAG);
  } catch {}
}

export function playStartSoundIfPending() {
  try {
    if (sessionStorage.getItem(FLAG) !== "1") return;
    sessionStorage.removeItem(FLAG);
    wanted = true;
    const a = audio ?? new Audio(SRC);
    audio = a;
    a.muted = false;
    a.currentTime = 0;
    a.play().catch(() => {});
  } catch {}
}
