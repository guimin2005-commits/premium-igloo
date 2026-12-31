import { normalizeEffects } from "@/lib/itemEffects";
import { kstToday } from "@/lib/birth";

// 📌 아이템 능력이 지금 얼마나 찼는지(2026-12-26 운영자 "내 아이템 능력 사용치가 페이지에 안 나와있어서 불편함") — 인벤토리 상세의 [이름, 값] 줄.
//    봇이 이미 적는 칸만 읽는다: 하루 1번 받음 effectDaily["아이템:효과"] · 오늘 음성 분 voiceTodayMin · 이어서 머문 초 voiceStay · 바구니에 쌓인 초 voiceCandySec · 누적 출석 attendCount
//    요일 · 시간대가 정해진 효과는 오늘 되는지까지 말할 수 없어 줄을 내지 않는다
export const ITEM_USE_FIELDS = { effectDaily: 1, voiceTodayMin: 1, voiceTodayDate: 1, voiceStay: 1, voiceCandySec: 1, attendCount: 1 };
const STAY_MS = 10 * 60 * 1000; // 봇이 머문 초를 이어 가는 시간(bot features/voiceTime STAY_STALE_MS)과 같다
const n = (v) => Math.max(0, Number(v) || 0);
export function itemUseRows(item, xp, now = Date.now()) {
  if (!item || !xp) return [];
  const today = kstToday(now), rows = [];
  const got = (e) => xp.effectDaily?.[`${item._id}:${e.id}`.replace(/[.$]/g, "_")] === today;
  for (const e of normalizeEffects(item.effects)) {
    if (e.days?.length || e.hourFrom != null) continue;
    if (e.on === "voiceDaily") {
      const min = xp.voiceTodayDate === today ? Math.floor(n(xp.voiceTodayMin)) : 0;
      rows.push(["오늘 음성", got(e) ? "획득 완료" : `${Math.min(min, e.minMinutes)} / ${e.minMinutes}분`]);
    } else if (e.on === "firstChat") rows.push(["오늘 첫 채팅", got(e) ? "획득 완료" : "획득 전"]);
    else if (e.on === "voiceStay") {
      const on = xp.voiceStay?.at && now - new Date(xp.voiceStay.at).getTime() < STAY_MS;
      const pct = on ? Math.min(e.maxPct, Math.floor(n(xp.voiceStay.sec) / 60 / e.minMinutes) * e.amount) : 0;
      rows.push(["지금 적용", `+${pct}%`]);
    } else if (e.on === "voiceCandy") rows.push(["다음 보상", `음성 ${Math.max(1, Math.ceil(e.minMinutes - n(xp.voiceCandySec) / 60))}분 후`]);
    else if (e.on === "attendEvery") rows.push(["다음 보상", `출석 ${e.everyN - (n(xp.attendCount) % e.everyN)}번 후`]);
  }
  return rows;
}
