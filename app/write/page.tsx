"use client";
import { PHASES, phaseOf, statusFromPhase } from "@/lib/tournamentPhase";
import { useState, useEffect, useLayoutEffect, useRef, type ReactNode } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import Link from "next/link";
import { formatUntil } from "@/lib/botMessages";
import { MENTIONS, noticeVars } from "@/lib/noticeDiscord";
import { type Tpl, normTpl, sfxOk } from "../admin/messages/BotMessageEditor";
import NoticeDiscordDialog, { type NoticeButton } from "./NoticeDiscordDialog";
import { BracketView } from "../components/BracketView";
import { DiscordIdInput } from "../components/DiscordIds";
import { findTableAt, spliceBlock, type Grid } from "../components/mdTable";
import PostPreview from "./PostPreview";
import RichEditor, { applyEdit } from "./RichEditor";
import { insertBlockAt, insertAt } from "./mdEdit";
import TableDialog from "./TableDialog";
import ItemTagDialog, { type TagMode } from "./ItemTagDialog";
import { itemTagOf } from "@/lib/itemTag";
import {
  AdminPage,
  AdminTabs,
  Panel,
  FieldRow,
  Inline,
  Segmented,
  Switch,
  Toggle,
  Btn,
  EmptyRow,
  StatusChip,
  inputClass,
  labelClass,
  fieldNote,
  useAdminGuard,
  useLeaveGuard,
} from "../admin/ui";
import { ItemTagLinkCtx } from "../components/ItemTag";

// 개인정보 수집·이용 안내 기본 문구 (관리자가 "기본 문구 넣기"로 채운 뒤 자유롭게 수정)
const DEFAULT_PRIVACY_TITLE = "[중요] 개인정보 수집 및 이용 안내";
const DEFAULT_PRIVACY_BODY = [
  "• 본 설문을 통해 수집된 개인정보는 상금/상품 발송 및 본인 확인 이외의 목적으로 사용되지 않습니다.",
  "• 수집된 개인정보는 상금/상품 발송 완료 후 7일 이내 즉시 안전하게 파기됩니다.",
  "",
  "[개인정보 수집 및 이용 목적 안내]",
  "1. 수집 목적: 대회 참가자 본인 확인, 대진표 작성, 상금 및 상품 발송",
  "2. 수집 항목: 실명, 디스코드 닉네임, 연락처, 게임 닉네임, 계좌번호",
  "3. 보유 및 이용 기간: 대회 종료 및 상금 지급 완료 후 7일 이내 즉시 파기",
  "",
  "귀하는 개인정보 수집에 동의하지 않을 권리가 있으나, 미동의 시 대회 참가 및 상금 수령이 제한됩니다.",
].join("\n");
const DEFAULT_PRIVACY_CONFIRM = "본 상금 및 상품 수령을 위한 개인정보 수집 및 이용 안내, 유의사항을 충분히 숙지하였으며 이에 동의합니다.";
const EMPTY_PRIVACY = { enabled: false, title: "", body: "", confirmLabel: "" };

// 📌 오른쪽 좁은 칸(게시 설정)용 줄 — FieldRow 의 180px 이름 칸이 360px 안에 들어가지 않아 이름 위 · 입력 아래로 쌓는다.
//    right: 이름 줄 오른쪽 끝(스위치 · 해제 단추)
function SideRow({ label, right, children }: { label: ReactNode; right?: ReactNode; children?: ReactNode }) {
  return (
    <div className="px-5 py-3.5 border-b border-[#ededed] last:border-b-0">
      <div className="flex items-center gap-3 min-h-8">
        <span className="min-w-0 flex-1 text-[13px] font-bold text-[#131313]">{label}</span>
        {right}
      </div>
      {children && <div className="mt-2">{children}</div>}
    </div>
  );
}

// 📌 시작일 ~ 종료일 + 상시 스위치 — 이벤트 기간 · 모집 기간이 같은 모양을 쓴다 (옛 CustomCheckbox 자리)
const dateClass = `${inputClass} !w-auto`;
function DateRange({ start, end, always, onStart, onEnd, onAlways, alwaysLabel }: {
  start: string; end: string; always: boolean;
  onStart: (v: string) => void; onEnd: (v: string) => void; onAlways: (v: boolean) => void;
  alwaysLabel: string;
}) {
  return (
    <Inline>
      <input type="date" value={start} onChange={(e) => onStart(e.target.value)} required className={dateClass} />
      {/* 📌 상시를 켜도 '~ 종료일' 자리는 남겨 둔다(안 보이게) — 없애면 방금 누른 상시 스위치가 그 폭만큼 왼쪽으로 뛴다 */}
      <span aria-hidden={always} className={`text-[#a3a3a3] font-bold ${always ? "invisible" : ""}`}>~</span>
      <input type="date" value={end} onChange={(e) => onEnd(e.target.value)} disabled={always} className={`${dateClass} ${always ? "invisible" : ""}`} />
      <span className="inline-flex items-center gap-2.5 sm:ml-2">
        <Switch on={always} onChange={onAlways} label={alwaysLabel} />
        <span className={`text-[13px] font-bold ${always ? "text-[#131313]" : "text-[#5a5a5a]"}`}>{alwaysLabel}</span>
      </span>
    </Inline>
  );
}

// 📌 디스코드 공지 — 봇이 공지 채널에 보낸다(대기열 NoticeAnnounce · 봇 features/noticeAnnounce.js). 상태는 /api/admin/notice-discord
type DcItem = {
  on: boolean; status: string; action: string; sendAt: string | null; sentAt: string | null; error: string;
  hasMessage: boolean; mention: string; button: NoticeButton; template: unknown;
};
type DcInfo = { template: Tpl; enabled: boolean; channel: boolean; botOnline: boolean; item: DcItem | null };
type ChipTone = "ok" | "warn" | "bad" | "info" | "neutral";
const DC_API = "/api/admin/notice-discord";
const DC_SKEW_MS = 60_000; // 보낼 시각은 서버 시계 — PC 시계가 조금 늦어도 바로 보낸 글이 예약으로 보이지 않게
// 대기열 상태 → 칩 한 개
function dcChipOf(it: DcItem | null): { tone: ChipTone; l: string } | null {
  if (!it) return null;
  const { status, action } = it;
  if (status === "sending") return { tone: "warn", l: action === "edit" ? "고치는 중" : action === "delete" ? "지우는 중" : "보내는 중" };
  if (status === "pending") {
    if (action === "edit") return { tone: "warn", l: "고치기 대기" };
    if (action === "delete") return { tone: "warn", l: "지우기 대기" };
    const at = it.sendAt ? new Date(it.sendAt).getTime() : 0;
    return at - Date.now() > DC_SKEW_MS ? { tone: "info", l: `예약 ${formatUntil(it.sendAt).slice(5)}` } : { tone: "warn", l: "대기" };
  }
  if (status === "sent") return { tone: "ok", l: `보냄 ${formatUntil(it.sentAt).slice(5)}` };
  if (status === "failed") return { tone: "bad", l: action === "edit" ? "고치기 실패" : "실패" };
  if (status === "expired") return { tone: "neutral", l: "기한 지남" };
  if (status === "off") return { tone: "neutral", l: "꺼짐" };
  return null;
}
// 봇이 곧 처리할 건(보내는 중 · 시각이 지난 대기) — 이때만 상태를 다시 읽는다
const dcDue = (it: DcItem | null | undefined) =>
  !!it && (it.status === "sending" || (it.status === "pending" && (!it.sendAt || new Date(it.sendAt).getTime() - Date.now() <= DC_SKEW_MS)));
// 저장 결과 알림의 둘째 줄
function dcResultLine(dc: (Partial<DcItem> & { error?: string }) | null | undefined, botOnline: boolean): string {
  if (!dc) return "";
  if (dc.error && !dc.status) return dc.error;
  // off — 스위치를 켠 채면 가린 글(줄의 칩과 같은 말), 끈 거면 없음
  if (dc.status === "off") return dc.on ? "디스코드 공지 · 가린 글" : "";
  const chip = dcChipOf(dc as DcItem);
  if (!chip || dc.status === "sent") return "";
  const head = dc.action === "send" ? "디스코드 공지" : "디스코드 글";
  return `${head} · ${chip.l}${dc.status === "pending" && !botOnline ? " · 봇 꺼짐" : ""}`;
}

export default function AdminWritePage() {
  // 📌 권한 가드는 관리자 공용(useAdminGuard) — 같은 ADMIN_USERS(lib/admins)로 막고, 막힌 화면도 다른 관리 화면과 같은 모양
  const { session, isAdmin, gate } = useAdminGuard();
  const router = useRouter();
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  
  const [editId, setEditId] = useState("");
  const [category, setCategory] = useState("공지사항");
  const [title, setTitle] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [popupConfig, setPopupConfig] = useState({ isOpen: false, message: "", isError: false });
  
  const [content, setContent] = useState("");
  const [noticeTag, setNoticeTag] = useState("일반");
  const [isPinned, setIsPinned] = useState(false);
  const [publishAt, setPublishAt] = useState(""); // 📌 예약 발행 (비우면 즉시 공개)
  const [hidden, setHidden] = useState(false);    // 📌 글 가리기 (지우지 않고 감추기)
  const [eventTag, setEventTag] = useState("NONE");
  const [bannerUrl, setBannerUrl] = useState("");
  const [bannerInBody, setBannerInBody] = useState(true); // 이벤트 — 글 보기 화면에도 배너를 그릴지(목록 카드는 늘)
  // 📌 디스코드 공지(공지사항만) — 보낼지 · 멘션 · 글마다 고친 모양(null 이면 봇 메시지 › 공지 디자인) · 링크 버튼 · 보낸 글 같이 고치기
  const [dcOn, setDcOn] = useState(true);
  const [dcMention, setDcMention] = useState("none");
  const [dcTemplate, setDcTemplate] = useState<Tpl | null>(null);
  const [dcButton, setDcButton] = useState<NoticeButton>({ on: true, label: "" });
  const [dcSync, setDcSync] = useState(false);
  const [dcInfo, setDcInfo] = useState<DcInfo | null>(null);
  const [dcLoadedFor, setDcLoadedFor] = useState<string | null>(null); // 불러온 글 id("" = 새 글) — 수정 글은 불러오기 전엔 보내지 않는다
  const [dcOpen, setDcOpen] = useState(false);
  const [dcToast, setDcToast] = useState(""); // 편집 팝업 [적용] 알림
  const dcToastTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  // 본문 이미지 넣기 창
  const [imageOpen, setImageOpen] = useState(false);
  const [imageUrl, setImageUrl] = useState("");
  const [imageCap, setImageCap] = useState("");
  // 📌 본문 아이템 태그 넣기 창(2026-10-18 — ./ItemTagDialog · lib/itemTag). 알약 · 카드 고른 것은 이 화면에서 기억한다
  const [itemTagOpen, setItemTagOpen] = useState(false);
  const [itemTagMode, setItemTagMode] = useState<TagMode>("card");
  // 📌 본문 [작성 · 미리보기] — 미리보기는 편집 칸 자리를 그대로 덮는다(칸 높이 · 편집 칸 스크롤 그대로)
  const [editorView, setEditorView] = useState("write");
  const [previewAt, setPreviewAt] = useState(""); // 미리보기를 연 시각(날짜 · 예약 판정)
  const [createdAt, setCreatedAt] = useState(""); // 수정 중인 글의 작성 시각 — 미리보기 날짜
  const previewRef = useRef<HTMLDivElement>(null);
  const previewRatio = useRef(0); // 편집 칸 스크롤 비율 → 미리보기 스크롤
  // 📌 표 그리기 창 — range: 고칠 표 덩어리(없으면 at 자리에 새로 넣기)
  const [tableDlg, setTableDlg] = useState<{ grid: Grid | null; range: { start: number; end: number } | null; at: number } | null>(null);
  const [eventStartDate, setEventStartDate] = useState("");
  const [eventEndDate, setEventEndDate] = useState("");
  const [isEventAlways, setIsEventAlways] = useState(false);
  
  const [recruitSubCategory, setRecruitSubCategory] = useState("staff");
  const [recruitRole, setRecruitRole] = useState("");
  const [recruitStartDate, setRecruitStartDate] = useState("");
  const [recruitEndDate, setRecruitEndDate] = useState("");
  const [isRecruitAlways, setIsRecruitAlways] = useState(false);
  const [recruitIntro, setRecruitIntro] = useState("");
  const [recruitQual, setRecruitQual] = useState("");
  const [recruitTasks, setRecruitTasks] = useState("");
  const [recruitExtra, setRecruitExtra] = useState("");
  const [recruitBenefits, setRecruitBenefits] = useState("");

  // 대회 전용 상태
  const [tournamentGame, setTournamentGame] = useState("");
  const [tournamentPrize, setTournamentPrize] = useState("");
  const [tournamentStatus, setTournamentStatus] = useState("예정됨");
  const [tournamentLink, setTournamentLink] = useState("");
  const [tournamentBracket, setTournamentBracket] = useState("");
  const [bracketPublic, setBracketPublic] = useState(false); // 대진표를 지금 공개할지

  // 📌 대진표 비주얼 빌더 — 라운드/매치 단위 편집 + 승자조/패자조/결승 그룹(패자부활전)
  type BracketMatch = { a: string; b: string; winner: string };
  type Grp = "W" | "L" | "F";
  type BracketRound = { name: string; bracket: Grp; matches: BracketMatch[] };
  const [bracketRounds, setBracketRounds] = useState<BracketRound[]>([]);

  const GROUP_LABEL: Record<Grp, string> = { W: "승자조", L: "패자조", F: "결승" };
  const GROUP_ORDER: Grp[] = ["W", "L", "F"];

  // 기존 텍스트 형식 ↔ 빌더 상호 변환 (표시 컴포넌트 호환 유지)
  //  · 그룹 헤더 [승자조]/[패자조]/[결승] 지원 · 헤더 없으면 승자조(단일 토너먼트)로 간주
  const parseBracket = (text: string): BracketRound[] => {
    const rounds: BracketRound[] = [];
    let current: BracketRound | null = null;
    let grp: Grp = "W";
    (text || "").split("\n").forEach((raw) => {
      const line = raw.trim();
      if (!line) return;
      const gm = line.match(/^\[(.+)\]$/);
      if (gm) { const n = gm[1].trim(); grp = /패자|loser/i.test(n) ? "L" : /결승|final|grand/i.test(n) ? "F" : "W"; return; }
      if (line.endsWith(":")) { current = { name: line.slice(0, -1).trim(), bracket: grp, matches: [] }; rounds.push(current); return; }
      const [matchPart, winnerPart] = line.split(">");
      const teams = matchPart.split(/vs/i);
      if (teams.length !== 2) return;
      if (!current) { current = { name: "대진", bracket: grp, matches: [] }; rounds.push(current); }
      current.matches.push({ a: teams[0].trim(), b: teams[1].trim(), winner: (winnerPart || "").trim() });
    });
    return rounds;
  };
  const serializeBracket = (rounds: BracketRound[]): string => {
    const valid = rounds.filter((r) => r.matches.some((m) => m.a.trim() || m.b.trim()));
    const used = GROUP_ORDER.filter((g) => valid.some((r) => r.bracket === g));
    const multi = used.length > 1; // 그룹이 2개 이상일 때만 [그룹] 헤더 출력(단일 토너먼트 하위호환)
    const out: string[] = [];
    used.forEach((g) => {
      if (multi) out.push(`[${GROUP_LABEL[g]}]`);
      valid.filter((r) => r.bracket === g).forEach((r) => {
        out.push(`${r.name || "라운드"}:`);
        r.matches.filter((m) => m.a.trim() || m.b.trim()).forEach((m) => out.push(`${m.a.trim()} vs ${m.b.trim()}${m.winner ? ` > ${m.winner}` : ""}`));
      });
    });
    return out.join("\n");
  };

  const updateRound = (ri: number, patch: Partial<BracketRound>) =>
    setBracketRounds((prev) => prev.map((r, i) => (i === ri ? { ...r, ...patch } : r)));
  const updateMatch = (ri: number, mi: number, patch: Partial<BracketMatch>) =>
    setBracketRounds((prev) => prev.map((r, i) => (i === ri ? { ...r, matches: r.matches.map((m, j) => (j === mi ? { ...m, ...patch } : m)) } : r)));

  const mkMatches = (n: number) => Array.from({ length: n }, () => ({ a: "", b: "", winner: "" }));

  // 단일 토너먼트 골격
  const quickBracket = (teams: number) => {
    const rounds: BracketRound[] = [];
    let c = teams / 2;
    while (c >= 1) {
      rounds.push({ name: c === 1 ? "결승" : `${c * 2}강`, bracket: "W", matches: mkMatches(c) });
      c = c / 2;
    }
    setBracketRounds(rounds);
  };

  // 패자부활전(더블 엘리미네이션) 골격 — 승자조 + 패자조 + 최종 결승
  const doubleBracket = (teams: number) => {
    const W: BracketRound[] = [];
    let c = teams / 2;
    while (c >= 1) { W.push({ name: c === 1 ? "승자 결승" : `승자 ${c * 2}강`, bracket: "W", matches: mkMatches(c) }); c = c / 2; }
    const L: BracketRound[] = [];
    let lc = teams / 4, n = 1;
    while (lc >= 1) {
      L.push({ name: `패자 R${n++}`, bracket: "L", matches: mkMatches(lc) });
      L.push({ name: `패자 R${n++}`, bracket: "L", matches: mkMatches(lc) });
      lc = lc / 2;
    }
    const F: BracketRound[] = [{ name: "최종 결승", bracket: "F", matches: mkMatches(1) }];
    setBracketRounds([...W, ...L, ...F]);
  };
  const [tournamentWinner, setTournamentWinner] = useState("");
  const [tournamentWinnerId, setTournamentWinnerId] = useState("");
  const [tournamentStartDate, setTournamentStartDate] = useState("");
  const [tournamentEndDate, setTournamentEndDate] = useState("");

  // 📌 대회 글 타입: "모집"(참가 신청) / "대진표"(리그 진행)
  const [tournamentType, setTournamentType] = useState("모집"); // 옛 글 호환용 — 새 글은 phase 를 쓴다
  const [tournamentPhase, setTournamentPhase] = useState("접수");
  const [tournamentTeamDay, setTournamentTeamDay] = useState("");
  const [tournamentEventDay, setTournamentEventDay] = useState("");

  // 📌 참가 설문 (구글폼 형식)
  type SQ = { qid: string; type: string; label: string; desc: string; required: boolean; options: string[]; etc: boolean };
  type SPrivacy = { enabled: boolean; title: string; body: string; confirmLabel: string };
  const [survey, setSurvey] = useState<{ enabled: boolean; title: string; desc: string; closed: boolean; questions: SQ[]; privacy: SPrivacy }>({
    enabled: false, title: "", desc: "", closed: false, questions: [], privacy: { ...EMPTY_PRIVACY },
  });
  const readPrivacy = (v: any): SPrivacy => ({
    enabled: !!v?.enabled,
    title: v?.title || "",
    body: v?.body || "",
    confirmLabel: v?.confirmLabel || "",
  });
  const setPrivacy = (patch: Partial<SPrivacy>) => setSurvey((s) => ({ ...s, privacy: { ...s.privacy, ...patch } }));
  const Q_TYPES = [
    { v: "short", l: "단답형" },
    { v: "long", l: "장문형" },
    { v: "single", l: "객관식(1개)" },
    { v: "multi", l: "객관식(복수)" },
    { v: "note", l: "설명" },          // 입력 없이 안내 문구만 표시
  ];
  const isChoiceType = (t: string) => t === "single" || t === "multi";
  const newQid = () => `q${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
  const addQuestion = (type = "short") =>
    setSurvey((s) => ({ ...s, questions: [...s.questions, { qid: newQid(), type, label: "", desc: "", required: false, options: isChoiceType(type) ? ["선택지 1"] : [], etc: false }] }));
  const updateQuestion = (i: number, patch: Partial<SQ>) =>
    setSurvey((s) => ({ ...s, questions: s.questions.map((q, idx) => (idx === i ? { ...q, ...patch } : q)) }));
  const moveQuestion = (i: number, dir: -1 | 1) =>
    setSurvey((s) => {
      const j = i + dir;
      if (j < 0 || j >= s.questions.length) return s;
      const qs = [...s.questions];
      [qs[i], qs[j]] = [qs[j], qs[i]];
      return { ...s, questions: qs };
    });

  // ── 설문 빌더 편의기능 ──
  const [dragQ, setDragQ] = useState<number | null>(null);        // 끌고 있는 문항
  const [overQ, setOverQ] = useState<number | null>(null);        // 놓일 위치
  const [dragOpt, setDragOpt] = useState<{ qi: number; oi: number } | null>(null);
  const [collapsed, setCollapsed] = useState<Record<string, boolean>>({});
  const [surveyPreview, setSurveyPreview] = useState(false);

  const dupQuestion = (i: number) =>
    setSurvey((s) => {
      const src = s.questions[i];
      const copy: SQ = { ...src, qid: newQid(), options: [...src.options], label: src.label ? `${src.label} (복사본)` : "" };
      const qs = [...s.questions];
      qs.splice(i + 1, 0, copy);
      return { ...s, questions: qs };
    });

  const removeQuestion = (i: number) => setSurvey((s) => ({ ...s, questions: s.questions.filter((_, x) => x !== i) }));

  // 문항 드래그 정렬
  const dropQuestion = (to: number) =>
    setSurvey((s) => {
      if (dragQ === null || dragQ === to) return s;
      const qs = [...s.questions];
      const [m] = qs.splice(dragQ, 1);
      qs.splice(to, 0, m);
      return { ...s, questions: qs };
    });

  // 선택지 드래그 정렬
  const dropOption = (qi: number, to: number) => {
    if (!dragOpt || dragOpt.qi !== qi || dragOpt.oi === to) return;
    const opts = [...survey.questions[qi].options];
    const [m] = opts.splice(dragOpt.oi, 1);
    opts.splice(to, 0, m);
    updateQuestion(qi, { options: opts });
  };

  // 여러 줄 붙여넣기 → 선택지 일괄 생성
  const pasteOptions = (qi: number, oi: number, text: string) => {
    const parts = text.split(/\r?\n/).map((s) => s.trim()).filter(Boolean);
    if (parts.length < 2) return false;
    const opts = [...survey.questions[qi].options];
    opts.splice(oi, 1, ...parts);
    updateQuestion(qi, { options: opts });
    return true;
  };

  // 자주 쓰는 문항 빠른 추가
  const QUICK_QS: { l: string; q: Omit<SQ, "qid"> }[] = [
    { l: "디스코드 닉네임", q: { type: "short", label: "디스코드 닉네임", desc: "", required: true, options: [], etc: false } },
    { l: "게임 닉네임", q: { type: "short", label: "게임 내 닉네임 (태그 포함)", desc: "", required: true, options: [], etc: false } },
    { l: "티어", q: { type: "single", label: "현재 티어", desc: "", required: true, options: ["아이언", "브론즈", "실버", "골드", "플래티넘", "에메랄드", "다이아몬드", "마스터 이상"], etc: false } },
    { l: "주 포지션", q: { type: "single", label: "주 포지션", desc: "", required: true, options: ["탑", "정글", "미드", "원딜", "서포터"], etc: false } },
    { l: "부 포지션", q: { type: "single", label: "부 포지션", desc: "", required: false, options: ["탑", "정글", "미드", "원딜", "서포터", "없음"], etc: false } },
    { l: "참가 가능 요일", q: { type: "multi", label: "참가 가능 요일", desc: "", required: true, options: ["월", "화", "수", "목", "금", "토", "일"], etc: false } },
    { l: "팀명", q: { type: "short", label: "팀명", desc: "", required: true, options: [], etc: false } },
    { l: "팀원 명단", q: { type: "long", label: "팀원 전체 명단 (닉네임 줄바꿈으로 구분)", desc: "", required: true, options: [], etc: false } },
    { l: "각오 한마디", q: { type: "long", label: "각오 한마디", desc: "", required: false, options: [], etc: false } },
    { l: "참가 안내(설명)", q: { type: "note", label: "참가 전 확인해주세요", desc: "· 신청 후에는 수정이 불가하니 내용을 확인하고 제출해주세요.\n· 대회 일정은 공지사항을 통해 안내됩니다.", required: false, options: [], etc: false } },
  ];
  const addQuickQuestion = (q: Omit<SQ, "qid">) =>
    setSurvey((s) => ({ ...s, questions: [...s.questions, { ...q, qid: newQid(), options: [...q.options] }] }));

  // 설문 템플릿 (한 번에 구성)
  const SURVEY_TEMPLATES: { name: string; desc: string; pick: string[] }[] = [
    { name: "개인전 신청", desc: "닉네임 · 티어 · 포지션 · 요일", pick: ["디스코드 닉네임", "게임 닉네임", "티어", "주 포지션", "부 포지션", "참가 가능 요일"] },
    { name: "팀전 신청", desc: "팀명 · 팀원 명단 · 요일", pick: ["팀명", "디스코드 닉네임", "팀원 명단", "참가 가능 요일"] },
    { name: "간단 신청", desc: "닉네임 · 각오", pick: ["디스코드 닉네임", "각오 한마디"] },
  ];
  const applyTemplate = (t: { name: string; pick: string[] }) => {
    if (survey.questions.length && !confirm(`현재 작성한 문항을 모두 지우고\n'${t.name}' 템플릿으로 바꿀까요?`)) return;
    const qs = t.pick
      .map((l) => QUICK_QS.find((x) => x.l === l))
      .filter(Boolean)
      .map((x) => ({ ...(x as any).q, qid: newQid(), options: [...(x as any).q.options] }));
    setSurvey((s) => ({ ...s, questions: qs }));
  };

  // 📌 리그 상세 일정 (팀원 배정, 스크림, 본선 등)
  type SchedulePhase = { label: string; start: string; end: string };
  const [tournamentSchedule, setTournamentSchedule] = useState<SchedulePhase[]>([]);
  const updatePhase = (i: number, patch: Partial<SchedulePhase>) =>
    setTournamentSchedule((prev) => prev.map((p, idx) => (idx === i ? { ...p, ...patch } : p)));
  const addPhase = (label = "") =>
    setTournamentSchedule((prev) => [...prev, { label, start: "", end: "" }]);
  const PHASE_PRESETS = ["팀원 배정", "스크림 (연습 경기)", "본선 경기", "결승전", "시상식"];

  // 📌 보류(임시저장) — 작성 중인 글을 저장해두고 나중에 이어서 작성
  const [hasDraft, setHasDraft] = useState(false);
  const DRAFT_KEY = "writeDraft";

  const collectDraft = () => ({
    category, title, content, publishAt, hidden, noticeTag, isPinned, bannerUrl, bannerInBody,
    dcOn, dcMention, dcTemplate, dcButton,
    eventTag, eventStartDate, eventEndDate, isEventAlways,
    recruitSubCategory, recruitRole, recruitStartDate, recruitEndDate, isRecruitAlways, recruitIntro, recruitQual, recruitTasks, recruitExtra, recruitBenefits,
    tournamentGame, tournamentPrize, tournamentStatus: statusFromPhase(tournamentPhase), tournamentLink, tournamentBracket: serializeBracket(bracketRounds), tournamentBracketPublic: bracketPublic, tournamentWinner, tournamentWinnerId, tournamentStartDate, tournamentEndDate,
    tournamentType, tournamentPhase, tournamentTeamDay, tournamentEventDay, tournamentSchedule, survey,
    savedAt: new Date().toISOString(),
  });

  // 보류 저장만(알림 없이) — 성공하면 true. 나가기 묻기 「보류하고 이동」 · 뒤로 가기 · 창 닫기도 이 길
  const storeDraft = () => {
    try {
      localStorage.setItem(DRAFT_KEY, JSON.stringify(collectDraft()));
      keptWritten.current = written;
      return true;
    } catch {
      return false;
    }
  };
  const saveDraft = () => {
    if (storeDraft()) {
      setHasDraft(true);
      setPopupConfig({ isOpen: true, message: "작성 중인 글이 보류되었습니다.\n다음에 글쓰기 페이지에 들어오면 이어서 작성할 수 있습니다.", isError: false });
    } else {
      setPopupConfig({ isOpen: true, message: "보류 저장에 실패했습니다.", isError: true });
    }
  };

  // 보류 · 자동 저장 한 벌(collectDraft 모양)을 칸에 채운다 — 새 글 「이어서 작성」 · 수정 글 「이어서 수정」이 같이 쓴다
  const applyDraft = (d: any) => {
      setCategory(d.category || "공지사항"); setTitle(d.title || ""); setContent(d.content || ""); setPublishAt(d.publishAt || ""); setHidden(!!d.hidden);
      setNoticeTag(d.noticeTag || "일반"); setIsPinned(!!d.isPinned); setBannerUrl(d.bannerUrl || ""); setBannerInBody(d.bannerInBody !== false);
      setDcOn(d.dcOn !== false); setDcMention(MENTIONS.some((m) => m.v === d.dcMention) ? d.dcMention : "none");
      setDcTemplate(d.dcTemplate ? normTpl(d.dcTemplate) : null); setDcButton({ on: d.dcButton?.on !== false, label: String(d.dcButton?.label || "") });
      setEventTag(d.eventTag || "NONE"); setEventStartDate(d.eventStartDate || ""); setEventEndDate(d.eventEndDate || ""); setIsEventAlways(!!d.isEventAlways);
      setRecruitSubCategory(d.recruitSubCategory || "staff"); setRecruitRole(d.recruitRole || ""); setRecruitStartDate(d.recruitStartDate || ""); setRecruitEndDate(d.recruitEndDate || "");
      setIsRecruitAlways(!!d.isRecruitAlways); setRecruitIntro(d.recruitIntro || ""); setRecruitQual(d.recruitQual || ""); setRecruitTasks(d.recruitTasks || ""); setRecruitExtra(d.recruitExtra || ""); setRecruitBenefits(d.recruitBenefits || "");
      setTournamentGame(d.tournamentGame || ""); setTournamentPrize(d.tournamentPrize || ""); setTournamentStatus(d.tournamentStatus || "예정됨"); setTournamentLink(d.tournamentLink || "");
      setTournamentBracket(d.tournamentBracket || ""); setBracketRounds(parseBracket(d.tournamentBracket || "")); setBracketPublic(!!d.tournamentBracketPublic); setTournamentWinner(d.tournamentWinner || ""); setTournamentWinnerId(d.tournamentWinnerId || "");
      setTournamentStartDate(d.tournamentStartDate || ""); setTournamentEndDate(d.tournamentEndDate || "");
      setTournamentType(d.tournamentType || "모집");
      setTournamentPhase(phaseOf(d));
      setTournamentTeamDay(d.tournamentTeamDay || ""); setTournamentEventDay(d.tournamentEventDay || "");
      setTournamentSchedule(Array.isArray(d.tournamentSchedule) ? d.tournamentSchedule : []);
      if (d.survey) setSurvey({ enabled: !!d.survey.enabled, title: d.survey.title || "", desc: d.survey.desc || "", closed: !!d.survey.closed, questions: Array.isArray(d.survey.questions) ? d.survey.questions : [], privacy: readPrivacy(d.survey.privacy) });
  };
  const restoreDraft = () => {
    if (editId) return; // 보류는 새 글 몫 — 수정 중인 글에 다른 글을 채우지 않는다
    try {
      const d = JSON.parse(localStorage.getItem(DRAFT_KEY) || "null");
      if (!d) return;
      applyDraft(d);
      setHasDraft(false);
      localStorage.removeItem(DRAFT_KEY);
    } catch {}
  };

  const discardDraft = () => {
    try { localStorage.removeItem(DRAFT_KEY); } catch {}
    setHasDraft(false);
  };
  useEffect(() => {
    // 수정 모드가 아닐 때만 보류 글 안내
    try {
      const params = new URLSearchParams(window.location.search);
      if (!params.get("id") && localStorage.getItem(DRAFT_KEY)) setHasDraft(true);
    } catch {}
  }, []);

  // 📌 나가기 전 보류 묻기(2026-10-18 운영자 "이동하기 전에 글 보류 할 거냐고 물어봐" — 미리보기의 아이템을 눌러 쓴 글이 날아갔다)
  //    쓴 것(written — 글 종류 · 디스코드 칸 빼고)이 남았으면: 새 글은 쓴 글자가 있고 보류한 때와 다를 때, 수정 글은 불러온 때와 다를 때.
  //    다른 화면으로 가는 링크(관리 메뉴 · 머리 · 본문 링크) · 기능 검색(useLeaveGuard) · 「취소」 → 묻기 창.
  //      새 글: [계속 작성] [보류 안 함] [보류하고 이동] · 수정 글: [계속 수정] [나가기](보류는 새 글만 — 이어 쓰면 새 글이 된다).
  //    새로 고침 · 창 닫기는 브라우저 확인(beforeunload), 뒤로 가기 · 창 닫기로 정말 나가면 새 글은 말없이 보류해 둔다(남은 보류 글이 없을 때만 — 덮어쓰지 않게).
  //    등록 · 수정이 끝난 뒤의 이동은 묻지 않는다(done)
  const written = JSON.stringify([
    title, content, publishAt, hidden, noticeTag, isPinned, bannerUrl, bannerInBody, eventTag, eventStartDate, eventEndDate, isEventAlways,
    recruitSubCategory, recruitRole, recruitStartDate, recruitEndDate, isRecruitAlways, recruitIntro, recruitQual, recruitTasks, recruitExtra, recruitBenefits,
    tournamentGame, tournamentPrize, tournamentLink, serializeBracket(bracketRounds), bracketPublic, tournamentWinner, tournamentWinnerId,
    tournamentStartDate, tournamentEndDate, tournamentType, tournamentPhase, tournamentTeamDay, tournamentEventDay, tournamentSchedule, survey,
  ]);
  const keptWritten = useRef<string | null>(null); // 보류한 때(새 글) · 불러온 때(수정 글)의 written
  const [loadedTick, setLoadedTick] = useState(0); // 수정 글을 불러와 칸을 채운 횟수
  const isNewPost = !editId; // 수정 글은 불러오기 전(기준 없음)엔 묻지 않는다
  const hasWriting = !!(title.trim() || content.trim() || recruitRole.trim() || recruitIntro.trim() || recruitQual.trim() || recruitTasks.trim() || recruitExtra.trim() || recruitBenefits.trim()
    || tournamentGame.trim() || tournamentPrize.trim() || survey.questions.length || tournamentSchedule.length);
  const leaveDirty = isNewPost ? hasWriting && written !== keptWritten.current : keptWritten.current !== null && written !== keptWritten.current;
  const [leaveAsk, setLeaveAsk] = useState<{ href: string | null } | null>(null); // href null = 「취소」(뒤로)
  const leftRef = useRef(false); // 나가기로 답했거나 등록 · 수정을 마쳤다 — 더 묻거나 보류하지 않는다
  // 수정 글 자동 저장 칸 — 글마다 따로({ w: 그때 written, d: collectDraft }). editPending = 열 때 남아 있던 저장 안 한 수정(띠에서 이어서 · 버리기를 고르기 전엔 덮어쓰지 않는다)
  const EDIT_KEY = (id: string) => `writeEdit:${id}`;
  const storeEdit = (id: string, d: any, w: string) => { try { localStorage.setItem(EDIT_KEY(id), JSON.stringify({ w, d, savedAt: new Date().toISOString() })); return true; } catch { return false; } };
  const [editPending, setEditPending] = useState<{ w: string; d: any; savedAt?: string } | null>(null);
  const autoWrote = useRef(false); // 이 화면이 보류 칸(DRAFT_KEY)에 자동 저장했다 — 「보류 안 함」 · 등록 뒤 지운다
  const loadSeq = useRef(0); // 주소의 글이 바뀐 횟수(아래 searchParams 효과) — 앞 글의 늦은 응답 · 타이머를 버린다
  const live = useRef({ dirty: false, isNew: true, hasDraft: false, collect: collectDraft, editId: "", editPending: false, written: "" });
  live.current = { dirty: leaveDirty, isNew: isNewPost, hasDraft, collect: collectDraft, editId, editPending: !!editPending, written };
  const latestWritten = useRef(written);
  latestWritten.current = written;
  // 수정 글 — 불러와 채운 뒤 잠시 기다렸다 그때의 written 을 기준으로(채운 뒤 맞추는 효과가 한 번 더 바꿔도 묻지 않게)
  useEffect(() => {
    if (!loadedTick) return;
    const seq = loadSeq.current;
    const t = window.setTimeout(() => { if (seq === loadSeq.current) keptWritten.current = latestWritten.current; }, 400);
    return () => window.clearTimeout(t);
  }, [loadedTick]);
  useEffect(() => {
    const onClick = (e: MouseEvent) => {
      if (!live.current.dirty || leftRef.current || e.defaultPrevented) return;
      // 새 탭 · 새 창으로 여는 누르기(가운데 단추 · Ctrl · ⌘ · Shift)는 이 화면이 남는다
      if (e.button !== 0 || e.ctrlKey || e.metaKey || e.shiftKey || e.altKey) return;
      const a = (e.target as Element | null)?.closest?.("a[href]") as HTMLAnchorElement | null;
      if (!a || (a.target && a.target !== "_self") || a.hasAttribute("download")) return;
      let url: URL;
      try { url = new URL(a.href, window.location.href); } catch { return; }
      if (url.origin !== window.location.origin) return; // 바깥 주소 — beforeunload 가 묻는다
      if (url.pathname === window.location.pathname && url.search === window.location.search) return; // 같은 화면(# 자리)
      e.preventDefault();
      e.stopPropagation();
      setLeaveAsk({ href: url.pathname + url.search + url.hash });
    };
    const onUnload = (e: BeforeUnloadEvent) => {
      if (!live.current.dirty || leftRef.current) return;
      e.preventDefault();
      e.returnValue = "";
    };
    // 정말 나갈 때(창 닫기 · 새로 고침 · 바깥 주소) — 새 글은 말없이 보류
    const onHide = () => keepOnExit();
    document.addEventListener("click", onClick, true);
    window.addEventListener("beforeunload", onUnload);
    window.addEventListener("pagehide", onHide);
    return () => {
      document.removeEventListener("click", onClick, true);
      window.removeEventListener("beforeunload", onUnload);
      window.removeEventListener("pagehide", onHide);
      // 화면을 떠남(뒤로 가기 등 묻지 못한 길) — 새 글은 말없이 보류
      keepOnExit();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  function keepOnExit() {
    const l = live.current;
    if (leftRef.current || !l.dirty) return;
    if (!l.isNew) { if (l.editId && !l.editPending) storeEdit(l.editId, l.collect(), l.written); return; }
    if (l.hasDraft) return;
    try { localStorage.setItem(DRAFT_KEY, JSON.stringify(l.collect())); autoWrote.current = true; } catch {}
  }
  // 📌 자동 저장(2026-10-18 운영자 고름 「이어지게 + 자동 저장」 — 서버를 다시 띄우다 쓰던 글이 날아갔고, 수정 글은 나갔다 다시 「수정」을 누르면 원래 글로 돌아갔다).
  //    쓰는 동안 0.7초마다 이 브라우저에 — 새 글은 보류 칸(DRAFT_KEY · 남은 보류 글이 있으면 덮어쓰지 않는다), 수정 글은 글마다 따로(EDIT_KEY(id)).
  //    다시 열면: 새 글은 「보류된 글이 있습니다」, 수정 글은 「저장하지 않은 수정 내용이 있습니다」 띠 → 이어서 · 버리기. 올리기(등록 · 수정)를 마치면 지운다
  useEffect(() => {
    if (leftRef.current) return;
    const t = window.setTimeout(() => {
      if (leftRef.current) return;
      try {
        if (isNewPost) {
          if (hasDraft) return;
          if (hasWriting) { localStorage.setItem(DRAFT_KEY, JSON.stringify(collectDraft())); autoWrote.current = true; }
          else if (autoWrote.current) { localStorage.removeItem(DRAFT_KEY); autoWrote.current = false; }
          return;
        }
        // 띠(저장 안 한 수정)를 고르지 않고 새로 고치기 시작하면 — 띠는 접고 지금 고치는 것을 저장한다(고르기 전 띠 때문에 새 수정이 저장 안 되지 않게)
        if (editPending && keptWritten.current !== null && written !== keptWritten.current) { setEditPending(null); return; }
        if (!editId || editPending || keptWritten.current === null) return;
        if (written !== keptWritten.current) storeEdit(editId, collectDraft(), written);
        else localStorage.removeItem(EDIT_KEY(editId));
      } catch {}
    }, 700);
    return () => window.clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [written, hasDraft, editId, editPending, isNewPost, hasWriting]);
  // 수정 글 — 불러와 기준을 잡은 뒤(위 loadedTick 0.4초) 이 글의 저장 안 한 수정이 남아 있으면 띠로 묻는다
  useEffect(() => {
    if (!loadedTick || !editId) return;
    const seq = loadSeq.current;
    const t = window.setTimeout(() => {
      if (seq !== loadSeq.current) return; // 그새 다른 글로 옮겨 갔다 — 앞 글의 저장 안 한 수정을 새 글 띠에 올리지 않는다
      try {
        const s = JSON.parse(localStorage.getItem(EDIT_KEY(editId)) || "null");
        if (s?.d && s.w !== keptWritten.current) setEditPending(s);
        else if (s) localStorage.removeItem(EDIT_KEY(editId));
      } catch {}
    }, 500);
    return () => window.clearTimeout(t);
  }, [loadedTick, editId]);
  const resumeEdit = () => { if (editPending?.d) applyDraft(editPending.d); setEditPending(null); sfxOk(); };
  const dropEdit = () => { try { if (editId) localStorage.removeItem(EDIT_KEY(editId)); } catch {} setEditPending(null); };
  useLeaveGuard(leaveDirty, (href) => {
    if (leftRef.current) return true;
    setLeaveAsk({ href });
    return false;
  });
  // 묻기 창의 답 — go: 옮기기(href null 이면 뒤로)
  //    discard — 「보류 안 함」 · 「버리기」: 이 화면이 자동 저장해 둔 것도 지운다(새 글은 이 화면이 쓴 보류 칸만 — 예전 보류 글은 그대로)
  const leaveTo = (href: string | null, discard = false) => {
    leftRef.current = true;
    setLeaveAsk(null);
    if (discard) {
      try {
        if (!isNewPost && editId) localStorage.removeItem(EDIT_KEY(editId));
        else if (autoWrote.current) { localStorage.removeItem(DRAFT_KEY); autoWrote.current = false; }
      } catch {}
    }
    if (href === null) router.back();
    else router.push(href);
  };
  const leaveKeep = () => {
    if (!leaveAsk) return;
    if (!(isNewPost ? storeDraft() : storeEdit(editId, collectDraft(), written))) {
      setLeaveAsk(null);
      setPopupConfig({ isOpen: true, message: "보류 저장에 실패했습니다.", isError: true });
      return;
    }
    sfxOk();
    leaveTo(leaveAsk.href);
  };
  const askBack = () => {
    if (leaveDirty && !leftRef.current) setLeaveAsk({ href: null });
    else router.back();
  };


  const categories = ["공지사항", "이벤트", "구인", "대회", "서포터즈"];

  const searchParams = useSearchParams();
  // 📌 2026-10-25 운영자 "수정을 누르면 다른 글이 나온다" — 화면이 그대로 남은 채 주소의 글이 바뀌면(관리 메뉴 · 기능 검색 · 뒤로/앞으로)
  //    앞 글의 칸이 남아 섞였다. 주소의 id 가 바뀌면 칸을 비우고 그 글만 채운다 — 늦게 온 앞 글의 답은 버린다(loadSeq).
  //    수정 화면에서 새 글 주소(?category=)로 오면 새 글로 비운다(editId 가 남아 「등록」이 앞 글을 덮어쓰던 길). 새 글끼리(?category= 가 바뀜)도 같다
  const loadedFor = useRef<string | null>(null); // 마지막으로 맞춘 주소("글 id" 또는 "new:글 종류", null = 처음)
  const resetForm = (cat: string) => {
    applyDraft({ category: cat });
    setSurvey({ enabled: false, title: "", desc: "", closed: false, questions: [], privacy: { ...EMPTY_PRIVACY } });
    setCreatedAt("");
    setEditPending(null);
    keptWritten.current = null;
  };
  useEffect(() => {
    const params = new URLSearchParams(searchParams.toString());
    const id = params.get("id") || "";
    const categoryParam = params.get("category");
    const cat = categoryParam && categories.includes(categoryParam) ? categoryParam : "";
    const target = id || `new:${cat}`;
    const prev = loadedFor.current;
    loadedFor.current = target;
    const seq = ++loadSeq.current;
    const moved = prev !== null && prev !== target;
    // 다른 글로 옮겨 왔다(같은 화면) — 화면을 떠날 때와 같게 앞 글을 보류 · 자동 저장해 두고(「나가기」로 답했으면 건너뛴다),
    // 닫아 둔 묻기 · 자동 저장을 새 글에 다시 건다. autoWrote 도 비운다 — 이제 보류 칸에 있는 것은 이 글이 쓴 것이 아니다(지우지 않게)
    if (moved) {
      keepOnExit();
      leftRef.current = false;
      setLeaveAsk(null);
      autoWrote.current = false;
    }
    if (!id) {
      if (moved) {
        setEditId("");
        resetForm(cat || "공지사항");
        try { setHasDraft(!!localStorage.getItem(DRAFT_KEY)); } catch {}
      } else if (cat) setCategory(cat);
      return;
    }
    if (moved) resetForm(category);
    setHasDraft(false); // 보류 띠는 새 글에서만
    setEditId(id);
    const failed = () => { if (seq === loadSeq.current) setPopupConfig({ isOpen: true, message: "글을 불러오지 못했습니다.", isError: true }); };
    fetch(`/api/posts/${id}`, { cache: "no-store" }).then((res) => res.json()).then((json) => {
      if (seq !== loadSeq.current) return; // 그새 다른 글로 옮겨 갔다
      if (!json.success) { failed(); return; }
      const post = json.data;
      setCategory(post.category);
      setTitle(post.title);
      setHidden(!!post.hidden); // 모든 카테고리 공통 — 빠지면 수정 저장 때 가리기가 풀린다
      setCreatedAt(post.createdAt || "");
      if (post.publishAt) {
        const d = new Date(post.publishAt);
        const pad = (n: number) => String(n).padStart(2, "0");
        setPublishAt(`${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`);
      }
      
      if (post.category === "구인") {
        setRecruitSubCategory(post.recruitSubCategory || "staff");
        setRecruitRole(post.recruitRole || "");
        setRecruitIntro(post.recruitIntro || "");
        setRecruitQual(post.recruitQual || "");
        setRecruitTasks(post.recruitTasks || "");
        setRecruitExtra(post.recruitExtra || "");
        setRecruitBenefits(post.recruitBenefits || "");
        if (post.recruitPeriod && post.recruitPeriod.includes("~")) {
          const [start, end] = post.recruitPeriod.split("~").map((s: string) => s.trim());
          setRecruitStartDate(start.replace(/\./g, "-"));
          if (end === "상시") { setIsRecruitAlways(true); setRecruitEndDate(""); }
          else setRecruitEndDate(end.replace(/\./g, "-"));
        }
      } else if (post.category === "대회") {
        setContent(post.content || "");
        setBannerUrl(post.bannerUrl || "");
        setTournamentGame(post.tournamentGame || "");
        setTournamentPrize(post.tournamentPrize || "");
        setTournamentStatus(post.tournamentStatus || "예정됨");
        setTournamentLink(post.tournamentLink || "");
        setTournamentBracket(post.tournamentBracket || "");
        setBracketRounds(parseBracket(post.tournamentBracket || ""));
        setBracketPublic(!!post.tournamentBracketPublic);
        setTournamentWinner(post.tournamentWinner || "");
        setTournamentWinnerId(post.tournamentWinnerId || "");
        setTournamentType(post.tournamentType || "모집");
        setTournamentPhase(phaseOf(post));
        setTournamentTeamDay(post.tournamentTeamDay || ""); setTournamentEventDay(post.tournamentEventDay || "");
        if (post.survey) setSurvey({ enabled: !!post.survey.enabled, title: post.survey.title || "", desc: post.survey.desc || "", closed: !!post.survey.closed, questions: Array.isArray(post.survey.questions) ? post.survey.questions.map((q: any) => ({ qid: q.qid || newQid(), type: q.type || "short", label: q.label || "", desc: q.desc || "", required: !!q.required, options: Array.isArray(q.options) ? q.options : [], etc: !!q.etc })) : [], privacy: readPrivacy(post.survey.privacy) });
        setTournamentSchedule(Array.isArray(post.tournamentSchedule) ? post.tournamentSchedule.map((p: any) => ({ label: p.label || "", start: p.start || "", end: p.end || "" })) : []);
        if (post.tournamentDate && post.tournamentDate.includes("~")) {
          const [start, end] = post.tournamentDate.split("~").map((s: string) => s.trim());
          setTournamentStartDate(start.replace(/\./g, "-"));
          setTournamentEndDate(end.replace(/\./g, "-"));
        } else if (post.tournamentDate) {
          setTournamentStartDate(post.tournamentDate.replace(/\./g, "-"));
        }
      } else {
        setContent(post.content || "");
        setEventTag(post.eventTag || "NONE");
        setBannerUrl(post.bannerUrl || "");
        setBannerInBody(post.bannerInBody !== false);
        setNoticeTag(post.noticeTag || (post.isImportant ? "중요" : "일반"));
        setIsPinned(post.isPinned || false);
        
        if (post.eventPeriod && post.eventPeriod.includes("~")) {
          const [start, end] = post.eventPeriod.split("~").map((s: string) => s.trim());
          setEventStartDate(start.replace(/\./g, "-"));
          if (end === "상시") { setIsEventAlways(true); setEventEndDate(""); } 
          else setEventEndDate(end.replace(/\./g, "-"));
        }
      }
      // 나가기 묻기의 기준 — 채운 뒤의 값(위 useEffect loadedTick)
      setLoadedTick((n) => n + 1);
    }).catch(failed);
  }, [searchParams]);

  // 📌 디스코드 공지 상태 — 처음 읽을 때 수정 글이면 글쓰기 칸(보낼지 · 멘션 · 모양 · 버튼)도 그 글 값으로. 보내는 중 · 대기면 10초마다 상태만 다시
  const dcPolling = dcDue(dcInfo?.item);
  useEffect(() => {
    if (!isAdmin || category !== "공지사항") return;
    let alive = true;
    const want = editId;
    fetch(`${DC_API}${want ? `?postId=${encodeURIComponent(want)}` : ""}`, { cache: "no-store" })
      .then((r) => r.json())
      .then((d) => {
        if (!alive || !d?.success || !d.data) return;
        const info: DcInfo = { ...d.data, template: normTpl(d.data.template) };
        setDcInfo(info);
        const it = info.item;
        if (want) {
          // 수정 글 — 대기열이 없으면(옛 글 · 끈 채 올린 글) 끈 채로. 기한 지난 건 다시 켜야 보낸다
          setDcOn(!!it && it.on && it.status !== "expired");
          setDcMention(it?.mention || "none");
          setDcTemplate(it?.template ? normTpl(it.template) : null);
          setDcButton(it?.button || { on: true, label: "" });
          setDcSync(false);
        }
        setDcLoadedFor(want);
      })
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, [isAdmin, category, editId]);
  // 상태만 다시(칸 값은 그대로) — 보내는 중 · 대기면 10초마다, 새 탭(채널 · 봇 메시지 칩)에서 돌아오면 한 번
  useEffect(() => {
    if (!isAdmin || category !== "공지사항") return;
    const refresh = () => {
      fetch(`${DC_API}${editId ? `?postId=${encodeURIComponent(editId)}` : ""}`, { cache: "no-store" })
        .then((r) => r.json())
        .then((d) => { if (d?.success && d.data) setDcInfo({ ...d.data, template: normTpl(d.data.template) }); })
        .catch(() => {});
    };
    const t = editId && dcPolling ? setInterval(refresh, 10_000) : null;
    window.addEventListener("focus", refresh);
    return () => {
      if (t) clearInterval(t);
      window.removeEventListener("focus", refresh);
    };
  }, [isAdmin, category, editId, dcPolling]);
  useEffect(() => () => {
    if (dcToastTimer.current) clearTimeout(dcToastTimer.current);
  }, []);

  // 📌 본문 이미지 — 주소와 설명을 받아 커서 자리에 ![설명](주소) 로 넣는다
  //    이미지는 한 줄을 통째로 차지해야 크게 나온다(insertBlockAt — 앞뒤 줄바꿈). 되돌리기(Ctrl+Z)가 되게 편집기와 같은 applyEdit 로
  const insertImage = (url: string, caption: string) => {
    const textarea = textareaRef.current;
    const src = url.trim();
    if (!textarea || !src) return;
    const scrollY = window.scrollY;
    const start = textarea.selectionStart;
    applyEdit(textarea, insertBlockAt(textarea.value, start, start, `![${caption.trim()}](${src})`));
    window.scrollTo({ top: scrollY });
  };

  // 📌 아이템 태그 — 「알약」은 커서 자리(고른 글은 바꾼다), 「카드」는 한 줄을 통째로(insertBlockAt — 앞뒤 줄바꿈). 되돌리기가 되게 applyEdit 로
  const insertItemTag = (id: string, name: string, mode: TagMode) => {
    const textarea = textareaRef.current;
    if (!textarea) return;
    const scrollY = window.scrollY;
    const { selectionStart: s, selectionEnd: e, value } = textarea;
    const tag = itemTagOf(id, name);
    applyEdit(textarea, mode === "card" ? insertBlockAt(value, s, e, tag) : insertAt(s, e, tag));
    window.scrollTo({ top: scrollY });
  };

  // 📌 [표] — 커서가 표 안이면 그 표를 불러와 고치고(바꾸기), 아니면 커서 자리에 새 표(넣기).
  //    | 줄이지만 표 문법이 아닌 덩어리 안이면 그 덩어리 바로 아래에 넣는다(줄 중간을 쪼개 깨뜨리지 않게)
  const openTable = () => {
    const textarea = textareaRef.current;
    if (!textarea) return;
    const pos = textarea.selectionStart;
    const hit = findTableAt(textarea.value, pos);
    if (hit?.grid) setTableDlg({ grid: hit.grid, range: { start: hit.start, end: hit.end }, at: hit.start });
    else setTableDlg({ grid: null, range: null, at: hit ? hit.end : pos });
  };

  // 커서는 넣은 표 끝에 — 표를 선택해 두면 다음에 치는 글자 하나가 표를 통째로 덮어쓴다
  const applyTable = (md: string) => {
    const textarea = textareaRef.current;
    if (!textarea || !tableDlg) return;
    const scrollY = window.scrollY;
    const { start, end } = tableDlg.range || { start: tableDlg.at, end: tableDlg.at };
    const cur = textarea.value;
    const r = spliceBlock(cur, start, end, md);
    setTableDlg(null);
    // spliceBlock 은 글 전체를 돌려준다 — 바뀐 구간(start ~ end 자리)만 넣어 되돌리기가 되게
    const text = r.text.slice(start, r.text.length - (cur.length - end));
    setTimeout(() => {
      applyEdit(textarea, { start, end, text, selStart: r.selEnd, selEnd: r.selEnd });
      window.scrollTo({ top: scrollY });
    }, 0);
  };

  // 📌 보고 있던 부분 근처에서 미리보기가 열린다. 편집 칸은 글 길이만큼 커져(RichEditor) 안쪽 스크롤이 없으므로
  //    화면 위(사이트 머리 + 도구 줄 아래)가 편집 칸의 몇 % 자리인지를 넘긴다(2026-10-11 검토 — 긴 글은 미리보기가 빈 아래쪽에서 열렸다).
  //    미리보기 글이 상자보다 짧으면(줄인 글) 창을 그 자리로, 길면 상자 안을 스크롤. 돌아오면 편집 칸은 원래 자리(숨기기만 해서 그대로)
  const stickyTop = () => (window.innerWidth >= 768 ? 60 : 56) + 48;
  const switchView = (v: string) => {
    if (v === editorView) return;
    const textarea = textareaRef.current;
    if (v === "preview") {
      const r = textarea?.getBoundingClientRect();
      previewRatio.current = r && r.height > 0 ? Math.min(1, Math.max(0, (stickyTop() - r.top) / r.height)) : 0;
      setPreviewAt(new Date().toISOString());
    }
    setEditorView(v);
  };
  useLayoutEffect(() => {
    const el = previewRef.current;
    if (editorView !== "preview" || !el) return;
    const ratio = previewRatio.current;
    if (el.scrollHeight > el.clientHeight + 1) {
      el.scrollTop = Math.round(ratio * (el.scrollHeight - el.clientHeight));
      return;
    }
    if (ratio <= 0) return;
    const inner = el.firstElementChild as HTMLElement | null;
    const h = inner ? inner.getBoundingClientRect().height : el.scrollHeight;
    const boxTop = el.getBoundingClientRect().top + window.scrollY;
    const want = boxTop + ratio * h - stickyTop();
    const last = boxTop + h - window.innerHeight + 80;
    window.scrollTo({ top: Math.max(boxTop - stickyTop(), Math.min(want, last)) });
  }, [editorView]);

  // 📌 이벤트는 올린 글이 있는 탭으로 연다(?focus=) — 기간을 바꿔 「예정」 · 「종료」로 옮겨 간 글이 사라지고
  //    「진행 중」 첫 칸에 다른 글이 와 있어, 같은 자리의 「수정」이 다른 글을 열었다(2026-10-25)
  const savedId = useRef("");
  const handleModalClose = () => {
    setPopupConfig({ ...popupConfig, isOpen: false });
    if (!popupConfig.isError) {
      if (category === "공지사항") router.push("/notice");
      else if (category === "이벤트") router.push(savedId.current ? `/event?focus=${savedId.current}` : "/event");
      else if (category === "대회") router.push("/tournament");
      else if (category === "서포터즈") router.push(editId ? `/supporters/notice/${editId}` : "/supporters?tab=notice");
      else router.push("/recruit");
      router.refresh();
    }
  };

  // 불러오는 중 · 비로그인 · 관리자 아님 → 공용 가드 화면
  if (gate) return gate;

  const isFormValid = () => {
    if (!title.trim()) return false;
    if (category === "구인") return recruitRole.trim() && recruitTasks.trim() && recruitQual.trim() && recruitStartDate;
    if (category === "이벤트") return eventStartDate && content.trim();
    if (category === "대회") return tournamentGame.trim() && tournamentPrize.trim() && tournamentEventDay;
    return content.trim();
  };

  const formatBulletPoints = (text = "") => text.split("\n").map(line => {
    const t = line.trim();
    return t === "" ? "" : (/^[\-*•·]/.test(t) ? t : "• " + t);
  }).filter(line => line !== "").join("\n");

  /* 단계 하나에서 상태·기간을 끌어낸다 — 같은 걸 여러 칸에서 받으면 반드시 어긋난다 (statusFromPhase 는 lib 공용) */
  const dateFromDays = (a: string, b: string) => {
    const f = (v: string) => (v || "").replace(/-/g, ".");
    if (a && b) return `${f(a)} ~ ${f(b)}`;
    return f(a || b);
  };

  const handleSubmit = async () => {
    if (!isFormValid()) return;
    setIsSubmitting(true);
    let computedEventPeriod = "";
    if (category === "이벤트" && eventStartDate) {
      const formattedStart = eventStartDate.replace(/-/g, ".");
      computedEventPeriod = isEventAlways ? `${formattedStart} ~ 상시` : (eventEndDate ? `${formattedStart} ~ ${eventEndDate.replace(/-/g, ".")}` : `${formattedStart} ~ 상시`);
    }
    let computedRecruitPeriod = "";
    if (category === "구인" && recruitStartDate) {
      const formattedStart = recruitStartDate.replace(/-/g, ".");
      computedRecruitPeriod = isRecruitAlways ? `${formattedStart} ~ 상시` : (recruitEndDate ? `${formattedStart} ~ ${recruitEndDate.replace(/-/g, ".")}` : `${formattedStart} ~ 상시`);
    }
    // 대표 기간은 팀 배정일 ~ 대회 당일에서 만든다 (따로 묻지 않는다)
    const computedTournamentDate = category === "대회" ? dateFromDays(tournamentTeamDay, tournamentEventDay) : "";
    const postData = {
      author: session?.user?.name || "관리자", category, title,
      publishAt: publishAt ? new Date(publishAt).toISOString() : null,
      hidden,
      ...(category === "공지사항" && { content, noticeTag, isPinned, bannerUrl }),
      // 📌 디스코드 공지 — 수정 글은 상태를 불러온 뒤에만(못 불러왔으면 빼서 서버가 대기열을 글에 맞추기만 한다)
      ...(category === "공지사항" && (!editId || dcLoadedFor === editId) && {
        discord: { on: dcOn, sync: dcSync, mention: dcMention, template: dcTemplate, button: dcButton },
      }),
      ...(category === "이벤트" && { content, eventTag, bannerUrl, bannerInBody, eventPeriod: computedEventPeriod }),
      // 서포터즈 글은 본문만 — 태그·배너 없이 /supporters 안에서 펼쳐 읽는다
      ...(category === "서포터즈" && { content }),
      ...(category === "구인" && {
         recruitSubCategory, recruitRole, recruitPeriod: computedRecruitPeriod, recruitIntro: recruitIntro.trim(),
         recruitTasks: formatBulletPoints(recruitTasks), recruitQual: formatBulletPoints(recruitQual), recruitExtra: formatBulletPoints(recruitExtra), recruitBenefits: formatBulletPoints(recruitBenefits)
       }),
      ...(category === "대회" && {
         // 상태는 단계에서 파생 — 옛 값을 그대로 보내면 종료된 대회가 '진행중'으로 남는다
         content, bannerUrl, tournamentGame, tournamentPrize, tournamentStatus: statusFromPhase(tournamentPhase), tournamentLink,
         tournamentType, tournamentPhase, tournamentTeamDay, tournamentEventDay,
         tournamentSchedule: tournamentSchedule.filter((p) => p.label.trim()),
         tournamentBracket: serializeBracket(bracketRounds), tournamentBracketPublic: bracketPublic, tournamentWinner, tournamentWinnerId,
         tournamentDate: computedTournamentDate,
         // 📌 참가 설문 — 빈 질문/선택지는 정리해서 저장
         survey: {
           ...survey,
           // 안내를 끈 경우 문구도 함께 비워 저장한다 (꺼진 채 옛 문구가 남지 않게)
           privacy: survey.privacy.enabled
             ? {
                 enabled: true,
                 title: survey.privacy.title.trim() || DEFAULT_PRIVACY_TITLE,
                 body: survey.privacy.body.trim(),
                 confirmLabel: survey.privacy.confirmLabel.trim() || DEFAULT_PRIVACY_CONFIRM,
               }
             : { ...EMPTY_PRIVACY },
           questions: survey.questions
             // 설명 블록은 제목이 없어도 본문만 있으면 유지
             .filter((q) => q.label.trim() || (q.type === "note" && q.desc.trim()))
             .map((q) => ({
               ...q,
               label: q.label.trim(),
               desc: (q.desc || "").trim(),
               required: q.type === "note" ? false : q.required,
               options: isChoiceType(q.type) ? q.options.map((o) => o.trim()).filter(Boolean) : [],
             })),
         },
       })
    };
    try {
      const res = await fetch(editId ? `/api/posts/${editId}` : "/api/posts", { method: editId ? "PUT" : "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(postData) });
      const d = await res.json().catch(() => null);
      const dcLine = category === "공지사항" ? dcResultLine(d?.discord, !!dcInfo?.botOnline) : "";
      if (res.ok) {
        leftRef.current = true; // 다 올렸다 — 이 뒤 이동은 묻지도 보류하지도 않는다
        savedId.current = editId || String(d?.data?._id || "");
        // 올렸으니 자동 저장해 둔 것은 지운다(수정 글 칸 · 이 화면이 쓴 새 글 보류 칸)
        try { if (editId) localStorage.removeItem(EDIT_KEY(editId)); else if (autoWrote.current) { localStorage.removeItem(DRAFT_KEY); autoWrote.current = false; } } catch {}
        setPopupConfig({ isOpen: true, message: `${editId ? "수정되었습니다." : "등록되었습니다."}${dcLine ? `\n${dcLine}` : ""}`, isError: false });
      }
      else setPopupConfig({ isOpen: true, message: d?.message || "등록 실패", isError: true });
    } catch { setPopupConfig({ isOpen: true, message: "서버 통신 오류", isError: true }); }
    finally { setIsSubmitting(false); }
  };

  // 구인 세 칸 · 설문 긴 입력 — 공용 입력칸 모양에 줄 수만 늘린다
  const areaClass = `${inputClass} resize-y leading-relaxed`;
  const usesEditor = category === "공지사항" || category === "이벤트" || category === "대회" || category === "서포터즈";
  const previewing = usesEditor && editorView === "preview";
  // 📌 미리보기에 넘길 글 — 저장(handleSubmit)이 만드는 값과 같은 규칙으로(기간 · 대표 기간 · 상태 · 작성자)
  const previewEventPeriod = eventStartDate
    ? `${eventStartDate.replace(/-/g, ".")} ~ ${!isEventAlways && eventEndDate ? eventEndDate.replace(/-/g, ".") : "상시"}`
    : "";
  const previewPost = {
    category, title, content, author: session?.user?.name || "관리자",
    publishAt, createdAt, now: previewAt, hidden,
    noticeTag, isPinned, eventTag, eventPeriod: previewEventPeriod,
    bannerUrl: category === "서포터즈" && !editId ? "" : bannerUrl, // 서포터즈 새 글은 배너를 저장하지 않는다(다른 탭에서 넣은 값이 남아 있어도)
    bannerInBody,
    tournamentGame, tournamentPhase, tournamentStatus: statusFromPhase(tournamentPhase), tournamentType,
    tournamentTeamDay, tournamentEventDay, tournamentDate: dateFromDays(tournamentTeamDay, tournamentEventDay), tournamentSchedule: tournamentSchedule.filter((p) => p.label.trim()),
  };
  const req = <span className="text-[#e91e3f]">*</span>;
  const optTag = <span className="text-[#8a8a8a] font-normal">(선택)</span>;
  const iconBtn = "w-8 h-8 inline-flex items-center justify-center rounded-full text-[12px] font-bold text-[#8a8a8a] hover:text-[#131313] hover:bg-[#f2f2f2] disabled:opacity-25 disabled:hover:bg-transparent transition-colors";
  const delBtn = "w-8 h-8 inline-flex items-center justify-center rounded-full text-[#a3a3a3] hover:text-[#d01634] hover:bg-[#f2f2f2] transition-colors";
  const winBtn = (on: boolean) => `h-8 px-3 rounded-full border text-[12px] font-bold transition-colors disabled:opacity-30 ${on ? "bg-emerald-500 border-emerald-500 text-[#131313]" : "border-[#a3a3a3] text-[#5a5a5a] hover:border-emerald-500"}`;
  const validImage = /^https?:\/\/\S+$/i.test(imageUrl.trim());

  // 📌 디스코드 공지 줄 — 안 보낸 글: [스위치] · 멘션 · [편집] / 보낸 글: 보냄 칩 · [같이 고치기] · [편집]
  const dcItem = dcInfo?.item || null;
  const dcSent = !!dcItem?.hasMessage;
  const dcChip = dcChipOf(dcItem);
  // 수정 글은 상태를 불러온 뒤에 — 첫 화면(editId 가 아직 없음)도 주소의 id 로 본다. 불러온 뒤 아래 칸이 접히며 게시 설정이 뛰지 않게
  const dcFor = editId || searchParams.get("id") || "";
  const dcReady = !dcFor || dcLoadedFor === dcFor;
  const dcActive = dcSent ? dcSync : dcOn;
  const dcVars = noticeVars({ _id: editId, title, content, bannerUrl, noticeTag, author: session?.user?.name || "관리자" });
  const dcWarn: { tone: ChipTone; l: string; href?: string }[] = dcActive && dcInfo
    ? [
        ...(!dcInfo.enabled ? [{ tone: "bad" as const, l: "봇 메시지 꺼짐", href: "/admin/messages?key=noticePost" }] : []),
        ...(!dcInfo.channel ? [{ tone: "bad" as const, l: "채널 없음", href: "/admin/bot?tab=policy&sec=notice" }] : []),
        ...(!dcInfo.botOnline ? [{ tone: "warn" as const, l: "봇 꺼짐" }] : []),
        ...(!dcSent && hidden ? [{ tone: "neutral" as const, l: "가린 글" }] : []),
        ...(dcTemplate ? [{ tone: "neutral" as const, l: "직접 고침" }] : []),
      ]
    : [];
  // 아래 칸 — 그릴 게 없으면 children 을 넘기지 않는다(빈 mt-2 칸이 남지 않게)
  const dcMain = !dcReady ? null : dcSent ? (
    <div className="flex items-center min-h-8">
      <Switch on={dcSync} onChange={setDcSync} label="같이 고치기" />
      <span className={`ml-2.5 text-[13px] font-bold ${dcSync ? "text-[#131313]" : "text-[#5a5a5a]"}`}>같이 고치기</span>
      {dcSync && <Btn variant="secondary" size="sm" className="ml-auto" disabled={!dcInfo} onClick={() => setDcOpen(true)}>편집</Btn>}
    </div>
  ) : dcOn ? (
    // 좁은 폰(360 이하)에서는 [편집]이 아랫줄로 — 멘션 알약이 잘리지 않게
    <div className="flex flex-wrap items-center gap-2">
      <Segmented options={MENTIONS} value={dcMention} onChange={setDcMention} />
      <Btn variant="secondary" size="sm" className="ml-auto" disabled={!dcInfo} onClick={() => setDcOpen(true)}>편집</Btn>
    </div>
  ) : null;
  // 설정 칩은 새 탭으로 — 쓰던 글이 날아가지 않게(돌아오면 상태를 다시 읽는다)
  const dcChips = dcReady && dcWarn.length > 0 ? (
    <div className="mt-2 flex flex-wrap gap-1.5">
      {dcWarn.map((w) => (w.href ? (
        <Link key={w.l} href={w.href} target="_blank" rel="noopener noreferrer" className="outline-none focus-visible:ring-2 focus-visible:ring-[#131313]/20 rounded-full"><StatusChip tone={w.tone}>{w.l} →</StatusChip></Link>
      ) : (
        <StatusChip key={w.l} tone={w.tone}>{w.l}</StatusChip>
      )))}
    </div>
  ) : null;
  const dcFail = dcReady && dcItem?.status === "failed" && dcItem.error ? <p className="mt-1.5 text-[12px] font-bold text-[#d01634] break-keep">{dcItem.error}</p> : null;
  const dcRow = (
    <SideRow
      label="디스코드 공지"
      right={
        <>
          {dcChip && (dcSent || dcItem?.status !== "off") && <StatusChip tone={dcChip.tone}>{dcChip.l}</StatusChip>}
          {!dcSent && <Switch on={dcOn} onChange={setDcOn} disabled={!dcReady} label="디스코드 공지" />}
        </>
      }
    >
      {dcMain || dcChips || dcFail ? <>{dcMain}{dcChips}{dcFail}</> : null}
    </SideRow>
  );

  // 📌 글 종류는 머리 탭 한 줄로 (예전엔 ?category= 로만 바뀌었다). 수정 중에는 종류를 바꿀 수 없으니 지금 것만 보인다
  const kindTabs = (editId ? [category] : categories).map((c) => ({ id: c, short: c }));

  return (
    // 📌 이 화면(미리보기 · 표 창)의 아이템 태그는 누르지 않는다 — 상품 상세로 가 쓰던 글이 날아갔다(components/ItemTag ItemTagLinkCtx)
    <ItemTagLinkCtx.Provider value={false}>
    <AdminPage
      section="작성"
      title={editId ? "글 수정" : "글쓰기"}
      tabs={<AdminTabs tabs={kindTabs} current={category} onSelect={(id) => { if (!editId) setCategory(id); }} />}
    >
      {/* 📌 두 칸 — 왼쪽 넓은 칸은 글 자체(제목 · 본문 · 종류별 항목), 오른쪽 좁은 칸은 게시 설정 + 등록 단추(따라 내려온다).
             xl 미만은 위아래로. flex-col 에서는 gap 이 먹지 않는 빌드라 칸 사이는 margin 으로 */}
      <form onSubmit={(e) => { e.preventDefault(); handleSubmit(); }} className="flex flex-col xl:flex-row xl:items-start">
        <div className="min-w-0 flex-1 space-y-5">
          {/* 보류된 글 이어서 작성 */}
          {hasDraft && !editId && (
            <div className="flex flex-wrap items-center gap-x-3 gap-y-2 rounded-2xl border border-[#ededed] bg-white px-5 py-3">
              <span className="w-1.5 h-1.5 rounded-full bg-[#e91e3f] shrink-0" />
              <p className="min-w-0 flex-1 text-[13px] font-bold">보류된 글이 있습니다</p>
              <Btn variant="ghost" size="sm" onClick={discardDraft}>삭제</Btn>
              <Btn size="sm" onClick={restoreDraft}>이어서 작성</Btn>
            </div>
          )}
          {/* 📌 수정 글 — 이 글에 저장하지 않은 수정(자동 저장)이 남아 있으면 이어서 · 버리기(보류 띠와 같은 모양) */}
          {editPending && (
            <div className="flex flex-wrap items-center gap-x-3 gap-y-2 rounded-2xl border border-[#ededed] bg-white px-5 py-3">
              <span className="w-1.5 h-1.5 rounded-full bg-[#e91e3f] shrink-0" />
              <p className="min-w-0 flex-1 text-[13px] font-bold">저장하지 않은 수정 내용이 있습니다</p>
              <Btn variant="ghost" size="sm" onClick={dropEdit}>버리기</Btn>
              <Btn size="sm" onClick={resumeEdit}>이어서 수정</Btn>
            </div>
          )}

          {/* 📌 제목 + 본문 — 한 판 안에서 문서처럼 이어 쓴다 */}
          <Panel flush>
            <input type="text" placeholder="제목을 입력하세요" value={title} onChange={(e) => setTitle(e.target.value)} maxLength={100} required
              className="block w-full px-5 py-4 bg-transparent border-b border-[#ededed] text-[20px] md:text-[22px] font-black tracking-tight text-[#131313] placeholder:text-[#a3a3a3] outline-none" />

            {usesEditor && (
              // 📌 본문 편집기(./RichEditor) — 도구 줄(화면 위에 붙음) · 글 길이만큼 커지는 입력칸 · 단축키 · 글자 수.
              //    미리보기 중에는 서식 단추를 흐리게만(자리 그대로라 [작성 · 미리보기] 가 움직이지 않는다).
              //    미리보기는 편집 칸 상자를 그대로 덮는다(absolute inset-0) — 편집 칸은 숨기기만 해서 높이 · 커서가 그대로 남는다.
              //    안쪽은 실제 글 폭으로 짜고 상자가 좁으면 줄인다(PostPreview useRealWidth). 글 칸보다 넓은 표는 상자 끝에서 잘리되 옆으로 밀어 볼 수 있다
              <RichEditor
                value={content}
                onChange={setContent}
                taRef={textareaRef}
                previewing={previewing}
                onTable={openTable}
                onImage={() => setImageOpen(true)}
                onItem={() => setItemTagOpen(true)}
                viewToggle={<Segmented options={[{ v: "write", l: "작성" }, { v: "preview", l: "미리보기" }]} value={editorView} onChange={switchView} />}
                overlay={<PostPreview post={previewPost} boxRef={previewRef} className="absolute inset-0 overflow-auto no-bar" />}
              />
            )}

            {category === "구인" && (
              <>
                <FieldRow top label={<>소개 {optTag}</>}>
                  <textarea rows={4} placeholder="모집을 소개하는 글을 입력하세요." value={recruitIntro} onChange={(e) => setRecruitIntro(e.target.value)} className={areaClass} />
                </FieldRow>
                <FieldRow top label={<>지원 자격 {req}</>}>
                  <textarea rows={4} placeholder="지원에 필요한 자격 요건을 입력하세요." value={recruitQual} onChange={(e) => setRecruitQual(e.target.value)} className={areaClass} />
                </FieldRow>
                <FieldRow top label={<>주요 업무 {req}</>}>
                  <textarea rows={4} placeholder="담당하게 될 주요 업무를 입력하세요." value={recruitTasks} onChange={(e) => setRecruitTasks(e.target.value)} className={areaClass} />
                </FieldRow>
                <FieldRow top label={<>우대 사항 및 추가 안내 {optTag}</>}>
                  <textarea rows={3} placeholder="우대 사항 또는 추가 안내를 입력하세요." value={recruitExtra} onChange={(e) => setRecruitExtra(e.target.value)} className={areaClass} />
                </FieldRow>
                <FieldRow top label={<>활동 혜택 {optTag}</>}>
                  <textarea rows={3} placeholder="활동하며 받는 혜택을 입력하세요." value={recruitBenefits} onChange={(e) => setRecruitBenefits(e.target.value)} className={areaClass} />
                </FieldRow>
              </>
            )}
          </Panel>

          {category === "이벤트" && (
            <Panel flush>
              <FieldRow label={<>이벤트 기간 {req}</>}>
                <DateRange start={eventStartDate} end={eventEndDate} always={isEventAlways}
                  onStart={setEventStartDate} onEnd={setEventEndDate}
                  onAlways={(v) => { setIsEventAlways(v); if (v) setEventEndDate(""); }} alwaysLabel="상시 진행" />
              </FieldRow>
            </Panel>
          )}

          {category === "구인" && (
            <Panel flush>
              <FieldRow label={<>모집 직책명 (태그) {req}</>}>
                <input type="text" placeholder="예: MANAGER, SUPPORTERS" value={recruitRole} onChange={(e) => setRecruitRole(e.target.value)} className={`${inputClass} font-bold`} />
              </FieldRow>
              <FieldRow label={<>모집 기간 {req}</>}>
                <DateRange start={recruitStartDate} end={recruitEndDate} always={isRecruitAlways}
                  onStart={setRecruitStartDate} onEnd={setRecruitEndDate}
                  onAlways={(v) => { setIsRecruitAlways(v); if (v) setRecruitEndDate(""); }} alwaysLabel="상시 모집" />
              </FieldRow>
            </Panel>
          )}

          {category === "대회" && (
            <>
              {/* 📌 대회 단계 — 글 하나가 접수부터 종료까지 따라간다.
                     타입(모집/대진표)으로 글을 쪼개던 구조를 대체한다. */}
              <Panel title={<>대회 단계 {req}</>}>
                <div className="grid grid-cols-2 md:grid-cols-5 gap-2">
                  {PHASES.map((ph) => {
                    const on = tournamentPhase === ph.id;
                    return (
                      <button key={ph.id} type="button" onClick={() => setTournamentPhase(ph.id)} aria-pressed={on}
                        className={`text-left rounded-xl border px-3.5 py-3 transition-colors outline-none focus-visible:ring-2 focus-visible:ring-[#131313]/30 ${on ? "border-[#131313] ring-1 ring-[#131313]" : "border-[#ededed] hover:border-[#a3a3a3]"}`}>
                        <p className={`text-[11px] font-bold ${on ? "text-[#e91e3f]" : "text-[#a3a3a3]"}`}>{ph.code}</p>
                        <p className={`mt-0.5 text-[13px] font-black ${on ? "text-[#131313]" : "text-[#5a5a5a]"}`}>{ph.label}</p>
                        <p className="mt-0.5 text-[12px] text-[#5a5a5a] leading-snug break-keep">{ph.desc}</p>
                      </button>
                    );
                  })}
                </div>
              </Panel>

              <Panel title="대회 정보" flush>
                {/* 📌 두 날짜만 있으면 단계가 자동으로 흘러간다 (토: 팀 배정 → 일주일 연습 → 일: 대회 당일) */}
                <FieldRow label="팀 배정일" hint="경매하는 날">
                  <input type="date" value={tournamentTeamDay} onChange={(e) => setTournamentTeamDay(e.target.value)} className={dateClass} />
                </FieldRow>
                <FieldRow label={<>대회 당일 {req}</>} hint={
                  <>
                    8강~결승을 하루에
                    {tournamentTeamDay && tournamentEventDay && (
                      <span className="block">연습 주간은 <b className="text-[#131313]">{tournamentTeamDay}</b> 다음날부터 <b className="text-[#131313]">{tournamentEventDay}</b> 전날까지로 잡힙니다.</span>
                    )}
                  </>
                }>
                  <input type="date" value={tournamentEventDay} onChange={(e) => setTournamentEventDay(e.target.value)} className={dateClass} />
                </FieldRow>
                <FieldRow label={<>종목 영문명 (부제) {req}</>}>
                  <input type="text" placeholder="예: LEAGUE OF LEGENDS" value={tournamentGame} onChange={(e) => setTournamentGame(e.target.value)} className={`${inputClass} font-bold`} />
                </FieldRow>
                <FieldRow label={<>보상 및 상금 {req}</>}>
                  <input type="text" placeholder="예: 총 상금 1,000,000원" value={tournamentPrize} onChange={(e) => setTournamentPrize(e.target.value)} className={inputClass} />
                </FieldRow>
                <FieldRow label={<>참가 신청 링크 {tournamentPhase === "접수" ? <span className="text-[#e91e3f]">(권장)</span> : optTag}</>}>
                  <input type="text" placeholder="https://..." value={tournamentLink} onChange={(e) => setTournamentLink(e.target.value)} className={inputClass} />
                </FieldRow>
              </Panel>

              {/* 📌 대진표 — 단계와 무관하게 언제든 짤 수 있다.
                     연습 주간에 미리 만들어 두고 공개는 따로 정한다. */}
              <Panel title="대진표" right={bracketRounds.length > 0 && <Btn variant="ghost" size="sm" onClick={() => setBracketRounds([])}>전체 초기화</Btn>}>
                {/* 자동 생성기 — 세 묶음을 한 줄에 (좁으면 줄바꿈) */}
                <div className="flex flex-wrap items-center gap-x-6 gap-y-3">
                  <Inline>
                    <span className="font-bold">단일 토너먼트</span>
                    {[4, 8, 16].map((n) => (
                      <Btn key={n} variant="secondary" size="sm" onClick={() => quickBracket(n)}>{n}팀</Btn>
                    ))}
                  </Inline>
                  <Inline>
                    <span className="font-bold">패자부활전 (더블 엘리미네이션)</span>
                    {[4, 8, 16].map((n) => (
                      <Btn key={n} variant="secondary" size="sm" onClick={() => doubleBracket(n)}>{n}팀</Btn>
                    ))}
                  </Inline>
                  <Inline>
                    <span className="font-bold">직접 추가</span>
                    {GROUP_ORDER.map((g) => (
                      <Btn key={g} variant="secondary" size="sm" onClick={() => setBracketRounds([...bracketRounds, { name: "", bracket: g, matches: [{ a: "", b: "", winner: "" }] }])}>+ {GROUP_LABEL[g]}</Btn>
                    ))}
                  </Inline>
                </div>

                {/* 라운드 편집 */}
                <div className="mt-5">
                  {bracketRounds.length === 0 ? (
                    <EmptyRow>위 버튼으로 토너먼트 골격을 자동 생성하거나 라운드를 직접 추가하세요.</EmptyRow>
                  ) : (
                    <div className="space-y-3">
                      {bracketRounds.map((round, ri) => {
                        // 그룹 색(승자조 초록 · 패자조 주황 · 결승 빨강)은 데이터에 딸린 색이라 그대로 둔다
                        const gBorder = round.bracket === "L" ? "border-l-orange-400/60" : round.bracket === "F" ? "border-l-[#e91e3f]/60" : "border-l-emerald-400/60";
                        return (
                          <div key={ri} className={`rounded-xl border border-[#ededed] border-l-4 ${gBorder} p-4`}>
                            <div className="flex flex-wrap items-center gap-2 mb-3">
                              <div className="flex gap-1 shrink-0">
                                {GROUP_ORDER.map((g) => {
                                  const active = round.bracket === g;
                                  const activeCls = g === "L" ? "bg-orange-500/15 border-orange-500/40 text-orange-700" : g === "F" ? "bg-[#e91e3f]/15 border-[#e91e3f]/40 text-[#e91e3f]" : "bg-emerald-500/15 border-emerald-500/40 text-emerald-700";
                                  return <button key={g} type="button" onClick={() => updateRound(ri, { bracket: g })} className={`h-8 px-3 rounded-full border text-[12px] font-bold transition-colors ${active ? activeCls : "border-[#ededed] text-[#8a8a8a] hover:text-[#131313] hover:border-[#a3a3a3]"}`}>{GROUP_LABEL[g]}</button>;
                                })}
                              </div>
                              <input type="text" placeholder="라운드명 (예: 8강)" value={round.name} onChange={(e) => updateRound(ri, { name: e.target.value })} className={`${inputClass} !w-36 font-bold`} />
                              <Btn variant="secondary" size="sm" onClick={() => updateRound(ri, { matches: [...round.matches, { a: "", b: "", winner: "" }] })}>매치 추가</Btn>
                              <Btn variant="ghost" size="sm" className="ml-auto" onClick={() => setBracketRounds(bracketRounds.filter((_, i) => i !== ri))}>라운드 삭제</Btn>
                            </div>
                            <div className="space-y-2">
                              {round.matches.map((m, mi) => (
                                <div key={mi} className="flex flex-wrap items-center gap-2">
                                  <span className="w-5 shrink-0 text-center text-[12px] font-bold text-[#8a8a8a] tabular-nums">{mi + 1}</span>
                                  <input type="text" placeholder="팀 A" value={m.a} onChange={(e) => updateMatch(ri, mi, { a: e.target.value, winner: m.winner === m.a ? e.target.value : m.winner })} className={`${inputClass} flex-1 min-w-[100px] ${m.winner && m.winner === m.a ? "!border-emerald-500" : ""}`} />
                                  <span className="shrink-0 text-[12px] font-bold text-[#a3a3a3]">VS</span>
                                  <input type="text" placeholder="팀 B" value={m.b} onChange={(e) => updateMatch(ri, mi, { b: e.target.value, winner: m.winner === m.b ? e.target.value : m.winner })} className={`${inputClass} flex-1 min-w-[100px] ${m.winner && m.winner === m.b ? "!border-emerald-500" : ""}`} />
                                  <div className="flex gap-1 shrink-0">
                                    <button type="button" disabled={!m.a.trim()} onClick={() => updateMatch(ri, mi, { winner: m.winner === m.a ? "" : m.a })} className={winBtn(!!m.winner && m.winner === m.a)}>A승</button>
                                    <button type="button" disabled={!m.b.trim()} onClick={() => updateMatch(ri, mi, { winner: m.winner === m.b ? "" : m.b })} className={winBtn(!!m.winner && m.winner === m.b)}>B승</button>
                                  </div>
                                  <button type="button" onClick={() => updateRound(ri, { matches: round.matches.filter((_, j) => j !== mi) })} aria-label="매치 삭제" className={`shrink-0 text-[16px] font-bold ${delBtn}`}>×</button>
                                </div>
                              ))}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>

                {/* 실시간 미리보기 */}
                {serializeBracket(bracketRounds).trim() && (
                  <div className="mt-5 rounded-xl border border-[#ededed] p-4">
                    <p className="mb-3 text-[12px] font-bold text-[#5a5a5a]">미리보기 · 대회 페이지 표시 형태</p>
                    <BracketView text={serializeBracket(bracketRounds)} showHeader={false} />
                  </div>
                )}

                {/* 📌 공개 여부 — 짜는 것과 보여주는 것을 나눈다.
                       대회 당일부터는 숨길 이유가 없으므로 잠그고 항상 공개로 둔다. */}
                {bracketRounds.length > 0 && (() => {
                  const forced = tournamentPhase === "당일" || tournamentPhase === "종료";
                  const on = forced || bracketPublic;
                  return (
                    <div className="mt-5 flex items-center gap-3 rounded-xl border border-[#ededed] px-4 py-3">
                      <Switch on={on} disabled={forced} onChange={() => setBracketPublic((v) => !v)} label="대진표 공개" />
                      <div className="min-w-0">
                        <p className="text-[13px] font-bold text-[#131313]">{on ? "대진표를 참가자에게 공개" : "대진표를 아직 숨김"}</p>
                        <p className="mt-0.5 text-[12px] text-[#5a5a5a] break-keep">
                          {forced
                            ? "대회 당일부터는 항상 공개됩니다."
                            : on
                              ? "지금 대회 페이지에 대진표가 보입니다."
                              : "짜두기만 하고 보여주지 않습니다. 관리자에게는 계속 보입니다."}
                        </p>
                      </div>
                    </div>
                  );
                })()}
              </Panel>

              <Panel title="우승" flush>
                <FieldRow label="우승팀 / 우승자" hint="선택 · 명예의 전당 표시">
                  <input type="text" placeholder="예시: 이글루A" value={tournamentWinner} onChange={(e) => setTournamentWinner(e.target.value)} className={inputClass} />
                </FieldRow>
                {/* 팀원은 한 명씩 칩으로 담는다 — 쉼표로 나열하면 오타를 알아채기 어렵다 */}
                <div className="px-5 py-4">
                  <DiscordIdInput value={tournamentWinnerId} onChange={setTournamentWinnerId} label="우승 팀원 명단 (명예의 전당에 각자 프로필로 표시)" />
                </div>
              </Panel>

              {/* 📌 참가 설문 (구글폼 형식) — 켜기 스위치는 판 머리에, 켜면 설정 줄 → 문항 도구 → 문항 → 문항 추가 순으로 */}
              <Panel
                title="참가 설문"
                flush
                className={survey.enabled ? "" : "[&>div:first-child]:border-b-0"}
                right={
                  <>
                    {survey.enabled && survey.questions.length > 0 && (
                      <span className="text-[12px] text-[#8a8a8a] tabular-nums">
                        문항 {survey.questions.length}개 · 필수 {survey.questions.filter((q) => q.required).length}개
                      </span>
                    )}
                    {survey.enabled && (
                      <Btn variant="secondary" size="sm" onClick={() => setSurveyPreview(true)} disabled={!survey.questions.length}>미리보기</Btn>
                    )}
                    {/* 📌 Toggle 과 같은 모양이되 상태 글자 둘을 한 칸에 겹쳐 폭을 긴 쪽에 고정 —
                           판 머리 오른쪽 끝에 붙어 있어, 글자 폭이 바뀌면 방금 누른 스위치가 옆으로 뛴다 */}
                    <span className="inline-flex items-center gap-2.5">
                      <Switch on={survey.enabled} onChange={() => setSurvey({ ...survey, enabled: !survey.enabled })} label={survey.enabled ? "설문 사용 중" : "설문 사용 안 함"} />
                      <span className="grid text-[13px] font-bold">
                        <span className={`col-start-1 row-start-1 text-[#131313] ${survey.enabled ? "" : "invisible"}`}>설문 사용 중</span>
                        <span className={`col-start-1 row-start-1 text-[#5a5a5a] ${survey.enabled ? "invisible" : ""}`}>설문 사용 안 함</span>
                      </span>
                    </span>
                  </>
                }
              >
                {survey.enabled && (
                  <>
                    <FieldRow label="설문 제목">
                      <input type="text" placeholder="예: 제1회 대회 참가 신청서" value={survey.title} onChange={(e) => setSurvey({ ...survey, title: e.target.value })} className={inputClass} />
                    </FieldRow>
                    <FieldRow label={<>설명 {optTag}</>}>
                      <input type="text" value={survey.desc} onChange={(e) => setSurvey({ ...survey, desc: e.target.value })} className={inputClass} />
                    </FieldRow>
                    <FieldRow label="접수">
                      <Segmented
                        options={[{ v: "open", l: "접수 중" }, { v: "closed", l: "접수 마감됨" }]}
                        value={survey.closed ? "closed" : "open"}
                        onChange={(v) => setSurvey({ ...survey, closed: v === "closed" })}
                      />
                    </FieldRow>

                    {/* 개인정보 수집·이용 안내 — 참가자가 제출 전 반드시 동의해야 한다 */}
                    <FieldRow top label="개인정보 수집 · 이용 안내" hint={survey.privacy.enabled ? undefined : "계좌번호 · 실명 등을 받는 대회라면 반드시 켭니다."}>
                      <div className="min-h-10 flex items-center">
                        <Toggle
                          on={survey.privacy.enabled}
                          onClick={() => {
                            const on = !survey.privacy.enabled;
                            // 처음 켤 때는 기본 문구를 미리 채워 준다
                            if (on && !survey.privacy.body.trim()) {
                              setPrivacy({ enabled: true, title: DEFAULT_PRIVACY_TITLE, body: DEFAULT_PRIVACY_BODY, confirmLabel: DEFAULT_PRIVACY_CONFIRM });
                            } else {
                              setPrivacy({ enabled: on });
                            }
                          }}
                          onLabel="사용 중"
                          offLabel="사용 안 함"
                        />
                      </div>
                      {survey.privacy.enabled && (
                        <div className="mt-3 space-y-4">
                          <div>
                            <label className={labelClass}>안내 제목</label>
                            <input type="text" value={survey.privacy.title} onChange={(e) => setPrivacy({ title: e.target.value })} placeholder={DEFAULT_PRIVACY_TITLE} className={inputClass} />
                          </div>
                          <div>
                            <div className="flex items-center justify-between gap-2 mb-1.5">
                              <label className="text-[13px] font-bold text-[#131313]">안내 본문</label>
                              <Btn variant="secondary" size="sm" onClick={() => setPrivacy({ title: DEFAULT_PRIVACY_TITLE, body: DEFAULT_PRIVACY_BODY, confirmLabel: DEFAULT_PRIVACY_CONFIRM })}>기본 문구 넣기</Btn>
                            </div>
                            <textarea value={survey.privacy.body} onChange={(e) => setPrivacy({ body: e.target.value })} rows={12} placeholder="수집 목적 · 수집 항목 · 보유 기간을 적어 주세요." className={`${areaClass} text-[13px]`} />
                            <p className={fieldNote}>줄바꿈은 그대로 보입니다.</p>
                          </div>
                          <div>
                            <label className={labelClass}>동의 체크 문구</label>
                            <input type="text" value={survey.privacy.confirmLabel} onChange={(e) => setPrivacy({ confirmLabel: e.target.value })} placeholder={DEFAULT_PRIVACY_CONFIRM} className={inputClass} />
                            <p className={fieldNote}>체크하지 않으면 참가자의 제출 버튼이 잠깁니다.</p>
                          </div>
                        </div>
                      )}
                    </FieldRow>

                    {/* 템플릿 · 일괄 조작 */}
                    <div className="flex flex-wrap items-center gap-2 px-5 py-3.5 border-b border-[#ededed]">
                      <span className="mr-1 text-[13px] font-bold">템플릿</span>
                      {SURVEY_TEMPLATES.map((t) => (
                        <Btn key={t.name} variant="secondary" size="sm" onClick={() => applyTemplate(t)} title={t.desc}>{t.name}</Btn>
                      ))}
                      {survey.questions.length > 0 && (
                        <div className="ml-auto flex items-center gap-1">
                          <Btn variant="ghost" size="sm" onClick={() => setSurvey({ ...survey, questions: survey.questions.map((q) => ({ ...q, required: !survey.questions.every((x) => x.required) })) })}>
                            {survey.questions.every((q) => q.required) ? "필수 전체 해제" : "전체 필수로"}
                          </Btn>
                          <Btn variant="ghost" size="sm" onClick={() => { if (confirm("작성한 문항을 모두 삭제할까요?")) setSurvey({ ...survey, questions: [] }); }}>전체 삭제</Btn>
                        </div>
                      )}
                    </div>

                    {/* 질문 목록 */}
                    {survey.questions.length === 0 ? (
                      <div className="px-5 py-4 border-b border-[#ededed]">
                        <EmptyRow>위 템플릿을 고르거나, 아래에서 문항을 추가하세요.</EmptyRow>
                      </div>
                    ) : (
                      <div>
                        {survey.questions.map((q, qi) => {
                          const isOpen = !collapsed[q.qid];
                          const dupOpts = q.options.filter((o, i) => o.trim() && q.options.findIndex((x) => x.trim() === o.trim()) !== i);
                          const isOver = overQ === qi && dragQ !== null && dragQ !== qi;
                          return (
                            <div
                              key={q.qid}
                              onDragOver={(e) => { if (dragQ !== null) { e.preventDefault(); setOverQ(qi); } }}
                              onDrop={(e) => { if (dragQ !== null) { e.preventDefault(); dropQuestion(qi); setDragQ(null); setOverQ(null); } }}
                              // 놓일 자리는 위쪽 빨간 선 + 들어간 면으로 (색 덩어리 대신)
                              className={`px-5 border-t-2 border-b border-[#ededed] transition-colors ${dragQ === qi ? "opacity-40" : ""} ${isOver ? "border-t-[#e91e3f] bg-[#f2f2f2]" : "border-t-transparent"}`}
                            >
                              <div className="flex flex-wrap items-center gap-2 py-3">
                                {/* 드래그 핸들 */}
                                <span
                                  draggable
                                  onDragStart={() => setDragQ(qi)}
                                  onDragEnd={() => { setDragQ(null); setOverQ(null); }}
                                  title="끌어서 순서 변경"
                                  className="shrink-0 cursor-grab active:cursor-grabbing px-1 py-2 text-[#a3a3a3] hover:text-[#5a5a5a] select-none leading-none"
                                >
                                  <svg className="w-3.5 h-3.5" viewBox="0 0 16 16" fill="currentColor"><circle cx="5" cy="3" r="1.3"/><circle cx="11" cy="3" r="1.3"/><circle cx="5" cy="8" r="1.3"/><circle cx="11" cy="8" r="1.3"/><circle cx="5" cy="13" r="1.3"/><circle cx="11" cy="13" r="1.3"/></svg>
                                </span>
                                <span className="w-5 shrink-0 text-[12px] font-bold text-[#8a8a8a] tabular-nums">{String(qi + 1).padStart(2, "0")}</span>
                                <input
                                  type="text"
                                  placeholder={q.type === "note" ? "설명 제목 (비워둘 수 있음)" : "질문을 입력하세요"}
                                  value={q.label}
                                  onChange={(e) => updateQuestion(qi, { label: e.target.value })}
                                  onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); addQuestion(q.type); } }}
                                  className={`${inputClass} flex-1 min-w-[160px] font-bold`}
                                />
                                <select value={q.type} onChange={(e) => { const t = e.target.value; updateQuestion(qi, { type: t, options: isChoiceType(t) && q.options.length === 0 ? ["선택지 1"] : q.options, required: t === "note" ? false : q.required }); }} className={`${inputClass} !w-auto shrink-0`}>
                                  {Q_TYPES.map((t) => <option key={t.v} value={t.v}>{t.l}</option>)}
                                </select>
                                {q.type !== "note" && (
                                  <button type="button" onClick={() => updateQuestion(qi, { required: !q.required })} title="필수 응답 여부" aria-pressed={q.required}
                                    className={`shrink-0 h-8 px-3 rounded-full border text-[12px] font-bold transition-colors ${q.required ? "border-[#e91e3f] text-[#e91e3f]" : "border-[#a3a3a3] text-[#5a5a5a] hover:text-[#131313] hover:border-[#131313]"}`}>필수</button>
                                )}
                                <div className="flex shrink-0">
                                  <button type="button" onClick={() => moveQuestion(qi, -1)} disabled={qi === 0} title="위로" className={iconBtn}>▲</button>
                                  <button type="button" onClick={() => moveQuestion(qi, 1)} disabled={qi === survey.questions.length - 1} title="아래로" className={iconBtn}>▼</button>
                                  <button type="button" onClick={() => dupQuestion(qi)} title="문항 복사" className={iconBtn}>
                                    <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}><path strokeLinecap="round" strokeLinejoin="round" d="M15.75 17.25v3.375c0 .621-.504 1.125-1.125 1.125h-9.75a1.125 1.125 0 0 1-1.125-1.125V7.875c0-.621.504-1.125 1.125-1.125H6.75a9.06 9.06 0 0 1 1.5.124m7.5 10.376h3.375c.621 0 1.125-.504 1.125-1.125V11.25c0-4.46-3.243-8.161-7.5-8.876a9.06 9.06 0 0 0-1.5-.124H9.375c-.621 0-1.125.504-1.125 1.125v3.5m7.5 10.375H9.375a1.125 1.125 0 0 1-1.125-1.125v-9.25m12 6.625v-1.875a3.375 3.375 0 0 0-3.375-3.375h-1.5a1.125 1.125 0 0 1-1.125-1.125v-1.5a3.375 3.375 0 0 0-3.375-3.375H9.75" /></svg>
                                  </button>
                                  <button type="button" onClick={() => setCollapsed((c) => ({ ...c, [q.qid]: !c[q.qid] }))} title={isOpen ? "접기" : "펼치기"} className={iconBtn}>
                                    <svg className={`w-3.5 h-3.5 transition-transform ${isOpen ? "" : "-rotate-90"}`} fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2.5}><path strokeLinecap="round" strokeLinejoin="round" d="m19.5 8.25-7.5 7.5-7.5-7.5" /></svg>
                                  </button>
                                  <button type="button" onClick={() => removeQuestion(qi)} title="문항 삭제" className={delBtn}>
                                    <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}><path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" /></svg>
                                  </button>
                                </div>
                              </div>

                              {/* 📌 부가 설명 — 모든 문항 공통 (note 타입은 이게 본문) */}
                              {isOpen && (
                                <div className="md:pl-9 pb-3">
                                  <textarea
                                    rows={q.type === "note" ? 3 : 1}
                                    placeholder={q.type === "note" ? "참가자에게 보여줄 안내 문구를 입력하세요 (줄바꿈 가능)" : "부가 설명 (선택) — 질문 아래 회색으로 표시됩니다"}
                                    value={q.desc}
                                    onChange={(e) => updateQuestion(qi, { desc: e.target.value })}
                                    className={`${areaClass} text-[13px]`}
                                  />
                                </div>
                              )}

                              {isOpen && (isChoiceType(q.type) ? (
                                <div className="md:pl-9 pb-4 space-y-1.5">
                                  {q.options.map((opt, oi) => (
                                    <div
                                      key={oi}
                                      onDragOver={(e) => { if (dragOpt?.qi === qi) e.preventDefault(); }}
                                      onDrop={(e) => { if (dragOpt?.qi === qi) { e.preventDefault(); dropOption(qi, oi); setDragOpt(null); } }}
                                      className={`flex items-center gap-2 group/opt ${dragOpt && dragOpt.qi === qi && dragOpt.oi === oi ? "opacity-40" : ""}`}
                                    >
                                      <span
                                        draggable
                                        onDragStart={() => setDragOpt({ qi, oi })}
                                        onDragEnd={() => setDragOpt(null)}
                                        title="끌어서 순서 변경"
                                        className="shrink-0 cursor-grab active:cursor-grabbing text-[#a3a3a3] group-hover/opt:text-[#5a5a5a] leading-none"
                                      >
                                        <svg className="w-3 h-3" viewBox="0 0 16 16" fill="currentColor"><circle cx="5" cy="4" r="1.2"/><circle cx="11" cy="4" r="1.2"/><circle cx="5" cy="12" r="1.2"/><circle cx="11" cy="12" r="1.2"/></svg>
                                      </span>
                                      <span className={`w-3 h-3 shrink-0 border border-[#a3a3a3] ${q.type === "single" ? "rounded-full" : "rounded-[3px]"}`}></span>
                                      <input
                                        type="text"
                                        value={opt}
                                        onChange={(e) => updateQuestion(qi, { options: q.options.map((o, i) => (i === oi ? e.target.value : o)) })}
                                        onPaste={(e) => { const txt = e.clipboardData.getData("text"); if (pasteOptions(qi, oi, txt)) e.preventDefault(); }}
                                        onKeyDown={(e) => {
                                          if (e.key === "Enter") { e.preventDefault(); const opts = [...q.options]; opts.splice(oi + 1, 0, ""); updateQuestion(qi, { options: opts }); }
                                          if (e.key === "Backspace" && !opt && q.options.length > 1) { e.preventDefault(); updateQuestion(qi, { options: q.options.filter((_, i) => i !== oi) }); }
                                        }}
                                        placeholder={`선택지 ${oi + 1}`}
                                        className={`${inputClass} flex-1 min-w-0`}
                                      />
                                      <button type="button" onClick={() => { const opts = [...q.options]; opts.splice(oi + 1, 0, opt); updateQuestion(qi, { options: opts }); }} title="선택지 복사" className="shrink-0 px-1 text-[12px] font-bold text-[#8a8a8a] hover:text-[#131313] opacity-0 group-hover/opt:opacity-100 focus:opacity-100 transition-opacity">복사</button>
                                      {q.options.length > 1 && (
                                        <button type="button" onClick={() => updateQuestion(qi, { options: q.options.filter((_, i) => i !== oi) })} title="선택지 삭제" className={`shrink-0 text-[14px] font-bold ${delBtn}`}>×</button>
                                      )}
                                    </div>
                                  ))}
                                  <div className="flex flex-wrap items-center gap-x-3 gap-y-1 pt-2">
                                    <button type="button" onClick={() => updateQuestion(qi, { options: [...q.options, ""] })} className="text-[12px] font-bold text-[#e91e3f] hover:text-[#d01634]">+ 선택지 추가</button>
                                    <button type="button" onClick={() => updateQuestion(qi, { etc: !q.etc })} className={`text-[12px] font-bold ${q.etc ? "text-[#e91e3f]" : "text-[#5a5a5a] hover:text-[#131313]"}`}>기타(직접 입력) {q.etc ? "사용 중" : "추가"}</button>
                                    <button type="button" onClick={() => updateQuestion(qi, { options: [...q.options].sort((a, b) => a.localeCompare(b, "ko")) })} className="text-[12px] font-bold text-[#5a5a5a] hover:text-[#131313]">가나다 정렬</button>
                                    <span className="text-[12px] text-[#8a8a8a]">Enter=추가 · 여러 줄 붙여넣기=일괄 등록</span>
                                  </div>
                                  {dupOpts.length > 0 && (
                                    <p className="pt-1 text-[12px] font-bold text-amber-700">중복된 선택지가 있습니다: {[...new Set(dupOpts)].join(", ")}</p>
                                  )}
                                </div>
                              ) : (
                                <p className="md:pl-9 pb-4 text-[12px] text-[#5a5a5a]">
                                  {q.type === "short" ? "참가자가 한 줄로 입력합니다."
                                    : q.type === "long" ? "참가자가 여러 줄로 입력합니다."
                                    : "입력칸 없이 안내 문구만 표시됩니다. (응답에 포함되지 않음)"}
                                </p>
                              ))}
                            </div>
                          );
                        })}
                      </div>
                    )}

                    {/* 문항 추가 */}
                    <div className="px-5 py-4 space-y-3">
                      <div className="flex flex-wrap gap-2">
                        {Q_TYPES.map((t) => (
                          <Btn key={t.v} variant="secondary" size="sm" onClick={() => addQuestion(t.v)}>+ {t.l}</Btn>
                        ))}
                      </div>
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="mr-1 text-[12px] font-bold text-[#5a5a5a]">자주 쓰는 문항</span>
                        {QUICK_QS.map((x) => (
                          <button key={x.l} type="button" onClick={() => addQuickQuestion(x.q)} className="h-8 px-3 rounded-full bg-[#f2f2f2] text-[12px] font-bold text-[#5a5a5a] hover:text-[#131313] transition-colors">{x.l}</button>
                        ))}
                      </div>
                    </div>
                  </>
                )}
              </Panel>
            </>
          )}
        </div>

        {/* 📌 오른쪽 칸 — 게시 설정 + 등록 단추. 넓은 화면에서는 따라 내려와 긴 대회 글에서도 단추가 늘 보인다 */}
        <aside className="mt-5 xl:mt-0 xl:ml-6 xl:w-[360px] shrink-0 xl:sticky xl:top-[88px] xl:max-h-[calc(100dvh-104px)] xl:overflow-y-auto no-bar">
          <Panel title="게시 설정" flush>
            {/* 📌 예약 발행 (비우면 즉시 공개) */}
            <SideRow label={<>예약 발행 {optTag}</>} right={publishAt ? <Btn variant="ghost" size="sm" onClick={() => setPublishAt("")}>해제</Btn> : null}>
              <input type="datetime-local" value={publishAt} onChange={(e) => setPublishAt(e.target.value)} className={inputClass} />
              {publishAt && <p className={fieldNote}>해당 시각부터 공개됩니다</p>}
            </SideRow>

            {/* 📌 글 가리기 — 삭제와 달리 되돌릴 수 있다 */}
            <SideRow label="글 가리기" right={<Switch on={hidden} onChange={() => setHidden((v) => !v)} label="글 가리기" />}>
              {hidden && <p className="text-[12px] font-bold text-amber-700 break-keep">이 글은 목록과 링크에서 감춰집니다. 관리자만 볼 수 있습니다.</p>}
            </SideRow>

            {category === "공지사항" && (
              <>
                <SideRow label="카테고리 태그">
                  <Segmented options={[{ v: "일반", l: "일반" }, { v: "중요", l: "중요" }, { v: "업데이트", l: "업데이트" }]} value={noticeTag} onChange={setNoticeTag} />
                </SideRow>
                <SideRow label="상단에 중요 공지로 고정" right={<Switch on={isPinned} onChange={setIsPinned} label="상단에 중요 공지로 고정" />} />
                <SideRow label={<>상단 배너 URL {optTag}</>}>
                  <input type="text" placeholder="https://..." value={bannerUrl} onChange={(e) => setBannerUrl(e.target.value)} className={inputClass} />
                </SideRow>
                {dcRow}
              </>
            )}

            {category === "이벤트" && (
              <>
                <SideRow label="강조 태그">
                  <Segmented options={[{ v: "NONE", l: "선택 안함" }, { v: "HOT", l: "HOT" }, { v: "NEW", l: "NEW" }, { v: "종료", l: "종료됨" }]} value={eventTag} onChange={setEventTag} />
                </SideRow>
                <SideRow label="배너 이미지 URL">
                  <input type="text" placeholder="https://..." value={bannerUrl} onChange={(e) => setBannerUrl(e.target.value)} className={inputClass} />
                </SideRow>
                <SideRow label="본문에 배너 표시" right={<Switch on={bannerInBody} onChange={() => setBannerInBody((v) => !v)} label="본문에 배너 표시" />} />
              </>
            )}

            {category === "구인" && (
              <SideRow label="모집 분류 (필터)">
                <Segmented options={[{ v: "staff", l: "스태프 모집" }, { v: "sup", l: "서포터즈 모집" }]} value={recruitSubCategory} onChange={setRecruitSubCategory} />
              </SideRow>
            )}

            {category === "대회" && (
              <SideRow label={<>배너 이미지 URL {optTag}</>}>
                <input type="text" placeholder="https://..." value={bannerUrl} onChange={(e) => setBannerUrl(e.target.value)} className={inputClass} />
              </SideRow>
            )}

            {/* 제출 — 등록/수정 조건(isFormValid)은 그대로. 보류는 새 글에서만 */}
            <div className="flex flex-wrap items-center gap-2 px-5 py-4">
              <Btn variant="ghost" onClick={askBack}>취소</Btn>
              {!editId && <Btn variant="secondary" onClick={saveDraft}>보류</Btn>}
              <Btn type="submit" disabled={isSubmitting || !isFormValid()} className="ml-auto">
                {/* 📌 두 글자를 한 칸에 겹쳐 폭을 긴 쪽에 고정 — "처리 중..."으로 바뀔 때 단추 폭이 바뀌지 않게 */}
                <span className="grid place-items-center">
                  <span className={`col-start-1 row-start-1 ${isSubmitting ? "invisible" : ""}`}>{editId ? "수정하기" : "등록하기"}</span>
                  <span aria-hidden={!isSubmitting} className={`col-start-1 row-start-1 ${isSubmitting ? "" : "invisible"}`}>처리 중...</span>
                </span>
              </Btn>
            </div>
          </Panel>
        </aside>
      </form>

      {/* 📌 설문 미리보기 — 참가자에게 보이는 그대로 */}
      {surveyPreview && (
        <div className="fixed inset-0 z-[150] flex items-end sm:items-center justify-center bg-black/40 sm:p-4 overlay-in" onClick={() => setSurveyPreview(false)}>
          <div role="dialog" aria-modal="true" onClick={(e) => e.stopPropagation()} className="bg-white border border-[#ededed] w-full max-w-2xl rounded-t-2xl sm:rounded-2xl max-h-[92dvh] flex flex-col shadow-[0_28px_56px_-28px_rgba(0,0,0,0.25)] overflow-hidden text-[#131313]">
            <div className="shrink-0 flex items-start gap-3 px-5 sm:px-8 pt-5 pb-4 border-b border-[#ededed]">
              <div className="min-w-0 flex-1">
                <p className="text-[12px] font-bold text-[#8a8a8a]">미리보기</p>
                <h2 className="mt-1 text-[18px] sm:text-[20px] font-black tracking-tight leading-tight break-keep">{survey.title || `${title || "대회"} 참가 신청서`}</h2>
                {survey.desc && <p className="mt-1.5 text-[13px] text-[#5a5a5a] leading-relaxed whitespace-pre-wrap">{survey.desc}</p>}
              </div>
              <button type="button" onClick={() => setSurveyPreview(false)} aria-label="닫기" className="shrink-0 w-9 h-9 rounded-full bg-[#f2f2f2] text-[#5a5a5a] hover:text-[#131313] flex items-center justify-center outline-none focus-visible:ring-2 focus-visible:ring-[#131313]/30">
                <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2.2}><path strokeLinecap="round" d="M6 18L18 6M6 6l12 12" /></svg>
              </button>
            </div>
            <div className="flex-1 min-h-0 overflow-y-auto px-5 sm:px-8">
              {(() => { let n = 0; return survey.questions.map((q) => {
                if (q.type !== "note") n += 1;
                const no = n;
                return (
                <div key={q.qid} className="py-6 border-b border-[#ededed] last:border-b-0">
                  {q.type === "note" ? (
                    <div className="border-l-2 border-emerald-500/50 pl-4">
                      {q.label && <p className="text-[14px] sm:text-[15px] font-black mb-1.5 break-keep">{q.label}</p>}
                      <p className="text-[13px] text-[#5a5a5a] leading-relaxed whitespace-pre-wrap break-keep">{q.desc || <span className="text-[#a3a3a3]">(설명 미입력)</span>}</p>
                    </div>
                  ) : (<>
                  <div className="flex items-start gap-3 mb-4">
                    <span className="shrink-0 mt-0.5 text-[12px] font-bold text-[#8a8a8a] tabular-nums">{String(no).padStart(2, "0")}</span>
                    <div className="min-w-0">
                      <p className="text-[14px] sm:text-[15px] font-bold leading-snug break-keep">
                        {q.label || <span className="text-[#a3a3a3]">(질문 미입력)</span>}
                        {q.required && <span className="text-[#e91e3f] ml-1">*</span>}
                      </p>
                      {q.desc && <p className="text-[12px] text-[#5a5a5a] mt-1.5 leading-relaxed whitespace-pre-wrap break-keep">{q.desc}</p>}
                    </div>
                  </div>
                  <div className="sm:pl-7">
                    {q.type === "short" && <div className="border-b border-[#a3a3a3] py-2.5 text-[14px] text-[#a3a3a3]">답변을 입력해주세요</div>}
                    {q.type === "long" && <div className="border-b border-[#a3a3a3] py-2.5 pb-12 text-[14px] text-[#a3a3a3]">답변을 입력해주세요</div>}
                    {isChoiceType(q.type) && (
                      <div className="border-t border-[#ededed]">
                        {q.options.map((opt, oi) => (
                          <div key={oi} className="flex items-center gap-3 px-1 py-3 border-b border-[#ededed]">
                            <span className={`w-4 h-4 border-2 border-[#a3a3a3] shrink-0 ${q.type === "multi" ? "rounded-[4px]" : "rounded-full"}`} />
                            <span className="text-[14px] text-[#5a5a5a]">{opt || `선택지 ${oi + 1}`}</span>
                          </div>
                        ))}
                        {q.etc && (
                          <div className="flex items-center gap-3 px-1 py-3 border-b border-[#ededed]">
                            <span className={`w-4 h-4 border-2 border-[#a3a3a3] shrink-0 ${q.type === "multi" ? "rounded-[4px]" : "rounded-full"}`} />
                            <span className="text-[14px] text-[#5a5a5a]">기타 (직접 입력)</span>
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                  </>)}
                </div>
                );
              }); })()}
            </div>
            <div className="shrink-0 px-5 sm:px-8 py-3.5 border-t border-[#ededed] flex justify-end">
              <Btn variant="secondary" onClick={() => setSurveyPreview(false)}>미리보기 닫기</Btn>
            </div>
          </div>
        </div>
      )}

      {/* 본문 이미지 넣기 — 주소를 넣으면 미리 보여주고, 넣으면 글 너비에 맞춰 크게 들어간다 */}
      {imageOpen && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center bg-black/40 p-4 overlay-in" onClick={() => setImageOpen(false)}>
          <div role="dialog" aria-modal="true" onClick={(e) => e.stopPropagation()} className="bg-white border border-[#ededed] rounded-2xl w-full max-w-md p-6 shadow-[0_28px_56px_-28px_rgba(0,0,0,0.25)] text-[#131313]">
            <h2 className="text-[17px] font-black tracking-tight">본문에 이미지 넣기</h2>

            <label className={`${labelClass} mt-5`}>이미지 주소 {req}</label>
            <input type="text" value={imageUrl} onChange={(e) => setImageUrl(e.target.value)} autoFocus placeholder="https://..." className={inputClass} />

            <label className={`${labelClass} mt-4`}>설명 {optTag}</label>
            <input type="text" value={imageCap} onChange={(e) => setImageCap(e.target.value)} placeholder="이미지 아래 작게 들어갑니다" className={inputClass} />

            {/* eslint-disable-next-line @next/next/no-img-element */}
            {validImage && (
              <img src={imageUrl.trim()} alt="" className="mt-4 w-full h-auto max-h-56 object-contain rounded-lg border border-[#ededed] bg-[#f2f2f2]" />
            )}

            <div className="mt-6 flex justify-end gap-2">
              <Btn variant="ghost" onClick={() => setImageOpen(false)}>취소</Btn>
              <Btn disabled={!validImage}
                onClick={() => { insertImage(imageUrl, imageCap); setImageOpen(false); setImageUrl(""); setImageCap(""); }}>넣기</Btn>
            </div>
          </div>
        </div>
      )}

      {/* 본문 아이템 태그 넣기 — 고르면 커서 자리(알약) · 한 줄(카드)에 넣고 닫는다 */}
      {itemTagOpen && (
        <ItemTagDialog mode={itemTagMode} onMode={setItemTagMode} onClose={() => setItemTagOpen(false)}
          onPick={(id, name, mode) => { setItemTagOpen(false); insertItemTag(id, name, mode); }} />
      )}

      {/* 본문 표 그리기 — 칸 격자 + 실제 모양 미리보기, 넣으면 커서 자리(표 안이면 그 표를 바꾼다) */}
      {tableDlg && (
        <TableDialog initial={tableDlg.grid} replace={!!tableDlg.range} category={category} onClose={() => setTableDlg(null)} onApply={applyTable} />
      )}

      {/* 디스코드 공지 편집 — 그 자리 팝업. 적용하면 글 저장 때 함께 보낸다 */}
      {dcOpen && dcInfo && (
        <NoticeDiscordDialog
          base={dcInfo.template}
          vars={dcVars}
          mention={dcSent ? dcItem?.mention || "none" : dcMention}
          value={{ template: dcTemplate, button: dcButton }}
          onApply={(v) => {
            setDcTemplate(v.template);
            setDcButton(v.button);
            setDcOpen(false);
            sfxOk();
            setDcToast("적용했습니다.");
            if (dcToastTimer.current) clearTimeout(dcToastTimer.current);
            dcToastTimer.current = setTimeout(() => setDcToast(""), 2000);
          }}
          onClose={() => setDcOpen(false)}
        />
      )}
      {dcToast && (
        <div role="status" aria-live="polite" className="pointer-events-none fixed bottom-24 left-1/2 -translate-x-1/2 z-[130] w-max max-w-[calc(100vw-2rem)] px-5 py-3 rounded-full border bg-[#131313] border-[#131313] text-white text-[13px] font-bold break-keep shadow-[0_28px_56px_-28px_rgba(0,0,0,0.25)]">
          ✓ {dcToast}
        </div>
      )}

      {/* 결과 알림 — 닫으면(성공 시) 해당 게시판으로 이동한다 (handleModalClose). 바깥을 눌러 닫지 않는다 */}
      {popupConfig.isOpen && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center bg-black/40 p-4 overlay-in">
          <div role="alertdialog" aria-modal="true" className="bg-white border border-[#ededed] rounded-2xl w-full max-w-sm p-6 shadow-[0_28px_56px_-28px_rgba(0,0,0,0.25)] text-[#131313]">
            <p className={`text-[12px] font-black ${popupConfig.isError ? "text-[#d01634]" : "text-emerald-700"}`}>{popupConfig.isError ? "오류" : "알림"}</p>
            <p className="mt-2 text-[14px] leading-relaxed break-keep whitespace-pre-line">{popupConfig.message}</p>
            <div className="mt-6 flex justify-end"><Btn onClick={handleModalClose} autoFocus>확인</Btn></div>
          </div>
        </div>
      )}

      {/* 📌 나가기 전 보류 묻기 — 바깥 · Esc 는 「계속 작성」 */}
      {leaveAsk && (
        <div className="fixed inset-0 z-[130] flex items-center justify-center bg-black/40 p-4 overlay-in" onClick={() => setLeaveAsk(null)}>
          <div role="alertdialog" aria-modal="true" aria-label={isNewPost ? "작성 중인 글을 보류할까요?" : "수정한 내용을 보류할까요?"} onClick={(e) => e.stopPropagation()}
            onKeyDown={(e) => { if (e.key === "Escape") { e.preventDefault(); setLeaveAsk(null); } }}
            className="bg-white border border-[#ededed] rounded-2xl w-full max-w-sm p-6 shadow-[0_28px_56px_-28px_rgba(0,0,0,0.25)] text-[#131313]">
            <h2 className="text-[17px] font-black tracking-tight break-keep">{isNewPost ? "작성 중인 글을 보류할까요?" : "수정한 내용을 보류할까요?"}</h2>
            <div className="mt-6 flex flex-wrap justify-end gap-2">
              {isNewPost ? (
                <>
                  <Btn variant="ghost" onClick={() => setLeaveAsk(null)}>계속 작성</Btn>
                  <Btn variant="secondary" onClick={() => leaveTo(leaveAsk.href, true)}>보류 안 함</Btn>
                  <Btn onClick={leaveKeep} autoFocus>보류하고 이동</Btn>
                </>
              ) : (
                <>
                  <Btn variant="ghost" onClick={() => setLeaveAsk(null)}>계속 수정</Btn>
                  <Btn variant="secondary" onClick={() => leaveTo(leaveAsk.href, true)}>버리기</Btn>
                  <Btn onClick={leaveKeep} autoFocus>보류하고 이동</Btn>
                </>
              )}
            </div>
          </div>
        </div>
      )}
    </AdminPage>
    </ItemTagLinkCtx.Provider>
  );
}
