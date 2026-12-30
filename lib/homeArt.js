// 📌 홈 첫 화면 그림 — 시즌 번호 → 큰 그림(배너 첫 장들) · 미니 배너 그림. 2026-12-26 운영자 「배너를 메인 + 미니 배너 도입」 · 「큰 그림도 좋긴 했는데 → 일단 넣어봐」
//    시즌이 바뀌면(lib/season) 저절로 그 시즌 줄로 넘어간다. 새 시즌은 여기 한 줄. 줄이 없는 시즌은 바로 앞 시즌 그림을 쓴다.
//    · hero 는 16:7(가운데 위아래 67% 안에 주인공) — 화면 폭에 따라 위아래 · 양옆이 잘린다. m 은 폰(16:10) 따로 있을 때만, pos 는 자를 때 남길 자리
//    · 원본 .claude/mockups/home-revamp-1225/homeart.mjs → public/home
const ART = {
  2: {
    hero: [{ key: "s2-sky", title: "A new world", src: "/home/s2-sky.webp", m: "/home/s2-sky-m.webp", href: "/level", pos: "50% 100%" }],
    level: "/home/mini-s2-level.webp", arctic: "/home/mini-s2-arctic.webp", cup: "/home/mini-s2-cup.webp",
  },
  3: {
    hero: [
      { key: "s3-whale", title: "여명의 운해", src: "/home/s3-whale.webp", href: "/arctic?type=season", pos: "50% 42%" },
      { key: "s3-totality", title: "시즌 3 TOTALITY", src: "/notices/season3.png", href: "/level", pos: "50% 18%" },
    ],
    level: "/home/mini-s3-level.webp", arctic: "/home/mini-s3-arctic.webp", cup: "/home/mini-s3-cup.webp",
  },
};
export const homeArt = (season) => {
  const n = Math.floor(Number(season) || 0);
  for (let k = n; k > 0; k--) if (ART[k]) return ART[k];
  return ART[2];
};

// 「이벤트」 미니 배너 — 크리스마스 이벤트가 끝나면(1월 4일 0시) 평소 그림으로
const XMAS_END = Date.parse("2027-01-04T00:00:00+09:00");
export const homeEventArt = (now) => (now < XMAS_END ? "/home/mini-xmas.webp" : "/home/mini-event.webp");
