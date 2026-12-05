// 📌 2026-11-14 디스코드 제재(서버 전용) — 관리 › 유저 조회 제재 창 · 제재 · 잠수 해제(app/api/admin/sanctions)가 쓴다.
//    봇 REST 로 직접 건다(봇 프로세스를 거치지 않는다). 사유는 디스코드 감사 로그(X-Audit-Log-Reason)에도 같은 글.
//    · memberModState — 서버에 있음 · 타임아웃 끝 · 차단 여부(상세 칸 표시)
//    · modPreflight — 추방 · 차단 전에 확인: 서버에 있음 · 소유자 아님 · 봇 권한 · 봇 역할이 더 높음
//    · timeoutMember · kickMember · banMember · unbanMember — { ok:true, until? } | { ok:false, status, code, message }
//      디스코드 오류 50013 → HIERARCHY 403 · 10007/10013 → NOT_MEMBER 404 · 10026 → NOT_BANNED 404 · 그 밖 → DISCORD 502
//    조치 뒤엔 멤버 캐시(lib/discordMember.js)를 버린다. 타임아웃은 다시 읽어 실제로 걸렸는지 확인한다.
import { fetchGuildMember, forgetGuildMember } from "@/lib/discordMember";

export const TIMEOUT_MAX_MIN = 40320; // 디스코드 타임아웃 상한 28일

const API = "https://discord.com/api/v10";
const GUILD = () => process.env.DISCORD_GUILD_ID;
const TOKEN = () => process.env.DISCORD_BOT_TOKEN;
const TIMEOUT_MS = 8000;
const PERM = { kick: 1n << 1n, ban: 1n << 2n, admin: 1n << 3n, timeout: 1n << 40n };
const PERM_LABEL = { kick: "멤버 추방", ban: "멤버 차단", timeout: "멤버 타임아웃" };

const fail = (status, code, message) => ({ ok: false, status, code, message });
const noConfig = () => fail(500, "DISCORD", "디스코드 설정이 없습니다.");
const failDiscord = () => fail(502, "DISCORD", "디스코드에서 처리하지 못했습니다.");

// 감사 로그 사유 — 인코딩한 길이가 512 를 넘지 않게 글자 단위로 자른다(%XX 중간에서 끊기지 않게)
function auditReason(reason) {
  let out = "";
  for (const ch of String(reason || "").trim()) {
    const enc = encodeURIComponent(ch);
    if (out.length + enc.length > 512) break;
    out += enc;
  }
  return out;
}

async function call(path, { method = "GET", reason, body } = {}) {
  const headers = { Authorization: `Bot ${TOKEN()}` };
  if (body !== undefined) headers["Content-Type"] = "application/json";
  const r = reason ? auditReason(reason) : "";
  if (r) headers["X-Audit-Log-Reason"] = r;
  const res = await fetch(`${API}${path}`, {
    method,
    headers,
    body: body === undefined ? undefined : JSON.stringify(body),
    cache: "no-store",
    signal: AbortSignal.timeout(TIMEOUT_MS),
  });
  const data = res.status === 204 ? null : await res.json().catch(() => null);
  return { status: res.status, ok: res.ok, data };
}

// 디스코드 오류 → { ok:false, status, code, message }
function failOf(r) {
  const c = r?.data?.code;
  if (c === 50013) return fail(403, "HIERARCHY", "봇 역할보다 높은 유저이거나 봇 권한이 없습니다.");
  if (c === 10007 || c === 10013) return fail(404, "NOT_MEMBER", "서버에 없는 유저입니다.");
  if (c === 10026) return fail(404, "NOT_BANNED", "차단 기록이 없습니다.");
  if (r?.status === 429) return fail(502, "DISCORD", "디스코드 요청 제한에 걸렸습니다. 잠시 후 다시 시도해 주세요.");
  return failDiscord();
}

const futureIso = (v) => {
  const t = v ? new Date(v).getTime() : NaN;
  return Number.isFinite(t) && t > Date.now() ? new Date(t).toISOString() : null;
};

// 서버에 있음 · 타임아웃 끝(ISO, 지났으면 null) · 차단 여부. 확인하지 못하면 unknown: true
//    서버에 없을 때만 차단 기록을 묻는다(GET /guilds/{g}/bans/{u} — 404 면 차단 아님)
export async function memberModState(userId) {
  const unknown = { present: false, timeoutUntil: null, banned: false, unknown: true };
  try {
    if (!userId || !GUILD() || !TOKEN()) return unknown;
    const m = await fetchGuildMember(userId, { fresh: true });
    if (m.status === "ok") {
      const out = { present: true, timeoutUntil: futureIso(m.member?.communication_disabled_until), banned: false };
      return m.stale ? { ...out, unknown: true } : out;
    }
    if (m.status !== "absent") return unknown;
    const b = await call(`/guilds/${GUILD()}/bans/${userId}`);
    if (b.ok) return { present: false, timeoutUntil: null, banned: true };
    if (b.status === 404) return { present: false, timeoutUntil: null, banned: false, ...(m.stale ? { unknown: true } : {}) };
    return unknown;
  } catch {
    return unknown;
  }
}

// 봇 사용자 ID — 한 번 읽어 둔다
let botIdCache = "";
async function botId() {
  if (botIdCache) return botIdCache;
  const r = await call("/users/@me");
  if (r.ok && r.data?.id) botIdCache = String(r.data.id);
  return botIdCache;
}

const permsOf = (roleIds, byId) =>
  (roleIds || []).reduce((p, id) => p | BigInt(byId.get(id)?.permissions || 0), BigInt(byId.get(GUILD())?.permissions || 0));
const topOf = (roleIds, byId) => Math.max(0, ...(roleIds || []).map((id) => byId.get(id)?.position || 0));

// 사전 확인 — action: "kick" | "ban" | "timeout"(봇에 필요한 권한이 다르다). 반환 { ok:true, member } | { ok:false, status, code, message }
//    서버에 있음 → 소유자 아님 → 봇 권한 → 봇 역할이 대상보다 높음 순. 타임아웃은 관리자 권한을 가진 사람에게 걸 수 없어 함께 막는다
export async function modPreflight(userId, action = "kick") {
  try {
    if (!GUILD() || !TOKEN()) return noConfig();
    const target = await fetchGuildMember(userId, { fresh: true });
    if (target.status === "absent") return fail(404, "NOT_MEMBER", "서버에 없는 유저입니다.");
    if (target.status !== "ok" || target.stale) return failDiscord();
    const [guild, roles, me] = await Promise.all([call(`/guilds/${GUILD()}`), call(`/guilds/${GUILD()}/roles`), botId()]);
    if (!guild.ok || !roles.ok || !Array.isArray(roles.data) || !me) return failDiscord();
    if (String(guild.data?.owner_id || "") === String(userId)) return fail(403, "OWNER", "서버 소유자는 제재할 수 없습니다.");
    if (String(userId) === me) return fail(403, "HIERARCHY", "봇 자신은 제재할 수 없습니다.");
    const bot = await fetchGuildMember(me);
    if (bot.status !== "ok") return failDiscord();

    const byId = new Map(roles.data.map((r) => [r.id, r]));
    const botPerms = permsOf(bot.member?.roles, byId);
    const need = PERM[action] || PERM.kick;
    if ((botPerms & PERM.admin) === 0n && (botPerms & need) === 0n) {
      return fail(403, "HIERARCHY", `봇에 ${PERM_LABEL[action] || PERM_LABEL.kick} 권한이 없습니다.`);
    }
    if (topOf(bot.member?.roles, byId) <= topOf(target.member?.roles, byId)) {
      return fail(403, "HIERARCHY", "봇 역할보다 높거나 같은 역할을 가진 유저입니다.");
    }
    if (action === "timeout" && (permsOf(target.member?.roles, byId) & PERM.admin) !== 0n) {
      return fail(403, "HIERARCHY", "관리자 권한을 가진 유저는 타임아웃할 수 없습니다.");
    }
    return { ok: true, member: target.member };
  } catch {
    return failDiscord();
  }
}

// 타임아웃 — untilDate 가 null 이면 해제. 건 뒤 다시 읽어 디스코드에 남은 끝 시각을 확인한다(1분 안 차이까지 같은 것으로 본다)
//    반환 until: 디스코드가 가진 끝 시각(ISO) · 해제면 null
export async function timeoutMember(userId, untilDate, reason) {
  try {
    if (!GUILD() || !TOKEN()) return noConfig();
    const want = untilDate ? new Date(untilDate) : null;
    const r = await call(`/guilds/${GUILD()}/members/${userId}`, {
      method: "PATCH",
      reason,
      body: { communication_disabled_until: want ? want.toISOString() : null },
    });
    forgetGuildMember(userId);
    if (!r.ok) return failOf(r);

    // 다시 읽기 — 멤버 캐시 · 진행 중인 조회(PATCH 전에 보낸 것)를 건너뛰고 디스코드에 직접 묻는다. 읽지 못하면 PATCH 응답(멤버)의 값으로 판정
    const after = await call(`/guilds/${GUILD()}/members/${userId}`).catch(() => null);
    const got = after?.ok ? after.data?.communication_disabled_until : r.data?.communication_disabled_until;
    const until = futureIso(got);
    const applied = want ? !!until && Math.abs(new Date(until).getTime() - want.getTime()) < 60000 : !until;
    if (!applied) return fail(502, "DISCORD", want ? "타임아웃이 적용되지 않았습니다." : "타임아웃이 해제되지 않았습니다.");
    return { ok: true, until };
  } catch {
    return failDiscord();
  }
}

// 추방 — DELETE /guilds/{g}/members/{u}
export async function kickMember(userId, reason) {
  try {
    if (!GUILD() || !TOKEN()) return noConfig();
    const r = await call(`/guilds/${GUILD()}/members/${userId}`, { method: "DELETE", reason });
    forgetGuildMember(userId);
    return r.ok ? { ok: true } : failOf(r);
  } catch {
    return failDiscord();
  }
}

// 차단 — PUT /guilds/{g}/bans/{u}(지난 메시지는 지우지 않는다)
export async function banMember(userId, reason) {
  try {
    if (!GUILD() || !TOKEN()) return noConfig();
    const r = await call(`/guilds/${GUILD()}/bans/${userId}`, { method: "PUT", reason, body: { delete_message_seconds: 0 } });
    forgetGuildMember(userId);
    return r.ok ? { ok: true } : failOf(r);
  } catch {
    return failDiscord();
  }
}

// 차단 해제 — DELETE /guilds/{g}/bans/{u}. 차단 기록이 없으면 NOT_BANNED(부르는 쪽이 성공으로 볼지 정한다)
export async function unbanMember(userId, reason) {
  try {
    if (!GUILD() || !TOKEN()) return noConfig();
    const r = await call(`/guilds/${GUILD()}/bans/${userId}`, { method: "DELETE", reason });
    forgetGuildMember(userId);
    return r.ok ? { ok: true } : failOf(r);
  } catch {
    return failDiscord();
  }
}
