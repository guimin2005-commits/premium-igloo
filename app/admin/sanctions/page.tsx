"use client";

// 📌 2026-12-24 관리 › 운영 › 제재(운영자 「이대로 만들기」 — 시안 .claude/mockups/admin-tidy/draft-sanction).
//    제재 · 잠수(제재 중 · 잠수 이동 · 이상 활동), 음성채널 「제재」, 서포터즈 「제재」, 유저 조회의 제재 창에 흩어져 있던 것을 한 곳으로.
//      제재 — 기록 한 벌(models/Sanction.js · 판정 lib/sanctions.js) · 잠수 — 의심 점수와 잠수 이동을 한 표로
//      「제재하기」 창은 유저 조회와 같은 것(./SanctionSheet)
//    주소: ?tab=afk(&period= · &sort=). 옛 ?tab=moved · logs · activity 도 잠수로 연다(/admin/activity 는 next.config 가 여기로)
import { useCallback, useState } from "react";
import { useSearchParams } from "next/navigation";
import { AdminPage, AdminTabs, Btn, sfxTick, useAdminGuard, useToast } from "../ui";
import AfkTab from "./AfkTab";
import SanctionSheet from "./SanctionSheet";
import SanctionTab from "./SanctionTab";
import type { Who } from "./bits";

const TABS = [{ id: "list", short: "제재" }, { id: "afk", short: "잠수" }];
const AFK = ["afk", "moved", "logs", "activity"];

export default function SanctionsPage() {
  const { isAdmin, gate } = useAdminGuard();
  const { toast, toastEl } = useToast();
  const tab = AFK.includes(useSearchParams().get("tab") || "") ? "afk" : "list";
  const [sheet, setSheet] = useState<{ who?: Who } | null>(null);
  const [turn, setTurn] = useState(0); // 새로 걸거나 풀 때마다 오른다 — 목록이 다시 읽는다
  const done = useCallback(() => setTurn((n) => n + 1), []);
  const go = (id: string) => {
    if (id === tab) return;
    sfxTick();
    window.history.replaceState(null, "", id === "afk" ? "/admin/sanctions?tab=afk" : "/admin/sanctions");
  };
  const open = (who?: Who) => { sfxTick(); setSheet({ who }); };

  if (gate || !isAdmin) return gate;
  return (
    <AdminPage section="운영" title="제재" tabs={<AdminTabs tabs={TABS} current={tab} onSelect={go} />}
      actions={<span className="hidden md:inline-flex"><Btn onClick={() => open()}>제재하기</Btn></span>}>
      {tab === "list" ? <SanctionTab turn={turn} toast={toast} /> : <AfkTab turn={turn} toast={toast} onSanction={open} />}
      <button type="button" onClick={() => open()}
        className="md:hidden fixed right-4 bottom-[96px] z-30 h-12 px-5 rounded-full bg-[#131313] text-white text-[14px] font-black shadow-[0_18px_44px_-14px_rgba(0,0,0,0.26)] active:scale-95 transition-transform">＋ 제재</button>
      {sheet && <SanctionSheet key={sheet.who?.userId || "new"} fixed={sheet.who} toast={toast} onClose={() => setSheet(null)} onDone={done} />}
      {toastEl}
    </AdminPage>
  );
}
