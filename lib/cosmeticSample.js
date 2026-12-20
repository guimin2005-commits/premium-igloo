// 📌 꾸미기 미리보기의 예시 사람 — 로그인하지 않았을 때 상품 상세의 적용 모습(app/arctic/CosmeticPreview.tsx)과
//    디스코드 카드 미리보기(app/api/shop/skin-card)가 같은 값을 쓴다(두 그림이 서로 다른 사람처럼 보이지 않게).
//    progress: 다음 레벨까지 진행률 0~1. rank · total 은 lib/botCards.js sampleCardData(cmdLevel) 와 같은 값
export const COSMETIC_SAMPLE = {
  name: "닉네임", // 사진은 사람 모양 기본 프로필 public/avatar-default.png(2026-10-31 — 예전엔 로고 펭귄 · 이름 「펭귄」)
  level: 238,
  progress: 0.38,
  rank: 12,
  total: 1284,
  attendCount: 42,
  voiceSeconds: 38 * 3600,
  attendStreak: 12, // 연속 출석 — 카드 아래 세 칸(2026-12-20)
  // 오늘 획득(XP) — 적용 미리보기 프로필 카드의 「오늘 획득」 칸(레벨 페이지 카드와 같은 네 칸)
  today: 12400,
};
