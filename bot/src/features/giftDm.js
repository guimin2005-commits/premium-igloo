// ── 쿠폰 · 이벤트 코인 지급 DM (2026-12-23) ──────────────────
//  📌 관리 › 지급에서 쿠폰 · 코인을 주며 「받은 사람에게 DM」을 켠 지급(UserCoupon · EventCoinLog grantDm true)마다
//     「운영진 XP 빙옥 지급」(botMessages xpGrantNotice) 틀로 DM 한 통. 받은 것 이름은 사이트가 지급할 때 적어 둔 글(grantDmWhat · grantDmUnit)
//  📌 XP · 빙옥 DM(features/payoutDm.js)과 같은 속도 · 같은 집기: 20초마다 10건, 한 통씩 1.5초 간격, { grantDmAt: null } 조건부로 먼저 세운 뒤 보낸다
//     (재시작 · 겹친 봇에도 한 번만). 서버를 나간 사람 · DM 막힘은 까닭(grantDmError)만 적고 다시 두드리지 않는다. 틀을 꺼 두었으면 쉰다(켜면 그때)
//  📌 하루 넘게 묵은 건은 보내지 않고 표시만(「stale」)
//  📌 보낸 DM 은 받은 사람 알림함에도 한 줄(inbox.js dmAndLog — DM 이 막혀도 남는다)
import { UserCoupon, EventCoinLog } from "../db.js";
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

// 읽을 곳 — at: 지급한 때 칸 · why: 사유 칸 · link: 알림함 단추
const SOURCES = [
  { Model: UserCoupon, at: "issuedAt", why: "reason", link: ["쿠폰 보기", "/profile/coupons"] },
  { Model: EventCoinLog, at: "at", why: "label", link: ["이벤트 보기", "/level?event=xs"] },
];

// 반환 false — 틀이 꺼졌거나 디스코드가 잠깐 안 된다. 이번 차례는 여기서 멈춘다
async function runOne(guild, { Model, at, why, link }) {
  const rows = await Model.find({ grantDm: true, grantDmAt: null }).sort({ [at]: 1 }).limit(BATCH).lean();
  for (const r of rows) {
    const claim = await Model.updateOne({ _id: r._id, grantDmAt: null }, { $set: { grantDmAt: new Date() } });
    if (!claim.modifiedCount) continue; // 그새 다른 쪽이 집었다
    const undo = () => Model.updateOne({ _id: r._id }, { $set: { grantDmAt: null } }).catch(() => {});
    const fail = (code) => Model.updateOne({ _id: r._id }, { $set: { grantDmError: code } }).catch(() => {});
    if (Date.now() - new Date(r[at] || 0).getTime() > STALE_MS) {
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
          return false;
        }
      }
    }
    if (!member || member.user?.bot) {
      await fail("no-member");
      continue;
    }
    const vars = {
      ...commonVars(member, member.guild),
      amount: r.grantDmWhat || r.grantDmUnit || "지급",
      unit: r.grantDmUnit || "",
      reason: r[why] || "관리자 지급",
    };
    const msg = buildMessage(KEY, vars);
    if (!msg) {
      await undo(); // 그새 틀이 꺼졌다 — 켜면 그때 보낸다
      return false;
    }
    const ok = await dmAndLog(member, msg, KEY, { ...vars, link });
    if (ok) console.log(`📨 지급 DM: ${r.userName || r.userId} ← ${vars.amount}`);
    else await fail("dm");
    await wait(GAP_MS);
  }
  return true;
}

async function run(client) {
  const guild = client.guilds.cache.get(config.guildId);
  if (!guild) return;
  // 관리자가 틀을 꺼 두었으면 줄을 건드리지 않는다 — 켜면 그때 보낸다
  if (!currentTemplate(KEY)) return;
  for (const s of SOURCES) if (!(await runOne(guild, s))) return;
}

export function startGiftDm(client) {
  const tick = () => {
    if (busy) return;
    busy = true;
    run(client)
      .catch((e) => console.error("📨 쿠폰 코인 지급 DM 오류:", e?.message || e))
      .finally(() => {
        busy = false;
      });
  };
  setTimeout(tick, 22_000);
  setInterval(tick, TICK_MS);
  console.log(`✅ 쿠폰 코인 지급 DM 시작 — ${TICK_MS / 1000}초마다 ${BATCH}건 · 한 통씩 ${GAP_MS / 1000}초 간격`);
}
