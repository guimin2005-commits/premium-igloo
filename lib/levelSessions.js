// 📌 SYSTEM : LEVEL 세션(방) — 2026-11-07 운영자 "방 만들기 같이 · 이벤트 패스는 재활용 · 시즌 3만을 위한 방 · 이벤트 세션 안에 이벤트 패스도 괴담회 추첨도".
//    세션 = 시즌이나 이벤트 하나를 위한 방. 그 안에 부품(시즌 패스 · 이벤트 패스 · 추첨 · 친구 초대 · 항해 · 상품 · 시즌 전환)을 넣는다.
//    규칙:
//      · 부품 화면은 지금 화면 그대로 — 주소에 ?session=<세션 키> 만 붙는다. 화면은 그 세션의 문서를 편집한다.
//        (2026-12-23) 화면 이름은 「시즌/이벤트」. 방 안 모든 화면의 머리는 하나(app/admin/RoomHead — 이름 · 기간 · 공개 · 든 것 탭), 가운데 방 개요 화면은 없다
//      · 이미 있는 다섯 방(DEFAULT_SESSIONS)은 코드 기본값이라 DB 에 문서가 없어도 보인다. 고치면 그 키의 문서가 기본값을 덮는다(LevelSession).
//      · 문서 이름표(docKeyOf) — 지금 돌고 있는 문서(main · ghost-2026 · goedam-2026)는 "" (옛 동작 그대로), 그 밖에는 세션 키가 곧 문서 키.
//    📌 2026-11-07 유저 화면 연결(운영자 "이대로 가자"):
//      · 시즌 세션 — 기간은 시즌 표(lib/season.js SEASONS)가 정한다(여기서는 보기만). 시즌 패스는 시즌 번호마다 문서 하나(seasonPassKey) — 날짜가 되면 저절로 넘어간다.
//      · 이벤트 세션 — 「공개」(published)해야 유저에게 보인다. 공개한 세션의 이벤트 패스가 유저 화면의 이벤트 패스(lib/levelSessionStore liveEventPassKey).
//        같은 종류는 한 번에 하나 — 공개된 다른 세션의 이벤트 패스가 안 끝났으면 공개를 막는다. 2026 할로윈 · 친구 초대는 처음부터 공개.
//      · 추첨(괴담회)은 아직 goedam-2026 고정 — 다음 추첨 이벤트가 정해질 때 잇는다.
//    ⚠ 화면에서도 부르는 파일이라 DB 모델을 부르지 않는다. 서버 쪽은 lib/levelSessionStore.js
//    ⚠ 아래 두 글자는 lib/eventPass.js EVENT_PASS_KEY · lib/goedamRules.js GOEDAM_KEY 와 같아야 한다
import { SEASONS } from "./season.js";

const GHOST_KEY = "ghost-2026";
const GOEDAM_KEY = "goedam-2026";

export const SESSION_KEY_RE = /^[a-z0-9][a-z0-9-]{0,39}$/;
export const MAX_SESSION_TITLE = 40;
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

export const SESSION_KINDS = [
  { v: "event", l: "이벤트" },
  { v: "season", l: "시즌" },
];
export const kindLabel = (k) => SESSION_KINDS.find((x) => x.v === k)?.l || "이벤트";

// 부품 — path: 방 안에서 열리는 화면 · href: 방 밖 화면(상점) · copy: 지난 세션에서 복사해 시작할 수 있다 · doc: 지금 돌고 있는 문서 이름표
//    kind: 넣을 수 있는 세션 종류(없으면 둘 다) — 2026-12-23 이벤트에 시즌 것(시즌 패스 · 배너 …)이, 시즌에 이벤트 것이 섞여 고를 것이 아홉 개였다. 이미 든 것은 그대로 둔다
export const PARTS = {
  eventPass: { label: "이벤트 패스", path: "/admin/event-pass", copy: true, doc: GHOST_KEY, kind: "event" },
  goedam: { label: "추첨", path: "/admin/goedam", copy: true, doc: GOEDAM_KEY, kind: "event" },
  // 📌 2026-12-17 이벤트 코인(크리스마스 코인) — 적립 · 이벤트 퀘스트 · 코인 상점 · 산타 주머니(lib/eventCoin.js), 문서 이름표 = 세션 키
  coin: { label: "코인", path: "/admin/event-coin", kind: "event" },
  invite: { label: "친구 초대", path: "/admin/invite", kind: "event" },
  seasonPass: { label: "시즌 패스", path: "/admin/pass", doc: "main", kind: "season" },
  // 📌 2026-12-05 시즌 배너(운영자 "세션에 넣어") — 그림 표는 lib/seasonBanners.js, 방의 시즌 번호로 보여 준다(문서 없음)
  banner: { label: "배너", path: "/admin/season-banner", kind: "season" },
  voyage: { label: "항해", path: "/admin/explore", kind: "season" },
  shop: { label: "상품", href: "/admin/shop?tab=items" },
  seasonSwitch: { label: "시즌 전환", path: "/admin/role-migration", kind: "season" },
};
export const PART_ORDER = Object.keys(PARTS);
// 그 종류의 세션에 넣을 수 있는 것
export const partsFor = (kind) => PART_ORDER.filter((t) => !PARTS[t].kind || PARTS[t].kind === (kind === "season" ? "season" : "event"));

// 이미 있는 방 — 목록 차례대로. ref 는 그 부품이 편집하는 문서 이름표(없으면 세션 키)
//    시즌 방의 시즌 패스 ref 는 lib/season.js seasonPassKey(시즌 번호)와 같은 글자 — 시즌 2 까지 "main", 시즌 3 부터 "season-<번호>"
export const DEFAULT_SESSIONS = [
  {
    key: "season-3", kind: "season", season: 3, title: "시즌 3", start: "", end: "",
    parts: [{ type: "seasonPass", ref: "season-3" }, { type: "banner" }, { type: "voyage" }, { type: "shop", note: "아이템 그룹 시즌 3" }, { type: "seasonSwitch" }],
  },
  {
    key: "season-2", kind: "season", season: 2, title: "시즌 2 A new world", start: "2026-10-01", end: "2026-12-31",
    parts: [{ type: "seasonPass", ref: "main" }, { type: "seasonSwitch" }],
  },
  // 📌 12/20 운영자 "홀리 나이트 패스는 없애" — 코인만(이벤트 패스 문서 holy-night 는 꺼진 채 남김)
  { key: "holy-night", kind: "event", title: "홀리 나이트", start: "2026-12-18", end: "2027-01-04", parts: [{ type: "coin" }] },
  {
    key: "halloween-2026", kind: "event", published: true, title: "2026 할로윈", start: "2026-10-19", end: "",
    parts: [{ type: "eventPass", ref: GHOST_KEY }, { type: "goedam", ref: GOEDAM_KEY, label: "괴담회 추첨" }],
  },
  { key: "invite", kind: "event", published: true, title: "친구 초대", start: "2026-10-26", end: "", parts: [{ type: "invite" }] },
];
// 시즌 방 기간 — 시즌 표 그 번호의 날짜(없으면 미정)
const seasonDates = (n) => {
  const s = SEASONS.find((x) => x.number === Number(n));
  return { start: s?.start || "", end: s?.end || "" };
};
// 새 시즌 방의 번호 — 시즌 표 · 시즌 방 중 가장 큰 번호 다음
export const nextSeasonNumber = (sessions) =>
  Math.max(0, ...SEASONS.map((s) => s.number), ...(Array.isArray(sessions) ? sessions : []).map((s) => Number(s?.season) || 0)) + 1;
// 그 세션의 이벤트 패스 문서 이름표(지금 돌고 있는 문서 포함) — 없으면 ""
export const eventPassKeyOf = (s) => (s?.parts?.some((p) => p.type === "eventPass") ? docKeyOf("eventPass", s.key) || GHOST_KEY : "");
const DEFAULT_KEYS = new Set(DEFAULT_SESSIONS.map((s) => s.key));
export const isDefaultSession = (key) => DEFAULT_KEYS.has(key);

// 세션 키 없이 옛 주소로 열었을 때 어느 방인가(지금 돌고 있는 문서의 방)
const PATH_OWNER = {
  "/admin/pass": "season-2",
  "/admin/event-pass": "halloween-2026",
  "/admin/goedam": "halloween-2026",
  "/admin/event-coin": "holy-night",
  "/admin/invite": "invite",
  "/admin/role-migration": "season-2",
  "/admin/explore": "season-3",
  "/admin/season-banner": "season-3",
};

export const partLabel = (p) => p?.label || PARTS[p?.type]?.label || "";
export const isPartPath = (type, pathname) => PARTS[type]?.path === pathname;
// 방 안 화면이 있는 부품인가(상품은 상점 관리로 나간다)
export const isRoomPart = (part) => !!PARTS[part?.type]?.path;
// 세션을 열면 처음 보는 곳 — 첫 부품 화면. 방 안 화면이 하나도 없으면 빈 방(/admin/sessions/<키>)
export const roomHref = (session) => {
  const first = (session?.parts || []).find(isRoomPart);
  return first ? partHref(session, first) : `/admin/sessions/${encodeURIComponent(session?.key || "")}`;
};
export const partHref = (session, part) => {
  const def = PARTS[part?.type];
  if (!def) return "";
  return def.href || `${def.path}?session=${encodeURIComponent(session.key)}`;
};

// 지금 주소의 방 키("" = 방 밖)
export function roomKeyOf(pathname, sessionParam) {
  const p = String(pathname || "");
  if (p.startsWith("/admin/sessions/")) {
    try { return decodeURIComponent(p.split("/")[3] || ""); } catch { return ""; }
  }
  if (!PATH_OWNER[p]) return "";
  return String(sessionParam || "") || PATH_OWNER[p];
}

// 부품 화면이 편집할 문서 이름표 — "" 면 지금 돌고 있는 문서(옛 동작 그대로)
export function docKeyOf(type, sessionKey) {
  const key = String(sessionKey || "");
  if (!key || !SESSION_KEY_RE.test(key)) return "";
  const def = DEFAULT_SESSIONS.find((s) => s.key === key);
  const k = def?.parts.find((p) => p.type === type)?.ref || key;
  return k === PARTS[type]?.doc ? "" : k;
}

// ── 상태 · 기간 ─────────────────────────────────
const KST = 9 * 60 * 60 * 1000;
export const todayKst = (now = Date.now()) => new Date(Number(now) + KST).toISOString().slice(0, 10);
// 날짜로 가른다 — 시작일이 없으면 준비 중, 끝난 날이 지나면 종료(2026-11-14 「끝남」 → 「종료」, 관리 화면 상태 말 통일). 📌 공개 전 이벤트 세션은 날짜와 상관없이 준비 중(유저에게 안 보인다)
export function sessionState(s, now = Date.now()) {
  const t = todayKst(now);
  // 📌 2026-11-14 기간이 지난 세션은 공개 여부와 상관없이 종료(지난 비공개 이벤트가 「준비 중」에 남던 것)
  if (s?.end && s.end < t) return "종료";
  if (s?.kind === "event" && !s.published) return "준비 중";
  if (!s?.start || s.start > t) return "준비 중";
  return "진행 중";
}
// 바로잡을 것 — 종료 뒤에도 공개 중인 이벤트. ("" = 없음) 기간인데 비공개인 것은 상태 말(「비공개」)이 그대로 알린다
export const alertOf = (s, now = Date.now()) => (s?.kind === "event" && s.published && sessionState(s, now) === "종료" ? "종료 뒤에도 공개 중입니다. 유저 화면에 계속 보입니다." : "");
const md = (d) => `${d.slice(5, 7)}.${d.slice(8, 10)}`;
export function periodLabel(s) {
  if (!s?.start && !s?.end) return "기간 미정";
  return `${s.start ? md(s.start) : ""} ~ ${s.end ? md(s.end) : ""}`.trim();
}
export const partsLabel = (s) => (s?.parts?.length ? s.parts.map(partLabel).join(", ") : "비어 있음");

// ── 정리 ───────────────────────────────────────
// 부품 목록 — 모르는 종류 · 겹친 종류를 뺀다(차례는 그대로)
export function normalizeParts(list) {
  const seen = new Set();
  const out = [];
  for (const p of Array.isArray(list) ? list : []) {
    const type = String(p?.type || "");
    if (!PARTS[type] || seen.has(type)) continue;
    seen.add(type);
    const row = { type };
    if (p?.ref) row.ref = String(p.ref);
    if (p?.label) row.label = String(p.label);
    if (p?.note) row.note = String(p.note);
    out.push(row);
  }
  return out;
}
// 이름 · 기간 검사 — 온 칸만 cur 에 얹는다. { title, start, end } 또는 { error }
export function cleanBasics(b, cur = {}) {
  const title = b?.title !== undefined ? String(b.title || "").trim() : String(cur.title || "");
  if (!title) return { error: "이름을 입력해 주십시오." };
  if (title.length > MAX_SESSION_TITLE) return { error: `이름은 ${MAX_SESSION_TITLE}자 이하로 입력해 주십시오.` };
  const start = b?.start !== undefined ? String(b.start || "") : String(cur.start || "");
  const end = b?.end !== undefined ? String(b.end || "") : String(cur.end || "");
  if ((start && !DATE_RE.test(start)) || (end && !DATE_RE.test(end))) return { error: "기간이 올바르지 않습니다." };
  if (start && end && end < start) return { error: "종료일은 시작일 이후로 지정해 주십시오." };
  return { title, start, end };
}
// 기본 방 + DB 문서 → 목록. 시즌 먼저, 각 묶음 안에서는 새로 만든 방이 위(최근 것 먼저), 그다음 기본 방 차례
export function mergeSessions(docs) {
  const list = Array.isArray(docs) ? docs : [];
  const byKey = new Map(list.map((d) => [d.key, d]));
  // 시즌 방은 기간을 시즌 표에서 · 공개는 상관없다(늘 true). 이벤트 방은 문서의 공개 값, 없으면 기본 방 값
  const shape = (o) =>
    o.kind === "season"
      ? { ...o, season: Number(o.season) || 0, published: true, ...seasonDates(o.season) }
      : { ...o, season: 0, published: !!o.published };
  const defaults = DEFAULT_SESSIONS.flatMap((def) => {
    const d = byKey.get(def.key);
    if (d?.hidden) return [];
    return [shape({
      key: def.key, kind: def.kind, builtin: true, season: def.season,
      title: d?.title || def.title,
      start: d ? String(d.start || "") : def.start,
      end: d ? String(d.end || "") : def.end,
      published: typeof d?.published === "boolean" ? d.published : !!def.published,
      parts: normalizeParts(d && Array.isArray(d.parts) ? d.parts : def.parts),
    })];
  });
  const made = list
    .filter((d) => !DEFAULT_KEYS.has(d.key) && !d.hidden)
    .sort((a, b) => new Date(b.createdAt || 0).getTime() - new Date(a.createdAt || 0).getTime())
    .map((d) => shape({ key: d.key, kind: d.kind === "season" ? "season" : "event", builtin: false, season: d.season, title: String(d.title || ""), start: String(d.start || ""), end: String(d.end || ""), published: !!d.published, parts: normalizeParts(d.parts) }));
  const of = (kind) => [...made.filter((s) => s.kind === kind), ...defaults.filter((s) => s.kind === kind)];
  return [...of("season"), ...of("event")];
}
