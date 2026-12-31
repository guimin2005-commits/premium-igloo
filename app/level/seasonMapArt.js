// 📌 「시즌」 진행 지도 그림 — 2027-01-01 시즌 3 판(운영자 "이거도 바꿔 ; 시즌3에 맞게"). 시즌 2 하늘 군도 도트는 걷었다(git 에 있음).
//    시즌 배너(public/banners/season3-pass-pc.png) 결: 별 뜬 밤바다 · 노을 능선 · 달마다 가려지는 해 · 시즌 종료의 개기일식. 내 자리는 항해의 우주선(public/explore/ship.png).
//    그림은 .claude/mockups/season-map-s3/gen.mjs 가 public/season/s3 에 만든다(고칠 땐 거기서 다시). 새 시즌이 오면 그 시즌 그림으로 바꾼다
const DIR = "/season/s3/";

// 배경 — 한 칸 3px(1620 × 279), 바다가 아래에 붙는다
export const MAP_BG = { backgroundImage: `url(${DIR}sky.png)`, backgroundSize: "1620px 279px", backgroundPosition: "center bottom", backgroundRepeat: "repeat-x" };

// 해 — k 0(막 가려지기 시작) ~ 5(실눈썹), on 지나온 달
export const sunOf = (k, on) => ({ n: `sun-${k}${on ? "" : "-off"}`, w: 25, h: 25 });

// 그림 하나 — scale: 한 칸 픽셀 수, center: 부모(0 × 0 칸)의 한가운데에, foot: 바닥 가운데에
export function Pix({ n, w, h, scale = 2, center = false, foot = false }) {
  const W = w * scale, H = h * scale;
  // eslint-disable-next-line @next/next/no-img-element
  return <img src={`${DIR}${n}.png`} alt="" width={W} height={H} draggable={false} className={`block max-w-none [image-rendering:pixelated] ${center || foot ? "absolute" : ""}`} style={{ width: W, height: H, ...(center ? { left: -Math.round(W / 2), top: -Math.round(H / 2) } : foot ? { left: -Math.round(W / 2), bottom: 0 } : null) }} />;
}

// 우주선 — 항해 그림(16방향 × 4줄, 한 칸 40)의 오른쪽 보기 · 불꽃 줄
export function Ship({ small = false }) {
  const u = small ? 40 : 80;
  return <i aria-hidden className={`block [image-rendering:pixelated] ${small ? "" : "absolute"}`} style={{ width: u, height: u, ...(small ? null : { left: -u / 2, top: -u / 2 }), backgroundImage: "url(/explore/ship.png)", backgroundSize: `${u * 16}px ${u * 4}px`, backgroundPosition: `0 ${-u * 2}px` }}></i>;
}
