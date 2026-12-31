import type { Metadata } from "next";
import { Inter, Noto_Sans_KR } from "next/font/google";
import "./globals.css";
import Providers from "./Providers";
import ClientLayout from "./ClientLayout"; // 방금 분리한 UI 파일을 불러옵니다
import { EXPLORE_ON } from "@/lib/wip";

// 📌 한글 웹폰트 — 그동안 Inter(라틴 전용)+Arial 이라 한글은 OS 기본 폰트(맑은 고딕/애플 고딕/Noto)로
//    떨어져 사람마다 다르게 보였다. 라틴은 Inter, 한글은 Noto Sans KR 로 고정한다(globals.css body 의 순서).
const inter = Inter({ subsets: ["latin"], variable: "--font-inter", display: "swap" });
const notoKr = Noto_Sans_KR({ subsets: ["latin"], weight: ["400", "500", "700", "900"], variable: "--font-kr", display: "swap", preload: false });

// 링크를 붙였을 때 사람들이 읽는 한 줄
const TAGLINE = "나의 활동이 곧 나의 자산이 되는 곳";

export const metadata: Metadata = {
  metadataBase: new URL("https://www.premiumigloo.com"),
  title: "고급 이글루",
  description: TAGLINE,
  openGraph: {
    title: "고급 이글루",
    description: TAGLINE,
    url: "https://www.premiumigloo.com",
    // ⚠️ siteName 은 넣지 않는다 — 디스코드 링크 프리뷰 맨 위에 사이트 이름이 한 줄 더 붙어
    //    제목과 똑같은 글자가 두 번 보인다.
    type: "website",
    images: [{ url: "/logo.png", width: 500, height: 500, alt: "고급 이글루" }],
  },
  /* 📌 링크 프리뷰 기본값 — 이걸 안 주면 디스코드가 정사각 로고를 큼직하게 띄운다.
     summary 는 오른쪽 작은 썸네일이라 제목·설명이 먼저 읽힌다. */
  twitter: {
    card: "summary",
    title: "고급 이글루",
    description: TAGLINE,
    images: ["/logo.png"],
  },
  icons: {
    icon: [
      { url: "/favicon.png", sizes: "any", type: "image/png" },
      { url: "/favicon.ico", sizes: "any" },
    ],
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    // 두 번째 코드의 핵심: html 태그에 suppressHydrationWarning을 추가하여 hydration 경고 방지 (next-themes 등 사용 시 필수)
    <html lang="ko" suppressHydrationWarning>
      <head>
        {/* 📌 2026-12-05 아이폰이면 html[data-os=ios] — 펼친 아이폰 듀오는 사이트 세로 바를 오른쪽에 둔다(globals.css duo).
               2026-12-06 안드로이드면 data-os=android — 폭 1024~1279 안드로이드는 PC 판 + 세로 바(globals.css 「넓은 폴드」). 12/20 부터 터치 화면은 아래 viewport 로 폴드 판이 되어 마우스 쓰는 안드로이드만 남는다.
               첫 그림 전에 달아야 바가 왼쪽에 떴다가 오른쪽으로 튀지 않는다 */}
        <script dangerouslySetInnerHTML={{ __html: `try{var u=navigator.userAgent;if(/iPhone|iPod/.test(u))document.documentElement.setAttribute("data-os","ios");else if(/Android/.test(u))document.documentElement.setAttribute("data-os","android")}catch(e){}` }} />
        {/* 📌 2026-12-20 운영자 "폴드 8 왜 PC 디자인" → 「폴드 판으로」 + "태블릿도 태블릿 UI".
               터치 화면(폴드 8 펼침 · 아이패드 · 갤럭시 탭)이 폭 1024~1535 면 화면을 폭 1020 으로 그려 키운다(viewport meta) —
               폭 기준(Tailwind lg · 1024px 조건 · JS)이 전부 1024 아래로 보여 가로는 폴드 판(태블릿 판 + 세로 바), 세로는 태블릿 판이 그대로 뜬다.
               창 나누기처럼 창이 화면보다 좁으면 안 바꾼다. 마우스 · 트랙패드를 쓰는 화면(노트북 · DeX)은 예전 그대로. 바뀌면 html[data-vp=tab].
               2027-01-01 (hover: none) 조건은 뺐다 — 삼성 기기는 손가락 화면인데도 올리기가 있다고 답하기도 해 폴드 8 에서 PC 판이 떴다(운영자 "폴드8에 항해 전용 비율 적용 안 되는 거 알지?") */}
        <script dangerouslySetInnerHTML={{ __html: `(function(){try{var d=document,h=d.documentElement,K="width=device-width, initial-scale=1";function fit(){try{var t=matchMedia("(pointer: coarse)").matches||(navigator.maxTouchPoints>1&&/Macintosh/.test(navigator.userAgent));var a=screen.width,b=screen.height,w=matchMedia("(orientation: landscape)").matches?Math.max(a,b):Math.min(a,b),o=window.outerWidth;var on=t&&w>=1024&&w<1536&&!(o>0&&o<w-40),c=on?"width=1020, initial-scale="+Math.floor(w/1020*1e4)/1e4:K;var ms=d.querySelectorAll('meta[name="viewport"]');for(var i=0;i<ms.length;i++)if(ms[i].getAttribute("content")!==c)ms[i].setAttribute("content",c);if(on)h.setAttribute("data-vp","tab");else h.removeAttribute("data-vp");window.__vp={t:t,a:a,b:b,w:w,o:o,on:on,c:c,n:(window.__vp?window.__vp.n:0)+1}}catch(e){window.__vpErr=String(e)}}fit();addEventListener("resize",fit);addEventListener("orientationchange",fit);new MutationObserver(fit).observe(d.head,{childList:true,subtree:true,attributes:true,attributeFilter:["content"]})}catch(e){}})();` }} />
        {/* 📌 2026-11-14 LEVEL PC 항해 바탕 미리 — JS 가 오기 전 첫 HTML 부터 우주 바탕(흰 화면 → 어두운 바탕 깜빡임 방지).
               조건은 app/level/page.js 의 spacePreGuess 와 같다(지난번 항해 켜짐 · 로그인 · PC 폭). 정해지면 page.js 가 뗀다
               EXPLORE_ON(lib/wip — 본 사이트는 아직 꺼 둠) 이 false 면 넣지 않는다 */}
        {EXPLORE_ON && (
          <script
            dangerouslySetInnerHTML={{
              __html: `try{if(location.pathname==="/level"&&localStorage.getItem("explore-on")==="1"&&localStorage.getItem("lv-signed")==="1"&&matchMedia("(min-width: 1024px)").matches)document.documentElement.classList.add("lv-space-pre")}catch(e){}`,
            }}
          />
        )}
      </head>
      <body
        // 화면 밀림 방지는 html의 scrollbar-gutter: stable로 처리 (globals.css).
        // body에 overflow를 주면 사이트 전역 sticky가 죽으므로 여기엔 절대 넣지 않는다.
        className={`min-h-screen flex flex-col bg-[#090909] text-white font-sans antialiased selection:bg-[#e91e3f] selection:text-white ${inter.variable} ${notoKr.variable}`}
      >
        {/* 📌 루트를 Suspense(fallback null)로 감싸지 않는다 — ClientLayout 이 useSearchParams 를 쓰던 때는 그 탓에
               첫 HTML 본문이 통째로 비었다(JS 가 돌기 전까지 흰 화면). 쿼리를 읽는 자리는 ClientLayout 안(RouteBody)에서
               따로 Suspense 로 감싸고, 헤더 · 푸터는 서버 HTML 에 그대로 나온다. */}
        <Providers>
          <ClientLayout>
            {children}
          </ClientLayout>
        </Providers>
      </body>
    </html>
  );
}