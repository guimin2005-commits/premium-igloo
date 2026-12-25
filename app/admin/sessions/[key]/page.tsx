"use client";

// 📌 방 주소(/admin/sessions/<키>) — 2026-12-23 가운데 단계(방 개요)를 없앴다: 든 것이 있으면 첫 화면으로 바로 넘기고, 비어 있으면 여기서 넣는다.
//    이름 · 기간 · 공개 · 추가는 전부 머리(app/admin/RoomHead.tsx)에 있다. 규칙은 lib/levelSessions.js
import { use, useEffect } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { AdminPage, EmptyRow, useAdminGuard } from "../../ui";
import { roomHref } from "@/lib/levelSessions";
import { useSessionStore } from "../../useAdminRoom";

export default function AdminSessionRoomPage({ params }: { params: Promise<{ key: string }> }) {
  const { key: rawKey } = use(params);
  const key = decodeURIComponent(rawKey);
  const { gate } = useAdminGuard();
  const router = useRouter();
  const { sessions, settled } = useSessionStore();
  const session = sessions.find((s) => s.key === key) || null;
  const here = `/admin/sessions/${encodeURIComponent(key)}`;
  const to = settled && session ? roomHref(session) : "";
  const moving = !!to && to !== here;
  useEffect(() => { if (moving) router.replace(to); }, [moving, to, router]);

  if (gate) return gate;
  return (
    <AdminPage section="SYSTEM : LEVEL" title={settled && !session ? "찾을 수 없습니다" : ""}>
      {settled && !session ? (
        <EmptyRow><Link href="/admin/sessions" className="font-bold underline underline-offset-2">시즌/이벤트 목록</Link></EmptyRow>
      ) : settled && !moving ? (
        <EmptyRow>위 「＋ 추가」로 넣어 주십시오.</EmptyRow>
      ) : null}
    </AdminPage>
  );
}
