// ── 운영진 XP · 빙옥 지급 DM (2026-11-15) ──────────────────
//  📌 운영자 「이대로 만들어」(관리 › 레벨 설정 › 지급·내역 지급 칸 ③) — 지급 칸에서 XP · 빙옥을 주며 「받은 사람에게 DM」을 켠 지급
//     (Payout grantDm true — app/api/xp/grant)마다 받은 사람에게 「운영진 XP 빙옥 지급」(botMessages xpGrantNotice) DM 한 통.
//  📌 지급이 반영된 뒤(status paid)에만 — XP 는 봇 지급 큐(grantQueue.js)가 반영한 뒤, 빙옥은 사이트가 바로 paid 로 남긴다
//  📌 아이템 지급 DM(features/grantDm.js)과 같은 속도 · 같은 집기: 20초마다 10건, 한 통씩 1.5초 간격, { grantDmAt: null } 조건부로 먼저 세운 뒤 보낸다
//     (재시작 · 겹친 봇에도 한 번만). 서버를 나간 사람 · DM 막힘은 까닭(grantDmError)만 적고 다시 두드리지 않는다. 틀을 꺼 두었으면 쉰다(켜면 그때)
//  📌 하루 넘게 묵은 건은 보내지 않고 표시만(「stale」) — 이 코드가 돌기 전에 쌓인 지급이 한참 뒤에 DM 으로 가지 않게
//  📌 보낸 DM 은 받은 사람 알림함에도 한 줄(inbox.js dmAndLog — DM 이 막혀도 남는다)
import { Payout } from "../db.js";
import { config } from "../config.js";
import { buildMessage, currentTemplate, commonVars } from "../botMessages.js";
import { dmAndLog } from "../inbox.js";

const TICK_MS = 20 * 1000;
const GAP_MS = 1500;
const BATCH = 10;
const STALE_MS = 24 * 3600 * 1000;
const GONE_CODES = new Set([10007, 10013]); // Unknown Member · Unknown User
const KEY = "xpGrantNotice";
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
let busy = false;

async function run(client) {
  const guild = client.guilds.cache.get(config.guildId);
  if (!guild) return;
  // 관리자가 틀을 꺼 두었으면 줄을 건드리지 않는다 — 켜면 그때 보낸다
  if (!currentTemplate(KEY)) return;
  const rows = await Payout.find(
    { grantDm: true, grantDmAt: null, status: "paid" },
    { userId: 1, userName: 1, amount: 1, currency: 1, reason: 1, createdAt: 1 }
  ).sort({ createdAt: 1 }).limit(BATCH).lean();
  if (!rows.length) return;
  for (const r of rows) {
    const claim = await Payout.updateOne({ _id: r._id, grantDmAt: null }, { $set: { grantDmAt: new Date() } });
    if (!claim.modifiedCount) continue; // 그새 다른 쪽이 집었다
    const undo = () => Payout.updateOne({ _id: r._id }, { $set: { grantDmAt: null } }).catch(() => {});
    const fail = (why) => Payout.updateOne({ _id: r._id }, { $set: { grantDmError: why } }).catch(() => {});
    if (Date.now() - new Date(r.createdAt || 0).getTime() > STALE_MS) {
      await fail("stale");
      continue;
    }
    let member = guild.members.cache.get(r.userId) || null;
    if (!member) {
      try {
        member = await guild.members.fetch(r.userId);
      } catch (e) {
        if (!GONE_CODES.has(e?.code)) {
          await undo(); // 잠깐 실패 — 다음 주기에 다시
          return;
        }
      }
    }
    if (!member || member.user?.bot) {
      await fail("no-member");
      continue;
    }
    const n = Math.abs(Math.trunc(Number(r.amount) || 0));
    const point = r.currency === "point";
    const vars = {
      ...commonVars(member, member.guild),
      amount: point ? `빙옥 ${n.toLocaleString("ko-KR")}개` : `${n.toLocaleString("ko-KR")} XP`,
      unit: point ? "빙옥" : "XP",
      reason: r.reason || "관리자 지급",
    };
    const msg = buildMessage(KEY, vars);
    if (!msg) {
      await undo(); // 그새 틀이 꺼졌다 — 켜면 그때 보낸다
      return;
    }
    const ok = await dmAndLog(member, msg, KEY, vars); // 알림함에도 한 줄(inbox.js — 목록 줄은 사유 글만)
    if (ok) console.log(`📨 운영진 XP 빙옥 지급 DM: ${r.userName || r.userId} ← ${vars.amount}`);
    else await fail("dm");
    await wait(GAP_MS);
  }
}

export function startPayoutDm(client) {
  const tick = () => {
    if (busy) return;
    busy = true;
    run(client)
      .catch((e) => console.error("📨 운영진 XP 빙옥 지급 DM 오류:", e?.message || e))
      .finally(() => {
        busy = false;
      });
  };
  setTimeout(tick, 18_000);
  setInterval(tick, TICK_MS);
  console.log(`✅ 운영진 XP 빙옥 지급 DM 시작 — ${TICK_MS / 1000}초마다 ${BATCH}건 · 한 통씩 ${GAP_MS / 1000}초 간격`);
}
