"use client";

// 📌 세션(방) 목록 한 벌 — 왼쪽 메뉴 · 화면 머리 · 세션 화면이 같이 쓴다. 규칙은 lib/levelSessions.js.
//    처음에는 코드 기본 방을 바로 보여 주고(메뉴가 깜빡이지 않게), 방에 들어갔을 때 한 번만 서버에서 받는다.
import { useEffect, useSyncExternalStore } from "react";
import { usePathname, useSearchParams } from "next/navigation";
import { isPartPath, mergeSessions, roomKeyOf } from "@/lib/levelSessions";

export type LevelPart = { type: string; ref?: string; label?: string; note?: string };
// published: 이벤트 세션 공개(시즌은 늘 true) · season: 시즌 세션의 시즌 번호(이벤트는 0) — lib/levelSessions.js mergeSessions
export type LevelSession = { key: string; kind: string; title: string; start: string; end: string; parts: LevelPart[]; builtin: boolean; published: boolean; season: number };
export type CopySource = { key: string; title: string };
export type CopySources = { eventPass: CopySource[]; goedam: CopySource[] };
type Store = { sessions: LevelSession[]; sources: CopySources; loaded: boolean };

let store: Store = { sessions: mergeSessions([]) as unknown as LevelSession[], sources: { eventPass: [], goedam: [] }, loaded: false };
let inflight: Promise<void> | null = null;
const subs = new Set<() => void>();
const subscribe = (fn: () => void) => {
  subs.add(fn);
  return () => { subs.delete(fn); };
};
const snapshot = () => store;

export function loadSessionStore(force = false): Promise<void> {
  if (inflight) return inflight;
  if (store.loaded && !force) return Promise.resolve();
  inflight = fetch("/api/admin/sessions", { cache: "no-store" })
    .then((r) => r.json())
    .then((d) => {
      if (!d?.success || !Array.isArray(d.data)) return;
      store = { sessions: d.data, sources: d.sources || store.sources, loaded: true };
      subs.forEach((fn) => fn());
    })
    .catch(() => {})
    .finally(() => { inflight = null; });
  return inflight;
}

export function useSessionStore(): Store {
  const s = useSyncExternalStore(subscribe, snapshot, snapshot);
  useEffect(() => { void loadSessionStore(); }, []);
  return s;
}

// 지금 주소가 들어가 있는 방 — 방 밖이면 null. 옛 주소로 열어도 그 부품이 든 방이면 그 방 메뉴로
export function useAdminRoom(): LevelSession | null {
  const pathname = usePathname() || "";
  const sessionParam = useSearchParams().get("session");
  const key = roomKeyOf(pathname, sessionParam);
  const s = useSyncExternalStore(subscribe, snapshot, snapshot);
  useEffect(() => { if (key) void loadSessionStore(); }, [key]);
  if (!key) return null;
  const room = s.sessions.find((x) => x.key === key) || null;
  if (!room) return null;
  if (pathname.startsWith("/admin/sessions/") || room.parts.some((p) => isPartPath(p.type, pathname))) return room;
  return null;
}

// 📌 2026-11-14 개편 5단계 — 세션 안에서도 왼쪽 메뉴는 그대로(「세션」 칸에 불), 화면 머리에 경로 줄. 방 밖이면 null
//    세션 개요: 세션 › (제목) · 부품 화면: 세션 › 세션 이름 › (제목)
export type Crumb = { label: string; href: string };
export function useRoomCrumbs(): Crumb[] | null {
  const pathname = usePathname() || "";
  const room = useAdminRoom();
  const top = { label: "세션", href: "/admin/sessions" };
  if (pathname.startsWith("/admin/sessions/")) return [top];
  if (room) return [top, { label: room.title, href: `/admin/sessions/${encodeURIComponent(room.key)}` }];
  return null;
}
