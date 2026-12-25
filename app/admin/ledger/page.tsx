"use client";

// 📌 2026-12-24 관리 › 운영 › 내역(운영자 「이대로 만들기」 — 시안 .claude/mockups/admin-tidy/draft-ledger).
//    상점 관리 › 구매 내역(구매 · 뽑기), 괴담회 › 추첨 기록, 지급 › 봇 자동에 흩어져 있던 내역을 한 곳으로. 운영진이 준 내역은 지급 칸과 같이 쓰라고 「지급」에 둔다.
//    주소: ?tab=draws(&kind=pouch|goedam|fail) · ?tab=bot(&filter=<사유>). 옛 주소(/admin/shop?tab=orders · /admin/goedam?tab=draws · /admin/grant?view=bot)는 그 화면들이 이리로 넘긴다
import { useSearchParams } from "next/navigation";
import { AdminPage, AdminTabs, sfxTick, useAdminGuard, useNotice, useToast } from "../ui";
import BuyTab from "./BuyTab";
import DrawTab from "./DrawTab";
import BotTab from "./BotTab";

const TABS = [{ id: "buy", short: "구매" }, { id: "draws", short: "뽑기" }, { id: "bot", short: "봇 자동" }];

export default function LedgerPage() {
  const { isAdmin, gate } = useAdminGuard();
  const { notify, noticeEl } = useNotice();
  const { toast, toastEl } = useToast();
  const params = useSearchParams();
  const raw = params.get("tab") || "";
  const tab = TABS.some((t) => t.id === raw) ? raw : "buy";
  const kind = params.get("kind") || "";
  const filter = params.get("filter") || "";
  // 같은 화면의 주소만 바꾼다 — router.replace 는 저장된 옛 주소로 되돌아간 적이 있다
  const go = (id: string) => {
    if (id === tab) return;
    sfxTick();
    window.history.replaceState(null, "", id === "buy" ? "/admin/ledger" : `/admin/ledger?tab=${id}`);
  };

  if (gate || !isAdmin) return gate;
  return (
    <AdminPage section="운영" title="내역" tabs={<AdminTabs tabs={TABS} current={tab} onSelect={go} />}>
      {tab === "buy" && <BuyTab notify={notify} toast={toast} />}
      {tab === "draws" && <DrawTab key={kind} start={kind} notify={notify} toast={toast} />}
      {tab === "bot" && <BotTab key={filter} start={filter} notify={notify} />}
      {noticeEl}
      {toastEl}
    </AdminPage>
  );
}
