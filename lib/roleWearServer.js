// 📌 2026-12-28 역할 「착용」 — 서버 쪽(규칙은 lib/roleWear.js, 봇은 bot/src/features/grantQueue.js · itemEffects.js). 서버 전용
//    켜는 때는 아이템 장착과 같다(시즌 3 시작, 테스트 사이트는 지금부터)
import { gearOpen } from "@/lib/itemGearServer";
import { wearableRoles } from "@/lib/roleWear";
import BotSetting from "@/models/BotSetting";
import RoleConfig from "@/models/RoleConfig";

export const roleWearOpen = gearOpen;

const API = "https://discord.com/api/v10";
const GUILD = () => process.env.DISCORD_GUILD_ID;
const TOKEN = () => process.env.DISCORD_BOT_TOKEN;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// 서버의 역할 목록 · 봇의 가장 높은 역할 자리 — 5분 기억. 못 읽으면 1시간 안에 받은 것, 그것도 없으면 null(착용 단추를 안 준다)
let facts = null;
let loading = null;
async function readFacts() {
  const get = async (path) => {
    const res = await fetch(`${API}${path}`, { headers: { Authorization: `Bot ${TOKEN()}` }, cache: "no-store", signal: AbortSignal.timeout(4000) });
    if (!res.ok) throw new Error(`디스코드 ${res.status}`);
    return res.json();
  };
  const [roles, me] = await Promise.all([get(`/guilds/${GUILD()}/roles`), get("/users/@me")]);
  const bot = await get(`/guilds/${GUILD()}/members/${me.id}`);
  const byId = new Map(roles.map((r) => [String(r.id), { id: String(r.id), name: r.name, managed: !!r.managed, permissions: r.permissions, position: Number(r.position) || 0 }]));
  return { at: Date.now(), byId, botTop: Math.max(0, ...(bot.roles || []).map((id) => byId.get(String(id))?.position || 0)) };
}
async function guildFacts() {
  if (!GUILD() || !TOKEN()) return null;
  if (facts && Date.now() - facts.at < 5 * 60 * 1000) return facts;
  loading ||= readFacts()
    .then((f) => { facts = f; return f; })
    .catch((e) => { console.warn("역할 목록을 읽지 못했습니다:", e?.message || e); return facts && Date.now() - facts.at < 60 * 60 * 1000 ? facts : null; })
    .finally(() => { loading = null; });
  return loading;
}

// 착용할 수 있는 역할 id(Set) — 디스코드를 못 읽으면 null. items 는 역할이 걸린 아이템 전부(type · roleId · visible)
export async function wearableRoleIds(items) {
  if (!items.some((i) => i?.type === "role" && i.roleId)) return new Set();
  const [g, setting, levels] = await Promise.all([
    guildFacts(),
    BotSetting.findOne({ key: "main" }, { supporterRoleId: 1, rankerRoleId: 1 }).lean(),
    RoleConfig.find({ rewardLevel: { $ne: null } }, { roleId: 1 }).lean(),
  ]);
  if (!g) return null;
  const env = process.env;
  const exclude = new Set([
    env.DISCORD_AUTH_ROLE_ID, env.DISCORD_UNAUTH_ROLE_ID, env.DISCORD_SCRIM_ROLE_ID, env.DISCORD_BOOSTER_ROLE_ID, env.DISCORD_SUPPORTER_ROLE_ID,
    setting?.supporterRoleId, setting?.rankerRoleId, ...levels.map((c) => c.roleId),
  ].filter(Boolean).map(String));
  return wearableRoles({ items, roleOf: (id) => g.byId.get(id) || null, exclude, guildId: GUILD(), botTop: g.botTop });
}

// 디스코드 역할 붙이기 · 떼기 — 성공 "" · 실패면 유저에게 보일 문구. 요청 제한(429)은 짧으면 한 번 기다렸다 다시
export async function setDiscordRole(userId, roleId, on, reason) {
  for (let tries = 0; ; tries++) {
    let res;
    try {
      res = await fetch(`${API}/guilds/${GUILD()}/members/${userId}/roles/${roleId}`, {
        method: on ? "PUT" : "DELETE",
        headers: { Authorization: `Bot ${TOKEN()}`, "X-Audit-Log-Reason": encodeURIComponent(reason) },
        signal: AbortSignal.timeout(6000),
      });
    } catch {
      return "디스코드에 연결하지 못했습니다.";
    }
    if (res.ok) return "";
    const body = await res.json().catch(() => null);
    const wait = res.status === 429 ? Number(body?.retry_after) || 1 : 0;
    if (wait && wait <= 3 && tries < 1) { await sleep(wait * 1000 + 100); continue; }
    if (body?.code === 10007) return "서버에 들어와 있어야 합니다.";
    if (body?.code === 50013 || body?.code === 10011) return "착용할 수 없는 역할입니다.";
    return "잠시 후 다시 시도해 주세요.";
  }
}
