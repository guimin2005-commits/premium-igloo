"use client";

// 📌 세션 › 시즌 방 「배너」 — 2026-12-05 운영자 "세션에 넣어". 방의 시즌 번호로 그림 표(lib/seasonBanners.js)를 보여 준다.
//    그림을 올리는 기능은 없다(public 파일) — 여기서는 보기와 내려받기만. 공지 · 디코 판은 내려받아 직접 올린다
import { Suspense } from "react";
import { useSearchParams } from "next/navigation";
import { AdminPage, EmptyRow, Panel, FieldRow, useAdminGuard } from "../ui";
import { useSessionStore } from "../useAdminRoom";
import { roomKeyOf } from "@/lib/levelSessions";
import { SEASON_BANNER_SLOTS, seasonBanner } from "@/lib/seasonBanners";

// 줄마다 미리보기 최대 폭(px) — 크기 차이가 보이게 PC 가 가장 넓다
const PREVIEW_W: Record<string, number> = { pc: 640, m: 360, notice: 440, discord: 400 };

export default function Page() {
  return (
    <Suspense fallback={null}>
      <AdminSeasonBannerPage />
    </Suspense>
  );
}

function AdminSeasonBannerPage() {
  const { gate } = useAdminGuard();
  const sp = useSearchParams();
  const { sessions } = useSessionStore();
  const key = roomKeyOf("/admin/season-banner", sp.get("session"));
  const room = sessions.find((s) => s.key === key) || null;
  const seasonNo = room?.kind === "season" ? room.season : 0;
  const banner = seasonBanner(seasonNo);

  if (gate) return gate;
  return (
    <AdminPage section="SYSTEM : LEVEL" title="배너">
      {!room ? (
        <p className="py-20 text-center text-[13px] text-[#8a8a8a]">불러오는 중…</p>
      ) : !banner ? (
        <EmptyRow>비어 있습니다.</EmptyRow>
      ) : (
        <Panel flush>
          {SEASON_BANNER_SLOTS.map((slot) => {
            const src = (banner as Record<string, string | undefined>)[slot.k];
            const file = src ? src.split("/").pop() : "";
            return (
              <FieldRow key={slot.k} label={slot.label} top>
                {src ? (
                  <div className="flex flex-col items-start">
                    <a href={src} target="_blank" rel="noreferrer" className="block w-full rounded-lg overflow-hidden outline-none focus-visible:ring-2 focus-visible:ring-[#131313]/20" style={{ maxWidth: PREVIEW_W[slot.k] || 400 }}>
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img src={src} alt={`${slot.label} 배너`} width={slot.w} height={slot.h} className="block w-full h-auto [image-rendering:pixelated] bg-[#0a0812]" />
                    </a>
                    <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1">
                      <span className="text-[12px] font-bold text-[#5a5a5a] tabular-nums">{slot.w} × {slot.h}</span>
                      <span className="text-[12px] font-bold text-[#8a8a8a] break-keep">{slot.where}</span>
                      <a
                        href={src}
                        download={file}
                        className="inline-flex items-center h-8 px-3.5 rounded-full border border-[#d4d4d4] text-[12px] font-bold text-[#131313] hover:border-[#131313] transition-colors outline-none focus-visible:ring-2 focus-visible:ring-[#131313]/20"
                      >
                        내려받기
                      </a>
                    </div>
                  </div>
                ) : (
                  <span className="text-[13px] font-bold text-[#a3a3a3]">없음</span>
                )}
              </FieldRow>
            );
          })}
        </Panel>
      )}
    </AdminPage>
  );
}
