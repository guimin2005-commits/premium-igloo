// 📌 시즌 배너 — 시즌 번호 → 그림 주소(public). 2026-12-05 운영자 "세션에 넣어"
//    시즌 패스 창 머리(pc) · 시즌 화면 간판(pc · m) · 관리 세션 › 시즌 방 「배너」(app/admin/season-banner)가 이 표 하나를 읽는다.
//    새 시즌 배너를 만들면 여기 한 줄. 그림이 없는 시즌은 예전 머리(글자 간판)
//    pc 2400×600(제목은 위 8~53% 안 — app/level/page.js .pass-art 잘림 기준) · m 1080×720 · notice 공지 대문 16:7 1600×700 · discord 디코 서버 배너 960×540
//    tone 지난 시즌 창(app/level/PastSeason.js) 판 색 — bg 는 배너 끝에 이어지는 색, pc · m 은 배너를 위에서 얼마까지 보일지(끝 줄 색이 다르면 자른다)
//    ⚠ 화면에서도 부르는 파일이라 DB · 서버 모듈을 부르지 않는다
export const SEASON_BANNERS = {
  2: { pc: "/banners/season2-pass-pc.png", m: "/banners/season2-pass-mobile.png", tone: { bg: "#fff3ef", ink: "#1b1230", sub: "#77657f", pc: 0.93, m: 0.958 } },
  3: { pc: "/banners/season3-pass-pc.png", m: "/banners/season3-pass-mobile.png", notice: "/notices/season3.png", discord: "/banners/season3-discord.png", tone: { bg: "#0a0a12", ink: "#f5f3f8", sub: "#9a93a6", pc: 1, m: 1 } },
};
export const seasonBanner = (n) => SEASON_BANNERS[Math.floor(Number(n) || 0)] || null;

// 관리 화면 줄 차례 — 칸 이름 · 크기
export const SEASON_BANNER_SLOTS = [
  { k: "pc", label: "PC", where: "시즌 패스 창 머리, 시즌 화면 간판", w: 2400, h: 600 },
  { k: "m", label: "폰", where: "시즌 화면 간판", w: 1080, h: 720 },
  { k: "notice", label: "공지", where: "공지 대문 16:7", w: 1600, h: 700 },
  { k: "discord", label: "디코", where: "디스코드 서버 배너", w: 960, h: 540 },
];
