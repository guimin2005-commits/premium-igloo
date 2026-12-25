// 📌 일정 화면 공용 — 종류 · 날짜 글자. 읽는 모양은 lib/adminSchedule.js(GET /api/admin/schedule)
import { dayLabel, type TimeWindow } from "../ui";

export type Kind = "season" | "ev" | "hot" | "boost" | "srv" | "sup";
export type Hot = { id: string; name: string; on: boolean; from: string; until: string; weekdayMult: number; weekendMult: number; time: TimeWindow };
export type Boost = {
  id: string; name: string; boostXp: number; startAt: string; endAt: string;
  targetRoleId: string; targetRoleName: string; targetChannelId: string; targetChannelName: string; targetChannelType: string;
};
export type Note = { id: string; title: string; kind: Kind; start: string; end: string; time: string; memo: string; createdBy: string };
export type Item = {
  id: string; src: "room" | "hot" | "boost" | "note"; kind: Kind; title: string;
  start: string; end: string; time: string; // start "" = 기간 없음 · end "" = 끝 없음
  on: boolean; // 핫타임 사용 · 이벤트 공개
  calendar: boolean; // 서포터즈 달력에 보이는가
  hot?: Hot; boost?: Boost; note?: Note; room?: { href: string; parts: string; season: number };
};

// 글자색 · 막대 바탕과 글자 · 폰 달력의 가는 줄. 이벤트 · 핫타임 · 서버 · 서포터즈 줄은 서포터즈 홈 달력과 같은 색
export const KINDS: Record<Kind, { l: string; text: string; bg: string; fg: string; line: string }> = {
  season: { l: "시즌", text: "#5a5a5a", bg: "#efefef", fg: "#5a5a5a", line: "#a3a3a3" },
  ev: { l: "이벤트", text: "#d01634", bg: "#fdeaee", fg: "#d01634", line: "#e91e3f" },
  hot: { l: "핫타임", text: "#b45309", bg: "#fdf0de", fg: "#b45309", line: "#e8890c" },
  boost: { l: "부스트", text: "#0b7a4b", bg: "#e3f4eb", fg: "#0b7a4b", line: "#17a566" },
  srv: { l: "서버", text: "#131313", bg: "#131313", fg: "#ffffff", line: "#131313" },
  sup: { l: "서포터즈", text: "#1f6fb2", bg: "#e6f0f8", fg: "#1f6fb2", line: "#3f83b8" },
};
export const KIND_ORDER: Kind[] = ["season", "ev", "hot", "boost", "srv", "sup"];

const DAY = 864e5;
const KST = 9 * 3600e3;
const WEEK = "일월화수목금토";
export const dayNum = (d: string) => Math.round(Date.UTC(Number(d.slice(0, 4)), Number(d.slice(5, 7)) - 1, Number(d.slice(8, 10))) / DAY);
export const dayOf = (n: number) => new Date(n * DAY).toISOString().slice(0, 10);
export const weekday = (d: string) => WEEK[new Date(dayNum(d) * DAY).getUTCDay()];
const md = (d: string) => `${Number(d.slice(5, 7))}.${Number(d.slice(8, 10))}`;

// 상태 — 날짜로 가른다. 기간이 없으면 예정 칸 맨 아래
export type Phase = "live" | "soon" | "past";
export const phaseOf = (i: Item, today: string): Phase => (!i.start || i.start > today ? "soon" : i.end && i.end < today ? "past" : "live");
// 「12.20 ~ 1.4」 · 「12.26 토」 · 「10.26 ~」
export const spanText = (i: Item) => (!i.start ? "" : !i.end ? `${md(i.start)} ~` : i.end === i.start ? `${md(i.start)} ${weekday(i.start)}` : `${md(i.start)} ~ ${md(i.end)}`);
export const daysText = (i: Item) => (i.start && i.end ? `${dayNum(i.end) - dayNum(i.start) + 1}일` : "");
// 줄 오른쪽 말 — 「7일 남음」 「D-2」 「끝 없음」 「꺼짐」. 며칠 안 남은 것이 아니라 다가오는 것만 빨강
export function stateText(i: Item, today: string): { t: string; cls: string } {
  const p = phaseOf(i, today);
  if (p === "past") return { t: "끝남", cls: "text-[#a3a3a3]" };
  if (!i.on) return { t: i.src === "hot" ? "꺼짐" : "비공개", cls: "text-[#a3a3a3]" };
  if (!i.start) return { t: "기간 없음", cls: "text-[#a3a3a3]" };
  if (p === "soon") return { t: `D-${dayNum(i.start) - dayNum(today)}`, cls: "text-[#d01634]" };
  if (!i.end) return { t: "끝 없음", cls: "text-[#5a5a5a]" };
  const left = dayNum(i.end) - dayNum(today);
  return { t: left ? `${left}일 남음` : "오늘 끝", cls: "text-[#5a5a5a]" };
}

// ── 부스트 — 날짜(KST) + 시작 · 종료 시(0~24). 24시 = 다음 날 0시 ──
const kstHour = (iso: string) => new Date(new Date(iso).getTime() + KST).getUTCHours();
const kstDay = (iso: string, end = false) => new Date(new Date(iso).getTime() - (end ? 1 : 0) + KST).toISOString().slice(0, 10);
export const boostDays = (b: Boost) => {
  const h = kstHour(b.endAt);
  return { from: kstDay(b.startAt), fromHour: kstHour(b.startAt), until: kstDay(b.endAt, h === 0), untilHour: h || 24 };
};
export const atKst = (day: string, hour: number) => new Date(Date.parse(`${day}T00:00:00+09:00`) + hour * 3600e3).toISOString();
export const boostPeriod = (b: Boost) => {
  const d = boostDays(b);
  const a = `${dayLabel(d.from)}${d.fromHour ? ` ${d.fromHour}시` : ""}`, z = `${dayLabel(d.until)}${d.untilHour !== 24 ? ` ${d.untilHour}시` : ""}`;
  return d.from === d.until && !d.fromHour && d.untilHour === 24 ? a : `${a} ~ ${z}`;
};
export const multText = (n: number) => `×${Number.isInteger(n) ? n : n.toFixed(1)}`;
