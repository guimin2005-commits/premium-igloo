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
  const { default: Sanction } = await import("../models/Sanction.js");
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
  // ───────── 저절로 뜨는 일정 · 관리 화면 한 벌 (2026-12-24) ─────────
  const { default: BotSetting } = await import("../models/BotSetting.js");
  const { default: LevelSession } = await import("../models/LevelSession.js");
  const { default: XpBoost } = await import("../models/XpBoost.js");
  const A = await import("../lib/adminSchedule.js");
  const hot = (id, on, from, until, time = null) => ({ id, name: `핫 ${id}`, on, from: from && new Date(`${from}T00:00:00+09:00`).toISOString(), until: until && new Date(`${until}T00:00:00+09:00`).toISOString(), weekdayMult: 1.5, weekendMult: 2.5, time });
  const now = new Date("2026-12-24T03:00:00Z");
  await test("저절로 뜨는 일정 — 켜 둔 핫타임(기간 있음) · 공개한 이벤트(끝 있음)만, 감춘 일정은 빠진다", async () => {
    await SupporterSchedule.deleteMany({});
    await SupporterSchedule.create([
      { ...mk("겨울 핫타임", "2026-12-07", "2026-12-17", "", "hot"), hidden: true },
      { ...mk("크리스마스 이벤트", "2026-12-20", "2027-01-03"), hidden: true },
      mk("대회", "2026-12-26", "2026-12-26", "", "srv"),
    ]);
    // 끝 시각은 다음 날 0시 — 12/18 0시면 마지막 날은 12/17
    await BotSetting.create({ key: "main", hotTimes: [hot("a", true, "2026-12-07", "2026-12-18", { from: "18:00", to: "24:00" }), hot("b", false, "2026-12-20", "2026-12-22"), hot("c", true, null, null)] });
    await LevelSession.create([
      { key: "holy-night", kind: "event", title: "홀리 나이트", start: "2026-12-20", end: "2027-01-04", published: true, parts: [{ type: "coin" }] },
      { key: "secret", kind: "event", title: "비공개", start: "2026-12-10", end: "2026-12-12", published: false },
    ]);
    const v = await S.scheduleView("2026-12", now);
    assert.deepEqual(v.items.map((e) => [e.id.split(":")[0].length > 10 ? "note" : e.id, e.title, e.kind, e.start, e.end, e.time]), [
      ["hot:a", "핫 a", "hot", "2026-12-07", "2026-12-17", "18:00 ~ 24:00"],
      ["room:holy-night", "홀리 나이트", "ev", "2026-12-20", "2027-01-04", ""],
      ["note", "대회", "srv", "2026-12-26", "2026-12-26", ""],
    ]);
    assert.deepEqual(v.upcoming.map((e) => e.title), ["홀리 나이트", "대회"], "끝난 핫타임은 예정에 없다");
    assert.deepEqual((await S.scheduleView("2027-01", now)).items.map((e) => e.title), ["홀리 나이트"], "달을 넘어가는 이벤트는 다음 달에도");
    assert.deepEqual((await S.scheduleView("2026-11", now)).items, []);
  });
  await test("저절로 뜨는 것까지 합쳐도 예정은 최대 12개 · 가까운 순", async () => {
    await SupporterSchedule.create(Array.from({ length: 14 }, (_, i) => mk(`N${i}`, `2027-02-${String(i + 1).padStart(2, "0")}`, `2027-02-${String(i + 1).padStart(2, "0")}`)));
    const { upcoming } = await S.scheduleView("2026-12", now);
    assert.equal(upcoming.length, 12);
    assert.deepEqual(upcoming.slice(0, 3).map((e) => e.title), ["홀리 나이트", "대회", "N0"]);
  });
  await test("관리 일정 한 벌 — 네 곳을 한 모양으로, 시작일 없는 시즌은 빼고 감춘 일정도 뺀다", async () => {
    await SupporterSchedule.deleteMany({ title: /^N/ });
    await XpBoost.create({ name: "주말 부스트", boostXp: 500, startAt: new Date("2026-12-25T18:00:00+09:00"), endAt: new Date("2026-12-28T00:00:00+09:00"), targetRoleName: "부스터" });
    const v = await A.adminScheduleView(now);
    assert.equal(v.today, "2026-12-24");
    const by = Object.fromEntries(v.items.map((i) => [i.src === "note" ? i.title : i.src === "boost" ? "boost" : i.id, i]));
    assert.deepEqual([by["room:season-3"]?.kind, by["room:season-3"]?.start, by["room:season-3"]?.end], ["season", "2027-01-01", "2027-06-30"]);
    assert.ok(!by["크리스마스 이벤트"] && !by["겨울 핫타임"]);
    const pick = (i) => [i.kind, i.start, i.end, i.time, i.on, i.calendar];
    assert.deepEqual(pick(by["room:season-2"]), ["season", "2026-10-01", "2026-12-31", "", true, false]);
    assert.deepEqual(pick(by["room:invite"]), ["ev", "2026-10-26", "", "", true, false]);
    assert.deepEqual(pick(by["room:holy-night"]), ["ev", "2026-12-20", "2027-01-04", "", true, true]);
    assert.deepEqual(pick(by["room:secret"]), ["ev", "2026-12-10", "2026-12-12", "", false, false]);
    assert.deepEqual(pick(by["hot:a"]), ["hot", "2026-12-07", "2026-12-17", "18:00 ~ 24:00", true, true]);
    assert.deepEqual(pick(by["hot:b"]), ["hot", "2026-12-20", "2026-12-21", "", false, false]);
    assert.deepEqual(pick(by["hot:c"]), ["hot", "", "", "", true, false]);
    assert.deepEqual(by["hot:a"].hot, { id: "a", name: "핫 a", on: true, from: "2026-12-07", until: "2026-12-17", weekdayMult: 1.5, weekendMult: 2.5, time: { from: "18:00", to: "24:00" } });
    assert.deepEqual(pick(by.boost), ["boost", "2026-12-25", "2026-12-27", "", true, false], "0시에 끝나면 전날까지");
    assert.equal(by.boost.boost.targetRoleName, "부스터");
    assert.deepEqual(pick(by["대회"]), ["srv", "2026-12-26", "2026-12-26", "", true, true]);
    assert.equal(by["대회"].note.createdBy, "tester");
    assert.match(by["room:holy-night"].room.href, /event-coin\?session=holy-night/);
  });
  await test("모델 — 종류 enum 밖은 저장 거절", async () => {
    await assert.rejects(SupporterSchedule.create(mk("x", "2026-11-01", "2026-11-01", "", "etc")));
  });

  // ───────── 제재 — 문구 · 진행 ─────────
  const T0 = new Date("2026-11-08T03:30:00+09:00");
  const H = 3600 * 1000, D = 24 * H;
  const at = (ms) => new Date(T0.getTime() + ms);
  const sx = (kind, until, extra = {}) => ({ _id: "x", name: "무순", userId: "", kind, from: T0, until, reason: "홍보", ...extra });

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
  await test("제재 문구 · 진행 — 차단은 풀 때까지 on, 해제하면 off", async () => {
    const forever = sx("ban", null);
    assert.equal(X.sanctionLabel(forever), "차단");
    assert.equal(X.sanctionStatus(forever, at(1000 * D)), "on");
    assert.equal(X.sanctionStatus(sx("ban", null, { liftedAt: at(D) }), at(2 * D)), "off");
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
    await Sanction.deleteMany({});
    const now = new Date("2026-11-10T00:00:00+09:00");
    const rec = (name, kind, from, until, extra = {}) => ({ name, userId: "111111111111111111", kind, from: new Date(from), until: until ? new Date(until) : null, reason: "사유\n둘째 줄", by: "tester", visible: true, ...extra });
    await Sanction.create([
      rec("서냥", "timeout", "2026-10-04T11:39:00+09:00", "2026-10-07T11:39:00+09:00", { userId: "987654321098765432" }),
      rec("무순", "timeout", "2026-11-08T03:30:00+09:00", "2026-11-11T03:30:00+09:00", { userId: "123456789012345678", avatar: "https://cdn.discordapp.com/avatars/123456789012345678/abc.png?size=128" }),
      rec("닉네임123", "warn", "2026-11-05T00:00:00+09:00", null),
      rec("숨김", "ban", "2026-11-09T00:00:00+09:00", null, { visible: false }),
    ]);
    const pub = await X.listSanctions({ limit: 50, now });
    assert.deepEqual(pub.map((p) => p.name), ["무순", "닉네임123", "서냥"]);
    assert.deepEqual(Object.keys(pub[0]).sort(), ["action", "avatar", "from", "id", "label", "name", "reason", "status", "targetId", "until"]);
    assert.deepEqual(pub.map((p) => [p.label, p.status]), [["타임아웃 3일", "on"], ["경고", "off"], ["타임아웃 3일", "off"]]);
    assert.equal(pub[0].from, "2026-11-07T18:30:00.000Z");
    assert.equal(pub[0].reason, "사유", "첫 줄만");
    assert.equal(pub[1].until, null);
    assert.equal(pub[0].avatar, "https://cdn.discordapp.com/avatars/123456789012345678/abc.png?size=128", "저장한 사진이 먼저");
    assert.equal(pub[2].avatar, defaultAvatar("987654321098765432"), "사진이 없으면 기본 사진");
    assert.equal((await X.listSanctions({ limit: 2, now })).length, 2);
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
    await assert.rejects(Sanction.create({ userId: "1", name: "x", kind: "mute", from: new Date(), reason: "r" }));
    await assert.rejects(Sanction.create({ userId: "1", name: "x", kind: "warn", reason: "r" }));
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
