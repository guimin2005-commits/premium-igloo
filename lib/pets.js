// 📌 펫(2026-11-07 운영자 "업적과 펫 시스템을 개발할 차례" · 방식 "키우기") — 목록 · 성장 기준 · 계산 한 곳. 순수 JS(DB · React 의존 없음).
//    · 그림은 이전 디자인 그대로(public/pets/<키>.svg — 24칸, .claude/mockups/pets-anim.html 에서 그대로 뽑음). 운영자 "이전 디자인 어디다 가져다 버리고" — 새로 그리지 말 것.
//    · 자리는 프로필 카드 오른쪽 아래(2026-12-28 — app/components/PetPerch.js), 틈틈이 피드 쪽을 돌아다닌다(app/level/petRoam.js). 인벤토리 「펫」 탭에서 한 마리만 착용한다.
//    · 키우기: 착용한 동안 번 XP 만큼 자란다. XP 보너스도, 안 돌본다고 받는 벌칙도 없다. 다른 펫으로 바꿔도 자란 만큼은 펫마다 남는다.
//      재료 — UserXp.earnedXp: 봇 grantXp 가 채팅 · 음성 · 출석 · 아이템 효과로 번 XP 를 쌓는 늘기만 하는 값(xp 는 상점 · 강화에 쓰면 내려가서 못 쓴다).
//             지급 대기열(퀘스트 · 패스 · 업적 · 운영진 지급)은 세지 않는다 — 한 번에 큰 값이 들어와 펫이 건너뛰지 않게.
//             UserXp.petPick: 지금 낀 펫 · petBaseXp: 낀 순간의 earnedXp · petGrown: 펫마다 지난번까지 자란 값.
//    · 단계 기준(2026-11 실측 — 한 달에 번 XP 중앙값 32만 · 상위 25% 235만 · 상위 10% 740만)은 아래 PET_STAGES 한 곳뿐.
import { PETS_ON } from "./wip.js";

export const PET_NONE = "none";

export const PETS = [
  { v: "penguin", l: "아기 펭귄" },
  { v: "seal", l: "아기 물범" },
  { v: "fox", l: "북극여우" },
  { v: "bear", l: "아기 북극곰" },
];
export const PET_OF = Object.fromEntries(PETS.map((p) => [p.v, p]));
export const petsOf = (v) => (PET_OF[v] ? [v] : []);

// 그림 주소(모르는 키는 "") — 단계 그림은 원본을 바탕으로 시안 승인 뒤에 넣는다. 그 전까지는 모든 단계가 원본
export const petArtOf = (key) => (PET_OF[key] ? `/pets/${key}.svg` : "");

// 단계 — min: 자라기 시작하는 값(이 값 이상이면 그 단계)
export const PET_STAGES = [
  // 📌 이름은 숫자만 — 「아기 · 자람 · 다 자람」은 운영자 반려(2026-11-07)
  { n: 1, l: "1단계", min: 0 },
  { n: 2, l: "2단계", min: 500000 },
  { n: 3, l: "3단계", min: 5000000 },
];

const num = (v) => {
  const n = Math.floor(Number(v));
  return Number.isFinite(n) && n > 0 ? n : 0;
};

// 고른 펫 — 가진 것만(더 이상 없으면 "" — 카드에서 내려온다)
//    📌 PETS_ON(lib/wip — 본 사이트는 아직 꺼 둠) 이 false 면 늘 "" — 조회(xp/me · my-items)의 낀 펫이 비어 카드 위 펫이 안 뜬다
export function pickPet(pets, pick) {
  if (!PETS_ON) return "";
  const list = Array.isArray(pets) ? pets : [];
  return pick && pick !== PET_NONE && list.includes(pick) ? pick : "";
}

// 자란 값 — 지난번까지 + (지금 끼고 있으면) 낀 뒤로 번 XP
export function petGrowthOf(doc, key) {
  const saved = num(doc?.petGrown?.[key]);
  if (!key || doc?.petPick !== key) return saved;
  return saved + Math.max(0, num(doc?.earnedXp) - num(doc?.petBaseXp));
}

// 자란 값 → 단계 정보. pct: 이번 단계 안에서 다음 단계까지(0~100, 내림) · 마지막 단계는 next 0 · pct 100
export function petStageOf(growth) {
  const g = num(growth);
  let at = 0;
  for (let i = 0; i < PET_STAGES.length; i++) if (g >= PET_STAGES[i].min) at = i;
  const cur = PET_STAGES[at];
  const nx = PET_STAGES[at + 1];
  return {
    stage: cur.n,
    stageLabel: cur.l,
    growth: g,
    next: nx ? nx.min : 0,
    pct: nx ? Math.floor(((g - cur.min) / (nx.min - cur.min)) * 100) : 100,
  };
}

// 화면에 주는 모양 — 없는 펫이면 null
export function petInfoOf(doc, key) {
  if (!PET_OF[key]) return null;
  return { key, art: petArtOf(key), ...petStageOf(petGrowthOf(doc, key)) };
}

// 바꿔 끼울 때 쓸 값 — $set 그대로. 지금 끼던 펫의 자란 값을 남기고, 새 펫은 지금 earnedXp 부터 센다. next: 펫 키 또는 ""(해제)
export function petWearSet(doc, next) {
  const set = { petPick: next, petBaseXp: num(doc?.earnedXp) };
  const prev = doc?.petPick;
  if (prev && prev !== PET_NONE) set[`petGrown.${prev}`] = petGrowthOf(doc, prev);
  return set;
}
