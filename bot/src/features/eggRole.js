// ── 서버 입장 시 「펭귄 알」(미인증) 자동 지급 ──────────────────
//    📌 2026-11-15 운영자 "디스코드 채널에 입장하면 자동 부여해" — 그동안은 디스코드 온보딩 질문(필수 아님)에서 「네, 알겠습니다.」를 골라야만 붙었다.
//    · 들어오면 바로(가입 심사 중 pending 이면 심사를 마친 순간) 「펭귄 알」을 준다. 사이트 인증(app/api/verify)이 이 역할을 빼고 「애기 펭귄」을 준다
//    · 봇이 켜질 때 한 번: 둘 다 없는 사람(봇 제외)에게 준다 — 봇이 꺼져 있던 사이 들어온 사람
//    · 역할 ID 는 DISCORD_UNAUTH_ROLE_ID(사이트와 같은 이름) → 없으면 이름 「펭귄 알」로 찾는다. 인증 역할은 DISCORD_AUTH_ROLE_ID → 「애기 펭귄」
import { Events } from "discord.js";
import { config } from "../config.js";

const EGG_NAME = "펭귄 알";
const BABY_NAME = "애기 펭귄";
const roleId = (guild, envKey, name) => process.env[envKey] || guild.roles.cache.find((r) => r.name === name)?.id || "";

async function giveEgg(member, why) {
  if (!member || member.user?.bot || member.pending) return;
  const egg = roleId(member.guild, "DISCORD_UNAUTH_ROLE_ID", EGG_NAME);
  const baby = roleId(member.guild, "DISCORD_AUTH_ROLE_ID", BABY_NAME);
  if (!egg || member.roles.cache.has(egg) || (baby && member.roles.cache.has(baby))) return;
  try {
    await member.roles.add(egg, "입장 — 미인증 역할 자동 지급");
    console.log(`🥚 펭귄 알 지급(${why}): ${member.displayName}`);
  } catch (e) {
    console.error(`펭귄 알 지급 실패 (${member.displayName}):`, e?.message || e);
  }
}

export function registerEggRole(client) {
  client.on(Events.GuildMemberAdd, (m) => { if (m.guild.id === config.guildId) giveEgg(m, "입장"); });
  // 가입 심사(pending)를 마친 순간 — 심사 중에는 역할을 줄 수 없다
  client.on(Events.GuildMemberUpdate, (o, n) => { if (n.guild.id === config.guildId && o.pending && !n.pending) giveEgg(n, "심사 마침"); });
}

// 봇이 켜질 때 한 번 — 둘 다 없는 사람에게(1초 간격)
export async function sweepEggRole(client) {
  const guild = client.guilds.cache.get(config.guildId);
  if (!guild) return;
  try {
    const members = await guild.members.fetch();
    const egg = roleId(guild, "DISCORD_UNAUTH_ROLE_ID", EGG_NAME);
    const baby = roleId(guild, "DISCORD_AUTH_ROLE_ID", BABY_NAME);
    if (!egg) return console.error("펭귄 알 역할을 찾지 못했습니다 — 자동 지급을 건너뜁니다");
    const todo = [...members.values()].filter((m) => !m.user.bot && !m.pending && !m.roles.cache.has(egg) && !(baby && m.roles.cache.has(baby)));
    for (const m of todo) {
      await giveEgg(m, "시작 점검");
      await new Promise((r) => setTimeout(r, 1000));
    }
    if (todo.length) console.log(`🥚 펭귄 알 시작 점검: ${todo.length}명`);
  } catch (e) {
    console.error("펭귄 알 시작 점검 오류:", e?.message || e);
  }
}
