import type { NextConfig } from "next";

/* 📌 SHOW_WIP — 본 사이트에 아직 안 여는 기능(lib/wip.js 펫 · 업적 · 시즌 3 항해)을 보일지. 빌드할 때 정해져 화면 · 서버 코드에 박힌다.
   이 PC 빌드(테스트 사이트 — NEXTAUTH_URL 이 localhost)만 "1". Vercel 빌드(본 사이트 · 미리보기)는 늘 "0".
   LIVE_CHECK=1 로 빌드하면 이 PC 빌드도 본 사이트처럼 숨긴다(숨김 확인용) */
const localBuild =
  !process.env.VERCEL && !process.env.VERCEL_ENV && /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?(\/|$)/.test(process.env.NEXTAUTH_URL || "");
const showWip = localBuild && process.env.LIVE_CHECK !== "1";

const nextConfig: NextConfig = {
  env: { SHOW_WIP: showWip ? "1" : "0" },
  /* 숨김 확인용 빌드를 테스트 사이트 묶음(.next)과 따로 두는 자리 — 평소엔 비워 둔다 */
  ...(process.env.NEXT_DIST_DIR ? { distDir: process.env.NEXT_DIST_DIR } : {}),
  async redirects() {
    return [
      /* 📌 이용수칙(/rlues) 은 없앴다.
         내용이 서버 이용약관 제3·4조와 겹쳐 두 벌로 관리되고 있었고, 규칙이 어긋나면
         제재 근거로 쓸 수 없다. 주소를 눌러 들어오던 사람이 404 를 보지 않게 넘겨준다. */
      { source: "/rlues", destination: "/policy", permanent: true },
      { source: "/rules", destination: "/policy", permanent: true },

      /* 📌 ARCTIC 은 제 주소 /arctic 에 산다(이동 규칙 2, 3차). 한때 SYSTEM:LEVEL 의 탭(/level?tab=arctic)이었고
         그 뒤 잠깐 /shop 이었으므로 둘 다 /arctic 으로 넘긴다 (DB 에 남은 배너 링크·공유 링크).
         permanent:false — 브라우저가 영구 캐시하면 나중에 되돌릴 수 없다. */
      { source: "/level", has: [{ type: "query", key: "tab", value: "arctic" }], destination: "/arctic", permanent: false },
      /* 📌 프로필은 /profile 한 곳뿐이다. /shop/me 는 주문·장바구니·찜만 있는 부분집합이었다. */
      { source: "/shop/me", destination: "/profile?from=arctic", permanent: false },
      { source: "/shop", destination: "/arctic", permanent: false },
      { source: "/shop/:path*", destination: "/arctic/:path*", permanent: false },
      /* 📌 친구 초대 이벤트(/invite)는 내렸다 — 화면의 누적 보상(역할 · 포인트)이 실제 지급과 연동돼 있지 않았다.
         리뉴얼 전까지 들어오던 링크는 이벤트 목록으로 보낸다. 서버 쪽(app/api/referral · models/Referral)은 기록 보존용으로 남겨 둔다. */
      { source: "/invite", destination: "/event", permanent: false },
      /* 📌 관리 › 이상 활동은 2026-10-17 제재 · 잠수의 「이상 활동」 탭으로 합쳤다. 옛 주소(?period= · ?sort= 그대로 넘어간다)를 그 탭으로.
         페이지 안 redirect() 로 넘기면 스트리밍 중 이동이라 화면이 「This page couldn't load」(React #310)로 깨졌다 — 여기서 넘긴다 */
      { source: "/admin/activity", destination: "/admin/sanctions?tab=activity", permanent: false },
      /* 📌 2026-12-24 음성채널 · 서포터즈의 「제재」 탭은 관리 › 제재로 합쳤다 */
      { source: "/admin/voice-channels", has: [{ type: "query", key: "tab", value: "bans" }], destination: "/admin/sanctions", permanent: false },
      { source: "/admin/supporters", has: [{ type: "query", key: "tab", value: "sanctions" }], destination: "/admin/sanctions", permanent: false },
      /* 📌 2026-12-24 서포터즈 「일정」 탭 · LEVEL 「현황」은 관리 › 일정으로 합쳤다 */
      { source: "/admin/supporters", has: [{ type: "query", key: "tab", value: "schedule" }], destination: "/admin/schedule", permanent: false },
      { source: "/admin/overview", destination: "/admin/schedule", permanent: false },
      /* 📌 2026-12-24 유저 화면에 얹혀 있던 답변 · 지원자 화면(?admin=1)은 관리 › 1:1 문의 · 구인 지원자로 옮겼다 */
      { source: "/support", has: [{ type: "query", key: "admin", value: "1" }], destination: "/admin/inquiry", permanent: false },
      { source: "/recruit", has: [{ type: "query", key: "admin", value: "1" }], destination: "/admin/apply", permanent: false },
    ];
  },
};

export default nextConfig;
