// 📌 운영팀 알림(관리 › 알림 발송) — 종류 · 글자 한도 · 걸리는 시간 · 단추로 열 화면. 화면과 서버가 같이 쓴다(DB 모델을 부르지 않는다).
export const NOTICE_TYPES = ["안내", "축하", "일반", "경고", "제재"];
export const NOTICE_COLOR = { 안내: "text-[#1f6fb2]", 축하: "text-[#0a7d4b]", 일반: "text-[#5a5a5a]", 경고: "text-[#9a6a00]", 제재: "text-[#d01634]" };
// 경고 · 제재는 DM 에 본문을 싣지 않는다 — 「새 알림」 안내만 가고 내용은 사이트 알림함에서
export const isWarnType = (t) => t === "경고" || t === "제재";

export const NOTICE_KEY = "notice"; // 단체 발송(models/DmBlast) 이름 — 봇 features/dmBlast.js 와 같은 글자
export const TITLE_MAX = 100;
export const CONTENT_MAX = 3500; // 디스코드 임베드 본문 한도(4096) 안
export const LABEL_MAX = 30;
export const PEOPLE_MAX = 1000;

// 봇은 20초마다 10명, 한 통씩 1.5초 간격 — 한 사람에 4초쯤
export const etaMin = (n) => Math.max(1, Math.round((Math.max(0, Number(n) || 0) * 4.1) / 60));

// 단추로 여는 사이트 화면 — 이벤트는 공개 중인 것만(sessions: lib/levelSessions 세션 목록) 뒤에 붙는다
const SCREENS = [
  ["/level", "내 대시보드"],
  ["/level?tab=pass", "시즌 패스"],
  ["/level?tab=rank", "랭킹"],
  ["/arctic", "스토어"],
  ["/arctic/inventory", "인벤토리"],
  ["/profile/coupons", "쿠폰함"],
  ["/event", "이벤트 목록"],
  ["/notice", "공지"],
  ["/tournament", "대회"],
  ["/supporters", "서포터즈"],
  ["/profile/inquiry", "1:1 문의"],
  ["/profile/recruit", "구인 지원 내역"],
];
const EVENT_SCREENS = {
  eventPass: [["pass", "이벤트 패스"]],
  goedam: [["goedam", "괴담회 추첨"], ["group", "게임 그룹 지원"]],
  coin: [["xs", "크리스마스 상점"], ["xq", "산타의 리스트"], ["xb", "산타 주머니"]],
  invite: [["invite", "친구 초대"]],
};
export function screensOf(sessions = [], today = "") {
  const list = SCREENS.map(([url, label]) => ({ url, label }));
  for (const s of Array.isArray(sessions) ? sessions : []) {
    if (s?.kind !== "event" || !s.published || (s.start && s.start > today) || (s.end && s.end < today)) continue;
    for (const p of s.parts || []) {
      for (const [key, label] of EVENT_SCREENS[p?.type] || []) {
        const url = `/level?event=${key}`;
        if (!list.some((x) => x.url === url)) list.push({ url, label });
      }
    }
  }
  return list;
}

// 사이트 안 경로만(다른 곳으로 보내지 않는다). 본 사이트 주소를 붙여 넣으면 경로만 남긴다
export function sitePathOf(v, origin = "https://www.premiumigloo.com") {
  const s = String(v ?? "").trim();
  if (!s || /[\s\\<>"]/.test(s)) return "";
  if (s.startsWith("/")) return s.startsWith("//") ? "" : s.slice(0, 300);
  try {
    const u = new URL(s);
    return u.origin === new URL(origin).origin ? `${u.pathname}${u.search}${u.hash}`.slice(0, 300) : "";
  } catch {
    return "";
  }
}
// { label, url } — 글자나 주소가 비면 단추 없음(null)
export function cleanLink(raw) {
  const label = String(raw?.label ?? "").replace(/\s+/g, " ").trim().slice(0, LABEL_MAX);
  const url = sitePathOf(raw?.url);
  return label && url ? { label, url } : null;
}
