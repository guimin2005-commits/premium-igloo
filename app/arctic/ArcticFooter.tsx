"use client";

import Link from "next/link";

// 📌 ARCTIC 하단 정보 — 본 사이트 푸터(app/ClientLayout.tsx <footer>, 밝은 화면 판)와 같은 모양 · 같은 값
//    (ARCTIC은 전역 푸터를 감추므로 여기서 따로 세운다)
//    📌 2026-11-15 운영자 "스토어만 옛 푸터를 사용중이네?" — 글자 링크 한 줄(옛 판) → 공용 푸터 A안(2026-10-31):
//       오른쪽엔 FAQ · 1:1 문의 + 디스코드 · 카카오톡 동그란 아이콘, 약관 둘은 아래 저작권 줄 오른쪽. 폰은 세로로 쌓고 아래 독 자리(pb-28)는 그대로
export default function ArcticFooter() {
  const link = "text-xs font-bold text-[#5a5a5a] hover:text-[#131313] transition-colors";
  const round = "flex items-center justify-center w-[34px] h-[34px] rounded-full border border-[#a3a3a3] text-[#131313] hover:border-[#131313] transition-colors";
  const terms = "text-[11px] font-bold text-[#8a8a8a] hover:text-[#131313] transition-colors";
  return (
    <footer className="w-full mt-auto relative overflow-hidden border-t border-black/[0.06] bg-white">
      <div className="absolute bottom-[-80px] left-1/2 -translate-x-1/2 w-[500px] h-[160px] bg-[#e91e3f]/[0.04] blur-[90px] rounded-full pointer-events-none"></div>
      <div className="max-w-7xl mx-auto px-5 md:px-6 py-10 pb-28 md:pb-10 relative z-10">
        <div className="flex flex-col md:flex-row md:items-center md:justify-between md:gap-6 mb-6">
          <div>
            <div className="text-base font-black tracking-widest mb-1 text-[#131313]">고급 이글루</div>
            <div className="text-[9px] font-bold tracking-[0.35em] text-gray-600 uppercase mb-1.5">Premium Igloo Community</div>
            <div className="text-[11px] font-bold text-gray-500">활동이 곧 자산이 되는 곳.</div>
          </div>
          <div className="mt-6 md:mt-0 flex items-center">
            <Link href="/faq" className={link}>FAQ</Link>
            <Link href="/support" className={`ml-6 ${link}`}>1:1 문의</Link>
            <span aria-hidden className="mx-5 w-px h-4 bg-black/15" />
            <a href="https://discord.gg/V2uW2nUczU" target="_blank" rel="noopener noreferrer" aria-label="Discord" title="Discord" className={round}>
              <svg aria-hidden viewBox="0 0 24 24" className="w-4 h-4" fill="currentColor"><path d="M19.6 5.3A17 17 0 0 0 15.4 4l-.5 1a15.6 15.6 0 0 0-5.8 0L8.6 4a17 17 0 0 0-4.2 1.3C1.7 9.3 1 13.2 1.3 17a17 17 0 0 0 5.2 2.6l1.1-1.8a11 11 0 0 1-1.7-.8l.4-.3a12.2 12.2 0 0 0 11.4 0l.4.3-1.7.8 1.1 1.8a17 17 0 0 0 5.2-2.6c.4-4.4-.7-8.3-3.1-11.7zM8.7 14.7c-1 0-1.9-1-1.9-2.1s.8-2.1 1.9-2.1 1.9 1 1.9 2.1-.8 2.1-1.9 2.1zm6.6 0c-1 0-1.9-1-1.9-2.1s.8-2.1 1.9-2.1 1.9 1 1.9 2.1-.8 2.1-1.9 2.1z" /></svg>
            </a>
            <a href="https://open.kakao.com/o/gJDUnf0e" target="_blank" rel="noopener noreferrer" aria-label="Kakao Talk" title="Kakao Talk" className={`ml-2 ${round}`}>
              <svg aria-hidden viewBox="0 0 24 24" className="w-4 h-4" fill="currentColor"><path d="M12 4C6.9 4 2.8 7.2 2.8 11.2c0 2.6 1.7 4.8 4.3 6.1l-.9 3.3c-.1.3.2.5.5.4l3.9-2.6c.5.1.9.1 1.4.1 5.1 0 9.2-3.2 9.2-7.2S17.1 4 12 4z" /></svg>
            </a>
          </div>
        </div>
        <div className="h-px w-full mb-6 bg-gradient-to-r from-black/10 via-black/5 to-transparent"></div>
        <div className="flex flex-col md:flex-row md:items-center md:justify-between md:gap-6">
          <p className="text-[11px] font-medium tracking-wide leading-relaxed text-[#a3a3a3] break-keep">
            © 2026 Premium Igloo. All rights reserved. Unauthorized reproduction or redistribution is strictly prohibited.
          </p>
          <div className="mt-3 md:mt-0 flex items-center gap-4 shrink-0">
            <Link href="/policy" className={terms}>이용약관</Link>
            <Link href="/policy?tab=privacy" className={terms}>개인정보처리방침</Link>
          </div>
        </div>
      </div>
    </footer>
  );
}
