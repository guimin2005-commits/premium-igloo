"use client";

// 📌 2026-11-15 지급 칸 XP · 빙옥 「받은 사람에게 DM」 미리보기(운영자 「이대로 만들어」 ③ — 시안 .claude/mockups/admin-level/ledger/시안-지급칸-1-3.png)
//    봇이 보낼 모양 그대로(renderTemplate — 봇과 같은 규칙) · 틀은 관리 › 봇 메시지 「운영진 XP 빙옥 지급」(xpGrantNotice). 글은 틀에서 고친다(이 칸은 보기만)
//    보내기는 봇 features/payoutDm.js — 지급이 반영(paid)된 뒤 한 통 · 알림함에도 한 줄
import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { renderTemplate, sampleVars } from "@/lib/botMessages";
import { DiscordPreview, useClock, type Rendered, type Tpl } from "../messages/BotMessageEditor";

const KEY = "xpGrantNotice";

export default function XpGrantDm({ amount, point, reason }: { amount: number; point: boolean; reason: string }) {
  const clock = useClock();
  const [tpl, setTpl] = useState<Tpl | null>(null);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    let alive = true;
    fetch("/api/admin/bot-messages", { cache: "no-store" })
      .then((r) => r.json())
      .then((d) => {
        const row = Array.isArray(d?.data) ? d.data.find((x: { key?: string }) => x?.key === KEY) : null;
        if (!alive) return;
        if (row?.template) setTpl(row.template as Tpl);
        else setFailed(true);
      })
      .catch(() => alive && setFailed(true));
    return () => {
      alive = false;
    };
  }, []);
  const vars = useMemo(() => {
    const n = Math.max(0, amount).toLocaleString("ko-KR");
    return {
      ...(sampleVars(KEY) as Record<string, unknown>),
      amount: point ? `빙옥 ${n}개` : `${n} XP`,
      unit: point ? "빙옥" : "XP",
      reason: reason.trim() || "관리자 지급",
    };
  }, [amount, point, reason]);
  const shown = useMemo(() => (tpl ? (renderTemplate(tpl, vars) as unknown as Rendered) : null), [tpl, vars]);

  if (failed) return <p className="text-[12px] font-bold text-[#d01634]">DM 틀을 불러오지 못했습니다.</p>;
  if (!tpl) return <div className="h-36 rounded-xl bg-[#f2f2f2] animate-pulse" />;
  return (
    <div>
      <div className="rounded-xl overflow-hidden">
        <DiscordPreview r={shown} clock={clock} off={!tpl.enabled} card={null} />
      </div>
      <div className="mt-1.5 text-right">
        <Link href={`/admin/messages?key=${KEY}`} className="text-[12px] font-bold text-[#5a5a5a] hover:text-[#131313] hover:underline underline-offset-2">틀 고치기 ›</Link>
      </div>
    </div>
  );
}
