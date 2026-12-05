import ScrollTop from "./ScrollTop";
import { Toaster } from "../components/Toast";

// 📌 ARCTIC 공용 틀 — 화면을 옮길 때 맨 위에서 시작하게(ScrollTop) + 알림 토스트 한 줄(위 가운데, 화면 · 카드 어디서 불러도 여기 쌓인다)
export default function ArcticLayout({ children }: { children: React.ReactNode }) {
  return (
    <>
      <ScrollTop />
      {children}
      <Toaster />
    </>
  );
}
