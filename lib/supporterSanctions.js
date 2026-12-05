// 📌 서포터즈 제재 기록(2026-11-10) — 검증 · 문구(label) · 진행 여부(status) · 공개 모양 · 목록을 한 곳에 둔다.
//    유저 화면(/api/supporters/sanctions)과 관리(/api/admin/supporters/sanctions)가 같은 계산을 쓴다. 시험: scripts/test-supporter-schedule-db.mjs
//    ⚠️ 서버 전용(모델을 import 한다) — 화면 컴포넌트에서 import 하지 말 것
import SupporterSanction from "@/models/SupporterSanction";
import { defaultAvatar } from "@/lib/supporters";
import { fetchGuildMember } from "@/lib/discordMember";

export const SANCTION_ACTIONS = [
  { key: "warn", label: "경고" },
  { key: "timeout", label: "타임아웃" },
  { key: "kick", label: "추방" },
  { key: "ban", label: "차단" },
];
export const SANCTION_ACTION_KEYS = SANCTION_ACTIONS.map((a) => a.key);
const ACTION_LABEL = Object.fromEntries(SANCTION_ACTIONS.map((a) => [a.key, a.label]));

export const NAME_MAX = 32;
export const REASON_MAX = 80;
export const TIMEOUT_MAX_DAYS = 366;
export const LIST_DEFAULT = 50;
export const LIST_MAX = 100;

const MIN = 60 * 1000;
const HOUR = 60 * MIN;
const DAY = 24 * HOUR;
const SNOWFLAKE = /^\d{5,25}$/;

export const isSnowflake = (s) => typeof s === "string" && SNOWFLAKE.test(s);

// 📌 날짜 받기 — ISO(+09:00 등 오프셋 포함)는 그대로, 오프셋 없는 "YYYY-MM-DD" · "YYYY-MM-DDTHH:MM" 은 KST 로 읽는다
//    (서버 시간대에 따라 달라지지 않게). 못 읽으면 null
//    "2026-02-30" 처럼 없는 날 · 24시 같은 칸은 Date 가 다음 날로 넘겨 버리므로 앞자리를 먼저 따로 본다
//    이 두 모양 말고는 받지 않는다 — new Date 의 느슨한 읽기("2026-11-08junk" · 띄어 쓴 "2026-11-08 03:30" 은 서버 시간대)로 넘기지 않게
const LOCAL_RE = /^\d{4}-\d{2}-\d{2}(T\d{2}:\d{2}(:\d{2}(\.\d{1,3})?)?)?$/;
const ISO_OFFSET_RE = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2}(\.\d{1,3})?)?(Z|[+-]\d{2}:\d{2})$/;
const HEAD_RE = /^(\d{4})-(\d{2})-(\d{2})(?:T(\d{2}):(\d{2})(?::(\d{2}))?)?/;
export function parseDateInput(v) {
  if (v instanceof Date) return Number.isFinite(v.getTime()) ? v : null;
  if (typeof v !== "string" || !v.trim()) return null;
  const s = v.trim();
  const h = s.match(HEAD_RE);
  if (!h) return null;
  const [y, mo, da, hh = 0, mi = 0, se = 0] = h.slice(1).map((x) => (x == null ? undefined : Number(x)));
  const day = new Date(Date.UTC(y, mo - 1, da));
  if (day.getUTCFullYear() !== y || day.getUTCMonth() !== mo - 1 || day.getUTCDate() !== da) return null;
  if (hh > 23 || mi > 59 || se > 59) return null;
  let d;
  if (LOCAL_RE.test(s)) d = new Date(s.includes("T") ? `${s}+09:00` : `${s}T00:00:00+09:00`);
  else if (ISO_OFFSET_RE.test(s)) d = new Date(s);
  else return null;
  return Number.isFinite(d.getTime()) ? d : null;
}

// 기간 글자 — 하루 이상은 일(반올림), 한 시간 이상은 시간, 그 밑은 분. 하루 밑은 내림(23.5시간이 「24시간」, 90분이 「2시간」으로 부풀지 않게)
const spanText = (ms) =>
  ms >= DAY ? `${Math.max(1, Math.round(ms / DAY))}일` : ms >= HOUR ? `${Math.floor(ms / HOUR)}시간` : `${Math.max(1, Math.floor(ms / MIN))}분`;

export function sanctionLabel(d) {
  const from = d.from ? new Date(d.from).getTime() : NaN;
  const until = d.until ? new Date(d.until).getTime() : NaN;
  const ms = Number.isFinite(from) && Number.isFinite(until) ? until - from : NaN;
  if (d.action === "timeout") return Number.isFinite(ms) ? `타임아웃 ${spanText(ms)}` : "타임아웃";
  if (d.action === "ban") return Number.isFinite(ms) ? `차단 ${Math.max(1, Math.round(ms / DAY))}일` : "차단";
  return ACTION_LABEL[d.action] || "";
}

// 진행 중 — 끝나는 시각 전이거나, 기한 없는 차단
export function sanctionStatus(d, now = new Date()) {
  const t = now.getTime();
  if (d.until && t < new Date(d.until).getTime()) return "on";
  if (d.action === "ban" && !d.until) return "on";
  return "off";
}

const iso = (v) => (v ? new Date(v).toISOString() : null);

export const publicSanction = (d, now = new Date()) => ({
  id: String(d._id),
  name: d.name || "",
  targetId: d.targetId || "",
  action: d.action,
  label: sanctionLabel(d),
  from: iso(d.from),
  until: iso(d.until),
  reason: d.reason || "",
  status: sanctionStatus(d, now),
  avatar: d.avatar || (d.targetId ? defaultAvatar(d.targetId) : ""),
});
export const adminSanction = (d, now = new Date()) => ({
  ...publicSanction(d, now),
  visible: d.visible !== false,
  createdBy: d.createdBy || "",
  updatedAt: d.updatedAt || null,
});

const len = (s) => Array.from(s).length;
const text = (v) => (typeof v === "string" ? v.trim() : v == null ? "" : null);

// ── 검증 — 통과하면 { ok:true, value }, 아니면 { ok:false, error } ──
export function validateSanction(input = {}) {
  const fail = (error) => ({ ok: false, error });
  const name = text(input.name);
  if (!name || len(name) > NAME_MAX) return fail(`이름은 1~${NAME_MAX}자로 적어 주세요.`);
  const targetId = text(input.targetId);
  if (targetId === null || (targetId !== "" && !isSnowflake(targetId))) return fail("디스코드 ID 를 확인해 주세요.");
  const action = input.action;
  if (!SANCTION_ACTION_KEYS.includes(action)) return fail("조치를 확인해 주세요.");
  const from = parseDateInput(input.from);
  if (!from) return fail("시작 시각을 확인해 주세요.");

  let until = null;
  const hasUntil = !(input.until == null || input.until === "");
  if (action === "timeout" || (action === "ban" && hasUntil)) {
    until = parseDateInput(input.until);
    if (!until || until.getTime() <= from.getTime()) return fail("종료 시각을 확인해 주세요.");
    if (action === "timeout" && until.getTime() - from.getTime() > TIMEOUT_MAX_DAYS * DAY) {
      return fail(`타임아웃은 ${TIMEOUT_MAX_DAYS}일까지입니다.`);
    }
  }

  const reason = text(input.reason);
  if (!reason || len(reason) > REASON_MAX) return fail(`사유는 1~${REASON_MAX}자로 적어 주세요.`);
  if (input.visible !== undefined && typeof input.visible !== "boolean") return fail("공개 여부를 확인해 주세요.");
  const visible = input.visible !== false;
  return { ok: true, value: { name, targetId, action, from, until, reason, visible } };
}

// 수정 — 보낸 칸만 기존 값 위에 덮어 다시 검증한다
export function mergeSanction(existing, input = {}) {
  const out = {};
  for (const k of ["name", "targetId", "action", "from", "until", "reason", "visible"]) {
    out[k] = input[k] !== undefined ? input[k] : existing?.[k];
  }
  return validateSanction(out);
}

// 목록 — 시작 시각 최신순. visibleOnly 면 공개한 것만, limit 0 이면 전부(관리 화면)
export async function listSanctions({ visibleOnly = false, limit = LIST_MAX } = {}) {
  const filter = visibleOnly ? { visible: { $ne: false } } : {};
  const q = SupporterSanction.find(filter).sort({ from: -1, _id: -1 });
  return (limit > 0 ? q.limit(limit) : q).lean();
}

// ?limit= — 숫자가 아니면 기본 50, 1~100 으로 자른다
export const clampLimit = (raw) => {
  const n = Math.floor(Number(raw));
  if (raw == null || raw === "" || !Number.isFinite(n)) return LIST_DEFAULT;
  return Math.min(LIST_MAX, Math.max(1, n));
};

// 📌 프로필 사진 — 관리자가 저장할 때 한 번만 디스코드에 묻는다(목록마다 물으면 멤버 조회가 몰려 429 — 로그인 확인까지 막힌다).
//    서버 멤버면 서버 전용 사진 → 계정 사진, 이미 나간 사람(추방 · 차단)은 계정 사진. 사진을 안 정한 사람은 ""(읽을 때 기본 사진).
//    확인 자체가 실패하면 null — 부르는 쪽이 예전 값을 그대로 둔다
export async function resolveAvatar(targetId) {
  if (!isSnowflake(targetId)) return "";
  const GUILD_ID = process.env.DISCORD_GUILD_ID;
  const BOT_TOKEN = process.env.DISCORD_BOT_TOKEN;
  if (!GUILD_ID || !BOT_TOKEN) return null;
  try {
    const g = await fetchGuildMember(targetId);
    if (g.status === "ok") {
      const m = g.member;
      if (m?.avatar) return `https://cdn.discordapp.com/guilds/${GUILD_ID}/users/${targetId}/avatars/${m.avatar}.png?size=128`;
      if (m?.user?.avatar) return `https://cdn.discordapp.com/avatars/${targetId}/${m.user.avatar}.png?size=128`;
      return "";
    }
    // 서버에 없는 사람(나간 사람)만 계정 사진을 따로 묻는다. "unknown"(429 대기 · 시간 초과 · 5xx)이면 묻지 않고 null — 예전 값 유지
    if (g.status !== "absent") return null;
    const res = await fetch(`https://discord.com/api/v10/users/${targetId}`, {
      headers: { Authorization: `Bot ${BOT_TOKEN}` },
      cache: "no-store",
      signal: AbortSignal.timeout(3000),
    });
    if (res.status === 404) return "";
    if (!res.ok) return null;
    const u = await res.json();
    return u?.avatar ? `https://cdn.discordapp.com/avatars/${targetId}/${u.avatar}.png?size=128` : "";
  } catch {
    return null;
  }
}
