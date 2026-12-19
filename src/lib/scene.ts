// 의상 색 문항의 무대: 앱이 그린 팝콘 무대, 또는 교사가 올린 이미지와 옷 영역
// (교사 화면·학생 화면·서버가 함께 쓴다)

export type PopcornScene = { kind?: "popcorn"; colors: string[] };
export type ImageRegion = { name: string; mask_path: string };
export type ImageScene = { kind: "image"; image_path: string; regions: ImageRegion[] };
export type Scene = PopcornScene | ImageScene;

/** 무대 위 색: 팝콘 무대는 인물 5명의 색, 이미지 무대는 옷마다 색 또는 null(원래 색) */
export type SceneColors = (string | null)[];

export const MAX_REGIONS = 15;

export const isImageScene = (s: Scene | null | undefined): s is ImageScene => !!s && s.kind === "image";

/** 바꾸기 전의 색 */
export function sceneOriginal(scene: Scene): SceneColors {
  return isImageScene(scene) ? scene.regions.map(() => null) : scene.colors;
}

/** 무대에서 색을 바꿀 수 있는 것 하나의 이름 */
export function slotName(scene: Scene, i: number): string {
  return isImageScene(scene) ? (scene.regions[i]?.name ?? `옷 ${i + 1}`) : `인물 ${i + 1}`;
}

export const imagePathUrl = (path: string) => `/api/images/${path}`;
