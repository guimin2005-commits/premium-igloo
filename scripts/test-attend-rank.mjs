// 📌 출석 순위 규칙 시험(2026-12-25) — node scripts/test-attend-rank.mjs · DB 안 씀(가짜 모델)
//    누적 = attendCount(동점 최고 연속 → userId) · 연속 = 이어지고 있는 일수(오늘 · 어제 출석, 보호막이 있으면 그제까지. 동점 누적 → userId)
import fs from "fs";
import assert from "assert/strict";

const cut = (f) => { const s = fs.readFileSync(f, "utf8").replace(/\r\n/g, "\n"); const a = s.indexOf("// ═══ 공용 블록 시작"), b = s.indexOf("// ═══ 공용 블록 끝"); assert.ok(a >= 0 && b > a, f); return s.slice(s.indexOf("\n", a), b); };
const load = async (f) => import("data:text/javascript;base64," + Buffer.from(fs.readFileSync(f, "utf8")).toString("base64"));
const site = await load("lib/rankBoards.js"), bot = await load("bot/src/rankBoards.js");

const T = "2026-12-25";
const u = (userId, attendCount, attendStreak, attendBestStreak, lastAttendDate, extra = {}) => ({ userId, displayName: "이름" + userId, level: 3, attendCount, attendStreak, attendBestStreak, lastAttendDate, ...extra });
const DOCS = [
  u("5", 80, 10, 30, "2026-12-25"),
  u("4", 80, 40, 40, "2026-12-24"),
  u("3", 80, 5, 30, "2026-12-23"), // 그제 — 보호막 있음
  u("2", 90, 50, 50, "2026-12-23"), // 그제 — 보호막 없음 → 끊김
  u("1", 10, 0, 0, "2026-12-25", { displayName: "", username: "acc" }), // 기록이 생기기 전 문서 → 1일
  u("6", 81, 10, 12, "2026-12-24"),
  u("7", 1, 70, 70, "2026-12-01"), // 옛날에 끊김
  u("8", 0, 0, 0, ""),
];
const M = { UserXp: { find: () => ({ lean: async () => DOCS.map((d) => ({ ...d })) }) } };
const asked = [];
const shieldHolders = async (ids) => { asked.push(...ids); return new Set(["3"]); };
const line = (b) => b.map((r) => `${r.userId}:${r.days}`).join(" ");

let n = 0;
const t = async (name, f) => { await f(); n++; console.log("  ✓", name); };
await t("공용 블록이 두 파일에서 글자 그대로 같다", () => assert.equal(cut("lib/rankBoards.js"), cut("bot/src/rankBoards.js")));
for (const [who, m] of [["사이트", site], ["봇", bot]]) {
  await t(`${who} 기준 여섯 — 예전 넷은 그대로`, () => assert.deepEqual(m.RANK_PERIODS.map((p) => [p.v, p.l]), [["all", "현재"], ["total", "누적"], ["month", "이번 달"], ["voice", "음성 시간"], ["attend", "누적 출석"], ["streak", "연속 출석"]]));
  await t(`${who} 누적 — 많은 순 · 동점은 최고 연속 → userId`, async () => assert.equal(line(await m.attendBoard(M, "attend", { today: T, shieldHolders })), "2:90 6:81 4:80 3:80 5:80 1:10 7:1"));
  asked.length = 0;
  await t(`${who} 연속 — 이어진 사람만 · 보호막은 그제까지 · 동점은 누적`, async () => assert.equal(line(await m.attendBoard(M, "streak", { today: T, shieldHolders })), "4:40 6:10 5:10 3:5 1:1"));
  await t(`${who} 보호막은 그제 출석한 사람만 묻는다`, () => assert.deepEqual([...asked].sort(), ["2", "3"]));
  await t(`${who} 보호막을 못 물으면 그제 출석은 끊긴 것`, async () => assert.equal(line(await m.attendBoard(M, "streak", { today: T })), "4:40 6:10 5:10 1:1"));
  await t(`${who} 이름은 별명 → 계정 이름 · 레벨`, async () => { const b = await m.attendBoard(M, "attend", { today: T }); assert.equal(b.find((r) => r.userId === "1").name, "acc"); assert.equal(b[0].level, 3); });
  await t(`${who} KST 날짜`, () => { assert.equal(m.rankToday(Date.parse("2026-12-24T15:00:00Z")), "2026-12-25"); assert.equal(m.rankToday(Date.parse("2026-12-24T14:59:59Z")), "2026-12-24"); });
}
console.log(`통과 ${n}`);
