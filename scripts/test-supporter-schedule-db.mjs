// 📌 서포터즈 일정 · 제재 기록(2026-11-10) 검증 · 문구 · 실제 MongoDB 조회 점검 — 시험용 DB "premium_igloo_scratch_supsched" 에서만 돈다
//    (scripts/test-achievement-defs-db.mjs 와 같은 방식). .env.local 의 MONGODB_URI 로 붙되 dbName 을 시험용으로 바꾼다(실사이트 DB 는 읽지도 쓰지도 않는다).
//    붙은 DB 이름이 시험용이 아니면 바로 끝내고, 끝나면(성공 · 실패 모두) 시험용 DB 를 지운다. 디스코드에는 묻지 않는다(DISCORD_* 를 지우고 돈다).
//    사용 (저장소 루트에서): node scripts/test-supporter-schedule-db.mjs
import { registerHooks } from "node:module";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import assert from "node:assert/strict";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const TEST_DB = "premium_igloo_scratch_supsched";

registerHooks({
  resolve(specifier, context, nextResolve) {
    const spec = specifier.startsWith("@/") ? pathToFileURL(path.join(ROOT, specifier.slice(2))).href : specifier;
    try {
      return nextResolve(spec, context);
    } catch (e) {
      if (e?.code !== "ERR_MODULE_NOT_FOUND" && e?.code !== "ERR_UNSUPPORTED_DIR_IMPORT") throw e;
      for (const ext of [".js", "/index.js"]) {
        try { return nextResolve(spec + ext, context); } catch { /* 다음 후보 */ }
      }
      throw e;
    }
  },
});

// 디스코드 사진 확인이 밖으로 나가지 않게
delete process.env.DISCORD_GUILD_ID;
delete process.env.DISCORD_BOT_TOKEN;

function readMongoUri() {
  const text = fs.readFileSync(path.join(ROOT, ".env.local"), "utf8");
  for (const line of text.split(/\r?\n/)) {
    const m = line.match(/^\s*(?:export\s+)?MONGODB_URI\s*=\s*(.*)$/);
    if (!m) continue;
    let v = m[1].trim();
    if ((v.startsWith('"') && v.endsWith('"')) || (v.startsWith("'") && v.endsWith("'"))) v = v.slice(1, -1);
    return v;
  }
  return "";
}

const mongoose = (await import("mongoose")).default;
const conn = mongoose.connection;
const onTestDb = () => conn?.db?.databaseName === TEST_DB && conn.name === TEST_DB;
const uri = readMongoUri();
if (!uri) {
  console.error(".env.local 에 MONGODB_URI 가 없습니다.");
  process.exit(2);
}
await mongoose.connect(uri, { dbName: TEST_DB, serverSelectionTimeoutMS: 20000 });
if (!onTestDb()) {
  console.error(`⛔ 붙은 DB 가 ${TEST_DB} 가 아님 — 아무것도 하지 않고 끝냄`);
  await mongoose.disconnect().catch(() => {});
  process.exit(2);
}
console.log(`붙은 DB: ${conn.db.databaseName}`);

let pass = 0;
const fails = [];
const test = async (name, fn) => {
  if (!onTestDb()) throw new Error("⛔ 시험용 DB 가 아님 — 중단");
  try { await fn(); pass++; console.log(`  ok   ${name}`); }
  catch (e) { fails.push(name); console.log(`  FAIL ${name}\n       ${String(e?.message || e).split("\n").join("\n       ")}`); }
};

try {
  const { default: SupporterSchedule } = await import("../models/SupporterSchedule.js");
  const { default: SupporterSanction } = await import("../models/SupporterSanction.js");
  const S = await import("../lib/supporterSchedule.js");
  const X = await import("../lib/supporterSanctions.js");
  const { defaultAvatar } = await import("../lib/supporters.js");

  // ───────── 일정 — 검증 ─────────
  const base = { title: "정기 회의", kind: "sup", start: "2026-11-12", end: "2026-11-12", time: "21:00", memo: "" };
  const err = (input) => { const v = S.validateSchedule(input); assert.equal(v.ok, false, JSON.stringify(input)); return v.error; };
  const ok = (input) => { const v = S.validateSchedule(input); assert.equal(v.ok, true, `${JSON.stringify(input)} → ${v.error}`); return v.value; };

  await test("일정 검증 — 기본 통과 · 앞뒤 공백 정리 · 끝날 비우면 하루짜리", async () => {
    assert.deepEqual(ok(base), base);
    assert.deepEqual(ok({ ...base, title: "  정기 회의 ", memo: "  음성 1번 " }), { ...base, memo: "음성 1번" });
    assert.equal(ok({ ...base, end: "" }).end, "2026-11-12");
    assert.equal(ok({ ...base, end: undefined }).end, "2026-11-12");
    assert.equal(ok({ ...base, time: undefined, memo: undefined }).time, "");
  });
  await test("일정 검증 — 없는 날짜(2026-02-30 · 2026-13-01 · 2026-11-31)는 거절, 윤날 2028-02-29 는 통과", async () => {
    err({ ...base, start: "2026-02-30", end: "2026-02-30" });
    err({ ...base, start: "2026-13-01", end: "2026-13-01" });
    err({ ...base, start: "2026-11-01", end: "2026-11-31" });
    err({ ...base, start: "2026-2-3", end: "2026-2-3" });
    err({ ...base, start: "2027-02-29", end: "2027-02-29" });
    ok({ ...base, start: "2028-02-29", end: "2028-02-29" });
  });
  await test("일정 검증 — 끝날이 시작일보다 빠르면 거절", async () => {
    err({ ...base, start: "2026-11-12", end: "2026-11-11" });
  });
  await test("일정 검증 — 기간 62일(두 날 포함)까지, 63일은 거절", async () => {
    ok({ ...base, start: "2026-01-01", end: "2026-03-03" });   // 31 + 28 + 3 = 62
    err({ ...base, start: "2026-01-01", end: "2026-03-04" });  // 63
    assert.equal(S.spanDays("2026-11-12", "2026-11-12"), 1);
    assert.equal(S.spanDays("2026-10-28", "2026-11-02"), 6);
  });
  await test("일정 검증 — 시각은 \"\" 또는 00:00~23:59 (24:00 · 9:00 · 12:60 거절)", async () => {
    ok({ ...base, time: "00:00" });
    ok({ ...base, time: "23:59" });
    ok({ ...base, time: "" });
    for (const t of ["24:00", "9:00", "12:60", "12:00:00", 900]) err({ ...base, time: t });
  });
  await test("일정 검증 — 제목 1~40자(41자 · 빈칸 거절, 한글 40자 통과), 종류 · 메모 80자", async () => {
    ok({ ...base, title: "a".repeat(40) });
    ok({ ...base, title: "가".repeat(40) });
    err({ ...base, title: "a".repeat(41) });
    err({ ...base, title: "   " });
    err({ ...base, title: 123 });
    err({ ...base, kind: "etc" });
    for (const k of ["sup", "ev", "hot", "srv"]) ok({ ...base, kind: k });
    ok({ ...base, memo: "m".repeat(80) });
    err({ ...base, memo: "m".repeat(81) });
  });
  await test("일정 종류 — 순서 · 색이 정해진 값 그대로", async () => {
    assert.deepEqual(S.SCHEDULE_KINDS.map((k) => [k.key, k.label, k.color]), [
      ["sup", "서포터즈", "#3f83b8"], ["ev", "이벤트", "#e91e3f"], ["hot", "핫타임", "#e8890c"], ["srv", "서버", "#131313"],
    ]);
  });
  await test("일정 수정 — 보낸 칸만 덮고 나머지는 그대로, 덮은 뒤 다시 검증", async () => {
    const cur = { ...base, _id: "x", createdBy: "admin" };
    assert.deepEqual(S.mergeSchedule(cur, { title: "바뀐 제목" }).value, { ...base, title: "바뀐 제목" });
    assert.equal(S.mergeSchedule(cur, { end: "2026-11-01" }).ok, false, "끝날만 앞당겨 시작일보다 빨라지면 거절");
  });
  await test("달 범위 — 이번 달 앞뒤 24개월까지, 형식 틀리면 null · 오늘은 KST", async () => {
    const now = new Date("2026-11-10T03:00:00Z");
    assert.equal(S.monthInRange("2026-11", now), "2026-11");
    assert.equal(S.monthInRange("2028-11", now), "2028-11");
    assert.equal(S.monthInRange("2024-11", now), "2024-11");
    assert.equal(S.monthInRange("2028-12", now), null);
    assert.equal(S.monthInRange("2024-10", now), null);
    assert.equal(S.monthInRange("2026-13", now), null);
    assert.equal(S.monthInRange("2026-1", now), null);
    assert.deepEqual(S.monthBounds("2026-02"), { first: "2026-02-01", last: "2026-02-28" });
    assert.deepEqual(S.monthBounds("2028-02"), { first: "2028-02-01", last: "2028-02-29" });
    assert.equal(S.todayKST(new Date("2026-11-09T15:30:00Z")), "2026-11-10", "UTC 15:30 = KST 다음 날 00:30");
    assert.equal(S.todayKST(new Date("2026-11-09T14:59:00Z")), "2026-11-09");
  });

  // ───────── 일정 — DB ─────────
  const mk = (title, start, end, time = "", kind = "ev") => ({ title, kind, start, end, time, memo: "", createdBy: "tester" });
  await test("달 겹침 — 달을 넘나드는 일정은 두 달에 다 나오고, 시작일 → 시각(종일 먼저) 순", async () => {
    await SupporterSchedule.deleteMany({});
    await SupporterSchedule.create([
      mk("B 저녁", "2026-11-15", "2026-11-15", "20:00"),
      mk("A 걸침", "2026-10-28", "2026-11-02"),
      mk("C 종일", "2026-11-15", "2026-11-15", ""),
      mk("D 12월", "2026-12-01", "2026-12-03"),
      mk("E 9월", "2026-09-01", "2026-09-30"),
      mk("F 말일", "2026-11-30", "2026-12-01", "23:00"),
      mk("G 아침", "2026-11-15", "2026-11-15", "09:30"),
      mk("H 긴", "2026-10-01", "2026-12-01"),
    ]);
    const titles = async (m) => (await S.listMonthSchedules(m)).map((d) => d.title);
    assert.deepEqual(await titles("2026-11"), ["H 긴", "A 걸침", "C 종일", "G 아침", "B 저녁", "F 말일"]);
    assert.deepEqual(await titles("2026-12"), ["H 긴", "F 말일", "D 12월"]);
    assert.deepEqual(await titles("2026-10"), ["H 긴", "A 걸침"]);
    assert.deepEqual(await titles("2026-09"), ["E 9월"]);
    assert.deepEqual(await titles("2026-08"), []);
  });
  await test("예정 — 끝나지 않은 것만(오늘 끝나는 것 · 진행 중 포함) 가까운 순", async () => {
    const up = (await S.listUpcomingSchedules("2026-11-02")).map((d) => d.title);
    assert.deepEqual(up, ["H 긴", "A 걸침", "C 종일", "G 아침", "B 저녁", "F 말일", "D 12월"]);
    const later = (await S.listUpcomingSchedules("2026-11-16")).map((d) => d.title);
    assert.deepEqual(later, ["H 긴", "F 말일", "D 12월"]);
  });
  await test("예정 — 최대 12개", async () => {
    const more = Array.from({ length: 15 }, (_, i) => mk(`N${String(i).padStart(2, "0")}`, `2027-01-${String(i + 1).padStart(2, "0")}`, `2027-01-${String(i + 1).padStart(2, "0")}`));
    await SupporterSchedule.create(more);
    const up = await S.listUpcomingSchedules("2026-12-05");
    assert.equal(up.length, 12);
    assert.deepEqual(up.map((d) => d.title), more.slice(0, 12).map((d) => d.title));
  });
  await test("유저 화면 한 벌 — { month, today, items, upcoming } · 공개 칸만", async () => {
    const v = await S.scheduleView("2026-11", new Date("2026-11-15T13:00:00Z")); // KST 11/15 22:00
    assert.equal(v.month, "2026-11");
    assert.equal(v.today, "2026-11-15");
    assert.equal(v.items.length, 6);
    assert.deepEqual(Object.keys(v.items[0]).sort(), ["end", "id", "kind", "memo", "start", "time", "title"]);
    assert.equal(typeof v.items[0].id, "string");
    assert.equal(v.upcoming.length, 12);
    assert.equal(v.upcoming[0].title, "H 긴");
    const adm = S.adminSchedule((await S.listMonthSchedules("2026-11"))[0]);
    assert.equal(adm.createdBy, "tester");
    assert.ok(adm.updatedAt instanceof Date);
  });
  await test("모델 — 종류 enum 밖은 저장 거절", async () => {
    await assert.rejects(SupporterSchedule.create(mk("x", "2026-11-01", "2026-11-01", "", "etc")));
  });

  // ───────── 제재 — 문구 · 진행 ─────────
  const T0 = new Date("2026-11-08T03:30:00+09:00");
  const H = 3600 * 1000, D = 24 * H;
  const at = (ms) => new Date(T0.getTime() + ms);
  const sx = (action, until, extra = {}) => ({ _id: "x", name: "무순", targetId: "", action, from: T0, until, reason: "홍보", ...extra });

  await test("제재 문구 · 진행 — 경고 · 추방은 기한 없이 「종료」", async () => {
    assert.equal(X.sanctionLabel(sx("warn", null)), "경고");
    assert.equal(X.sanctionStatus(sx("warn", null), at(H)), "off");
    assert.equal(X.sanctionLabel(sx("kick", null)), "추방");
    assert.equal(X.sanctionStatus(sx("kick", null), at(H)), "off");
  });
  await test("제재 문구 · 진행 — 타임아웃 6시간 · 3일 · 10분, 끝나기 전 on · 끝난 뒤 off", async () => {
    const t6 = sx("timeout", at(6 * H));
    assert.equal(X.sanctionLabel(t6), "타임아웃 6시간");
    assert.equal(X.sanctionStatus(t6, at(5 * H)), "on");
    assert.equal(X.sanctionStatus(t6, at(6 * H)), "off", "끝나는 시각 정각부터 종료");
    const t3 = sx("timeout", at(3 * D));
    assert.equal(X.sanctionLabel(t3), "타임아웃 3일");
    assert.equal(X.sanctionStatus(t3, at(2 * D)), "on");
    assert.equal(X.sanctionStatus(t3, at(4 * D)), "off");
    assert.equal(X.sanctionLabel(sx("timeout", at(10 * 60 * 1000))), "타임아웃 10분");
    assert.equal(X.sanctionLabel(sx("timeout", at(D))), "타임아웃 1일");
    assert.equal(X.sanctionLabel(sx("timeout", at(7 * D))), "타임아웃 7일");
    assert.equal(X.sanctionLabel(sx("timeout", at(23.5 * H))), "타임아웃 23시간", "하루 밑은 「24시간」으로 올리지 않는다");
    assert.equal(X.sanctionLabel(sx("timeout", at(1.5 * H))), "타임아웃 1시간", "90분은 「2시간」이 아니라 내림");
    assert.equal(X.sanctionLabel(sx("timeout", at(59.5 * 60 * 1000))), "타임아웃 59분");
  });
  await test("제재 문구 · 진행 — 차단: 기한 없으면 「차단」 늘 on, 기한 있으면 「차단 N일」", async () => {
    const forever = sx("ban", null);
    assert.equal(X.sanctionLabel(forever), "차단");
    assert.equal(X.sanctionStatus(forever, at(1000 * D)), "on");
    const week = sx("ban", at(7 * D));
    assert.equal(X.sanctionLabel(week), "차단 7일");
    assert.equal(X.sanctionStatus(week, at(D)), "on");
    assert.equal(X.sanctionStatus(week, at(8 * D)), "off");
  });

  // ───────── 제재 — 검증 ─────────
  const sb = { name: "무순", targetId: "123456789012345678", action: "timeout", from: "2026-11-08T03:30:00+09:00", until: "2026-11-11T03:30:00+09:00", reason: "허가 없는 홍보글", visible: true };
  const sErr = (input) => { const v = X.validateSanction(input); assert.equal(v.ok, false, JSON.stringify(input)); return v.error; };
  const sOk = (input) => { const v = X.validateSanction(input); assert.equal(v.ok, true, `${JSON.stringify(input)} → ${v.error}`); return v.value; };

  await test("제재 검증 — 기본 통과 · ISO(+09:00) · 오프셋 없는 글자도 KST", async () => {
    const v = sOk(sb);
    assert.equal(v.from.toISOString(), "2026-11-07T18:30:00.000Z");
    assert.equal(v.until.toISOString(), "2026-11-10T18:30:00.000Z");
    assert.equal(v.visible, true);
    assert.equal(sOk({ ...sb, from: "2026-11-08T03:30", until: "2026-11-11T03:30" }).from.toISOString(), "2026-11-07T18:30:00.000Z");
    assert.equal(sOk({ ...sb, action: "warn", from: "2026-11-05" }).from.toISOString(), "2026-11-04T15:00:00.000Z");
    assert.equal(sOk({ ...sb, visible: undefined }).visible, true, "공개 기본값 true");
    assert.equal(sOk({ ...sb, visible: false }).visible, false);
    sErr({ ...sb, visible: "yes" });
  });
  await test("제재 검증 — 이름 1~32자 · 사유 1~80자 · 조치 목록 · 시작 시각 필수", async () => {
    sOk({ ...sb, name: "가".repeat(32) });
    sErr({ ...sb, name: "가".repeat(33) });
    sErr({ ...sb, name: "  " });
    sOk({ ...sb, reason: "r".repeat(80) });
    sErr({ ...sb, reason: "r".repeat(81) });
    sErr({ ...sb, reason: "" });
    sErr({ ...sb, action: "mute" });
    sErr({ ...sb, from: "" });
    sErr({ ...sb, from: "어제" });
    sErr({ ...sb, from: "2026-02-30T00:00" });
    sErr({ ...sb, from: "2026-02-30T00:00:00+09:00" });
    sErr({ ...sb, from: "2026-11-08T24:00" });
    sErr({ ...sb, from: "Nov 8 2026" });
    sErr({ ...sb, from: "2026-11-08junk" });
    sErr({ ...sb, from: "2026-11-08 03:30" });
    sErr({ ...sb, from: "2026-11-08T03:30:00+09:00 foo" });
    sErr({ ...sb, from: "2026-11-08T03:30+0900" });
    assert.equal(sOk({ ...sb, from: "2026-11-08T03:30+09:00" }).from.toISOString(), "2026-11-07T18:30:00.000Z", "초 없는 오프셋 ISO 도 통과");
    assert.equal(sOk({ ...sb, from: "2026-11-07T18:30:00.000Z" }).from.toISOString(), "2026-11-07T18:30:00.000Z", "Z 로 끝나는 ISO 도 그대로");
  });
  await test("제재 검증 — 디스코드 ID 는 \"\" 또는 숫자 5~25자리", async () => {
    assert.equal(sOk({ ...sb, targetId: "" }).targetId, "");
    assert.equal(sOk({ ...sb, targetId: undefined }).targetId, "");
    assert.equal(sOk({ ...sb, targetId: " 12345 " }).targetId, "12345");
    for (const t of ["1234", "abc123456", "1".repeat(26), 123456789]) sErr({ ...sb, targetId: t });
  });
  await test("제재 검증 — 타임아웃은 끝 시각 필수 · 시작보다 뒤 · 366일까지", async () => {
    sErr({ ...sb, until: "" });
    sErr({ ...sb, until: null });
    sErr({ ...sb, until: sb.from });
    sErr({ ...sb, until: "2026-11-08T03:00:00+09:00" });
    sOk({ ...sb, until: new Date(new Date(sb.from).getTime() + 366 * D).toISOString() });
    sErr({ ...sb, until: new Date(new Date(sb.from).getTime() + 366 * D + 1000).toISOString() });
  });
  await test("제재 검증 — 차단은 끝 시각 선택(있으면 시작보다 뒤), 경고 · 추방은 끝 시각을 지운다", async () => {
    assert.equal(sOk({ ...sb, action: "ban", until: "" }).until, null);
    assert.equal(sOk({ ...sb, action: "ban", until: null }).until, null);
    assert.ok(sOk({ ...sb, action: "ban" }).until instanceof Date);
    sErr({ ...sb, action: "ban", until: "2026-11-01T00:00:00+09:00" });
    assert.equal(sOk({ ...sb, action: "warn" }).until, null);
    assert.equal(sOk({ ...sb, action: "kick" }).until, null);
  });
  await test("제재 수정 — 보낸 칸만 덮기(조치를 경고로 바꾸면 끝 시각이 빠진다)", async () => {
    const cur = { ...sOk(sb), _id: "x" };
    const v = X.mergeSanction(cur, { action: "warn" });
    assert.equal(v.ok, true, v.error);
    assert.equal(v.value.until, null);
    assert.equal(v.value.reason, sb.reason);
    assert.equal(X.mergeSanction({ ...cur, action: "ban", until: null }, { action: "timeout" }).ok, false, "차단 → 타임아웃인데 끝 시각이 없으면 거절");
  });
  await test("?limit= — 기본 50, 1~100 으로 자름", async () => {
    assert.equal(X.clampLimit(null), 50);
    assert.equal(X.clampLimit(""), 50);
    assert.equal(X.clampLimit("abc"), 50);
    assert.equal(X.clampLimit("10"), 10);
    assert.equal(X.clampLimit("0"), 1);
    assert.equal(X.clampLimit("500"), 100);
  });

  // ───────── 제재 — DB ─────────
  await test("제재 목록 — 공개만 · 시작 최신순 · 공개 모양과 사진", async () => {
    await SupporterSanction.deleteMany({});
    const now = new Date("2026-11-10T00:00:00+09:00");
    const rec = (name, action, from, until, extra = {}) => ({ name, targetId: "", action, from: new Date(from), until: until ? new Date(until) : null, reason: "사유", createdBy: "tester", ...extra });
    await SupporterSanction.create([
      rec("서냥", "timeout", "2026-10-04T11:39:00+09:00", "2026-10-07T11:39:00+09:00", { targetId: "987654321098765432" }),
      rec("무순", "timeout", "2026-11-08T03:30:00+09:00", "2026-11-11T03:30:00+09:00", { targetId: "123456789012345678", avatar: "https://cdn.discordapp.com/avatars/123456789012345678/abc.png?size=128" }),
      rec("닉네임123", "warn", "2026-11-05T00:00:00+09:00", null),
      rec("숨김", "ban", "2026-11-09T00:00:00+09:00", null, { visible: false }),
    ]);
    const pub = (await X.listSanctions({ visibleOnly: true, limit: 50 })).map((d) => X.publicSanction(d, now));
    assert.deepEqual(pub.map((p) => p.name), ["무순", "닉네임123", "서냥"]);
    assert.deepEqual(Object.keys(pub[0]).sort(), ["action", "avatar", "from", "id", "label", "name", "reason", "status", "targetId", "until"]);
    assert.deepEqual(pub.map((p) => [p.label, p.status]), [["타임아웃 3일", "on"], ["경고", "off"], ["타임아웃 3일", "off"]]);
    assert.equal(pub[0].from, "2026-11-07T18:30:00.000Z");
    assert.equal(pub[1].until, null);
    assert.equal(pub[0].avatar, "https://cdn.discordapp.com/avatars/123456789012345678/abc.png?size=128", "저장한 사진이 먼저");
    assert.equal(pub[2].avatar, defaultAvatar("987654321098765432"), "사진이 없으면 기본 사진");
    assert.equal(pub[1].avatar, "", "디스코드 ID 가 없으면 빈 글자");

    const all = (await X.listSanctions({ limit: 0 })).map((d) => X.adminSanction(d, now));
    assert.deepEqual(all.map((p) => p.name), ["숨김", "무순", "닉네임123", "서냥"]);
    assert.deepEqual(all.map((p) => p.visible), [false, true, true, true]);
    assert.deepEqual([all[0].label, all[0].status], ["차단", "on"]);
    assert.equal(all[0].createdBy, "tester");
    assert.equal((await X.listSanctions({ visibleOnly: true, limit: 2 })).length, 2);
  });
  await test("사진 확인 — 디스코드 설정이 없으면 null(예전 값 유지), ID 가 없으면 \"\"", async () => {
    assert.equal(await X.resolveAvatar(""), "");
    assert.equal(await X.resolveAvatar("123456789012345678"), null);
  });
  await test("사진 확인 — 멤버 확인이 「unknown」(5xx · 429)이면 계정 조회를 하지 않고 null, 「absent」일 때만 계정 사진", async () => {
    // fetch 를 가짜로 바꿔 밖으로 나가지 않는다(가짜 토큰 · 서버 ID)
    const realFetch = globalThis.fetch;
    const calls = [];
    let memberStatus = 500;
    globalThis.fetch = async (url) => {
      calls.push(String(url));
      if (String(url).includes("/members/")) {
        if (memberStatus === 429) return new Response(JSON.stringify({ retry_after: 1 }), { status: 429 });
        return new Response("{}", { status: memberStatus });
      }
      return new Response(JSON.stringify({ id: "x", avatar: "acc" }), { status: 200 });
    };
    process.env.DISCORD_GUILD_ID = "111111111111111111";
    process.env.DISCORD_BOT_TOKEN = "fake-token";
    try {
      memberStatus = 500;
      assert.equal(await X.resolveAvatar("222222222222222221"), null);
      assert.equal(calls.filter((u) => u.includes("/users/")).length, 0, "5xx 뒤 /users 조회 없음");
      memberStatus = 404;
      assert.equal(await X.resolveAvatar("222222222222222222"), "https://cdn.discordapp.com/avatars/222222222222222222/acc.png?size=128");
      assert.equal(calls.filter((u) => u.includes("/users/")).length, 1, "나간 사람만 /users 조회");
      memberStatus = 429;
      calls.length = 0;
      assert.equal(await X.resolveAvatar("222222222222222223"), null);
      assert.equal(await X.resolveAvatar("222222222222222224"), null, "429 대기 중에도 null");
      assert.equal(calls.filter((u) => u.includes("/users/")).length, 0, "429 대기 중 /users 조회 없음");
      assert.equal(calls.filter((u) => u.includes("/members/")).length, 1, "대기 중엔 멤버 조회도 다시 안 함");
    } finally {
      globalThis.fetch = realFetch;
      delete process.env.DISCORD_GUILD_ID;
      delete process.env.DISCORD_BOT_TOKEN;
    }
  });
  await test("모델 — 조치 enum 밖 · 시작 시각 없음은 저장 거절", async () => {
    await assert.rejects(SupporterSanction.create({ name: "x", action: "mute", from: new Date(), reason: "r" }));
    await assert.rejects(SupporterSanction.create({ name: "x", action: "warn", reason: "r" }));
  });
} finally {
  if (onTestDb()) {
    await conn.db.dropDatabase();
    const left = await mongoose.connection.client.db().admin().listDatabases({ nameOnly: true }).then((r) => r.databases.some((d) => d.name === TEST_DB)).catch(() => null);
    console.log(`시험용 DB 지움 — 남음: ${left}`);
  }
  await mongoose.disconnect().catch(() => {});
}
console.log(`\n통과 ${pass} · 실패 ${fails.length}`);
process.exit(fails.length ? 1 : 0);
