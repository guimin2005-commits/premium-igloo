"use client";

// 📌 시즌/이벤트 방 머리 — 2026-12-23 승인 시안(.claude/mockups/admin-tidy/draft/2-홀리나이트.png). 가운데 단계(방 개요)를 없애고, 방 안 모든 화면의 머리를 하나로:
//    시즌/이벤트 › 이름 + 상태 · 기간 「수정」 · 공개 스위치 · ⋯ / 아래 탭 = 든 것(코인 · 시즌 패스 …) + 추가.
//    화면마다 있던 탭(설정 · 퀘스트 …)은 본문 첫 줄로 내려간다(ui.tsx AdminPage). 값을 받기 전에는 자리만 잡는다 — 이름 · 탭이 바뀌며 줄이 밀리지 않게
import { useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { ConfirmDialog, MoreMenu, PeriodText, Switch, hasUnsaved, useToast } from "./ui";
import { isPartPath, isRoomPart, partHref, partLabel, roomHref } from "@/lib/levelSessions";
import type { LevelSession } from "./useAdminRoom";
import { StateText, sessionStatus } from "./sessionBits";
import { AddPartSheet, BasicsSheet, usePublish, useSessionActions } from "./sessionSheets";

const TAB = "relative shrink-0 pb-3 text-[14px] font-bold whitespace-nowrap transition-colors outline-none focus-visible:underline";

export default function RoomHead({ room, pending }: { room: LevelSession | null; pending: boolean }) {
  const pathname = usePathname() || "";
  const router = useRouter();
  const { toast, toastEl } = useToast();
  const { busy, toggle, dialog } = usePublish(toast);
  const { removePart, removeSession } = useSessionActions(toast);
  const [edit, setEdit] = useState(false);
  const [add, setAdd] = useState(false);
  // 저장하지 않은 것이 있으면 먼저 묻는다 — 다른 탭으로 가거나 공개 · 기간을 바꾸면 화면을 다시 읽어 사라진다
  const [leave, setLeave] = useState<{ run: () => void } | null>(null);
  const guard = (run: () => void) => (hasUnsaved() ? setLeave({ run }) : run());

  const hide = pending || !room ? "invisible" : "";
  const isSeason = room?.kind === "season";
  const cur = room?.parts.find((p) => isPartPath(p.type, pathname)) || null;
  const st = room ? sessionStatus(room) : null;
  const openLocked = !!room && !isSeason && room.published;
  return (
    <>
      <div className={`flex flex-wrap items-center gap-x-4 gap-y-3 ${hide}`} aria-busy={pending || undefined}>
        <div className="min-w-0">
          <Link href="/admin/sessions" className="visible text-[12px] font-bold text-[#8a8a8a] hover:text-[#131313] hover:underline underline-offset-2 outline-none focus-visible:underline">시즌/이벤트</Link>
          <h1 className="mt-1 flex flex-wrap items-baseline gap-x-2.5 text-[22px] md:text-[24px] font-black tracking-tight leading-tight">
            {room?.title || "\u00a0"}
            {/* 날짜가 없으면 아래 기간 줄이 「기간 미정」을 말한다 — 두 번 쓰지 않는다 */}
            {st && !!room?.start && <StateText status={st} className="!text-[13px] tracking-normal" />}
          </h1>
          <p className="mt-1.5 flex flex-wrap items-center gap-x-2.5 min-h-6">
            {room && <PeriodText from={room.start} until={room.end || null} open={!room.end} />}
            <button type="button" onClick={() => guard(() => setEdit(true))} className="h-6 text-[12px] font-extrabold text-[#5a5a5a] underline underline-offset-[3px] hover:text-[#131313] outline-none focus-visible:text-[#131313]">수정</button>
          </p>
        </div>
        {room && (
          <span className="ml-auto inline-flex items-center gap-2.5">
            {!isSeason && (
              <>
                <span className="text-[13px] font-extrabold text-[#5a5a5a]">공개</span>
                <Switch on={room.published} onChange={() => guard(() => toggle(room))} disabled={busy === room.key} label={`${room.title} 공개`} />
              </>
            )}
            <MoreMenu
              label="더 보기"
              align="end"
              width={230}
              items={[
                ...(cur
                  ? [{
                      key: "rm",
                      label: `${partLabel(cur)} 빼기`,
                      disabled: openLocked,
                      hint: openLocked ? "비공개일 때만" : undefined,
                      onSelect: () => guard(async () => {
                        const next = await removePart(room, cur.type, partLabel(cur));
                        if (next) router.push(roomHref(next));
                      }),
                    }]
                  : []),
                {
                  key: "del",
                  label: "지우기",
                  danger: true,
                  disabled: room.parts.length > 0,
                  hint: room.parts.length > 0 ? "비어 있을 때만" : undefined,
                  onSelect: async () => { if (await removeSession(room)) router.push("/admin/sessions"); },
                },
              ]}
            />
          </span>
        )}
      </div>
      <nav aria-label="들어 있는 것" className={`mt-4 -mb-px flex gap-5 md:gap-6 overflow-x-auto no-bar ${hide}`}>
        {room?.parts.map((p) => {
          const active = isPartPath(p.type, pathname);
          return (
            <Link
              key={p.type}
              href={partHref(room, p)}
              onClick={(e) => {
                if (e.defaultPrevented || e.metaKey || e.ctrlKey || e.shiftKey || !hasUnsaved()) return;
                e.preventDefault();
                setLeave({ run: () => router.push(partHref(room, p)) });
              }}
              className={`${TAB} ${active ? "text-[#131313]" : "text-[#5a5a5a] hover:text-[#131313]"}`}
              aria-current={active ? "page" : undefined}
            >
              {partLabel(p)}
              {/* 상품은 상점 관리로 나간다 */}
              {!isRoomPart(p) && <span aria-label="다른 화면" className="ml-1 text-[11px] text-[#a3a3a3]">↗</span>}
              {active && <span className="absolute left-0 right-0 bottom-0 h-[2px] bg-[#e91e3f]" />}
            </Link>
          );
        })}
        <button type="button" onClick={() => guard(() => setAdd(true))} className={`${TAB} text-[#8a8a8a] hover:text-[#131313]`}>＋ 추가</button>
      </nav>
      {room && edit && <BasicsSheet session={room} onClose={() => setEdit(false)} toast={toast} />}
      {room && add && (
        <AddPartSheet
          session={room}
          onClose={() => setAdd(false)}
          toast={toast}
          onAdded={(s, type) => {
            const p = s.parts.find((x) => x.type === type);
            if (p && isRoomPart(p)) router.push(partHref(s, p));
          }}
        />
      )}
      <ConfirmDialog
        open={!!leave}
        title="저장하지 않은 내용이 있습니다"
        body="계속하면 고친 내용이 사라집니다."
        confirmLabel="계속"
        onCancel={() => setLeave(null)}
        onConfirm={() => { const run = leave?.run; setLeave(null); run?.(); }}
      />
      {dialog}
      {toastEl}
    </>
  );
}
