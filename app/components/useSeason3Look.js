"use client";

// 📌 2026-12-25 시즌 3 부터 여는 새 화면 스위치 — 운영자 "인벤 · 패스 · 강화 · 업적 바뀐 거는 시즌 3때 공개하고 싶어 · 출석도".
//    본 사이트는 2027-01-01 0시(KST, lib/season 시즌 3 시작)에 저절로 새 화면으로 바뀐다. 그 전까지는 예전 화면. 열어 둔 화면도 그 시각에 바뀐다.
//    테스트 사이트(이 PC 빌드)는 늘 새 화면 — 본 사이트처럼 보려면 LIVE_CHECK=1 로 빌드(lib/wip SEASON3_LOOK).
//    · 인벤토리 — ./InventoryGate(예전 InventoryOld) · 강화 — level/page.js(예전 EnhanceModal) · 업적 — level/page.js(예전 AchievementsOld)
//    · 랭킹 「출석」 탭 · 대시보드 TOP 10 「출석」 — level/page.js. 시즌 패스는 따로 시즌 번호로 갈린다(level/page.js NEW_PASS_FROM)
import { useLayoutEffect, useState } from "react";
import { seasonByNumber, seasonStartMs } from "@/lib/season";
import { SEASON3_LOOK } from "@/lib/wip";

const FROM = seasonStartMs(seasonByNumber(3));
const MAX_WAIT = 2 ** 31 - 1; // setTimeout 한도(약 24일)

/** true 새 화면 · false 예전 화면 · null 아직 모름(첫 그림 — 창은 그리지 않는다) */
export function useSeason3Look() {
  const [on, setOn] = useState(SEASON3_LOOK ? true : null);
  useLayoutEffect(() => {
    if (SEASON3_LOOK) return undefined;
    const left = FROM - Date.now();
    setOn(left <= 0);
    if (left <= 0 || left > MAX_WAIT) return undefined;
    const id = setTimeout(() => setOn(true), left);
    return () => clearTimeout(id);
  }, []);
  return on;
}
