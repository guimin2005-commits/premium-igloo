"use client";

import { FRAME_OF } from "@/lib/itemEffects";

// 📌 아바타 테두리 — 사진 위에 겹쳐 그리는 티어 테두리(public/avatar-borders/<키>.svg, scripts/gen-avatar-frames.mjs 가 그림)
//    · 할로윈 · A New World · 이벤트 꾸미기 테두리(hwf_* · nwf_* · evf_*, scripts/gen-deco-frames.mjs — 같은 자리 규칙, 사진 뒤 층은 그림 안에서 사진 원 밖으로만 잘라 둠).
//    그림은 128칸 정사각형, 가운데 구멍 지름 48칸 → 사진 지름(px)의 128/48 배로 사진 가운데에 둔다.
//    overlap: 구멍을 사진보다 살짝 작게(기본 0.92) — 테두리 안쪽 외곽선이 사진 가장자리에 걸쳐 틈이 보이지 않게.
//    부모는 position: relative(사진과 같은 가운데)여야 한다. 누르기 · 스크린리더에는 없는 장식
export const FRAME_GRID = 128;
export const FRAME_HOLE = 48;
export const frameSizeOf = (px, overlap = 0.92) => Math.round((px * overlap * FRAME_GRID) / FRAME_HOLE);

// 📌 그림이 가운데에서 뻗는 거리(칸, 128칸 기준) [위, 아래, 옆, 옆(테두리 몸만 — 반짝이 · 빛무리 빼고)]. 그림(scripts/gen-avatar-frames.mjs)을 고치면 다시 잰다(실행하면 끝에 찍힌다)
//    할로윈(hwf_*) · A New World(nwf_*) 꾸미기 테두리는 scripts/gen-deco-frames.mjs 가 찍는 DECO_FRAME_REACH(같은 128칸 판 단위 — 그림 칸은 시안 그대로라 판 칸과 크기가 다르지만 잴 때 바꿔 둔다)
export const FRAME_REACH = {
  // 2026-11-15 등급 테(사진을 두르는 얇은 테) · 흩어진 반짝이 뺌 — 위는 테까지만
  bronze: [30, 34, 30, 30], silver: [30, 35, 31, 31], gold: [30, 35, 32, 32], platinum: [30, 37, 32, 32], diamond: [31, 37, 33, 33],
  master: [30, 35, 34, 34], grandmaster: [31, 38, 34, 34], challenger: [31, 41, 35, 35], igloo: [31, 39, 38, 38], // 2026-12-25 빛무리 뺌
  hwf_pumpkin: [46, 32, 37, 37], hwf_crystal: [36, 41, 29, 29], hwf_ghost: [50, 42, 38, 38], hwf_candy: [46, 43, 41, 41], hwf_mummy: [34, 40, 38, 38],
  hwf_window: [49, 32, 36, 36], hwf_blackcat: [35, 33, 24, 24],
  // 2026-10-11 카드 짝 테두리 6종(운영자 "다 넣어") — scripts/gen-deco-frames.mjs 가 잰 값(DECO_FRAME_REACH)
  hwf_patch: [29, 34, 31, 31], hwf_party: [26, 32, 29, 29], hwf_witch: [37, 31, 37, 37], hwf_shop: [26, 29, 31, 31], hwf_grave: [28, 30, 35, 35], nwf_world: [21, 28, 34, 34],
  nwf_chart: [31, 30, 34, 34], nwf_airship: [31, 30, 32, 32],
  // 할로윈 「유령 펭귄의 초대」 이벤트 프로필 테두리(2026-10) — scripts/gen-deco-frames.mjs 가 잰 값
  evf_ghost: [38, 36, 37, 37],
  // 📌 친구 초대 「네잎클로버 덩굴」 프로필 테두리(2026-10-25) — scripts/gen-deco-frames.mjs 가 잰 값(위는 비움 · 나비는 재지 않음)
  evf_clover: [11, 35, 43, 43],
  // 📌 서버 부스터 「부스트 오라 & 깃털 궤도」 프로필 테두리(2026-10-25) — scripts/gen-deco-frames.mjs 가 잰 값(궤도 그림은 모든 장을 잰다)
  bsf_aura: [36, 37, 37, 37],
  // 📌 방구석 심야 괴담회 관람 「녹화 중」 프로필 테두리(2026-10-31) — scripts/gen-deco-frames.mjs 가 잰 값(뷰파인더 모서리까지)
  evf_rec: [36, 36, 36, 36],
  // 📌 시즌 3 일식 프로필 테두리(2026-11-07) — scripts/gen-deco-frames.mjs 가 잰 값. 「마지막 섬광」은 위 오른쪽 빛 갈래까지 · 「일곱 개의 달」은 궤도 호까지
  ecf_glint: [33, 28, 40, 40], ecf_moons: [38, 28, 39, 39], ecf_ring: [29, 28, 41, 30], ecf_crystal: [41, 41, 43, 30], ecf_voyage: [38, 46, 41, 34], ecf_meteor: [41, 40, 38, 30], ecf_sunrise: [38, 33, 40, 30], // 넷째 값 — 이름 쪽(오른쪽)은 고리 끝 · 작은 파편뿐이라 이름 칸을 밀지 않는다(밀면 폰에서 「상위 %」 알약이 카드 테두리 결정에 닿았다)
  // 📌 2026-12-17 크리스마스 — scripts/gen-deco-frames.mjs 가 잰 값. 넷째 값은 이름 쪽(오른쪽) 몸만: 종소리는 고리 · 썰매는 초승달까지(별 빼고)
  xmf_bells: [37, 37, 44, 30], xmf_sleigh: [41, 38, 42, 37],
  xmf_hat: [50, 36, 47, 32], // 2026-12-25 산타 모자 — 넷째 값은 이름 쪽 허리띠 고리 · 챙 끝까지(반짝이 빼고)
  // 📌 2026-12-25 상점 테마 「신화의 새해」 — scripts/gen-deco-frames.mjs 가 잰 값. 넷째 값은 이름 쪽(오른쪽) 고리 몸만(비늘 · 깃 끝은 이름 칸을 밀지 않는다)
  myf_gold: [38, 41, 41, 30], myf_aurora: [45, 41, 44, 30], myf_ice: [45, 41, 39, 30], myf_crimson: [42, 41, 45, 30],
  // 📌 2026-12-30 랭커 전용 「고리를 문 사자」 — scripts/gen-deco-frames.mjs 가 잰 값. 넷째 값은 이름 쪽(오른쪽) 고리 몸만
  lionf_gold: [32, 46, 35, 30], lionf_silver: [32, 46, 35, 30], lionf_bronze: [32, 46, 35, 30],
};

// 📌 테두리를 낀 사람만 사진 칸에 더할 여백(px) — 카드 모서리에 잘리거나 옆 이름 · 칩에 닿지 않게(2026-10-06 "닉네임이나 표기 되는 걸 조금 수정").
//    box: 사진을 감싼 칸(진행 링) 지름, pad: 카드 안쪽 여백, gap: 옆 글자 칸까지 간격. 테두리가 없거나 작으면 undefined → 자리 그대로
//    카드 가장자리 쪽(위 · 왼쪽)은 반짝이까지 들게, 옆 글자 쪽(오른쪽)은 테두리 몸만 — 반짝이는 글자 칸에 살짝 걸쳐도 된다(2026-10-10 이글루만 칩이 3줄로 밀리던 것)
export function frameRoom(frame, px, { box, pad, gap }, overlap = 0.92) {
  const r = FRAME_REACH[frame];
  if (!r || !(px > 0)) return undefined;
  const k = frameSizeOf(px, overlap) / FRAME_GRID;
  const half = box / 2;
  const up = r[0] * k, side = r[2] * k, core = (r[3] ?? r[2]) * k;
  const room = {
    marginTop: Math.max(0, Math.ceil(up - half - pad + 2)),
    marginLeft: Math.max(0, Math.ceil(side - half - pad + 2)),
    marginRight: Math.max(0, Math.ceil(core - half - gap + 4)),
  };
  return room.marginTop || room.marginLeft || room.marginRight ? room : undefined;
}

// 📌 움직이는 테두리(2026-12-25 상점 두 세트) — 움직임 그림 <키>.webp, 움직임 줄이기면 멈춘 <키>.svg. 원본 .claude/mockups/season-stage/_port_corona.mjs
const LIVE_FRAMES = new Set(["ecf_moons", "ecf_sunrise", "ecf_voyage", "myf_gold", "myf_aurora", "myf_ice", "myf_crimson", "xmf_hat"]);

/** @param {{ frame?: string, px: number, overlap?: number, className?: string, style?: import("react").CSSProperties }} props */
export default function AvatarFrame({ frame, px, overlap = 0.92, className = "", style }) {
  if (!frame || !FRAME_OF[frame] || !(px > 0)) return null;
  const size = frameSizeOf(px, overlap);
  const live = LIVE_FRAMES.has(frame);
  const img = (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={`/avatar-borders/${frame}.${live ? "webp" : "svg"}`}
      alt=""
      aria-hidden
      draggable={false}
      width={size}
      height={size}
      className={`pointer-events-none select-none absolute left-1/2 top-1/2 max-w-none ${className}`}
      style={{ width: size, height: size, transform: "translate(-50%, -50%)", ...style }}
    />
  );
  return live ? <picture><source media="(prefers-reduced-motion: reduce)" srcSet={`/avatar-borders/${frame}.svg`} />{img}</picture> : img;
}
