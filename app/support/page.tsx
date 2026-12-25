"use client";

import { useState, useEffect } from "react";
import { useSession } from "next-auth/react";
import Link from "next/link";
import { useAdminView } from "../components/AdminView";
import { priceText } from "@/lib/shopPricing";
import { ITEM_TYPE_LABEL } from "@/lib/items";
import { openLogin } from "../components/LoginPrompt";
import { nickOf } from "@/lib/nick";

// 📌 1:1 문의 — 화이트 & 블랙.
//    유저: 예전 서식의 흐름 — 왼쪽 문의 입력(라벨 좌측 줄 · 알약) + 오른쪽 답변 알림 · 문의하기.
//    답변하는 화면은 관리 › 1:1 문의(app/admin/inquiry) — 옛 주소 ?admin=1 은 next.config.ts 가 그리로 넘긴다.

// 문의 유형 — 고르면 아래에 짧은 설명이 붙는다
const TYPE_META = [
  { key: "일반", desc: "이용 방법 · 건의 등" },
  { key: "오류", desc: "사이트 · 봇이 이상할 때" },
  { key: "신고", desc: "규칙 위반 · 분쟁" },
  { key: "환불 및 교환", desc: "구매한 상품 관련" },
];
const SUB_TYPES = ["일반", "이용", "건의/제안", "기타"];
const REPORT_TYPES = ["운영정책 위반", "테러", "분쟁", "기타"];
const ORDER_TYPE_LABEL: Record<string, string> = ITEM_TYPE_LABEL;

// 알약 — 고른 것만 검정 테두리 · 검정 글자 (잉크 채움 없음). 미선택 테두리는 조작 요소 기준 #a3a3a3
const Pill = ({ on, label, onClick }: { on: boolean; label: string; onClick: () => void }) => (
  <button
    type="button"
    aria-pressed={on}
    onClick={onClick}
    className={`h-8 px-3.5 rounded-full border text-[12.5px] font-extrabold whitespace-nowrap transition-colors outline-none focus-visible:ring-2 focus-visible:ring-[#e91e3f]/40 ${
      on ? "border-[#131313] text-[#131313]" : "border-[#a3a3a3] text-[#5a5a5a] hover:border-[#131313] hover:text-[#131313]"
    }`}
  >
    {label}
  </button>
);
// 구매 상품 고르기 점 — 고른 것만 검정
const PickDot = ({ on }: { on: boolean }) => (
  <span className={`w-4 h-4 rounded-full border flex items-center justify-center shrink-0 ${on ? "border-[#131313]" : "border-[#a3a3a3]"}`}>
    {on && <span className="w-2 h-2 rounded-full bg-[#131313]" />}
  </span>
);

// 라벨 좌측 행 — 모바일에서는 라벨이 입력 위로 올라간다
const FormRow = ({
  label,
  required,
  align = "center",
  children,
}: {
  label: string;
  required?: boolean;
  align?: "center" | "start";
  children: React.ReactNode;
}) => (
  <div className={`flex flex-col sm:flex-row sm:gap-6 py-4 border-b border-[#ededed] ${align === "start" ? "sm:items-start" : "sm:items-center"}`}>
    <p className={`text-[13px] font-extrabold text-[#131313] mb-2 sm:mb-0 sm:w-28 shrink-0 ${align === "start" ? "sm:pt-2.5" : ""}`}>
      {label}
      {required && <span className="text-[#e91e3f] ml-0.5">*</span>}
    </p>
    <div className="min-w-0 flex-1">{children}</div>
  </div>
);

// 칸 — 테두리 #a3a3a3 · 각짐. 모바일은 16px(iOS 확대 방지)
const boxClass = "w-full h-11 bg-white border border-[#a3a3a3] px-3.5 text-[16px] sm:text-[14px] text-[#131313] outline-none focus:border-[#131313] transition-colors placeholder:text-[#8a8a8a]";

export default function SupportPage() {
  const { data: session, status } = useSession();
  // 📌 「관리자 대시보드 열기」는 관리자로 볼 때만 — 「유저 화면으로 보기」를 켜면 유저처럼 문의 폼만
  const { admin: isAdmin } = useAdminView();

  const [mainType, setMainType] = useState(""); // 고르기 전에는 아래 항목을 감춰둔다
  const [subType, setSubType] = useState("");
  const [errorDesc, setErrorDesc] = useState("");
  const [reportDate, setReportDate] = useState("");
  const [reportType, setReportType] = useState("");
  const [productName, setProductName] = useState("");
  const [refundType, setRefundType] = useState("환불");
  const [title, setTitle] = useState("");
  const [content, setContent] = useState("");
  const [notifyDiscord, setNotifyDiscord] = useState(true); // 답변 시 디스코드 DM 수신 동의

  const [orders, setOrders] = useState<any[]>([]); // ARCTIC 구매 내역 (환불·교환 문의에서 고른다)
  const [isSubmitted, setIsSubmitted] = useState(false);
  const [popupConfig, setPopupConfig] = useState({ isOpen: false, message: "", isError: false });

  // 환불·교환 문의에서 고를 수 있도록 내 ARCTIC 구매 내역을 읽어둔다
  useEffect(() => {
    if (status !== "authenticated") return;
    fetch("/api/shop/purchase", { cache: "no-store" })
      .then((r) => r.json())
      .then((d) => setOrders(Array.isArray(d?.data) ? d.data.filter((o: any) => o.status !== "cancelled") : []))
      .catch(() => {});
  }, [status]);

  const handleSubmit = async () => {
    // 필수 필드 검증
    if (!mainType) {
      setPopupConfig({ isOpen: true, message: "문의 유형을 선택해주세요.", isError: true });
      return;
    }
    if (mainType === "일반" && !subType) {
      setPopupConfig({ isOpen: true, message: "문의 분류를 선택해주세요.", isError: true });
      return;
    }
    if (mainType === "오류" && !errorDesc.trim()) {
      setPopupConfig({ isOpen: true, message: "발생 오류를 입력해주세요.", isError: true });
      return;
    }
    if (mainType === "신고" && (!reportDate.trim() || !reportType)) {
      setPopupConfig({ isOpen: true, message: "발생 일시와 신고 유형을 입력해주세요.", isError: true });
      return;
    }
    if (mainType === "환불 및 교환" && (!productName.trim() || !refundType)) {
      setPopupConfig({ isOpen: true, message: "상품명과 유형을 선택해주세요.", isError: true });
      return;
    }
    if (!title.trim()) {
      setPopupConfig({ isOpen: true, message: "제목을 입력해주세요.", isError: true });
      return;
    }
    if (!content.trim()) {
      setPopupConfig({ isOpen: true, message: "상세 내용을 입력해주세요.", isError: true });
      return;
    }

    const inquiryData = { user: session?.user?.name, userId: (session?.user as any)?.id || "", mainType, subType, errorDesc, reportDate, reportType, productName, refundType, title, content, notifyDiscord, email: "미제공" };
    try {
      const res = await fetch("/api/inquiry", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(inquiryData) });
      if (res.ok) setIsSubmitted(true);
      else setPopupConfig({ isOpen: true, message: "문의 접수에 실패했습니다.", isError: true });
    } catch { setPopupConfig({ isOpen: true, message: "서버와 통신하는 중 문제가 발생했습니다.", isError: true }); }
  };

  // 완료 · 오류 알림 — 흰 시트, 확인 하나
  const popupSheet = popupConfig.isOpen ? (
    <div className="fixed inset-0 z-[120] flex items-center justify-center bg-black/50 backdrop-blur-sm p-4">
      <div className="bg-white rounded-3xl w-full max-w-sm p-7 text-center border border-[#ededed] shadow-2xl">
        <h2 className={`text-base font-black mb-2 ${popupConfig.isError ? "text-[#e91e3f]" : "text-[#131313]"}`}>
          {popupConfig.isError ? "오류" : "완료"}
        </h2>
        <p className="text-[13px] text-[#5a5a5a] mb-6 leading-relaxed whitespace-pre-line break-keep">{popupConfig.message}</p>
        <button
          onClick={() => setPopupConfig({ ...popupConfig, isOpen: false })}
          className="w-full py-3 rounded-xl bg-[#131313] hover:bg-black text-white text-[13px] font-bold transition-colors"
        >
          확인
        </button>
      </div>
    </div>
  ) : null;

  if (status === "loading") {
    return <div className="min-h-[60vh] flex items-center justify-center text-sm text-[#8a8a8a]">불러오는 중...</div>;
  }

  if (status === "unauthenticated" || !session) {
    return (
      <main className="w-full flex-1 flex flex-col text-[#131313]">
        <section className="w-full max-w-sm mx-auto px-5 py-24 md:py-28 pb-24 md:pb-16 flex-1 flex flex-col justify-center text-center">
          <h1 className="text-[30px] md:text-[34px] font-black tracking-tight leading-none mb-3">1:1 문의</h1>
          <p className="text-[13px] text-[#8a8a8a] mb-8">로그인이 필요합니다.</p>
          <button
            onClick={() => openLogin()}
            className="w-full h-12 rounded-full bg-[#131313] hover:bg-black text-white text-[13px] font-extrabold transition-colors outline-none"
          >
            Discord 로그인
          </button>
        </section>
      </main>
    );
  }

  /* ═══════════ 접수 완료 ═══════════ */
  if (isSubmitted) {
    return (
      <main className="w-full flex-1 flex flex-col text-[#131313]">
        <section className="w-full max-w-md mx-auto px-5 py-24 md:py-28 pb-24 md:pb-16 flex-1 flex flex-col justify-center text-center">
          <h1 className="text-[30px] md:text-[34px] font-black tracking-tight leading-none mb-3">문의 접수 완료</h1>
          <p className="text-[13px] text-[#8a8a8a] mb-8 break-keep">
            {notifyDiscord ? "답변이 등록되면 디스코드 DM으로 알려드립니다." : "답변은 내 문의 내역에서 확인할 수 있습니다."}
          </p>
          <button
            onClick={() => { setIsSubmitted(false); setMainType(""); setSubType(""); setErrorDesc(""); setReportDate(""); setReportType(""); setProductName(""); setRefundType("환불"); setTitle(""); setContent(""); }}
            className="w-full h-12 rounded-full bg-[#131313] hover:bg-black text-white text-[13px] font-extrabold transition-colors outline-none"
          >
            새 문의 작성하기
          </button>
          <Link href="/profile/inquiry" className="mt-4 text-[12px] font-bold text-[#8a8a8a] hover:text-[#131313] transition-colors">
            내 문의 내역 ›
          </Link>
        </section>
      </main>
    );
  }

  /* ═══════════ 유저 · 문의 서식 ═══════════ */
  //    예전(다크) 서식의 흐름 그대로 — 왼쪽 "문의 입력"(라벨 좌측 줄 · 알약 · 칸), 오른쪽 "답변 알림"(DM 동의 · 문의하기 · 내역 · 관리).
  //    색 · 선 · 모서리만 화이트 & 블랙 기준으로 바꿨다. PC 는 오른쪽 칸이 따라 내려온다.
  const typeDesc = TYPE_META.find((t) => t.key === mainType)?.desc;
  return (
    <main className="w-full flex-1 flex flex-col text-[#131313]">
      <style>{`.supportGrid{display:grid;grid-template-columns:minmax(0,1fr);gap:40px;align-items:start}@media (min-width:1024px){.supportGrid{grid-template-columns:minmax(0,1fr) 300px;gap:56px}}`}</style>
      <section className="w-full max-w-5xl mx-auto px-5 md:px-8 pt-12 md:pt-16 pb-24 md:pb-16 flex-1">
        <form onSubmit={(e) => { e.preventDefault(); handleSubmit(); }} className="supportGrid">
          {/* ═══ 왼쪽 · 문의 입력 ═══ */}
          <div className="min-w-0">
            <div className="flex items-baseline justify-between border-b-2 border-[#131313] pb-3">
              <h1 className="text-[22px] md:text-[26px] font-black tracking-tight">문의 입력</h1>
              <span className="text-[11px] font-bold text-[#d01634]">* 필수 입력</span>
            </div>

            {/* 📌 2026-11-01 보이는 이름만 서버 별명 — 문의에 저장하는 user 는 계정 이름 그대로(관리 화면 · 조회 키) */}
            <FormRow label="작성자">
              <p className="text-[14px] font-bold text-[#131313] py-2">{nickOf(session.user)}</p>
            </FormRow>

            <FormRow label="문의 유형" required>
              <div className="flex flex-wrap items-center gap-2">
                {TYPE_META.map((t) => (
                  <Pill
                    key={t.key}
                    label={t.key}
                    on={mainType === t.key}
                    onClick={() => { setMainType(t.key); setSubType(""); setReportType(""); setProductName(""); setRefundType("환불"); }}
                  />
                ))}
              </div>
              {typeDesc && <p className="mt-1.5 text-[12px] text-[#5a5a5a]">{typeDesc}</p>}
            </FormRow>

            {/* 유형을 고르면 아래 줄이 높이째 열린다 */}
            <div
              className="grid"
              style={{
                gridTemplateRows: mainType ? "1fr" : "0fr",
                opacity: mainType ? 1 : 0,
                transition: "grid-template-rows .45s ease, opacity .3s ease",
              }}
            >
              <div className="overflow-hidden min-h-0">
                {mainType === "일반" && (
                  <FormRow label="문의 분류" required>
                    <div className="flex flex-wrap items-center gap-2">
                      {SUB_TYPES.map((t) => <Pill key={t} label={t} on={subType === t} onClick={() => setSubType(t)} />)}
                    </div>
                  </FormRow>
                )}

                {mainType === "오류" && (
                  <FormRow label="발생 오류" required>
                    <input type="text" placeholder="예: 봇 명령어가 작동하지 않습니다." value={errorDesc} onChange={(e) => setErrorDesc(e.target.value)} className={boxClass} />
                  </FormRow>
                )}

                {mainType === "신고" && (
                  <>
                    <FormRow label="발생 일시" required>
                      <input type="text" placeholder="예: 2026-08-12 오전 경" value={reportDate} onChange={(e) => setReportDate(e.target.value)} className={boxClass} />
                    </FormRow>
                    <FormRow label="신고 유형" required>
                      <div className="flex flex-wrap items-center gap-2">
                        {REPORT_TYPES.map((t) => <Pill key={t} label={t} on={reportType === t} onClick={() => setReportType(t)} />)}
                      </div>
                    </FormRow>
                  </>
                )}

                {mainType === "환불 및 교환" && (
                  <>
                    <FormRow label="구매한 상품" required align={orders.length > 0 ? "start" : "center"}>
                      {orders.length > 0 ? (
                        <>
                          <div className="border border-[#a3a3a3] max-h-52 overflow-y-auto">
                            {orders.map((o) => {
                              const label = `${o.itemName} (${new Date(o.createdAt).toLocaleDateString("ko-KR")})`;
                              const picked = productName === label;
                              return (
                                <button
                                  key={o._id}
                                  type="button"
                                  onClick={() => setProductName(label)}
                                  className={`w-full text-left px-3.5 py-3 flex items-center gap-3 border-b border-[#ededed] last:border-b-0 transition-colors outline-none focus-visible:bg-[#f2f2f2] ${picked ? "bg-[#f2f2f2]" : "hover:bg-[#f2f2f2]"}`}
                                >
                                  <PickDot on={picked} />
                                  <span className="min-w-0 flex-1">
                                    <span className={`block text-[13px] font-extrabold truncate ${picked ? "text-[#131313]" : "text-[#5a5a5a]"}`}>{o.shortName || o.itemName}</span>
                                    <span className="block text-[11px] text-[#8a8a8a] tabular-nums">
                                      {/* 📌 분류 · 짧은 이름 — 구매 내역 API 의 categoryLabel · shortName(2026-10-17). 고른 값(문의 글)은 산 때 이름 그대로 */}
                                      {o.categoryLabel || ORDER_TYPE_LABEL[o.itemType] || "상품"} · {new Date(o.createdAt).toLocaleDateString("ko-KR")} · {priceText(o, o.price)}
                                    </span>
                                  </span>
                                </button>
                              );
                            })}
                          </div>
                          <p className="mt-2 text-[12px] text-[#5a5a5a] break-keep">
                            목록에 없다면 <button type="button" onClick={() => setOrders([])} className="font-bold text-[#d01634] hover:underline outline-none">직접 입력</button>할 수 있습니다.
                          </p>
                        </>
                      ) : (
                        <input type="text" placeholder="예: 쿠폰, 아이템, 역할 등" value={productName} onChange={(e) => setProductName(e.target.value)} className={boxClass} />
                      )}
                    </FormRow>
                    <FormRow label="처리 유형" required>
                      <div className="flex flex-wrap items-center gap-2">
                        {["환불", "교환"].map((t) => <Pill key={t} label={t} on={refundType === t} onClick={() => setRefundType(t)} />)}
                      </div>
                    </FormRow>
                  </>
                )}

                <FormRow label="제목" required>
                  <input type="text" maxLength={100} placeholder="제목을 입력해 주세요. (최대 100자)" value={title} onChange={(e) => setTitle(e.target.value)} className={boxClass} />
                </FormRow>

                <FormRow label="문의 내용" required align="start">
                  <div className="relative">
                    <textarea
                      rows={10}
                      placeholder="언제, 어디서, 무슨 일이 있었는지 적어주세요."
                      value={content}
                      onChange={(e) => setContent(e.target.value)}
                      className={`${boxClass} h-auto py-3 pb-8 leading-relaxed resize-none`}
                    />
                    <span className="absolute right-3.5 bottom-3 text-[11px] font-bold text-[#8a8a8a] tabular-nums">{content.length.toLocaleString()}자</span>
                  </div>
                </FormRow>
              </div>
            </div>
          </div>

          {/* ═══ 오른쪽 · 답변 알림 · 접수 ═══ */}
          <aside className="min-w-0 lg:sticky lg:top-24">
            <div className="border-b-2 border-[#131313] pb-3 mb-4">
              <h2 className="text-[22px] md:text-[26px] font-black tracking-tight">답변 알림</h2>
            </div>

            <button type="button" role="checkbox" aria-checked={notifyDiscord} onClick={() => setNotifyDiscord(!notifyDiscord)}
              className="w-full flex items-center gap-3 py-3 text-left outline-none group focus-visible:ring-2 focus-visible:ring-[#e91e3f]/40">
              <span className={`w-[18px] h-[18px] rounded border flex items-center justify-center shrink-0 transition-colors ${notifyDiscord ? "bg-[#131313] border-[#131313] text-white" : "border-[#a3a3a3] text-transparent group-hover:border-[#131313]"}`}>
                <svg className="w-3 h-3" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={3.2} strokeLinecap="round" strokeLinejoin="round"><path d="M5 13l4 4L19 7" /></svg>
              </span>
              <span className="min-w-0">
                <span className="block text-[13px] font-extrabold text-[#131313]">디스코드 알림</span>
                <span className="block text-[12px] text-[#5a5a5a] break-keep">답변이 등록되면 봇이 DM으로 알려드립니다.</span>
              </span>
            </button>
            <p className="text-[12px] text-[#5a5a5a] break-keep leading-relaxed mb-8">
              DM을 받지 않도록 설정한 경우에는 전달되지 않습니다. 답변은 언제든 내 정보 › 1:1 문의 내역에서 확인할 수 있습니다.
            </p>

            <button type="submit"
              className="w-full h-12 rounded-full bg-[#e91e3f] hover:bg-[#d01634] text-white text-[14px] font-extrabold transition-colors outline-none focus-visible:ring-2 focus-visible:ring-[#e91e3f]/40 focus-visible:ring-offset-2">
              문의하기
            </button>
            <Link href="/profile/inquiry" className="mt-3 w-full block text-center py-2.5 text-[12px] font-bold text-[#5a5a5a] hover:text-[#131313] transition-colors">
              내 문의 내역 보기
            </Link>

            {isAdmin && (
              <Link href="/admin/inquiry"
                className="mt-6 w-full h-10 inline-flex items-center justify-center rounded-full border border-[#131313] text-[#131313] text-[12px] font-extrabold hover:bg-[#131313] hover:text-white transition-colors outline-none focus-visible:ring-2 focus-visible:ring-[#e91e3f]/40">
                관리자 대시보드 열기
              </Link>
            )}
          </aside>
        </form>
      </section>

      {popupSheet}
    </main>
  );
}
