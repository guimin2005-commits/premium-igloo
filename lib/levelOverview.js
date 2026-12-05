// 📌 2026-11-14 SYSTEM : LEVEL 개편 3단계 「현황」(운영자 "물어보지 말고 그냥 알아서 해" — 기획안 https://claude.ai/artifact/Lpq24Dhv3ZjjcGTiZVEKQY 시안 2)
//    세션 · 핫타임 일정 · 기간제 부스트를 한 줄 모양으로 모아 진행 중 · 예정 · 준비 중으로 가르고, 서로 어긋난 것(바로잡을 것)을 찾는다. 읽기만 한다.
//    상태 네 가지는 관리 화면 PhaseChip 과 같은 말: 준비 중(기간 미정) · 예정(시작 전, D-n) · 진행 중 · 종료(기간이 지남)
import { loadSessions } from "./levelSessionStore";
import { eventPassKeyOf } from "./levelSessions";
import { hotTimeEntries, hotDayOf } from "./hotTime";
import BotSetting from "@/models/BotSetting";
import XpBoost from "@/models/XpBoost";

const KST = 9 * 3600e3;
const DAY = 864e5;
const todayOf = (now) => new Date(now + KST).toISOString().slice(0, 10);
const dayNum = (d) => Math.round(Date.UTC(Number(d.slice(0, 4)), Number(d.slice(5, 7)) - 1, Number(d.slice(8, 10))) / DAY);
const dayOfTime = (t, end = false) => (t ? new Date(new Date(t).getTime() - (end ? 1 : 0) + KST).toISOString().slice(0, 10) : "");
// 날짜 글자(끝나는 날 포함)로 가른다 — 끝이 없으면 시작 뒤로 계속 진행 중
const phaseOfDays = (from, until, today) => {
  if (!from) return { phase: "prep", dday: null };
  if (from > today) return { phase: "soon", dday: dayNum(from) - dayNum(today) };
  if (until && until < today) return { phase: "done", dday: null };
  return { phase: "live", dday: null };
};
const multText = (n) => `×${Number.isInteger(n) ? n : Number(n).toFixed(1)}`;

// 바로잡을 것 — 세션만 본다(핫타임 · 부스트는 기간이 지나면 저절로 종료라 어긋남이 없다)
//    · 이벤트 세션이 종료됐는데 공개 중 → 공개 취소
//    · 이벤트 패스가 든 이벤트 세션이 진행 중인데 공개 안 됨 → 공개
function sessionAlerts(sessions, today) {
  const out = [];
  for (const s of sessions) {
    if (s.kind !== "event") continue;
    const { phase } = phaseOfDays(s.start, s.end, today);
    if (phase === "done" && s.published) out.push({ key: `pub:${s.key}`, text: `‘${s.title}’ 세션이 종료됐는데 공개 중입니다.`, action: { kind: "unpublish", key: s.key, label: "공개 취소" } });
    else if (phase === "live" && !s.published && eventPassKeyOf(s)) out.push({ key: `unpub:${s.key}`, text: `‘${s.title}’ 세션이 진행 중인데 공개되지 않았습니다.`, action: { kind: "publish", key: s.key, label: "공개" } });
  }
  return out;
}

// 메뉴 빨간 숫자(app/api/admin/counts)용 — 세션만 읽어 가볍게
export async function levelAlertCount(now = Date.now()) {
  return sessionAlerts(await loadSessions(), todayOf(now)).length;
}

export async function levelOverview(now = Date.now()) {
  const today = todayOf(now);
  const [sessions, setting, boosts] = await Promise.all([
    loadSessions(),
    BotSetting.findOne({ key: "main" }, { hotTimes: 1, hotTimeOn: 1, hotTimeName: 1, hotTimeFrom: 1, hotTimeUntil: 1, hotTimeWeekdayMult: 1, hotTimeWeekendMult: 1 }).lean(),
    XpBoost.find({}, { name: 1, startAt: 1, endAt: 1, boostXp: 1 }).lean(),
  ]);
  const items = [];
  for (const s of sessions) {
    const p = phaseOfDays(s.start, s.end, today);
    const span = s.start && s.end ? dayNum(s.end) - dayNum(s.start) + 1 : null;
    const passed = p.phase === "live" && span ? Math.min(span, dayNum(today) - dayNum(s.start) + 1) : null;
    items.push({ kind: "session", key: `s:${s.key}`, title: s.title, from: s.start || "", until: s.end || "", ...p, href: `/admin/sessions/${encodeURIComponent(s.key)}`, sub: s.kind === "season" ? "시즌" : "이벤트", passed, span });
  }
  for (const e of hotTimeEntries(setting)) {
    if (!e.on) continue;
    const from = hotDayOf(e.from), until = hotDayOf(e.until, true);
    const p = phaseOfDays(from, until, today);
    items.push({ kind: "hot", key: `h:${e.id}`, title: e.name || "핫타임", from, until, ...p, href: "/admin/schedule", sub: `핫타임 ${multText(e.weekdayMult)} / ${multText(e.weekendMult)}${e.time ? ` ${e.time.from}~${e.time.to}` : ""}`, passed: null, span: null });
  }
  for (const b of boosts) {
    const from = dayOfTime(b.startAt), until = dayOfTime(b.endAt, true);
    const p = phaseOfDays(from, until, today);
    items.push({ kind: "boost", key: `b:${b._id}`, title: b.name || "기간제 부스트", from, until, ...p, href: "/admin/schedule", sub: `기간제 부스트 +${(Number(b.boostXp) || 0).toLocaleString()} XP`, passed: null, span: null });
  }
  const live = items.filter((i) => i.phase === "live").sort((a, b) => (a.until || "9999").localeCompare(b.until || "9999"));
  const soon = items.filter((i) => i.phase === "soon").sort((a, b) => a.from.localeCompare(b.from));
  const prep = items.filter((i) => i.phase === "prep");
  return { today, alerts: sessionAlerts(sessions, today), live, soon, prep };
}
