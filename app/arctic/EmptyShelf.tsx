import Link from "next/link";
import { ICON_PATHS } from "../components/Icons";

// 📌 ARCTIC 빈 화면 한 벌 — 찜한 상품 · 장바구니가 같은 모양(2026-11-14 운영자 "찜한 상품 페이지 / 장바구니 페이지의 빈화면 UI가 다른 문제").
//    상자 없이 회색 동그라미 아이콘 + 한 줄 + 먹 단추 「상품 둘러보기」(상점 전체 목록). 설명 문장은 두지 않는다
export default function EmptyShelf({ icon, title }: { icon: "heart" | "cart"; title: string }) {
  return (
    <div className="py-24 flex flex-col items-center text-center break-keep">
      <span aria-hidden className="w-14 h-14 rounded-full bg-[#f2f2f2] flex items-center justify-center text-[#a3a3a3]">
        <svg className="w-6 h-6" fill="none" viewBox="0 0 24 24" strokeWidth={1.8} stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" d={ICON_PATHS[icon]} /></svg>
      </span>
      <p className="mt-5 text-[15px] font-black text-[#131313]">{title}</p>
      <Link href="/arctic?type=all" className="mt-5 h-10 px-5 inline-flex items-center rounded-full bg-[#131313] hover:bg-black text-white text-[13px] font-bold transition-colors">
        상품 둘러보기
      </Link>
    </div>
  );
}
