"use client";

// 📌 세션(방) 목록 한 벌 — 화면 이름은 「시즌/이벤트」(2026-12-23). 왼쪽 메뉴 · 화면 머리(RoomHead) · 목록이 같이 쓴다. 규칙은 lib/levelSessions.js.
//    처음에는 코드 기본 방을 들고 있다가 서버에서 한 번 받는다(settled — 받았거나 실패). 받기 전 값은 이름 · 공개가 다를 수 있어 머리는 자리만 잡아 둔다.
import { useEffect, useSyncExternalStore } from "react";
import { usePathname, useSearchParams } from "next/navigation";
import { isPartPath, mergeSessions, roomKeyOf } from "@/lib/levelSessions";

export type LevelPart = { type: string; ref?: string; label?: string; note?: string };
// published: 이벤트 세션 공개(시즌은 늘 true) · season: 시즌 세션의 시즌 번호(이벤트는 0) — lib/levelSessions.js mergeSessions
export type LevelSession = { key: string; kind: string; title: string; start: string; end: string; parts: LevelPart[]; builtin: boolean; published: boolean; season: number };
export type CopySource = { key: string; title: string };
export type CopySources = { eventPass: CopySource[]; goedam: CopySource[] };
export type PartSummary = Record<string, string>;
type Store = { sessions: LevelSession[]; sources: CopySources; summaries: Record<string, PartSummary>; loaded: boolean; settled: boolean };

let store: Store = { sessions: mergeSessions([]) as unknown as LevelSession[], sources: { eventPass: [], goedam: [] }, summaries: {}, loaded: false, settled: false };
let inflight: Promise<void> | null = null;
const subs = new Set<() => void>();
const subscribe = (fn: () => void) => {
  subs.add(fn);
  return () => { subs.delete(fn); };
};
const snapshot = () => store;
const put = (next: Partial<Store>) => {
  store = { ...store, ...next };
  subs.forEach((fn) => fn());
};

export function loadSessionStore(force = false): Promise<void> {
  // 이미 읽는 중인데 다시 읽으라면(저장 직후) 끝난 뒤 한 번 더 — 옛 값을 새 값으로 여기지 않게
  if (inflight) return force ? inflight.then(() => loadSessionStore(true)) : inflight;
  if (store.loaded && !force) return Promise.resolve();
  inflight = fetch("/api/admin/sessions", { cache: "no-store" })
    .then((r) => r.json())
    .then((d) => {
      if (!d?.success || !Array.isArray(d.data)) return put({ settled: true });
      put({ sessions: d.data, sources: d.sources || store.sources, summaries: d.summaries || {}, loaded: true, settled: true });
    })
    .catch(() => put({ settled: true }))
    .finally(() => { inflight = null; });
  return inflight;
}
// 저장 응답 하나를 바로 끼운다 — 목록을 다시 받기 전에 화면이 먼저 맞는다(새 세션은 목록을 다시 읽는다)
export function putSession(session: LevelSession, summary?: PartSummary) {
  put({
    sessions: store.sessions.map((s) => (s.key === session.key ? session : s)),
    summaries: summary ? { ...store.summaries, [session.key]: summary } : store.summaries,
  });
}

export function useSessionStore(): Store {
  const s = useSyncExternalStore(subscribe, snapshot, snapshot);
  useEffect(() => { void loadSessionStore(); }, []);
  return s;
}

// 지금 주소가 들어가 있는 방 — 방 밖이면 room null. 옛 주소로 열어도 그 부품이 든 방이면 그 방으로.
//    pending: 방 주소인데 아직 서버 값을 못 받았다(머리는 자리만)
export function useRoomState(): { room: LevelSession | null; pending: boolean } {
  const pathname = usePathname() || "";
  const sessionParam = useSearchParams().get("session");
  const key = roomKeyOf(pathname, sessionParam);
  const s = useSyncExternalStore(subscribe, snapshot, snapshot);
  useEffect(() => { if (key) void loadSessionStore(); }, [key]);
  if (!key) return { room: null, pending: false };
  const found = s.sessions.find((x) => x.key === key) || null;
  const room = found && (pathname.startsWith("/admin/sessions/") || found.parts.some((p) => isPartPath(p.type, pathname))) ? found : null;
  return { room, pending: !s.settled };
}
export const useAdminRoom = (): LevelSession | null => useRoomState().room;
