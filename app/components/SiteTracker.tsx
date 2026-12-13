"use client";

// 📌 2026-12-13 방문 · 글 조회 기록 보내기(운영자 "둘 다 모으는데 나만 볼 수 있게") — 화면에는 아무것도 그리지 않는다.
//    · 방문: 브라우저 세션마다 하루 한 번(sessionStorage "ig:visit")
//    · 글 조회: 글 상세 주소(/notice · /event · /recruit · /tournament · /supporters/notice + /<글 ID>)를 열 때 세션마다 글 하나에 한 번
//    받는 곳 app/api/track(관리자 · 봇 제외, 본 도메인 밖은 통계에서 뺌), 보는 곳 관리 › 통계 › 방문
import { useEffect } from "react";
import { usePathname } from "next/navigation";

const POST_PATH = /^\/(?:notice|event|recruit|tournament|supporters\/notice)\/([0-9a-f]{24})\/?$/i;
const KST = 9 * 60 * 60 * 1000;

function anonId() {
  try {
    let id = localStorage.getItem("ig:vid");
    if (!id) {
      id = typeof crypto !== "undefined" && crypto.randomUUID ? crypto.randomUUID() : `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 12)}`;
      localStorage.setItem("ig:vid", id);
    }
    return id;
  } catch {
    return "";
  }
}

// 세션 저장소에 한 번만 — 처음이면 true(저장소를 못 쓰는 브라우저는 매번 true)
function firstTime(key: string) {
  try {
    if (sessionStorage.getItem(key)) return false;
    sessionStorage.setItem(key, "1");
  } catch {}
  return true;
}

export default function SiteTracker() {
  const pathname = usePathname() || "";
  useEffect(() => {
    if (pathname.startsWith("/admin")) return;
    const day = new Date(Date.now() + KST).toISOString().slice(0, 10);
    const v = firstTime(`ig:visit:${day}`);
    const m = POST_PATH.exec(pathname);
    const post = m && firstTime(`ig:view:${m[1]}`) ? m[1] : "";
    if (!v && !post) return;
    const body = JSON.stringify({ a: anonId(), ...(v ? { v: true } : {}), ...(post ? { post } : {}) });
    fetch("/api/track", { method: "POST", headers: { "Content-Type": "application/json" }, body, keepalive: true }).catch(() => {});
  }, [pathname]);
  return null;
}
