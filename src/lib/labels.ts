// 화면에 보이는 이름과 안내 문구

export const TYPE_LABEL = { photo: "사진 문항", color: "의상 색 문항" } as const;
export const CATEGORY_LABEL = { art: "예술 작품편", daily: "일상생활편" } as const;

/** 문항 한 줄 이름: 예) 사진 · 예술 작품편 / 의상 색 바꾸기 */
export function questionLabel(q: { type: "photo" | "color"; category: "art" | "daily" | null }) {
  return q.type === "color" ? "의상 색 바꾸기" : `사진 · ${CATEGORY_LABEL[q.category ?? "art"]}`;
}

/** 의상 색 판 (12색). 인물을 누른 뒤 고른다. */
export const PALETTE: Array<{ hex: string; name: string }> = [
  { hex: "#ef4444", name: "빨강" },
  { hex: "#f97316", name: "주황" },
  { hex: "#facc15", name: "노랑" },
  { hex: "#22c55e", name: "초록" },
  { hex: "#14b8a6", name: "청록" },
  { hex: "#38bdf8", name: "하늘" },
  { hex: "#2563eb", name: "파랑" },
  { hex: "#1e3a8a", name: "남색" },
  { hex: "#8b5cf6", name: "보라" },
  { hex: "#ec4899", name: "분홍" },
  { hex: "#f8fafc", name: "흰색" },
  { hex: "#1f2937", name: "검정" },
];

export const colorName = (hex: string) => PALETTE.find((c) => c.hex === hex)?.name ?? hex;

const MESSAGES: Record<string, string> = {
  not_signed_in: "로그인이 필요합니다.",
  question_not_found: "문항을 찾을 수 없습니다.",
  invalid_category: "편(예술 작품편 / 일상생활편)을 골라 주세요.",
  missing_prompt: "질문을 입력해 주세요.",
  missing_image: "사진을 올려 주세요.",
  invalid_image_path: "사진을 다시 올려 주세요.",
  invalid_scene: "인물 5명의 처음 의상 색을 다시 골라 주세요.",
  missing_examples: "예시 답변을 하나 이상 넣어 주세요.",
  invalid_examples: "예시 답변은 10개까지 넣을 수 있습니다.",
  example_missing_concepts: "예시 답변 {n}: 개념을 하나 이상 골라 주세요.",
  example_invalid_concepts: "예시 답변 {n}: 의상 색 문항은 조형 원리만 고를 수 있습니다.",
  example_missing_explanation: "예시 답변 {n}: 효과 설명을 입력해 주세요.",
  example_missing_marks: "예시 답변 {n}: 사진에서 근거 위치를 하나 이상 표시해 주세요.",
  has_submissions: "학생 답이 있는 문항은 지울 수 없습니다. 대신 '숨기기'를 써 주세요.",
  invalid_image_type: "JPG, PNG, WEBP 사진만 올릴 수 있습니다.",
  image_too_large: "사진이 너무 큽니다. 더 작은 사진을 골라 주세요.",
  image_upload_failed: "사진을 올리지 못했습니다. 잠시 뒤 다시 시도해 주세요.",
  // 학생 화면
  invalid_login: "학번과 이름을 다시 확인해 주세요.",
  missing_no: "학번을 입력해 주세요.",
  missing_name: "이름을 입력해 주세요.",
  no_too_long: "학번은 20자까지 쓸 수 있습니다.",
  name_too_long: "이름은 20자까지 쓸 수 있습니다.",
  bank_empty: "선생님이 아직 문항을 준비하지 않았어요. 잠시 뒤 다시 시도해 주세요.",
  missing_concepts: "개념을 하나 이상 골라 주세요.",
  missing_marks: "그림에서 근거가 보이는 곳을 하나 이상 눌러 표시해 주세요.",
  missing_final: "의상 색을 바꿔 보고, 비교한 뒤 최종 선택을 해 주세요.",
  missing_effect: "효과를 한 문장으로 써 주세요.",
  invalid_concepts: "개념은 1~3개까지 고를 수 있습니다.",
  invalid_marks: "근거 표시를 다시 해 주세요.",
  invalid_stage_state: "의상 색을 다시 골라 주세요.",
  effect_too_long: "효과 설명은 300자까지 쓸 수 있습니다.",
  invalid_self_check: "세 항목을 모두 골라 주세요.",
  not_submitted: "먼저 답을 제출해 주세요.",
  invalid_character: "캐릭터를 다시 골라 주세요.",
};

/** 데이터베이스 오류 코드를 한국어 안내로 바꾼다. 'example_missing_marks:2' 같은 번호도 처리한다. */
export function messageFor(code: string): string {
  const [key, n] = code.split(":");
  const text = MESSAGES[key];
  if (!text) return "저장하지 못했습니다. 잠시 뒤 다시 시도해 주세요.";
  return text.replace("{n}", n ?? "");
}
