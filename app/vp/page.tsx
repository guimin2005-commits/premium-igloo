import type { Metadata } from "next";
import VpInfo from "./VpInfo";

// 📌 2026-12-20 기기 화면 값 진단(운영자 폴드 8 에서 폴드 판이 안 뜬 원인 찾기) — 링크 없는 숨은 화면, 검색 제외
export const metadata: Metadata = { title: "화면 정보", robots: { index: false, follow: false } };

export default function Page() {
  return <VpInfo />;
}
