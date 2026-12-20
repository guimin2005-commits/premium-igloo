"use client";
// 📌 2026-12-20 기기 화면 값 진단 — app/layout.tsx 머리 스크립트(터치 화면 폭 1024~1535 → viewport 1020)가 왜 안 걸리는지 실기기 값을 본다.
//    운영자가 이 화면을 찍어 보내면 조건을 고친다. 값은 화면에만 보이고 어디로도 보내지 않는다
import { useEffect, useState } from "react";

type Row = [string, string];
const mq = (q: string) => (window.matchMedia(q).matches ? "예" : "아니오");

const read = (): Row[] => {
  const w = window as unknown as { __vp?: Record<string, unknown>; __vpErr?: string; visualViewport?: VisualViewport };
  const v = w.__vp || {};
  return [
    ["판정", v.on ? "폴드 · 태블릿 판(켜짐)" : "그대로(꺼짐)"],
    ["터치 판정", String(v.t)],
    ["화면 폭 판정값", String(v.w)],
    ["바깥 창 폭", String(v.o)],
    ["바꾼 횟수", String(v.n ?? 0)],
    ["오류", w.__vpErr || "없음"],
    ["화면 안 폭 × 키", `${window.innerWidth} × ${window.innerHeight}`],
    ["바깥 창 폭 × 키", `${window.outerWidth} × ${window.outerHeight}`],
    ["screen 폭 × 키", `${screen.width} × ${screen.height}`],
    ["avail 폭 × 키", `${screen.availWidth} × ${screen.availHeight}`],
    ["문서 폭", String(document.documentElement.clientWidth)],
    ["픽셀 배율", String(window.devicePixelRatio)],
    ["확대 배율", String(w.visualViewport?.scale ?? "-")],
    ["방향", mq("(orientation: landscape)") === "예" ? "가로" : "세로"],
    ["hover: none", mq("(hover: none)")],
    ["pointer: coarse", mq("(pointer: coarse)")],
    ["any-hover: hover", mq("(any-hover: hover)")],
    ["any-pointer: fine", mq("(any-pointer: fine)")],
    ["터치 점 수", String(navigator.maxTouchPoints)],
    ["폭 1024 이상", mq("(min-width: 64rem)")],
    ["viewport", document.querySelector('meta[name="viewport"]')?.getAttribute("content") || "-"],
    ["data-os", document.documentElement.dataset.os || "-"],
    ["data-vp", document.documentElement.dataset.vp || "-"],
    ["브라우저", navigator.userAgent],
  ];
};

export default function VpInfo() {
  const [rows, setRows] = useState<Row[]>([]);
  useEffect(() => {
    const on = () => setRows(read());
    on();
    const t = setTimeout(on, 800);
    window.addEventListener("resize", on);
    return () => { clearTimeout(t); window.removeEventListener("resize", on); };
  }, []);
  return (
    <main className="w-full max-w-3xl mx-auto px-5 py-8 bg-white text-[#131313] flex-1">
      <h1 className="text-[22px] font-black">화면 정보</h1>
      <dl className="mt-5 border-t border-[#131313]">
        {rows.map(([k, v]) => (
          <div key={k} className="flex gap-4 py-2 border-b border-[#ededed]">
            <dt className="w-[150px] shrink-0 text-[14px] font-bold text-[#5a5a5a]">{k}</dt>
            <dd className="min-w-0 text-[15px] font-extrabold break-all">{v}</dd>
          </div>
        ))}
      </dl>
    </main>
  );
}
