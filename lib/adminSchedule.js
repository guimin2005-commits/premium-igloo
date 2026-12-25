// 📌 관리 › 운영 › 일정(app/admin/schedule) — 핫타임 · 부스트 · 시즌/이벤트 · 손으로 적은 일정을 한 모양으로 읽는다. 읽기만 한다.
//    저장은 각각의 API 그대로: 핫타임 /api/admin/hot-times · 부스트 /api/xp-boost · 손으로 적은 것 /api/admin/supporters/schedule · 시즌/이벤트는 그 화면에서
//    ⚠️ 서버 전용(모델을 import 한다). 시험: scripts/test-supporter-schedule-db.mjs
import BotSetting from "@/models/BotSetting";
import XpBoost from "@/models/XpBoost";
import SupporterSchedule from "@/models/SupporterSchedule";
import { hotDayOf, hotTimeEntries } from "@/lib/hotTime";
import { partsLabel, roomHref } from "@/lib/levelSessions";
import { loadSessions } from "@/lib/levelSessionStore";
import { adminSchedule, autoOfHot, autoOfRoom, hotTimeText, todayKST } from "@/lib/supporterSchedule";

// 핫타임 한 줄의 화면 모양 — 기간은 KST 날짜 글자(없으면 "")
export const hotView = (e) => ({
  id: e.id,
  name: e.name,
  on: e.on,
  from: hotDayOf(e.from),
  until: hotDayOf(e.until, true),
  weekdayMult: e.weekdayMult,
  weekendMult: e.weekendMult,
  time: e.time,
});

const boostView = (b) => ({
  id: String(b._id),
  name: b.name || "부스트",
  boostXp: Number(b.boostXp) || 0,
  startAt: new Date(b.startAt).toISOString(),
  endAt: new Date(b.endAt).toISOString(),
  targetRoleId: b.targetRoleId || "",
  targetRoleName: b.targetRoleName || "",
  targetChannelId: b.targetChannelId || "",
  targetChannelName: b.targetChannelName || "",
  targetChannelType: b.targetChannelType || "",
});

// → { today, items } — 한 줄 = { id, src, kind, title, start, end, time, on, calendar, + 원래 값(hot · boost · note · room) }
//    kind: season · ev · hot · boost · srv · sup — on: 핫타임 사용 · 이벤트 공개 — calendar: 서포터즈 달력에 보이는가
//    시작하는 날이 없는 시즌/이벤트는 빼고(그 화면에만), 기간 없는 핫타임은 둔다(여기서만 고칠 수 있다)
export async function adminScheduleView(now = new Date()) {
  const [setting, boosts, rooms, notes] = await Promise.all([
    BotSetting.findOne({ key: "main" }).lean(),
    XpBoost.find({}).lean(),
    loadSessions(),
    SupporterSchedule.find({ hidden: { $ne: true } }).lean(),
  ]);
  const items = [];
  for (const s of rooms) {
    if (!s.start) continue;
    const season = s.kind === "season";
    items.push({
      id: `room:${s.key}`, src: "room", kind: season ? "season" : "ev", title: s.title, start: s.start, end: s.end || "", time: "", on: season || !!s.published, calendar: !!autoOfRoom(s),
      room: { href: roomHref(s), parts: partsLabel(s), season: season ? s.season : 0 },
    });
  }
  for (const e of hotTimeEntries(setting)) {
    const hot = hotView(e);
    items.push({ id: `hot:${e.id}`, src: "hot", kind: "hot", title: e.name || "핫타임", start: hot.from, end: hot.until, time: hotTimeText(e.time), on: e.on, calendar: !!autoOfHot(e), hot });
  }
  for (const b of boosts) {
    items.push({ id: `boost:${b._id}`, src: "boost", kind: "boost", title: b.name || "부스트", start: hotDayOf(b.startAt), end: hotDayOf(b.endAt, true), time: "", on: true, calendar: false, boost: boostView(b) });
  }
  for (const d of notes) {
    const note = adminSchedule(d);
    items.push({ id: `note:${note.id}`, src: "note", kind: note.kind, title: note.title, start: note.start, end: note.end, time: note.time, on: true, calendar: true, note });
  }
  return { today: todayKST(now), items };
}
