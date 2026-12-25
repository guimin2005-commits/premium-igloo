"use client";

// 📌 받는 사람이 보는 모습 — 디스코드 DM · 사이트 알림함 상세. 알림 보내기 창(./NoticeSheet) · 제재 창(../sanctions/SanctionSheet)이 같이 쓴다
//    DM 글은 실제로 보내는 것(lib/noticeDm.js)을 그대로 읽어 그린다. 알림함은 app/profile/notice/[id]/page.tsx 와 같은 순서 · 단추
import { noticeDmParts } from "@/lib/noticeDm";
import { RenderFormattedText } from "../../components/FormattedText";

export type NoticeView = { type: string; title: string; content: string; link?: { label: string; url: string } | null };
const TYPE_STYLE: Record<string, string> = {
  경고: "bg-[#e91e3f]/10 text-[#e91e3f] border-[#e91e3f]/25",
  제재: "bg-[#fdf1e3] text-[#a8763a] border-[#f0dcc0]",
  안내: "bg-[#e6f0fa] text-[#2f6fb0] border-[#c9dff2]",
  축하: "bg-[#e8f3e6] text-[#3f7a35] border-[#cfe5cb]",
  일반: "bg-[#f2f2f2] text-[#5a5a5a] border-[#ededed]",
};
const CAP = "mb-2 flex items-center gap-1.5 text-[12px] font-extrabold text-[#5a5a5a]";

// 디스코드 서식 — 굵게 · 밑줄 · 취소선 · 코드 · 링크 · 인용
const INLINE = /(\*\*[^*\n]+\*\*|__[^_\n]+__|~~[^~\n]+~~|`[^`\n]+`|\[[^\]\n]+\]\([^)\n]+\))/;
function inline(s: string): React.ReactNode[] {
  return s.split(INLINE).map((p, i) => {
    if (i % 2 === 0) return p.replace(/\\([#>\-*_~`])/g, "$1");
    if (p.startsWith("**")) return <b key={i} className="font-bold text-[#f2f3f5]">{inline(p.slice(2, -2))}</b>;
    if (p.startsWith("__")) return <u key={i}>{inline(p.slice(2, -2))}</u>;
    if (p.startsWith("~~")) return <s key={i}>{inline(p.slice(2, -2))}</s>;
    if (p.startsWith("`")) return <code key={i} className="px-1 rounded bg-[#1e1f22] text-[12px]">{p.slice(1, -1)}</code>;
    return <span key={i} className="text-[#00a8fc]">{p.slice(1, p.indexOf("]("))}</span>;
  });
}
function DiscordText({ text }: { text: string }) {
  return (
    <div className="mt-2 leading-normal break-keep [overflow-wrap:anywhere]">
      {text.split("\n").map((l, i) => (l.startsWith("> ")
        ? <p key={i} className="pl-3 border-l-4 border-[#4e5058]">{inline(l.slice(2))}</p>
        : <p key={i} className="min-h-[1.5em] whitespace-pre-wrap">{inline(l)}</p>))}
    </div>
  );
}

export function DmPreview({ notice, at }: { notice: NoticeView; at: number }) {
  const time = `오늘 ${new Date(at).toLocaleTimeString("ko-KR", { hour: "numeric", minute: "2-digit" })}`;
  const p = noticeDmParts({ ...notice, title: notice.title || "—", link: notice.link || null });
  return (
    <div className="rounded-xl bg-[#313338] px-4 pt-4 pb-[18px] text-[13px] text-[#dbdee1]">
      <div className="flex gap-3">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/logo.png" alt="" className="w-9 h-9 shrink-0 rounded-full bg-white object-cover" />
        <div className="min-w-0 flex-1">
          <p className="flex flex-wrap items-center gap-x-1.5 text-[14px] font-bold text-[#f2f3f5]">
            고급 이글루
            <span className="h-4 px-1 rounded bg-[#5865f2] text-[10px] font-extrabold leading-4 text-white">앱</span>
            <span className="text-[11px] font-medium text-[#949ba4]">{time}</span>
          </p>
          <div className="mt-1.5 rounded border-l-4 border-[#e91e3f] bg-[#2b2d31] py-3 pl-3 pr-3.5">
            <p className="text-[14px] font-bold text-[#00a8fc] break-keep [overflow-wrap:anywhere]">{p.title}</p>
            {p.body && <DiscordText text={p.body} />}
            <p className="mt-2.5 text-[11px] text-[#949ba4]">고급 이글루 운영팀 • {time}</p>
          </div>
          <span className="mt-2 inline-flex items-center min-h-8 px-3.5 rounded bg-[#4e5058] text-[13px] font-semibold text-white break-keep">{p.button.label} ↗</span>
        </div>
      </div>
    </div>
  );
}

export function SitePreview({ notice, to, at }: { notice: NoticeView; to: string; at: number }) {
  const { type, title, content, link } = notice;
  return (
    <div className="rounded-xl border border-[#ededed] bg-white p-[18px]">
      <div className="flex items-center gap-2">
        <span className={`text-[10px] font-black tracking-wider border px-2 py-1 rounded ${TYPE_STYLE[type] || TYPE_STYLE["일반"]}`}>{type}</span>
        <span className="ml-auto text-[11px] text-[#a3a3a3] tabular-nums">{new Date(at).toLocaleString("ko-KR")}</span>
      </div>
      <p className="mt-3 text-[18px] font-black leading-snug tracking-tight text-[#131313] break-keep [overflow-wrap:anywhere]">{title || "—"}</p>
      <div className="mt-3.5 rounded-lg border border-[#ededed] divide-y divide-[#ededed]">
        <div className="flex items-center justify-between gap-3 px-3 py-2 text-[11.5px] font-bold"><span className="shrink-0 text-[#8a8a8a]">수신</span><span className="text-[#5a5a5a] break-keep">{to || "—"}</span></div>
        <div className="flex items-center justify-between gap-3 px-3 py-2 text-[11.5px] font-bold"><span className="shrink-0 text-[#8a8a8a]">발신</span><span className="text-[#5a5a5a]">고급 이글루 운영팀</span></div>
      </div>
      <div className="mt-3.5 text-[13px] leading-relaxed text-[#5a5a5a] break-keep [overflow-wrap:anywhere]"><RenderFormattedText text={content} /></div>
      {link && <span className="mt-[18px] inline-block min-h-10 px-5 bg-[#131313] text-white text-[13px] font-black leading-10 break-keep">{link.label}</span>}
    </div>
  );
}

// 디스코드 DM | 사이트 알림함 — 나란히(폰 · 좁은 창은 위아래). dm 을 끄면 자리는 둔 채 흐리게
export function NoticePreviews({ notice, to, at, dm = true }: { notice: NoticeView; to: string; at: number; dm?: boolean }) {
  return (
    <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
      <div className="min-w-0">
        <p className={CAP}>
          <span className="w-1.5 h-1.5 rounded-full bg-[#5865f2]" aria-hidden />디스코드 DM
          {!dm && <span className="ml-1 font-bold text-[#a3a3a3]">보내지 않음</span>}
        </p>
        <div className={dm ? "" : "opacity-40"}><DmPreview notice={notice} at={at} /></div>
      </div>
      <div className="min-w-0">
        <p className={CAP}><span className="w-1.5 h-1.5 rounded-full bg-[#e91e3f]" aria-hidden />사이트 알림함</p>
        <SitePreview notice={notice} to={to} at={at} />
      </div>
    </div>
  );
}
