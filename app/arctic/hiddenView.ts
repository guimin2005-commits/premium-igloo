"use client";

import { useSyncExternalStore } from "react";
import { inSaleWindow, inBannerWindow } from "@/lib/saleWindow";

// 📌 ARCTIC 「숨김 상품 보기」 (2026-11-14 운영자 "관리자 시점에서 숨김 처리한 상품, 배너가 보이는데 기본은 안 보이게 · 버튼 누르면 보이게")
//    관리자로 보는 중이어도 기본은 손님과 같은 목록(켜진 상품 · 켜진 배너만). 계정 메뉴 「관리 도구」 스위치를 켜면 숨김 · 판매 종료 상품과 숨김 배너까지.
//    관리자는 그대로 ?all=1 로 받아 두고 화면에서만 거른다 — 켜고 끄면 다시 받지 않고 그 자리에서 바뀐다.
//    탭을 닫으면 꺼진다(sessionStorage) — 기본은 늘 숨김
const KEY = "igloo:arctic-show-hidden";
const subs = new Set<() => void>();
let cur: boolean | null = null;

const read = () => {
  if (cur === null) {
    try { cur = sessionStorage.getItem(KEY) === "1"; } catch { cur = false; }
  }
  return cur;
};
const subscribe = (cb: () => void) => { subs.add(cb); return () => { subs.delete(cb); }; };
const serverOff = () => false;

export function setShowHidden(on: boolean) {
  cur = on;
  try { if (on) sessionStorage.setItem(KEY, "1"); else sessionStorage.removeItem(KEY); } catch {}
  subs.forEach((cb) => cb());
}

// 스위치 값(관리자인지는 보지 않는다 — 쓰는 쪽이 useAdminView().admin 과 함께 본다)
export const useShowHidden = () => useSyncExternalStore(subscribe, read, serverOff);

// 손님에게도 보이는 상품인가 — 서버 손님 목록(app/api/shop/items: active true · 판매 기간 안)과 같은 판정
export const itemShownToUser = (it: any) => !!it?.active && inSaleWindow(it);
// 손님에게도 보이는 배너인가 — 서버 손님 목록(app/api/shop/banners: active true · 노출 기간 안)과 같은 판정
export const bannerShownToUser = (b: any) => !!b?.active && inBannerWindow(b);
