"use client";

import { useState, useEffect, useLayoutEffect, useCallback, useMemo, useRef, type ReactNode, type TextareaHTMLAttributes } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import Dropdown from "../../components/Dropdown";
import {
  inputClass,
  numClass,
  labelClass,
  AdminPage,
  AdminTabs,
  Segmented,
  Toolbar,
  DataTable,
  DetailPane,
  StatusChip,
  EmptyRow,
  Btn,
  DefRow,
  SwapLabel,
  Switch,
  sfxTick,
  Panel,
  PanelGrid,
  FieldRow,
  Inline,
  SaveBar,
  useNotice,
  useToast,
  ConfirmDialog,
  useAdminGuard,
  type Column,
} from "../ui";
import { ADMIN_COUNTS_EVENT } from "../adminIndex";
import { DayBar, ListBar, ListBody, ListEmpty, ListRow, ListSearch, ListSkeleton, PaneLabel, PillMenu, SHEET_LAB, WRAP, dt, monthsOf, navOf } from "../listParts";
import {
  CARE_LEVELS,
  EVENT_LEVELS,
  ACT_MAX,
  MANNER_MAX,
  REPORT_MAX,
  ADJUST_MAX,
  ADJUST_NOTE_MAX,
  DEFAULT_GRADES,
  checkGrades,
  scoreOf,
  gradeOf,
} from "@/lib/supporterScore";

// 📌 서포터즈 관리 화면 — 다섯 탭(?tab=, 아래 2026-11-10 참고).
//    평가: 역할 보유자 전원의 그 달 활동(채팅·음성)을 한 표로 놓고 평가표 칸 · 코멘트를
//          적어 임시 저장(draft)한 뒤, 확인을 거쳐 지급(paid)한다. 지급은 되돌릴 수 없어 paid 행은 잠근다.
//    📌 2026-12-05 평가표(운영자 "실제로 만들어봐" — lib/supporterScore.js) — 예전엔 등급 · XP · 빙옥을 손으로 적었다.
//          이제 100점 만점 점수 → 등급(S~D) → 그 등급의 XP · 빙옥. 자동 칸(채팅 · 음성 · 신고와 피드백 · 공지 확인 · 제재)은 서버가 세고,
//          운영자는 유저 응대 · 행사 참여 · 매너 · 활동 일수만 고른다. XP · 빙옥은 비우면 등급대로, 숫자를 적으면 그 값(「등급대로」로 되돌림).
//          등급표(최소 점수 · XP · 빙옥)는 설정 탭. 「월 기본 XP」 칸은 등급표가 대신해 설정에서 뺐다(BotSetting 값은 그대로 둠).
//          같은 날 운영자 "신고는 가산점으로" · "+-도 해서 좀 더 넓은 폭으로" → 상세 칸을 「기본」(활동량 60 · 기여 20 · 태도 20)과
//          「가감」(신고와 피드백 건당 +2 최대 +10 · 운영자 가감 −20~+20 + 사유 · 제재)으로 나눴다.
//    신고·피드백: 서포터즈가 올린 유저 신고·피드백을 읽고 답변·처리 상태를 남긴다.
//    설정: 서포터즈 역할 · 월 기본 XP · 월 목표(2026-10-17 레벨 설정 › 역할에서 옮김). BotSetting 의 그 칸만 PATCH /api/bot-settings 로 저장한다
//          (레벨 설정 저장(POST)은 이 칸을 쓰지 않는다 — 서로 되돌리지 않게)
//
// 📌 2026-12-24 신고를 알림 발송과 같은 틀로(운영자 "알림 발송 시안처럼 다른 관리자 페이지 수정해") — 표 → 묶은 줄(신고: 미처리 먼저, 처리한 것은 달마다 · 일정: 예정 / 지난 일정),
//    줄을 누르면 옆 칸(‹ › 넘기기). 답변은 옆 칸에서 바로
// 📌 2026-09 관리자 개편 — 목록 화면 틀(머리 + 탭 → 한 줄 도구 → 전체 폭 표 → 오른쪽 상세 칸)로 옮겼다.
//    예전엔 표 한 줄에 입력칸 · 저장 · 지급을 다 넣어 최소폭 1120px 로 가로 스크롤이 생겼고,
//    코멘트 · 답변은 모달을 따로 열었다. 이제 표는 읽기만 하고, 줄을 누르면 상세 칸에서
//    평가 입력(코멘트 포함) · 저장 · 지급, 답변 · 처리 상태 · 삭제를 한곳에서 한다.
//
// 📌 탭(평가 · 신고 · 설정). 「신고·피드백」은 「신고」로(탭 글에 가운데 점 금지).
//    📌 2026-12-24 「일정」 탭은 관리 › 운영 › 일정으로 합쳤다(app/admin/schedule)
//    📌 2026-12-24 「제재」 탭은 관리 › 운영 › 제재로 합쳤다(app/admin/sanctions) — 서포터즈 화면에는 「서포터즈에게 보이기」를 켠 제재만 뜬다(lib/supporterSanctions.js)
//    두 칸 모두 1280 이상은 목록 옆에 붙는 칸(DetailPane docked), 그 아래는 예전 칸 · 폰은 아래 판. 삭제는 한 번에(두 번 확인 없음).

// 평가표 자동 칸(서버가 센다) · 저장 때 굳힌 점수 한 벌
type Auto = { reportsDone: number; noticeAcked: number; noticeTotal: number; warns: number; timeouts: number; removed: boolean };
// 12/5 첫 판 스냅샷은 items.report 가 있고 base · report · adjust 가 없다(지급한 줄을 보여 줄 때만 기댄다)
type Items = { chat: number; voice: number; care: number; event: number; notice: number; manner: number; report?: number };
type Scores = {
  inputs?: { care?: string; events?: number; manner?: number; activeDays?: number; adjust?: number; adjustNote?: string };
  auto?: Auto;
  goal?: { chat: number; voiceMin: number };
  items?: Items;
  base?: number;
  report?: number;
  adjust?: number;
  penalty?: number;
  total?: number;
  removed?: boolean;
  xpManual?: boolean;
  pointManual?: boolean;
};
type Grade = { grade: string; min: number; xp: number; point: number };
type Eval = {
  grade: string;
  xp: number;
  point: number;
  note: string;
  status: "draft" | "paid";
  paidAt?: string | null;
  scores: Scores | null;
};
type Row = {
  userId: string;
  name: string;
  avatar: string;
  chatCount: number;
  voiceMin: number;
  auto: Auto;
  eval: Eval | null;
};
// 입력 도중에는 숫자 칸을 비울 수 있어야 해서 문자열로 들고 있다가 저장할 때 숫자로 바꾼다.
//    xp · point 빈 칸 = 등급대로 · adjust 빈 칸(또는 「-」만) = 0
type Edit = {
  care: string;
  events: number;
  manner: string;
  activeDays: string;
  adjust: string;
  adjustNote: string;
  xp: string;
  point: string;
  note: string;
};
type Goals = { chat: number; voiceMin: number };
const ZERO_AUTO: Auto = { reportsDone: 0, noticeAcked: 0, noticeTotal: 0, warns: 0, timeouts: 0, removed: false };
const normAuto = (a: any): Auto => ({
  reportsDone: Math.max(0, Math.floor(Number(a?.reportsDone) || 0)),
  noticeAcked: Math.max(0, Math.floor(Number(a?.noticeAcked) || 0)),
  noticeTotal: Math.max(0, Math.floor(Number(a?.noticeTotal) || 0)),
  warns: Math.max(0, Math.floor(Number(a?.warns) || 0)),
  timeouts: Math.max(0, Math.floor(Number(a?.timeouts) || 0)),
  removed: !!a?.removed,
});
const normEval = (e: any): Eval | null =>
  e
    ? {
        grade: e.grade || "",
        xp: Math.max(0, Math.floor(Number(e.xp) || 0)),
        point: Math.max(0, Math.floor(Number(e.point) || 0)),
        note: e.note || "",
        status: e.status === "paid" ? "paid" : "draft",
        paidAt: e.paidAt || null,
        scores: e.scores && typeof e.scores === "object" ? (e.scores as Scores) : null,
      }
    : null;
// 등급표 칸(설정 탭) — 입력 중엔 글자
type GradeForm = { grade: string; min: string; xp: string; point: string };
const gradeFormOf = (g: Grade[]): GradeForm[] => g.map((r) => ({ grade: r.grade, min: String(r.min), xp: String(r.xp), point: String(r.point) }));

type ReportType = "report" | "feedback";
type ReportStatus = "open" | "done";
type ReportFilter = ReportStatus | "all";
type Report = {
  _id: string;
  userId: string;
  userName: string;
  type: ReportType;
  target: string;
  content: string;
  status: ReportStatus;
  adminReply: string;
  repliedAt: string | null;
  createdAt: string;
};

type TabId = "eval" | "reports" | "settings";
// 탭 차례 = 이 객체 차례
const TAB_META: Record<TabId, { short: string }> = {
  eval: { short: "평가" },
  reports: { short: "신고" },
  settings: { short: "설정" },
};
const TAB_IDS = Object.keys(TAB_META) as TabId[];

// 설정 탭 칸 — BotSetting 의 서포터즈 칸(app/api/bot-settings PATCH 가 받는 이름 그대로). 입력 중엔 글자로 든다
//    📌 2026-12-05 「월 기본 XP」는 평가표 등급표가 대신해 뺐다
type SupSet = { supporterRoleId: string; supporterGoalChat: string; supporterGoalVoiceMin: string };
const SUP_KEYS = ["supporterRoleId", "supporterGoalChat", "supporterGoalVoiceMin"] as const;
const SUP_LABEL: Record<keyof SupSet, string> = {
  supporterRoleId: "서포터즈 역할",
  supporterGoalChat: "월 목표 채팅",
  supporterGoalVoiceMin: "월 목표 음성",
};
const SUP_NUM_MAX: Record<string, number> = { supporterGoalChat: 10_000_000, supporterGoalVoiceMin: 10_000_000 };
const supOf = (d: Record<string, unknown> | null | undefined): SupSet => ({
  supporterRoleId: typeof d?.supporterRoleId === "string" ? d.supporterRoleId : "",
  supporterGoalChat: String(d?.supporterGoalChat ?? 0),
  supporterGoalVoiceMin: String(d?.supporterGoalVoiceMin ?? 0),
});
// 공용 Dropdown(라이트)을 입력칸(inputClass)과 같은 높이 · 테두리로 (app/admin/bot 과 같은 값)
const DD = "!px-3 !py-2 min-h-10 !text-[14px] !border-[#a3a3a3]";

// 서버(SupporterEval.note / SupporterReport.adminReply)가 1000자에서 자르므로 화면도 같은 값으로 막는다
const NOTE_MAX = 1000;
const REPLY_MAX = 1000;
const NOTE_PREVIEW = 40;

const KST = 9 * 60 * 60 * 1000;
// 서버 집계가 KST 월 경계라 칩의 값도 KST 로 만든다 — 월말 밤에 UTC 로 만들면 한 달이 어긋난다
const monthKeyKST = (offset = 0) => {
  const n = new Date(Date.now() + KST);
  const d = new Date(Date.UTC(n.getUTCFullYear(), n.getUTCMonth() + offset, 1));
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}`;
};

const toInt = (v: any) => {
  const n = Math.floor(Number(v));
  return Number.isFinite(n) && n > 0 ? n : 0;
};

const fmtDate = (v?: string | null) => {
  if (!v) return "";
  const d = new Date(v);
  if (Number.isNaN(d.getTime())) return "";
  return `${d.getFullYear()}.${String(d.getMonth() + 1).padStart(2, "0")}.${String(d.getDate()).padStart(2, "0")}`;
};
// 저장 여부 비교용 지문 — 서버로 나가는 값만 담는다(빈 칸 = 등급대로 · 매너 빈 칸 = 만점 · 활동 일수 빈 칸 = 한 달 내내)
const optInt = (v: string) => (v.trim() === "" ? null : toInt(v));
// 운영자 가감 — 음수도 받는다. 빈 칸 · 「-」만 = 0, ±ADJUST_MAX 로 자른다
const adjOf = (v: string) => {
  const n = Math.trunc(Number(v.trim()));
  return Number.isFinite(n) ? Math.max(-ADJUST_MAX, Math.min(ADJUST_MAX, n)) : 0;
};
const signed = (n: number) => (n > 0 ? `+${n}` : n < 0 ? `−${-n}` : "0");
const sig = (e: Edit, monthDays: number) =>
  JSON.stringify({
    c: e.care,
    ev: e.events,
    m: e.manner.trim() === "" ? MANNER_MAX : Math.min(MANNER_MAX, toInt(e.manner)),
    d: e.activeDays.trim() === "" ? monthDays : Math.min(monthDays, Math.max(1, toInt(e.activeDays))),
    a: adjOf(e.adjust),
    an: e.adjustNote.trim(),
    xp: optInt(e.xp),
    pt: optInt(e.point),
    n: e.note.trim(),
  });

// 평가표 전에 저장한 줄(scores 없음)은 적어 둔 XP · 빙옥을 그대로 직접 값으로 둔다
const editOf = (ev: Eval | null, monthDays: number): Edit => {
  const inp = ev?.scores?.inputs;
  return {
    care: CARE_LEVELS.some((c) => c.v === inp?.care) ? String(inp?.care) : "normal",
    events: EVENT_LEVELS.some((x) => x.v === inp?.events) ? Number(inp?.events) : 0,
    manner: String(inp?.manner ?? MANNER_MAX),
    activeDays: String(inp?.activeDays ?? monthDays),
    adjust: inp?.adjust ? String(inp.adjust) : "",
    adjustNote: inp?.adjustNote || "",
    xp: ev && (!ev.scores || ev.scores.xpManual) ? String(ev.xp ?? 0) : "",
    point: ev && (!ev.scores || ev.scores.pointManual) ? String(ev.point ?? 0) : "",
    note: ev?.note || "",
  };
};

const pct = (value: number, goal: number) => Math.round((value / goal) * 100);

// 표 한 칸에는 앞 40자만 — 줄바꿈은 칸 높이를 흔들어서 공백으로 편다
const notePreview = (note: string) => {
  const flat = note.replace(/\s+/g, " ").trim();
  return flat.length > NOTE_PREVIEW ? `${flat.slice(0, NOTE_PREVIEW)}…` : flat;
};

const normReport = (r: any): Report => ({
  _id: String(r._id || ""),
  userId: String(r.userId || ""),
  userName: r.userName || r.userId || "",
  type: r.type === "feedback" ? "feedback" : "report",
  target: r.target || "",
  content: r.content || "",
  status: r.status === "done" ? "done" : "open",
  adminReply: r.adminReply || "",
  repliedAt: r.repliedAt || null,
  createdAt: r.createdAt || "",
});

const REPORT_KIND: Record<ReportType, { l: string; c: string }> = {
  report: { l: "신고", c: "text-[#d01634]" },
  feedback: { l: "피드백", c: "text-[#1f6fb2]" },
};

// 모바일 줄 카드에는 머리글이 없어서 숫자 앞에 이름을 붙인다 (PC 표에서는 숨김)
const Mob = ({ children }: { children: ReactNode }) => (
  <span className="md:hidden font-normal text-[#5a5a5a]">{children} </span>
);

const Loading = () => <div className="py-12 text-center text-[13px] text-[#8a8a8a]">불러오는 중…</div>;

// 평가표 한 줄(상세 칸) — 이름 · 근거나 고르기 · 점수(/ 만점). 상자 없이 줄로만 나눈다
//    minus = 양수로 받아 「−n」(제재) · sign = 부호 그대로 「+n / −n」(가감)
const ScoreLine = ({
  label,
  pts,
  max,
  minus = false,
  sign = false,
  children,
}: {
  label: string;
  pts?: number | null;
  max?: number;
  minus?: boolean;
  sign?: boolean;
  children: ReactNode;
}) => {
  const red = pts != null && ((minus && pts > 0) || (sign && pts < 0));
  return (
    <div className="flex items-center gap-3 min-h-[48px] py-2 border-b border-[#ededed]">
      <span className="w-[88px] shrink-0 text-[13px] font-bold text-[#5a5a5a] break-keep">{label}</span>
      <div className="min-w-0 flex-1 text-[13px] text-[#131313] break-keep">{children}</div>
      <span className={`shrink-0 min-w-[56px] text-right tabular-nums whitespace-nowrap ${red ? "text-[#e91e3f]" : "text-[#131313]"}`}>
        {pts == null ? null : (
          <>
            <span className="text-[15px] font-black">{minus && pts ? `−${pts}` : sign ? signed(pts) : pts}</span>
            {max != null && <span className="text-[12px] font-bold text-[#a3a3a3]"> / {max}</span>}
          </>
        )}
      </span>
    </div>
  );
};
// 평가표 묶음 머리(기본 · 가감) — 이름과 그 묶음 합만
const ScoreHead = ({ label, value }: { label: string; value: ReactNode }) => (
  <div className="flex items-baseline justify-between gap-3 pt-5 pb-2 border-b border-[#ededed]">
    <span className="text-[12px] font-bold text-[#8a8a8a]">{label}</span>
    <span className="text-[12px] font-bold text-[#8a8a8a] tabular-nums whitespace-nowrap">{value}</span>
  </div>
);
// 글 높이만큼 자라는 한 줄 칸(사유 칸) — 값이 바뀔 때마다(입력 · 사람 바꿈 · 저장 뒤 되돌림) 높이를 다시 잰다
function GrowArea({ value, ...rest }: Omit<TextareaHTMLAttributes<HTMLTextAreaElement>, "value" | "rows"> & { value: string }) {
  const ref = useRef<HTMLTextAreaElement>(null);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${el.scrollHeight + 2}px`;
  }, [value]);
  return <textarea ref={ref} rows={1} value={value} {...rest} />;
}
// 운영자 가감 −/+ 단추 — 폰 숫자 자판엔 「-」가 없어 단추로도 넘긴다
const STEP_BTN =
  "inline-flex items-center justify-center shrink-0 w-9 h-9 rounded-full border border-[#a3a3a3] bg-white text-[16px] font-black text-[#131313] transition-colors hover:border-[#131313] outline-none focus-visible:ring-2 focus-visible:ring-[#e91e3f]/40 disabled:opacity-40 disabled:cursor-default";
// 평가표 숫자 칸(매너 · 활동 일수) — 짧게
const SMALL_NUM = `${inputClass} !w-16 !min-h-9 !py-1.5 text-center tabular-nums`;
// 등급표(설정) 칸 — 임의 grid-template 클래스는 이 빌드에서 안 먹어 style 로(메모 tailwind-v4-quirks)
const GRADE_COLS = "40px minmax(0,0.8fr) minmax(0,1.3fr) minmax(0,0.9fr)";
const GRADE_INPUT = `${inputClass} !min-h-9 !py-1.5 text-right tabular-nums`;

export default function AdminSupportersPage() {
  // 화면 가리개일 뿐이다 — 실제 방어는 /api/admin/supporters* 가 서버에서 한 번 더 한다
  const { isAdmin, gate } = useAdminGuard();
  const { notify, noticeEl } = useNotice();
  const { toast, toastEl } = useToast();

  const searchParams = useSearchParams();
  const rawTab = searchParams.get("tab");
  const tab: TabId = TAB_IDS.includes(rawTab as TabId) ? (rawTab as TabId) : "eval";

  const thisMonth = useMemo(() => monthKeyKST(0), []);
  const lastMonth = useMemo(() => monthKeyKST(-1), []);
  const [month, setMonth] = useState(thisMonth);

  const [isLoading, setIsLoading] = useState(true);
  const [loadFailed, setLoadFailed] = useState(false);
  const [rows, setRows] = useState<Row[]>([]);
  const [goals, setGoals] = useState<Goals>({ chat: 0, voiceMin: 0 });
  // 평가표 — 등급표 · 그 달 날 수(서버가 표와 함께 준다)
  const [grades, setGrades] = useState<Grade[]>(DEFAULT_GRADES);
  const [monthDays, setMonthDays] = useState(30);
  const [roleId, setRoleId] = useState("");

  // 행 편집은 로컬에만 두고 저장 버튼을 눌러야 서버로 간다
  const [edits, setEdits] = useState<Record<string, Edit>>({});
  const [savingId, setSavingId] = useState("");
  const [payTarget, setPayTarget] = useState<Row | null>(null);
  const [isPaying, setIsPaying] = useState(false);
  // 상세 칸에 연 서포터즈 — 편집값(edits)은 칸을 닫아도 남아 표의 "저장되지 않은 변경"으로 보인다
  const [selId, setSelId] = useState("");

  // ── 신고·피드백 ───────────────────────────────
  const [reportFilter, setReportFilter] = useState<ReportFilter>("all");
  const [reportKind, setReportKind] = useState("");
  const [reportQ, setReportQ] = useState("");
  // 저장하지 않은 답변을 두고 넘어가려 할 때 한 번 묻는다
  const [leaveAsk, setLeaveAsk] = useState<{ go: () => void } | null>(null);
  const [reports, setReports] = useState<Report[]>([]);
  const [reportCounts, setReportCounts] = useState({ open: 0, done: 0 });
  const [reportsLoading, setReportsLoading] = useState(true);
  const [reportsFailed, setReportsFailed] = useState(false);
  // 답변 대상 = 상세 칸에 연 건. 줄을 누르면 openReply 로 답변칸을 채워 연다
  const [replyTarget, setReplyTarget] = useState<Report | null>(null);
  const [delTarget, setDelTarget] = useState<Report | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);
  // 작성자는 답변이 달리면 못 지우므로(규칙), 답변한 뒤에 정리할 길은 관리자 삭제뿐이다
  const deleteReport = async () => {
    if (!delTarget || isDeleting) return;
    setIsDeleting(true);
    const res = await fetch(`/api/admin/supporters/reports?id=${encodeURIComponent(delTarget._id)}`, { method: "DELETE" }).catch(() => null);
    const d = await res?.json().catch(() => null);
    if (res?.ok && d?.success) {
      setReports((prev) => prev.filter((x) => x._id !== delTarget._id));
      // 「미처리 · 처리됨」 칸 숫자도 하나 줄인다
      const st = delTarget.status === "done" ? "done" : "open";
      setReportCounts((c) => ({ ...c, [st]: Math.max(0, c[st] - 1) }));
      // 메뉴 · 대시보드의 미처리 신고 숫자를 바로 다시 센다
      try { window.dispatchEvent(new Event(ADMIN_COUNTS_EVENT)); } catch {}
      notify("삭제했습니다.");
    } else {
      notify(d?.error || "삭제하지 못했습니다.", true);
    }
    setDelTarget(null);
    setIsDeleting(false);
  };
  const [replyText, setReplyText] = useState("");
  const [replyDone, setReplyDone] = useState(false);
  const [isReplying, setIsReplying] = useState(false);

  // ── 설정 ─────────────────────────────────────
  //    supSaved: 불러온(또는 마지막으로 저장한) 값 · supDraft: 고친 값(null = 고친 것 없음). 역할 목록은 디스코드 역할
  const [supSaved, setSupSaved] = useState<SupSet | null>(null);
  const [supDraft, setSupDraft] = useState<SupSet | null>(null);
  const [supSaving, setSupSaving] = useState(false);
  const [supLoadFailed, setSupLoadFailed] = useState(false);
  const [guildRoles, setGuildRoles] = useState<{ id: string; name: string; color?: string }[]>([]);
  // 등급표(평가표) — gradeSaved: 불러온 값 · gradeDraft: 고친 칸(null = 고친 것 없음)
  const [gradeSaved, setGradeSaved] = useState<Grade[] | null>(null);
  const [gradeDraft, setGradeDraft] = useState<GradeForm[] | null>(null);
  const loadSup = useCallback(() => {
    fetch("/api/admin/supporters/grades", { cache: "no-store" })
      .then((r) => r.json())
      .catch(() => null)
      .then((d) => {
        if (d?.success) setGradeSaved(checkGrades(d.grades).grades || DEFAULT_GRADES);
        else setSupLoadFailed(true);
      });
    fetch("/api/bot-settings", { cache: "no-store" })
      .then((r) => r.json())
      .catch(() => null)
      .then((d) => {
        if (d?.success && d.data) {
          setSupSaved(supOf(d.data));
          setSupLoadFailed(false);
        } else setSupLoadFailed(true);
      });
    fetch("/api/discord-roles", { cache: "no-store" })
      .then((r) => r.json())
      .then((d) => setGuildRoles(Array.isArray(d?.data) ? d.data : []))
      .catch(() => {});
  }, []);
  useEffect(() => {
    if (isAdmin && tab === "settings" && !supSaved) loadSup();
  }, [isAdmin, tab, supSaved, loadSup]);

  const fetchRows = useCallback(
    (m: string, keepEdits = false) => {
      setIsLoading(true);
      fetch(`/api/admin/supporters?month=${m}`, { cache: "no-store" })
        .then((r) => r.json())
        .catch(() => null)
        .then((d) => {
          if (d?.success && Array.isArray(d.rows)) {
            const days = toInt(d.monthDays) || 30;
            const list: Row[] = d.rows.map((r: any) => ({
              userId: String(r.userId || ""),
              name: r.name || r.userId || "",
              avatar: r.avatar || "",
              chatCount: toInt(r.chatCount),
              voiceMin: toInt(r.voiceMin),
              auto: r.auto ? normAuto(r.auto) : ZERO_AUTO,
              eval: normEval(r.eval),
            }));
            setRows(list);
            setGoals({ chat: toInt(d.goals?.chat), voiceMin: toInt(d.goals?.voiceMin) });
            setGrades(checkGrades(d.grades).grades || DEFAULT_GRADES);
            setMonthDays(days);
            setRoleId(d.roleId || "");
            // 📌 월을 바꾸면 편집 중이던 값은 버린다 — 같은 userId 라도 다른 달의 평가라 섞이면 안 된다
            //    같은 달을 다시 받을 때(지급 · 409 뒤)는 다른 줄의 저장 안 한 입력을 남긴다 — 지급 완료 줄만 서버 값으로
            setEdits((prev) =>
              Object.fromEntries(
                list.map((r) => {
                  const old = prev[r.userId];
                  return [r.userId, keepEdits && old && r.eval?.status !== "paid" ? old : editOf(r.eval, days)];
                })
              )
            );
            setLoadFailed(false);
          } else {
            setRows([]);
            setEdits({});
            setLoadFailed(true);
          }
        })
        .finally(() => setIsLoading(false));
    },
    []
  );

  useEffect(() => {
    if (isAdmin) fetchRows(month);
  }, [isAdmin, month, fetchRows]);

  // 탭과 무관하게 한 번은 받는다 — 평가 탭에 있어도 탭 이름 옆 미처리 건수는 보여야 한다
  const fetchReports = useCallback((filter: ReportFilter) => {
    setReportsLoading(true);
    fetch(`/api/admin/supporters/reports?status=${filter}`, { cache: "no-store" })
      .then((r) => r.json())
      .catch(() => null)
      .then((d) => {
        if (d?.success && Array.isArray(d.reports)) {
          setReports(d.reports.map(normReport));
          setReportCounts({ open: toInt(d.counts?.open), done: toInt(d.counts?.done) });
          setReportsFailed(false);
        } else {
          setReports([]);
          setReportsFailed(true);
        }
      })
      .finally(() => setReportsLoading(false));
  }, []);

  useEffect(() => {
    if (isAdmin) fetchReports(reportFilter);
  }, [isAdmin, reportFilter, fetchReports]);

  const setEdit = (userId: string, patch: Partial<Edit>) =>
    setEdits((prev) => ({ ...prev, [userId]: { ...(prev[userId] || editOf(null, monthDays)), ...patch } }));

  // ── 저장 (draft) ─────────────────────────────
  //    등급 · 점수는 서버가 다시 계산해 굳힌다 — 화면은 평가표 칸만 보낸다
  const saveRow = async (row: Row) => {
    if (savingId) return;
    const e = edits[row.userId] || editOf(row.eval, monthDays);
    setSavingId(row.userId);
    const res = await fetch("/api/admin/supporters", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        userId: row.userId,
        userName: row.name,
        month,
        care: e.care,
        events: e.events,
        manner: optInt(e.manner),
        activeDays: optInt(e.activeDays),
        adjust: adjOf(e.adjust),
        adjustNote: e.adjustNote.trim(),
        // 빈칸은 null — 서버가 그 등급의 값으로 저장한다. toInt("") 는 0 이라 0 XP 가 저장됐다
        xp: optInt(e.xp),
        point: optInt(e.point),
        note: e.note.trim(),
      }),
    }).catch(() => null);
    const d = await res?.json().catch(() => null);
    setSavingId("");

    if (res?.ok && d?.success && d.eval) {
      const saved = normEval(d.eval) as Eval;
      setRows((prev) => prev.map((r) => (r.userId === row.userId ? { ...r, eval: saved, auto: saved.scores?.auto ? normAuto(saved.scores.auto) : r.auto } : r)));
      setEdits((prev) => ({ ...prev, [row.userId]: editOf(saved, monthDays) }));
      notify(`${row.name} 님을 ${saved.grade} 등급으로 저장했습니다.`);
    } else if (res?.status === 409) {
      // 이미 지급된 평가 — 화면이 낡았을 수 있으니 다시 받아 잠근다
      notify("이미 지급된 평가라 수정할 수 없습니다.", true);
      fetchRows(month, true);
    } else {
      notify(d?.message || d?.error || "저장에 실패했습니다.", true);
    }
  };

  // ── 지급 (draft → paid) ───────────────────────
  const doPay = async () => {
    if (!payTarget || isPaying) return;
    setIsPaying(true);
    const res = await fetch("/api/admin/supporters/pay", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ userId: payTarget.userId, month }),
    }).catch(() => null);
    const d = await res?.json().catch(() => null);
    setIsPaying(false);

    if (res?.ok && d?.success) {
      const name = payTarget.name;
      setPayTarget(null);
      // paidAt 은 서버가 찍는다 — 다시 받아서 잠금과 날짜를 맞춘다
      fetchRows(month, true);
      notify(d.dmSent ? `${name} · ${month} 보상을 지급했습니다. 본인에게 DM 을 보냈습니다.` : `${name} · ${month} 보상을 지급했습니다. DM 은 보내지 못해 알림함에만 남겼습니다.`);
    } else {
      notify(d?.message || d?.error || "지급에 실패했습니다.", true);
    }
  };

  // ── 답변 (상세 칸) ───────────────────────────
  const openReply = (r: Report) => {
    setReplyText(r.adminReply);
    setReplyDone(r.status === "done");
    setReplyTarget(r);
  };
  const sendReply = async () => {
    if (!replyTarget || isReplying) return;
    const text = replyText.trim().slice(0, REPLY_MAX);
    const status: ReportStatus = replyDone ? "done" : "open";
    // 답변이 그대로면 보내지 않는다 — 서버가 adminReply 를 받으면 repliedAt 을 새로 찍는다
    const body: { id: string; status: ReportStatus; adminReply?: string } = { id: replyTarget._id, status };
    if (text !== replyTarget.adminReply) body.adminReply = text;

    setIsReplying(true);
    const res = await fetch("/api/admin/supporters/reports", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    }).catch(() => null);
    const d = await res?.json().catch(() => null);
    setIsReplying(false);

    if (res?.ok && d?.success) {
      const saved: Report = d.report
        ? normReport({ ...replyTarget, ...d.report })
        : { ...replyTarget, status, adminReply: text, repliedAt: text ? new Date().toISOString() : replyTarget.repliedAt };
      const before = replyTarget.status;
      // 지금 칩과 안 맞게 된 건은 목록에서 빼고, 건수는 서버를 다시 부르지 않고 차이만 옮긴다
      setReports((prev) =>
        prev.flatMap((r) => (r._id !== saved._id ? [r] : reportFilter === "all" || reportFilter === saved.status ? [saved] : []))
      );
      if (before !== saved.status) {
        setReportCounts((c) => ({
          open: Math.max(0, c.open + (saved.status === "open" ? 1 : -1)),
          done: Math.max(0, c.done + (saved.status === "done" ? 1 : -1)),
        }));
        // 처리 상태가 바뀌었다 — 메뉴 · 대시보드의 미처리 신고 숫자를 바로 다시 센다
        try { window.dispatchEvent(new Event(ADMIN_COUNTS_EVENT)); } catch {}
      }
      // 옆 칸은 저장된 값으로 그대로 — ‹ › 로 이어서 처리한다(거르기에서 빠진 건은 칸도 닫힌다)
      openReply(saved);
      notify(saved.status === "done" ? "답변을 저장하고 처리됨으로 표시했습니다." : "답변을 저장했습니다.");
    } else {
      notify(d?.message || d?.error || "저장에 실패했습니다.", true);
    }
  };

  const sup = supDraft || supSaved;
  const supChanged = (k: keyof SupSet) => !!supDraft && !!supSaved && supDraft[k].trim() !== supSaved[k].trim();
  const gradeForm = gradeDraft || (gradeSaved ? gradeFormOf(gradeSaved) : null);
  // 등급표 한 칸이 바뀌었나 — 글자 그대로가 아니라 숫자로 비교(「0100」 같은 것은 같은 값)
  const gradeCellChanged = (i: number, k: "min" | "xp" | "point") =>
    !!gradeDraft && !!gradeSaved && (gradeDraft[i][k].trim() === "" || Number(gradeDraft[i][k]) !== gradeSaved[i][k]);
  const gradeRowChanged = (i: number) => gradeCellChanged(i, "min") || gradeCellChanged(i, "xp") || gradeCellChanged(i, "point");
  const gradeDirty = !!gradeDraft && gradeDraft.some((_, i) => gradeRowChanged(i));
  const supDirty = SUP_KEYS.some(supChanged) || gradeDirty;
  const setSup = (patch: Partial<SupSet>) => setSupDraft((d) => ({ ...(d || supSaved || supOf(null)), ...patch }));
  const setGradeCell = (i: number, k: "min" | "xp" | "point", v: string) =>
    setGradeDraft((d) => {
      const base = d || (gradeSaved ? gradeFormOf(gradeSaved) : gradeFormOf(DEFAULT_GRADES));
      return base.map((r, j) => (j === i ? { ...r, [k]: v.replace(/[^\d]/g, "") } : r));
    });
  const saveSup = async () => {
    if (supSaving) return;
    const body: Record<string, string | number> = {};
    if (supDraft && supSaved) {
      for (const k of SUP_KEYS) {
        if (!supChanged(k)) continue;
        const v = supDraft[k].trim();
        if (k === "supporterRoleId") { body[k] = v; continue; }
        const n = Number(v);
        if (!/^\d+$/.test(v) || n > SUP_NUM_MAX[k]) return toast(`${SUP_LABEL[k]}은(는) 0~${SUP_NUM_MAX[k].toLocaleString()} 사이 정수로 입력해 주세요.`, true);
        body[k] = n;
      }
    }
    // 등급표는 다섯 줄을 통째로 — 보내기 전에 서버와 같은 검사를 한 번 한다
    let gradeBody: Grade[] | null = null;
    if (gradeDirty && gradeDraft) {
      const checked = checkGrades(gradeDraft.map((r) => ({ grade: r.grade, min: r.min.trim() === "" ? NaN : Number(r.min), xp: r.xp.trim() === "" ? NaN : Number(r.xp), point: r.point.trim() === "" ? NaN : Number(r.point) })));
      if (!checked.grades) return toast(checked.error || "등급표를 확인해 주세요.", true);
      gradeBody = checked.grades;
    }
    setSupSaving(true);
    let ok = true;
    let msg = "";
    if (Object.keys(body).length) {
      const res = await fetch("/api/bot-settings", { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) }).catch(() => null);
      const d = await res?.json().catch(() => null);
      if (res?.ok && d?.success && d.data) {
        setSupSaved(supOf(d.data));
        setSupDraft(null);
      } else {
        ok = false;
        msg = d?.message || "";
      }
    }
    if (gradeBody) {
      const res = await fetch("/api/admin/supporters/grades", { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ grades: gradeBody }) }).catch(() => null);
      const d = await res?.json().catch(() => null);
      if (res?.ok && d?.success) {
        const saved = checkGrades(d.grades).grades || gradeBody;
        setGradeSaved(saved);
        setGradeDraft(null);
        setGrades(saved);
      } else {
        ok = false;
        msg = msg || d?.error || "";
      }
    }
    setSupSaving(false);
    if (ok) {
      toast("저장했습니다.");
      // 평가 표의 등급표 · 목표 · 역할이 바뀐다 — 저장 안 한 평가 입력은 그대로 두고 다시 받는다
      fetchRows(month, true);
    } else {
      toast(msg || "저장에 실패했습니다.", true);
    }
  };
  const roleNameOf = (id: string) => guildRoles.find((r) => r.id === id)?.name || id;
  const supText = (k: keyof SupSet, v: string) =>
    k === "supporterRoleId" ? (v ? roleNameOf(v) : "지정 안 함") : `${(Number(v) || 0).toLocaleString()}${k === "supporterGoalVoiceMin" ? "분" : k === "supporterGoalChat" ? "회" : ""}`;
  const GRADE_CELL_LABEL = { min: "최소 점수", xp: "XP", point: "빙옥" } as const;
  const gradeCellText = (k: "min" | "xp" | "point", v: string | number) =>
    String(v).trim() === "" ? "빈 칸" : `${Number(v).toLocaleString()}${k === "min" ? "점" : ""}`;
  const supChanges = [
    ...(supDraft && supSaved ? SUP_KEYS.filter(supChanged).map((k) => `${SUP_LABEL[k]} ${supText(k, supSaved[k])} → ${supText(k, supDraft[k])}`) : []),
    ...(gradeDraft && gradeSaved
      ? gradeDraft.flatMap((r, i) =>
          (["min", "xp", "point"] as const)
            .filter((k) => gradeCellChanged(i, k))
            .map((k) => `${r.grade} 등급 ${GRADE_CELL_LABEL[k]} ${gradeCellText(k, gradeSaved[i][k])} → ${gradeCellText(k, r[k])}`)
        )
      : []),
  ];

  if (gate) return gate;

  const hasGoal = goals.chat > 0 || goals.voiceMin > 0;
  const evaluated = rows.filter((r) => r.eval).length;
  const paid = rows.filter((r) => r.eval?.status === "paid").length;
  // 지급은 서버에 저장된 draft 로 나가므로 모달도 편집칸이 아니라 저장본을 보여 준다
  const payEval = payTarget?.eval || null;
  const dlLabel = "text-[12px] font-bold text-[#5a5a5a] shrink-0";

  // 한 줄의 점수 — 지급한 줄은 그때 굳힌 값, 나머지는 지금 고친 칸으로 미리 계산(저장하면 서버가 같은 계산으로 굳힌다)
  const calcOf = (r: Row, e: Edit) => {
    const sv = r.eval?.scores;
    if (r.eval?.status === "paid") {
      const items = sv?.items || null;
      return {
        total: typeof sv?.total === "number" ? sv.total : null,
        items,
        // 첫 판 스냅샷(신고가 기본 점수에 있던 때)은 items.report 를 가산 줄로 보여 준다
        base: typeof sv?.base === "number" ? sv.base : items ? (["chat", "voice", "care", "event", "notice", "manner"] as const).reduce((s, k) => s + (Number(items[k]) || 0), 0) : null,
        report: typeof sv?.report === "number" ? sv.report : Number(items?.report) || 0,
        adjust: Number(sv?.adjust) || 0,
        penalty: sv?.penalty || 0,
        goal: sv?.goal || goals,
        auto: sv?.auto ? normAuto(sv.auto) : r.auto,
        removed: !!sv?.removed,
        grade: r.eval.grade,
        gradeXp: r.eval.xp,
        gradePoint: r.eval.point,
        xp: r.eval.xp,
        point: r.eval.point,
      };
    }
    const sc = scoreOf({
      act: { chatCount: r.chatCount, voiceMin: r.voiceMin },
      goals,
      auto: r.auto,
      inputs: { care: e.care, events: e.events, manner: e.manner, activeDays: e.activeDays, adjust: adjOf(e.adjust) },
      monthDays,
    });
    const g = gradeOf(sc.total, grades, sc.removed);
    return {
      total: sc.total as number | null,
      items: sc.items as Items | null,
      base: sc.base as number | null,
      report: sc.report,
      adjust: sc.adjust,
      penalty: sc.penalty,
      goal: sc.goal,
      auto: r.auto,
      removed: sc.removed,
      grade: g.grade,
      gradeXp: g.xp,
      gradePoint: g.point,
      xp: e.xp.trim() === "" ? g.xp : toInt(e.xp),
      point: e.point.trim() === "" ? g.point : toInt(e.point),
    };
  };

  // 한 줄의 편집 상태 — 표와 상세 칸이 같은 판정을 쓴다
  const stateOf = (r: Row) => {
    const e = edits[r.userId] || editOf(r.eval, monthDays);
    const locked = r.eval?.status === "paid";
    const c = calcOf(r, e);
    // 저장한 뒤 자동 칸(활동 · 신고 · 공지 · 제재)이나 등급표가 바뀌어 지금 계산이 저장본과 다르면 다시 저장해야 지급할 수 있다
    //    (지급은 저장본으로 나간다 — 화면에 보이는 값과 다른 값이 나가지 않게)
    const stale =
      !!r.eval && !locked && !!r.eval.scores &&
      (c.total !== r.eval.scores.total || c.grade !== r.eval.grade || c.xp !== r.eval.xp || c.point !== r.eval.point);
    const dirty = r.eval ? stale || sig(e, monthDays) !== sig(editOf(r.eval, monthDays), monthDays) : true;
    return {
      e,
      c,
      locked,
      dirty,
      canSave: !locked && dirty && !savingId,
      // 지급은 서버에 저장된 draft 를 기준으로 나간다 — 안 저장한 편집이 있으면 먼저 저장하게 막는다
      canPay: r.eval?.status === "draft" && !dirty && !savingId,
      busy: savingId === r.userId,
    };
  };

  const statusChips = (r: Row) => {
    const { locked, dirty } = stateOf(r);
    return (
      <span className="inline-flex flex-wrap items-center gap-1.5">
        {locked ? (
          <StatusChip tone="ok">지급 완료</StatusChip>
        ) : r.eval ? (
          <>
            <StatusChip tone="info">저장됨</StatusChip>
            {dirty && <StatusChip tone="warn">저장되지 않은 변경</StatusChip>}
          </>
        ) : (
          <StatusChip tone="neutral">미평가</StatusChip>
        )}
      </span>
    );
  };

  const rateLine = (label: string, value: number, goal: number, block: boolean) => (
    <span className={`${block ? "block" : ""} text-[12px] font-bold tabular-nums ${pct(value, goal) >= 100 ? "text-[#e91e3f]" : "text-[#5a5a5a]"}`}>
      {label} {pct(value, goal)}%
    </span>
  );

  const evalCols: Column<Row>[] = [
    {
      key: "who",
      label: "서포터즈",
      mobile: "title",
      render: (r) => (
        <span className="flex items-center gap-2.5 min-w-0">
          {r.avatar ? (
            <img src={r.avatar} alt="" className="w-8 h-8 rounded-full bg-[#f2f2f2] object-cover shrink-0" />
          ) : (
            <span className="w-8 h-8 rounded-full bg-[#f2f2f2] shrink-0" />
          )}
          <span className="min-w-0 max-w-40">
            <span className="block text-[13px] font-bold text-[#131313] truncate">{r.name}</span>
            <span className="block text-[11px] font-normal text-[#8a8a8a] tabular-nums truncate">{r.userId}</span>
          </span>
        </span>
      ),
    },
    {
      key: "chat",
      label: "채팅",
      align: "right",
      render: (r) => (
        <span className="font-bold text-[#131313] tabular-nums"><Mob>채팅</Mob>{r.chatCount.toLocaleString()}</span>
      ),
    },
    {
      key: "voice",
      label: "음성",
      align: "right",
      render: (r) => (
        <span className="font-bold text-[#131313] tabular-nums">
          <Mob>음성</Mob>{r.voiceMin.toLocaleString()}<span className="ml-0.5 text-[12px] font-normal text-[#8a8a8a]">분</span>
        </span>
      ),
    },
    {
      key: "rate",
      label: "달성률",
      align: "right",
      mobile: "hide",
      render: (r) =>
        !hasGoal ? (
          <span className="text-[#a3a3a3]">-</span>
        ) : (
          <>
            {goals.chat > 0 && rateLine("채팅", r.chatCount, goals.chat, true)}
            {goals.voiceMin > 0 && rateLine("음성", r.voiceMin, goals.voiceMin, true)}
          </>
        ),
    },
    {
      key: "score",
      label: "점수",
      align: "right",
      render: (r) => {
        const t = stateOf(r).c.total;
        return t == null ? (
          <span className="text-[#a3a3a3]"><Mob>점수</Mob>-</span>
        ) : (
          <span className="font-black text-[#131313] tabular-nums"><Mob>점수</Mob>{t}</span>
        );
      },
    },
    {
      key: "grade",
      label: "등급",
      render: (r) => {
        const g = stateOf(r).c.grade;
        return g ? (
          <span className="font-black text-[#131313]"><Mob>등급</Mob>{g}</span>
        ) : (
          <span className="text-[#a3a3a3]"><Mob>등급</Mob>-</span>
        );
      },
    },
    {
      key: "xp",
      label: "XP",
      align: "right",
      render: (r) => (
        <span className="font-bold text-[#131313] tabular-nums"><Mob>XP</Mob>{stateOf(r).c.xp.toLocaleString()}</span>
      ),
    },
    {
      key: "point",
      label: "빙옥",
      align: "right",
      render: (r) => (
        <span className="font-bold text-[#131313] tabular-nums"><Mob>빙옥</Mob>{stateOf(r).c.point.toLocaleString()}</span>
      ),
    },
    {
      key: "note",
      label: "코멘트",
      mobile: "hide",
      render: (r) => {
        const { e } = stateOf(r);
        const preview = notePreview(e.note);
        return (
          <span className={`block max-w-40 truncate ${preview ? "text-[#131313]" : "text-[#a3a3a3]"}`} title={preview ? e.note : undefined}>
            {preview || "없음"}
          </span>
        );
      },
    },
    {
      key: "status",
      label: "상태",
      render: (r) => (
        <span className="inline-flex flex-wrap items-center gap-x-2 gap-y-1">
          {statusChips(r)}
          {r.eval?.status === "paid" && <span className="text-[12px] text-[#8a8a8a] tabular-nums">{fmtDate(r.eval?.paidAt)}</span>}
        </span>
      ),
    },
  ];

  // ── 신고 줄 ──
  // 삭제 · 거르기로 목록에서 빠진 건은 칸도 닫는다
  const replyOpen = tab === "reports" && !!replyTarget && reports.some((x) => x._id === replyTarget._id);
  const rq = reportQ.trim().toLowerCase();
  const reportPool = reports.filter((r) => !rq || [r.userName, r.target, r.content, r.adminReply].some((v) => v.toLowerCase().includes(rq)));
  const reportList = reportKind ? reportPool.filter((r) => r.type === reportKind) : reportPool;
  const openReports = reportList.filter((r) => r.status === "open");
  const doneReports = reportList.filter((r) => r.status === "done");
  const reportOrder = [...openReports, ...doneReports];
  const replyDirty = !!replyTarget && (replyText.trim() !== replyTarget.adminReply || replyDone !== (replyTarget.status === "done"));
  // 답변을 보내는 중에는 다른 건으로 바꾸지 않는다 — 보내는 대상이 바뀌면 안 된다
  const leaveReply = (go: () => void) => { if (isReplying) return; if (replyDirty) setLeaveAsk({ go }); else go(); };
  const pickReport = (r: Report) => { if (replyTarget?._id === r._id) return; sfxTick(); leaveReply(() => openReply(r)); };
  const reportRow = (r: Report) => (
    <ListRow key={r._id} on={replyOpen && replyTarget?._id === r._id} onOpen={() => pickReport(r)}>
      <span className={`hidden @2xl:block w-12 shrink-0 text-[13px] font-black ${REPORT_KIND[r.type].c}`}>{REPORT_KIND[r.type].l}</span>
      <span className={`hidden @2xl:block w-[104px] shrink-0 text-[14px] font-black leading-normal ${WRAP}`}>{r.userName}</span>
      <div className="min-w-0 flex-1">
        <p className="@2xl:hidden mb-0.5 flex flex-wrap items-baseline gap-x-2 text-[12px] font-bold text-[#8a8a8a] tabular-nums">
          <b className={`text-[13px] font-black ${REPORT_KIND[r.type].c}`}>{REPORT_KIND[r.type].l}</b>
          <b className={`text-[13px] font-black text-[#131313] ${WRAP}`}>{r.userName}</b>
          <span>{dt(r.createdAt)}</span>
          {r.adminReply && <span className="font-extrabold text-[#0a7d4b]">답변함</span>}
        </p>
        <p className={`text-[14px] font-bold leading-normal ${WRAP}`}>
          {r.type === "report" && r.target && <span className="mr-2 text-[13px] font-black text-[#5a5a5a]">대상 {r.target}</span>}
          {r.content.replace(/\s+/g, " ").trim()}
        </p>
      </div>
      <span className="hidden @2xl:block w-12 shrink-0 text-right text-[12px] font-extrabold text-[#0a7d4b]">{r.adminReply ? "답변함" : ""}</span>
      <span className="hidden @2xl:block w-[92px] shrink-0 text-right text-[12px] font-bold text-[#8a8a8a] tabular-nums whitespace-nowrap">{dt(r.createdAt)}</span>
    </ListRow>
  );

  // 상세 칸 — 탭을 옮기면 다른 탭의 칸은 닫힌 것으로 본다
  const selRow = tab === "eval" ? rows.find((r) => r.userId === selId) || null : null;
  const sel = selRow ? stateOf(selRow) : null;

  return (
    <>
      <AdminPage
        section="운영"
        // 📌 제목은 탭과 무관하게 고정 — 탭마다 바꾸면 글자 수 따라 머리가 달라져 탭 줄이 밀린다(메모: tabs-never-move)
        title="서포터즈"
        footer={
          tab === "settings" ? (
            <SaveBar dirty={supDirty} changes={supChanges} onSave={saveSup} onReset={() => { setSupDraft(null); setGradeDraft(null); }} saving={supSaving} />
          ) : undefined
        }
        tabs={
          <AdminTabs
            tabs={(Object.keys(TAB_META) as TabId[]).map((id) => ({
              id,
              short: TAB_META[id].short,
              n: id === "reports" ? reportCounts.open : undefined,
            }))}
            current={tab}
            hrefOf={(id) => `/admin/supporters?tab=${id}`}
          />
        }
      >
        {/* ═══ 평가 ═══ */}
        {tab === "eval" && (
          <>
            <Toolbar
              right={
                <span className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[12px] text-[#5a5a5a] tabular-nums">
                  <span>인원 <b className="text-[#131313]">{rows.length}</b></span>
                  <span>평가 완료 <b className="text-[#131313]">{evaluated}</b></span>
                  <span>지급 완료 <b className="text-[#131313]">{paid}</b></span>
                  {hasGoal && (
                    <span>
                      목표{goals.chat > 0 && <> 채팅 <b className="text-[#131313]">{goals.chat.toLocaleString()}</b></>}
                      {goals.voiceMin > 0 && <> 음성 <b className="text-[#131313]">{goals.voiceMin.toLocaleString()}분</b></>}
                    </span>
                  )}
                </span>
              }
            >
              <Segmented
                options={[
                  { v: thisMonth, l: "이번 달" },
                  { v: lastMonth, l: "지난 달" },
                ]}
                value={month}
                onChange={(v) => { setSelId(""); setMonth(v); }}
              />
              <span className="text-[13px] font-bold text-[#131313] tabular-nums">{month}</span>
            </Toolbar>

            {isLoading ? (
              <Loading />
            ) : loadFailed ? (
              // 예전엔 위 배너 + 아래 빈 칸으로 같은 실패를 두 번 알렸다 — 한 칸으로 합친다
              <EmptyRow>
                목록을 불러오지 못했습니다 (/api/admin/supporters 응답 없음).{" "}
                <button onClick={() => fetchRows(month)} className="text-[#e91e3f] font-bold underline underline-offset-2 outline-none focus-visible:underline">
                  다시 불러오기
                </button>
              </EmptyRow>
            ) : !roleId && rows.length === 0 ? (
              <EmptyRow>
                서포터즈 역할이 지정되지 않았습니다.{" "}
                <Link href="/admin/supporters?tab=settings" className="text-[#e91e3f] font-bold underline underline-offset-2">
                  역할 지정
                </Link>
              </EmptyRow>
            ) : rows.length === 0 ? (
              <EmptyRow>서포터즈 역할을 가진 멤버가 없습니다.</EmptyRow>
            ) : (
              <DataTable
                columns={evalCols}
                rows={rows}
                rowKey={(r) => r.userId}
                onRowClick={(r) => setSelId(r.userId)}
                selectedKey={selRow ? selRow.userId : null}
              />
            )}
          </>
        )}

        {/* ═══ 설정 ═══ */}
        {tab === "settings" && (
          supLoadFailed && !sup ? (
            <EmptyRow>
              설정을 불러오지 못했습니다.{" "}
              <button onClick={loadSup} className="text-[#e91e3f] font-bold underline underline-offset-2 outline-none focus-visible:underline">
                다시 불러오기
              </button>
            </EmptyRow>
          ) : !sup ? (
            <Loading />
          ) : (
            <PanelGrid>
              <Panel title="서포터즈 역할" flush>
                <FieldRow label="역할" changed={supChanged("supporterRoleId")} hint="환경변수 DISCORD_SUPPORTER_ROLE_ID 가 있으면 그 값이 우선합니다">
                  <Dropdown
                    theme="light"
                    buttonClassName={DD}
                    value={sup.supporterRoleId}
                    onChange={(v) => setSup({ supporterRoleId: v })}
                    placeholder="역할을 선택하세요"
                    options={[
                      { value: "", label: "지정 안 함" },
                      ...guildRoles.map((r) => ({ value: r.id, label: r.name, color: r.color })),
                      ...(sup.supporterRoleId && guildRoles.length && !guildRoles.some((r) => r.id === sup.supporterRoleId)
                        ? [{ value: sup.supporterRoleId, label: `삭제된 역할 (${sup.supporterRoleId})` }]
                        : []),
                    ]}
                  />
                </FieldRow>
              </Panel>
              <Panel title="월 평가 기준" flush>
                <FieldRow label="월 목표 채팅" changed={supChanged("supporterGoalChat")} hint="0 이면 목표 없음">
                  <Inline>
                    <input type="number" min={0} inputMode="numeric" aria-label="월 목표 채팅" value={sup.supporterGoalChat}
                      onChange={(ev) => setSup({ supporterGoalChat: ev.target.value })} className={numClass} />
                    회
                  </Inline>
                </FieldRow>
                <FieldRow label="월 목표 음성" changed={supChanged("supporterGoalVoiceMin")} hint="0 이면 목표 없음">
                  <Inline>
                    <input type="number" min={0} inputMode="numeric" aria-label="월 목표 음성" value={sup.supporterGoalVoiceMin}
                      onChange={(ev) => setSup({ supporterGoalVoiceMin: ev.target.value })} className={numClass} />
                    분
                  </Inline>
                </FieldRow>
              </Panel>
              {/* 📌 2026-12-05 평가표 등급표 — 점수가 최소 점수 이상인 가장 높은 등급, 그 등급의 XP · 빙옥을 지급한다. D 는 0점부터 고정 */}
              <Panel title="등급표" flush>
                {!gradeForm ? (
                  <Loading />
                ) : (
                  <div>
                    <div className="grid items-center gap-x-3 py-2.5 border-b border-[#ededed] text-[12px] font-bold text-[#5a5a5a]" style={{ gridTemplateColumns: GRADE_COLS }}>
                      <span>등급</span>
                      <span className="text-right">최소 점수</span>
                      <span className="text-right">XP</span>
                      <span className="text-right">빙옥</span>
                    </div>
                    {gradeForm.map((r, i) => (
                      <div key={r.grade} className="grid items-center gap-x-3 py-2 border-b border-[#ededed] last:border-b-0" style={{ gridTemplateColumns: GRADE_COLS }}>
                        <span className="flex items-center gap-1.5 text-[16px] font-black text-[#131313]">
                          {r.grade}
                          {gradeRowChanged(i) && <span aria-label="바뀜" className="w-1.5 h-1.5 rounded-full bg-[#e91e3f]" />}
                        </span>
                        {r.grade === "D" ? (
                          <span className="pr-3 text-right text-[14px] text-[#5a5a5a] tabular-nums">0</span>
                        ) : (
                          <input aria-label={`${r.grade} 등급 최소 점수`} type="text" inputMode="numeric" maxLength={3} value={r.min}
                            onChange={(ev) => setGradeCell(i, "min", ev.target.value)} className={GRADE_INPUT} />
                        )}
                        <input aria-label={`${r.grade} 등급 XP`} type="text" inputMode="numeric" value={r.xp === "" ? "" : Number(r.xp).toLocaleString()}
                          onChange={(ev) => setGradeCell(i, "xp", ev.target.value.slice(0, 17))} className={GRADE_INPUT} />
                        <input aria-label={`${r.grade} 등급 빙옥`} type="text" inputMode="numeric" value={r.point === "" ? "" : Number(r.point).toLocaleString()}
                          onChange={(ev) => setGradeCell(i, "point", ev.target.value.slice(0, 17))} className={GRADE_INPUT} />
                      </div>
                    ))}
                  </div>
                )}
              </Panel>
            </PanelGrid>
          )
        )}

        {/* ═══ 신고·피드백 ═══ */}
        {tab === "reports" && (
          <>
            <ListBar
              right={
                <Btn variant="secondary" onClick={() => { sfxTick(); fetchReports(reportFilter); }} disabled={reportsLoading}>
                  새로 고침
                </Btn>
              }
            >
              <ListSearch value={reportQ} onChange={setReportQ} placeholder="작성자, 대상, 내용" />
              <PillMenu name="상태" width={180} value={reportFilter === "all" ? "" : reportFilter} onChange={(v) => setReportFilter((v || "all") as ReportFilter)}
                options={[{ v: "", l: "전체" }, { v: "open", l: "미처리", n: reportCounts.open }, { v: "done", l: "처리됨", n: reportCounts.done }]} />
              <PillMenu name="종류" width={180} value={reportKind} onChange={setReportKind}
                options={[{ v: "", l: "전체" }, ...(["report", "feedback"] as ReportType[]).map((t) => ({ v: t, l: REPORT_KIND[t].l, n: reportPool.filter((r) => r.type === t).length }))]} />
            </ListBar>

            {reportsLoading ? <ListSkeleton /> : reportsFailed ? (
              <ListEmpty>
                목록을 불러오지 못했습니다.
                <span className="mt-3 block"><Btn variant="secondary" size="sm" onClick={() => fetchReports(reportFilter)}>다시 불러오기</Btn></span>
              </ListEmpty>
            ) : !reportList.length ? (
              <ListEmpty>{rq || reportKind ? "검색 결과가 없습니다." : reportFilter === "open" ? "미처리 건이 없습니다." : reportFilter === "done" ? "처리한 건이 없습니다." : "들어온 건이 없습니다."}</ListEmpty>
            ) : (
              <ListBody paneOpen={replyOpen}>
                {openReports.length > 0 && <section><DayBar bad title={`미처리 ${openReports.length}`} />{openReports.map(reportRow)}</section>}
                {monthsOf(doneReports, (r) => r.createdAt).map((g) => <section key={g.m}><DayBar title={g.head} sum={`${g.items.length}건`} />{g.items.map(reportRow)}</section>)}
              </ListBody>
            )}

            {/* 신고 칸 — 원문 · 답변 · 처리 · 삭제 */}
            <DetailPane
              open={replyOpen}
              onClose={() => leaveReply(() => setReplyTarget(null))}
              docked
              dockKey="supporters-reports"
              width={440}
              dirty={replyDirty}
              onSave={() => { if (replyDirty) void sendReply(); }}
              title={replyTarget?.userName || ""}
              nav={replyTarget ? navOf(reportOrder, reportOrder.findIndex((r) => r._id === replyTarget._id), pickReport) : undefined}
              footer={
                replyTarget ? (
                  <>
                    <Btn variant="ghost" className="!h-11" onClick={() => { sfxTick(); setDelTarget(replyTarget); }} disabled={isReplying}>삭제</Btn>
                    <Btn className="!h-11 ml-auto" onClick={sendReply} disabled={isReplying || !replyDirty}><SwapLabel swap={isReplying} to="저장 중…">저장</SwapLabel></Btn>
                  </>
                ) : undefined
              }
            >
              {replyTarget && (
                <>
                  <dl>
                    <DefRow k="종류"><span className={REPORT_KIND[replyTarget.type].c}>{REPORT_KIND[replyTarget.type].l}</span></DefRow>
                    {replyTarget.type === "report" && replyTarget.target && <DefRow k="대상">{replyTarget.target}</DefRow>}
                    <DefRow k="받은 때"><span className="tabular-nums">{dt(replyTarget.createdAt)}</span></DefRow>
                    {replyTarget.repliedAt && <DefRow k="답변한 때"><span className="tabular-nums">{dt(replyTarget.repliedAt)}</span></DefRow>}
                  </dl>
                  <PaneLabel>내용</PaneLabel>
                  <p className="text-[14px] font-bold leading-relaxed whitespace-pre-wrap break-words">{replyTarget.content}</p>
                  <label className="mt-5 block">
                    <span className={SHEET_LAB}>답변<span className="ml-2 font-bold text-[#8a8a8a]">작성자에게 보임</span></span>
                    <textarea rows={5} maxLength={REPLY_MAX} value={replyText} onChange={(ev) => setReplyText(ev.target.value)} className={`${inputClass} resize-none leading-relaxed`} />
                  </label>
                  <div className="mt-3 min-h-12 flex items-center justify-between gap-3 border-y border-[#ededed] text-[14px] font-extrabold">
                    <span aria-hidden>처리됨</span>
                    <Switch on={replyDone} onChange={(v) => { sfxTick(); setReplyDone(v); }} label="처리됨" />
                  </div>
                </>
              )}
            </DetailPane>
          </>
        )}

      </AdminPage>

      {/* ── 평가 상세 — 활동 근거 · 평가 입력 · 저장 · 지급 ── */}
      <DetailPane
        open={!!selRow}
        onClose={() => setSelId("")}
        title={selRow?.name || ""}
        sub={selRow ? <span className="tabular-nums">{selRow.userId} · {month}</span> : null}
        badge={selRow ? statusChips(selRow) : null}
        footer={
          selRow && sel && !sel.locked ? (
            <>
              <Btn variant="secondary" className="ml-auto" onClick={() => saveRow(selRow)} disabled={!sel.canSave}>
                {sel.busy ? "저장 중" : "저장"}
              </Btn>
              <Btn
                onClick={() => setPayTarget(selRow)}
                disabled={!sel.canPay}
                title={!selRow.eval ? "먼저 저장하세요" : sel.dirty ? "변경을 먼저 저장하세요" : undefined}
              >
                지급
              </Btn>
            </>
          ) : null
        }
      >
        {selRow && sel && (
          <>
            {/* 합계 — 점수 · 등급(평가표 문서와 같은 계산, lib/supporterScore.js) */}
            <div className="flex items-end justify-between gap-4 pb-4">
              <div>
                <p className="text-[12px] font-bold text-[#5a5a5a]">점수</p>
                <p className="mt-1.5 leading-none tabular-nums">
                  <span key={String(sel.c.total)} className="admin-tick inline-block text-[36px] font-black text-[#131313]">{sel.c.total ?? "-"}</span>
                  <span className="text-[14px] font-bold text-[#a3a3a3]"> / 100</span>
                </p>
              </div>
              <div className="text-right">
                <p className="text-[12px] font-bold text-[#5a5a5a]">등급</p>
                <p key={sel.c.grade} className="admin-tick mt-1.5 text-[36px] font-black leading-none text-[#131313]">{sel.c.grade || "-"}</p>
              </div>
            </div>

            <div>
              <ScoreHead label="기본" value={sel.c.base == null ? "-" : `${sel.c.base} / 100`} />
              <ScoreLine label="활동 일수">
                <span className="inline-flex items-center gap-2">
                  <input
                    aria-label="활동 일수"
                    type="text"
                    inputMode="numeric"
                    value={sel.e.activeDays}
                    disabled={sel.locked || sel.busy}
                    onChange={(ev) => setEdit(selRow.userId, { activeDays: ev.target.value.replace(/[^\d]/g, "").slice(0, 2) })}
                    // 치는 동안은 친 글자 그대로, 벗어날 때 1 ~ 그 달 날 수로 자른다(빈 칸 = 한 달 내내)
                    onBlur={() => {
                      const v = sel.e.activeDays.trim();
                      if (v !== "") setEdit(selRow.userId, { activeDays: String(Math.min(monthDays, Math.max(1, toInt(v)))) });
                    }}
                    placeholder={String(monthDays)}
                    className={SMALL_NUM}
                  />
                  <span className="text-[#5a5a5a] tabular-nums">/ {monthDays}일</span>
                </span>
              </ScoreLine>
              <ScoreLine label="채팅" pts={sel.c.items?.chat} max={ACT_MAX}>
                <b className="tabular-nums">{selRow.chatCount.toLocaleString()}회</b>
                <span className="text-[#8a8a8a] tabular-nums"> {sel.c.goal.chat > 0 ? `목표 ${sel.c.goal.chat.toLocaleString()}회` : "목표 없음"}</span>
              </ScoreLine>
              <ScoreLine label="음성" pts={sel.c.items?.voice} max={ACT_MAX}>
                <b className="tabular-nums">{selRow.voiceMin.toLocaleString()}분</b>
                <span className="text-[#8a8a8a] tabular-nums"> {sel.c.goal.voiceMin > 0 ? `목표 ${sel.c.goal.voiceMin.toLocaleString()}분` : "목표 없음"}</span>
              </ScoreLine>
              <ScoreLine label="유저 응대" pts={sel.c.items?.care} max={10}>
                <Segmented
                  options={CARE_LEVELS.map((x) => ({ v: x.v, l: x.l }))}
                  value={sel.e.care}
                  disabled={sel.locked || sel.busy}
                  onChange={(v) => setEdit(selRow.userId, { care: v })}
                />
              </ScoreLine>
              <ScoreLine label="행사 참여" pts={sel.c.items?.event} max={10}>
                <Segmented
                  options={EVENT_LEVELS.map((x) => ({ v: String(x.v), l: x.l }))}
                  value={String(sel.e.events)}
                  disabled={sel.locked || sel.busy}
                  onChange={(v) => setEdit(selRow.userId, { events: Number(v) || 0 })}
                />
              </ScoreLine>
              <ScoreLine label="공지 확인" pts={sel.c.items?.notice} max={10}>
                {sel.c.auto.noticeTotal > 0 ? (
                  <span className="tabular-nums">
                    <b>{sel.c.auto.noticeTotal}</b>개 중 <b>{sel.c.auto.noticeAcked}</b>개 확인
                  </span>
                ) : (
                  <span className="text-[#8a8a8a]">이 달 공지 없음</span>
                )}
              </ScoreLine>
              <ScoreLine label="매너" pts={sel.c.items?.manner} max={MANNER_MAX}>
                <input
                  aria-label="매너"
                  type="text"
                  inputMode="numeric"
                  value={sel.e.manner}
                  disabled={sel.locked || sel.busy}
                  onChange={(ev) => setEdit(selRow.userId, { manner: ev.target.value.replace(/[^\d]/g, "").slice(0, 2) })}
                  onBlur={() => {
                    const v = sel.e.manner.trim();
                    if (v !== "") setEdit(selRow.userId, { manner: String(Math.min(MANNER_MAX, toInt(v))) });
                  }}
                  placeholder={String(MANNER_MAX)}
                  className={SMALL_NUM}
                />
              </ScoreLine>

              <ScoreHead label="가감" value={signed(sel.c.report + sel.c.adjust - sel.c.penalty)} />
              <ScoreLine label="신고와 피드백" pts={sel.c.report} max={REPORT_MAX} sign>
                처리 완료 <b className="tabular-nums">{sel.c.auto.reportsDone}</b>건
              </ScoreLine>
              <ScoreLine label="운영자 가감" pts={sel.c.adjust} sign>
                <span className="inline-flex items-center gap-1.5">
                  <button
                    type="button"
                    aria-label="1점 빼기"
                    disabled={sel.locked || sel.busy || adjOf(sel.e.adjust) <= -ADJUST_MAX}
                    onClick={() => {
                      const n = Math.max(-ADJUST_MAX, adjOf(sel.e.adjust) - 1);
                      setEdit(selRow.userId, { adjust: n ? String(n) : "" });
                    }}
                    className={STEP_BTN}
                  >
                    −
                  </button>
                  <input
                    aria-label="운영자 가감"
                    type="text"
                    inputMode="numeric"
                    value={sel.e.adjust}
                    disabled={sel.locked || sel.busy}
                    // 「-」는 맨 앞 한 번만. 벗어날 때 −20 ~ +20 으로 자른다(빈 칸 · 「-」 = 0)
                    onChange={(ev) => setEdit(selRow.userId, { adjust: ev.target.value.replace(/[^\d-]/g, "").replace(/(?!^)-/g, "").slice(0, 3) })}
                    onBlur={() => {
                      const n = adjOf(sel.e.adjust);
                      setEdit(selRow.userId, { adjust: n ? String(n) : "" });
                    }}
                    placeholder="0"
                    className={SMALL_NUM}
                  />
                  <button
                    type="button"
                    aria-label="1점 더하기"
                    disabled={sel.locked || sel.busy || adjOf(sel.e.adjust) >= ADJUST_MAX}
                    onClick={() => {
                      const n = Math.min(ADJUST_MAX, adjOf(sel.e.adjust) + 1);
                      setEdit(selRow.userId, { adjust: n ? String(n) : "" });
                    }}
                    className={STEP_BTN}
                  >
                    +
                  </button>
                </span>
                {/* 사유는 칸 밖으로 숨지 않게 줄을 바꿔 자란다(메모 no-text-truncation) */}
                <GrowArea
                  aria-label="가감 사유"
                  value={sel.e.adjustNote}
                  maxLength={ADJUST_NOTE_MAX}
                  disabled={sel.locked || sel.busy}
                  onChange={(ev) => setEdit(selRow.userId, { adjustNote: ev.target.value.replace(/\n/g, " ") })}
                  placeholder="사유 (본인에게 보임)"
                  className={`${inputClass} !min-h-9 !py-1.5 mt-2 block w-full resize-none overflow-hidden leading-5 break-words`}
                />
              </ScoreLine>
              <ScoreLine label="제재" pts={sel.c.penalty} minus>
                {sel.c.removed ? (
                  <b className="text-[#e91e3f]">추방 또는 차단, D 등급</b>
                ) : sel.c.auto.warns || sel.c.auto.timeouts ? (
                  <span className="tabular-nums">
                    {[sel.c.auto.warns ? `경고 ${sel.c.auto.warns}회` : "", sel.c.auto.timeouts ? `타임아웃 ${sel.c.auto.timeouts}회` : ""].filter(Boolean).join(", ")}
                  </span>
                ) : (
                  <span className="text-[#8a8a8a]">없음</span>
                )}
              </ScoreLine>
            </div>

            {/* XP · 빙옥 — 비우면 등급대로(자리 글자가 그 값), 숫자를 적으면 그 값으로 지급 */}
            <div className="grid grid-cols-2 gap-3 mt-5 mb-4">
              {(["xp", "point"] as const).map((k) => {
                const manual = sel.e[k].trim() !== "";
                const gv = k === "xp" ? sel.c.gradeXp : sel.c.gradePoint;
                const name = k === "xp" ? "XP" : "빙옥";
                return (
                  <div key={k} className="min-w-0">
                    <div className="flex items-baseline justify-between gap-2 mb-1.5">
                      <label className="text-[13px] font-bold text-[#131313]">{name}</label>
                      {manual && !sel.locked && (
                        <button
                          type="button"
                          disabled={sel.busy}
                          onClick={() => setEdit(selRow.userId, k === "xp" ? { xp: "" } : { point: "" })}
                          className="text-[12px] font-bold text-[#5a5a5a] underline underline-offset-2 hover:text-[#131313] outline-none focus-visible:text-[#131313]"
                        >
                          등급대로
                        </button>
                      )}
                    </div>
                    <input
                      aria-label={name}
                      type="text"
                      inputMode="numeric"
                      value={sel.e[k]}
                      placeholder={gv.toLocaleString()}
                      disabled={sel.locked || sel.busy}
                      onChange={(ev) => {
                        const v = ev.target.value.replace(/[^\d]/g, "").slice(0, 13);
                        setEdit(selRow.userId, k === "xp" ? { xp: v } : { point: v });
                      }}
                      className={`${inputClass} tabular-nums ${manual ? "" : "placeholder:!text-[#5a5a5a]"}`}
                    />
                  </div>
                );
              })}
            </div>
            {sel.locked && (
              <p className="-mt-1 mb-4 text-[12px] text-[#5a5a5a] tabular-nums">지급일 {fmtDate(selRow.eval?.paidAt) || "-"}</p>
            )}

            <div>
              <label className={labelClass}>코멘트</label>
              {/* 지급 뒤에도 읽을 수는 있게 disabled 대신 readOnly 로 잠근다 */}
              <textarea
                aria-label="코멘트"
                rows={6}
                maxLength={NOTE_MAX}
                value={sel.e.note}
                readOnly={sel.locked}
                disabled={!sel.locked && sel.busy}
                onChange={(ev) => setEdit(selRow.userId, { note: ev.target.value.slice(0, NOTE_MAX) })}
                placeholder="코멘트"
                className={`${inputClass} resize-none leading-relaxed ${sel.locked ? "!bg-[#f2f2f2]" : ""}`}
              />
              <div className="flex items-center justify-between gap-3 mt-1.5 text-[12px]">
                <span className="text-[#5a5a5a]">서포터즈 본인에게 보입니다.</span>
                <span className="shrink-0 text-[#8a8a8a] tabular-nums">{sel.e.note.length} / {NOTE_MAX}</span>
              </div>
            </div>
          </>
        )}
      </DetailPane>

      {/* ── 두고 넘어가기 ── */}
      <ConfirmDialog
        open={!!leaveAsk}
        danger
        title="저장하지 않은 내용이 있습니다"
        confirmLabel="버리기"
        cancelLabel="계속 쓰기"
        onConfirm={() => { const go = leaveAsk?.go; setLeaveAsk(null); go?.(); }}
        onCancel={() => setLeaveAsk(null)}
      />

      {/* ── 삭제 확인 ── */}
      <ConfirmDialog
        open={!!delTarget}
        danger
        title="받은 글을 삭제할까요?"
        confirmLabel="삭제"
        busy={isDeleting}
        body={delTarget && <><p className="font-bold text-[#131313] break-keep">{delTarget.userName}, {REPORT_KIND[delTarget.type].l}</p><p className="mt-1">되돌릴 수 없습니다.</p></>}
        onConfirm={deleteReport}
        onCancel={() => { if (!isDeleting) setDelTarget(null); }}
      />

      {/* ── 지급 확인 ── */}
      <ConfirmDialog
        open={!!payTarget}
        title="보상 지급"
        confirmLabel="지급"
        busy={isPaying}
        onCancel={() => { if (!isPaying) setPayTarget(null); }}
        onConfirm={doPay}
        body={
          payTarget && payEval ? (
            <div className="space-y-2 tabular-nums">
              <div className="flex items-center justify-between gap-4">
                <span className={dlLabel}>대상</span>
                <span className="text-[#131313] font-bold truncate">{payTarget.name} · {month}</span>
              </div>
              {payEval.grade && (
                <div className="flex items-center justify-between gap-4">
                  <span className={dlLabel}>등급</span>
                  <span className="text-[#131313] font-bold">
                    {payEval.grade}
                    {typeof payEval.scores?.total === "number" && <span className="ml-1.5 font-normal text-[#5a5a5a]">{payEval.scores.total}점</span>}
                  </span>
                </div>
              )}
              <div className="flex items-center justify-between gap-4">
                <span className={dlLabel}>XP</span>
                <span className="text-[#131313] font-black">{payEval.xp.toLocaleString()}</span>
              </div>
              <div className="flex items-center justify-between gap-4">
                <span className={dlLabel}>빙옥</span>
                <span className="text-[#3f9e93] font-black">{payEval.point.toLocaleString()}</span>
              </div>
              {/* 표 아래 따로 있던 봇 지급 안내는 지급하는 이 자리로 옮겼다 */}
              <p className="pt-2 text-[12px] text-[#5a5a5a]">지급 후에는 수정할 수 없습니다. XP 는 봇이 1분 안에 지급합니다. 본인에게 디스코드 DM 과 알림함으로 알립니다.</p>
            </div>
          ) : null
        }
      />

      {noticeEl}
      {toastEl}
    </>
  );
}
