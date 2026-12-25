"use client";

// 📌 내역 › 봇 자동 — 채팅 · 음성 · 출석 · 효과로 봇이 준 XP(2026-12-24 지급 화면에서 옮김). 줄은 지급 내역과 같은 부품, 이름을 누르면 그 유저만
import { useState } from "react";
import { Btn, MenuBtn, sfxTick } from "../ui";
import { FILTER_PILL, LedgerItem, PeriodMenu, byDay, dayHead, pillLabel, useTail, type PeriodV } from "../grant/ledgerParts";
import { UserLine, UserPick } from "../grant/UserPick";
import type { LedgerUser } from "../grant/useLedger";
import { DayBar, LedgerEmpty, LedgerSkeleton, type Say } from "./bits";
import { useBotLog } from "./useBotLog";

const KINDS: [string, string][] = [["", "전체"], ["chat", "채팅"], ["voice", "음성"], ["attend", "출석"], ["effect", "효과"]];

export default function BotTab({ start, notify }: { start: string; notify: Say }) {
  const [kind, setKind] = useState(KINDS.some(([v]) => v === start) ? start : "");
  const [period, setPeriod] = useState<PeriodV>("all");
  const [user, setUser] = useState<LedgerUser | null>(null);
  const [query, setQuery] = useState("");
  const log = useBotLog({ filter: kind, user, period, query, onFail: () => notify("봇 자동 내역을 불러오지 못했습니다.", true) });
  const tail = useTail(log.hasMore && !log.busy, log.more, log.n);
  return (
    <>
      <div className="flex flex-wrap items-center gap-2">
        <UserPick user={user} onClear={() => setUser(null)} query={query} onQuery={setQuery} w="sm:!w-[240px]" />
        <MenuBtn size="md" width={160} label={pillLabel("종류", KINDS.find(([v]) => v === kind)?.[1] || "전체")} active={!!kind} className={FILTER_PILL}
          items={KINDS.map(([v, l]) => ({ key: v || "all", label: l, on: kind === v, onSelect: () => { sfxTick(); setKind(v); } }))} />
        <PeriodMenu value={period} onChange={(v) => { sfxTick(); setPeriod(v); }} />
      </div>
      <UserLine user={user} />
      {log.loading ? <LedgerSkeleton /> : !log.batches.length ? <LedgerEmpty>{query.trim() || kind || user || period !== "all" ? "검색 결과가 없습니다." : "내역이 없습니다."}</LedgerEmpty> : (
        <div className="@container">
          {byDay(log.batches).map((d) => (
            <section key={d.day}>
              <DayBar title={dayHead(d.day)} />
              <ul>
                {d.items.map((b) => (
                  <LedgerItem key={b.k} batch={b} open={false} statusOf={() => null} actions={[]} subActions={() => []} onToggle={() => {}} fresh={false}
                    onUser={(userId, name) => { sfxTick(); setUser({ userId, name }); setQuery(""); }} />
                ))}
              </ul>
            </section>
          ))}
          {log.hasMore && (
            <div ref={tail} className="py-4 flex items-center justify-center gap-3">
              <span className="text-[12px] font-bold text-[#8a8a8a] tabular-nums">{log.n.toLocaleString()} / {log.total.toLocaleString()}</span>
              <Btn variant="ghost" size="sm" busy={log.busy} onClick={() => void log.more()}>더 보기</Btn>
            </div>
          )}
        </div>
      )}
    </>
  );
}
