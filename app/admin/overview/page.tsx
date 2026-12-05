"use client";

// 📌 SYSTEM : LEVEL 「현황」 — 2026-11-14 개편 3단계(기획안 https://claude.ai/artifact/Lpq24Dhv3ZjjcGTiZVEKQY · 운영자 "물어보지 말고 그냥 알아서 해").
//    들어오면 처음 보는 화면: 맨 위 바로잡을 것(노란 띠 + 그 자리 단추), 숫자 넷(진행 중 · 예정 · 준비 중 · 지금 핫타임), 아래 진행 중 | 다음 일정, 준비 중.
//    값은 app/api/admin/overview(lib/levelOverview.js) — 세션 · 핫타임 일정 · 기간제 부스트. 줄을 누르면 그 화면으로 간다(여기서 고치지 않는다 — 시트 남발 금지)
import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { AdminPage, AlertStrip, Btn, Panel, PanelSkeleton, PeriodText, PhaseChip, StatGrid, TopProgress, useAdminGuard, useToast, type Phase } from "../ui";
import { ADMIN_COUNTS_EVENT } from "../adminIndex";

type Item = { kind: "session" | "hot" | "boost"; key: string; title: string; from: string; until: string; phase: Phase; dday: number | null; href: string; sub: string; passed: number | null; span: number | null };
type Alert = { key: string; text: string; action?: { kind: "publish" | "unpublish"; key: string; label: string } };
type Data = { today: string; alerts: Alert[]; live: Item[]; soon: Item[]; prep: Item[] };

const KIND_DOT: Record<Item["kind"], string> = { session: "#131313", hot: "#e91e3f", boost: "#3157c8" };
const more = (href: string, label: string) => (
  <Link href={href} className="text-[13px] font-extrabold text-[#5a5a5a] hover:text-[#131313] outline-none focus-visible:underline">{label} ›</Link>
);

function Row({ it, right }: { it: Item; right?: React.ReactNode }) {
  return (
    <li className="border-b border-[#f2f2f2] last:border-b-0">
      <Link href={it.href} className="flex flex-wrap items-center gap-x-3 gap-y-1 px-4 md:px-5 py-3 hover:bg-[#fafafa] outline-none focus-visible:bg-[#f7f7f7]">
        <span aria-hidden className="w-2 h-2 rounded-full shrink-0" style={{ background: KIND_DOT[it.kind] }} />
        <span className="min-w-0 flex-1">
          <span className="block text-[14px] font-black leading-snug break-keep [overflow-wrap:anywhere]">{it.title}</span>
          <span className="block text-[12px] font-bold text-[#8a8a8a] break-keep [overflow-wrap:anywhere]">{it.sub}</span>
        </span>
        {right}
      </Link>
    </li>
  );
}

export default function AdminOverviewPage() {
  const { gate } = useAdminGuard();
  const { toast, toastEl } = useToast();
  const [data, setData] = useState<Data | null>(null);
  const [busy, setBusy] = useState(true);
  const [acting, setActing] = useState("");

  const load = useCallback(async () => {
    setBusy(true);
    try {
      const d = await fetch("/api/admin/overview", { cache: "no-store" }).then((r) => r.json());
      if (!d?.success) throw new Error(d?.message || "현황을 불러오지 못했습니다.");
      setData(d);
    } catch (e: any) {
      toast(e?.message || "현황을 불러오지 못했습니다.", true);
    } finally {
      setBusy(false);
    }
  }, [toast]);
  useEffect(() => { if (!gate) load(); }, [gate, load]);

  // 바로잡기 — 세션 공개 · 공개 취소(app/api/admin/sessions PUT { key, publish })
  const fix = async (a: Alert) => {
    if (!a.action || acting) return;
    setActing(a.key);
    try {
      const r = await fetch("/api/admin/sessions", { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ key: a.action.key, publish: a.action.kind === "publish" }) });
      const d = await r.json().catch(() => null);
      if (!r.ok || !d?.success) throw new Error(d?.message || d?.error || "바꾸지 못했습니다.");
      toast(a.action.kind === "publish" ? "공개했습니다." : "공개를 취소했습니다.");
      window.dispatchEvent(new Event(ADMIN_COUNTS_EVENT));
      await load();
    } catch (e: any) {
      toast(e?.message || "바꾸지 못했습니다.", true);
    } finally {
      setActing("");
    }
  };

  if (gate) return gate;
  const hotNow = data?.live.find((i) => i.kind === "hot");
  const hotNext = data?.soon.find((i) => i.kind === "hot");
  const names = (list: Item[]) => list.slice(0, 2).map((i) => i.title).join(", ") + (list.length > 2 ? ` 외 ${list.length - 2}` : "");
  const tile = (label: string, value: React.ReactNode, sub?: React.ReactNode) => (
    <div className="px-4 md:px-5 py-3.5 min-w-0">
      <p className="text-[12px] md:text-[13px] font-bold text-[#5a5a5a]">{label}</p>
      <p className="mt-1 text-[24px] md:text-[28px] font-black tabular-nums leading-tight">{value}</p>
      {sub && <p className="mt-0.5 text-[12px] font-bold text-[#8a8a8a] break-keep [overflow-wrap:anywhere]">{sub}</p>}
    </div>
  );

  return (
    <AdminPage section="SYSTEM : LEVEL" title="현황">
      <TopProgress active={busy} />
      {toastEl}
      {!data ? (
        <div className="space-y-4"><PanelSkeleton lines={[50, 30]} /><PanelSkeleton /></div>
      ) : (
        <div className="space-y-5">
          {data.alerts.length > 0 && (
            <div className="space-y-2">
              {data.alerts.map((a) => (
                <AlertStrip key={a.key} action={a.action && <Btn variant="secondary" size="sm" busy={acting === a.key} onClick={() => fix(a)}>{a.action.label}</Btn>}>
                  {a.text}
                </AlertStrip>
              ))}
            </div>
          )}

          <Panel flush>
            <StatGrid cols={2} md={4}>
              {tile("진행 중", data.live.length, data.live.length ? names(data.live) : undefined)}
              {tile("예정", data.soon.length, data.soon[0] ? `${data.soon[0].title} D-${data.soon[0].dday}` : undefined)}
              {tile("준비 중", data.prep.length, data.prep.length ? names(data.prep) : undefined)}
              {tile(
                "핫타임",
                hotNow ? <span className="text-[#e91e3f]">진행 중</span> : <span className="text-[#a3a3a3]">없음</span>,
                hotNow ? hotNow.title : hotNext ? `다음 ${hotNext.title} D-${hotNext.dday}` : undefined,
              )}
            </StatGrid>
          </Panel>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-5 items-start">
            <Panel title={<>진행 중<span className="ml-1.5 text-[13px] font-bold text-[#8a8a8a] tabular-nums">{data.live.length}</span></>} right={more("/admin/sessions", "세션")} plainHead flush>
              {data.live.length === 0 ? (
                <p className="px-5 py-8 text-center text-[13px] text-[#8a8a8a]">진행 중인 것이 없습니다.</p>
              ) : (
                <ul className="pb-1">
                  {data.live.map((it) => (
                    <Row
                      key={it.key}
                      it={it}
                      right={
                        <span className="w-full md:w-auto md:max-w-[50%] flex flex-col md:items-end gap-1 pl-5 md:pl-0">
                          <PeriodText from={it.from} until={it.until || null} open />
                          {it.passed != null && it.span ? (
                            <span className="flex items-center gap-2 w-full md:w-[180px]">
                              <span className="relative flex-1 h-1.5 rounded-full bg-[#f2f2f2] overflow-hidden">
                                <span className="absolute inset-y-0 left-0 rounded-full bg-[#131313]" style={{ width: `${Math.round((it.passed / it.span) * 100)}%` }} />
                              </span>
                              <span className="text-[11px] font-bold text-[#8a8a8a] tabular-nums">{it.passed} / {it.span}일</span>
                            </span>
                          ) : null}
                        </span>
                      }
                    />
                  ))}
                </ul>
              )}
            </Panel>

            <div className="space-y-5">
              <Panel title={<>다음 일정<span className="ml-1.5 text-[13px] font-bold text-[#8a8a8a] tabular-nums">{data.soon.length}</span></>} right={more("/admin/schedule", "일정")} plainHead flush>
                {data.soon.length === 0 ? (
                  <p className="px-5 py-8 text-center text-[13px] text-[#8a8a8a]">예정된 것이 없습니다.</p>
                ) : (
                  <ul className="pb-1">
                    {data.soon.map((it) => (
                      <Row key={it.key} it={it} right={<span className="flex items-center gap-2"><span className="hidden md:inline"><PeriodText from={it.from} until={it.until || null} open /></span><PhaseChip phase="soon" dday={it.dday} /></span>} />
                    ))}
                  </ul>
                )}
              </Panel>

              {data.prep.length > 0 && (
                <Panel title={<>준비 중<span className="ml-1.5 text-[13px] font-bold text-[#8a8a8a] tabular-nums">{data.prep.length}</span></>} plainHead flush>
                  <ul className="pb-1">
                    {data.prep.map((it) => (
                      <Row key={it.key} it={it} right={<span className="text-[12px] font-extrabold text-[#5a5a5a]">기간 정하기 ›</span>} />
                    ))}
                  </ul>
                </Panel>
              )}
            </div>
          </div>
        </div>
      )}
    </AdminPage>
  );
}
