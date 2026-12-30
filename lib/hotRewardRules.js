// 📌 핫타임 참여 보상 — 하루에 음성으로 참여한 시간(분)마다 빙옥 · 연료. 2026-12-31 운영자
//    "새해 핫타임으로 XP 2배 · 빙옥과 연료도 · 일주일" → "이 날 핫타임을 몇 시간 참여하면 이러한 보상을" → "이대로 만들어" → "너무 적긴한뎅 (보상 양이)" 로 두 배
//    → "그리고 빙옥은 많이 얻게 해" 로 빙옥 2 · 4 → 5 · 10(하루 15, 이레 105)
//    키 = 핫타임 일정 id(BotSetting.hotTimes[].id). 일정에 이 id 가 없으면 보상도 없다. 숫자는 여기만 고치면 화면 · 지급이 같이 바뀐다
//    세는 것 = XP 를 받은 음성 시간(XpLog.sec), 날짜는 KST. 끝난 뒤 graceDays 동안 더 받을 수 있다. 모델을 가져오지 않는다(화면도 쓴다)
export const HOT_REWARDS = {
  "newyear-2027": {
    graceDays: 1,
    steps: [
      { min: 30, kind: "fuel", amount: 2 },
      { min: 60, kind: "point", amount: 5 },
      { min: 120, kind: "fuel", amount: 4 },
      { min: 180, kind: "point", amount: 10 },
    ],
  },
};
export const hotRewardOf = (entry) => (entry && Object.hasOwn(HOT_REWARDS, entry.id) ? HOT_REWARDS[entry.id] : null);
export const hotClaimUntil = (entry) => entry.until + (hotRewardOf(entry)?.graceDays || 0) * 864e5;
// 120 → "2시간", 90 → "1시간 30분"
export const hotMinText = (m) => {
  const n = Math.max(0, Math.floor(Number(m) || 0)), h = Math.floor(n / 60), r = n % 60;
  return h && r ? `${h}시간 ${r}분` : h ? `${h}시간` : `${r}분`;
};
