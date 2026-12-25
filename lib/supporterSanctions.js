// 📌 서포터즈 「제재」 목록 — 관리 › 제재에서 「서포터즈에게 보이기」를 켠 기록(Sanction.visible)만. 문구(label) · 진행 여부(status) · 공개 모양을 한 곳에 둔다.
//    2026-12-24 서포터즈용으로 따로 적던 기록(SupporterSanction)을 없애고 제재 기록 하나를 같이 본다. 시험: scripts/test-supporter-schedule-db.mjs
//    ⚠️ 서버 전용(모델을 import 한다) — 화면 컴포넌트에서 import 하지 말 것
import Sanction from "@/models/Sanction";
import UserXp from "@/models/UserXp";
import { defaultAvatar } from "@/lib/supporters";
import { fetchGuildMember } from "@/lib/discordMember";
import { SANCTION_USER_FIELDS, stateOf } from "@/lib/sanctions";
import { SANCTION_LABEL, firstLine } from "@/lib/sanctionKinds";

export const LIST_DEFAULT = 50;
export const LIST_MAX = 100;

const MIN = 60 * 1000;
const HOUR = 60 * MIN;
const DAY = 24 * HOUR;
const SNOWFLAKE = /^\d{5,25}$/;

// 기간 글자 — 하루 이상은 일(반올림), 한 시간 이상은 시간, 그 밑은 분. 하루 밑은 내림(23.5시간이 「24시간」, 90분이 「2시간」으로 부풀지 않게)
const spanText = (ms) =>
  ms >= DAY ? `${Math.max(1, Math.round(ms / DAY))}일` : ms >= HOUR ? `${Math.floor(ms / HOUR)}시간` : `${Math.max(1, Math.floor(ms / MIN))}분`;

// 「타임아웃 3일」 · 「차단」 · 「XP 획득 중단 5일」 — 기간이 정해진 것만 뒤에 붙인다
export function sanctionLabel(d) {
  const from = d.from ? new Date(d.from).getTime() : NaN;
  const until = d.until ? new Date(d.until).getTime() : NaN;
  const span = Number.isFinite(from) && Number.isFinite(until) && until > from ? ` ${spanText(until - from)}` : "";
  return `${SANCTION_LABEL[d.kind] || ""}${span}`;
}

// 진행 중인가 — u: 레벨 제재(XP 획득 중단 · 음성 XP 정지)를 볼 때의 UserXp
export const sanctionStatus = (d, now = new Date(), u = null) => (stateOf(d, now.getTime(), u) === "on" ? "on" : "off");

const iso = (v) => (v ? new Date(v).toISOString() : null);

export const publicSanction = (d, now = new Date(), u = null) => ({
  id: String(d._id),
  name: u?.displayName || u?.username || d.name || "",
  targetId: d.userId || "",
  action: d.kind,
  label: sanctionLabel(d),
  from: iso(d.from),
  until: iso(d.until),
  reason: firstLine(d.reason),
  status: sanctionStatus(d, now, u),
  avatar: d.avatar || defaultAvatar(d.userId),
});

// 목록 — 보이기를 켠 것만, 시작 시각 최신순
export async function listSanctions({ limit = LIST_MAX, now = new Date() } = {}) {
  const docs = await Sanction.find({ visible: true }).sort({ from: -1, _id: -1 }).limit(limit).lean();
  const users = docs.length ? await UserXp.find({ userId: { $in: [...new Set(docs.map((d) => d.userId))] } }, SANCTION_USER_FIELDS).lean() : [];
  const byId = new Map(users.map((u) => [u.userId, u]));
  return docs.map((d) => publicSanction(d, now, byId.get(d.userId) || null));
}

// ?limit= — 숫자가 아니면 기본 50, 1~100 으로 자른다
export const clampLimit = (raw) => {
  const n = Math.floor(Number(raw));
  if (raw == null || raw === "" || !Number.isFinite(n)) return LIST_DEFAULT;
  return Math.min(LIST_MAX, Math.max(1, n));
};

// 📌 프로필 사진 — 보이기를 켤 때 한 번만 디스코드에 묻는다(목록마다 물으면 멤버 조회가 몰려 429 — 로그인 확인까지 막힌다).
//    서버 멤버면 서버 전용 사진 → 계정 사진, 이미 나간 사람(추방 · 차단)은 계정 사진. 사진을 안 정한 사람은 ""(읽을 때 기본 사진).
//    확인 자체가 실패하면 null — 부르는 쪽이 예전 값을 그대로 둔다
export async function resolveAvatar(targetId) {
  if (!SNOWFLAKE.test(String(targetId || ""))) return "";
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
