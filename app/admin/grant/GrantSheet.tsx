"use client";

// 📌 2026-12-23 지급 칸을 창으로 — 유저 조회 「지급」(받는 사람 고정 — fixed) · 상점 › 쿠폰 「지급」(그 쿠폰을 고른 채). 칸은 관리 › 지급과 같은 것(./GrantFields)
//    열려 있는 동안만 그려서 열 때마다 빈 칸으로 시작한다. 본문은 가장 긴 종류(아이템) 높이를 늘 잡는다 — 종류를 바꿀 때 가운데 창의 탭 줄이 위아래로 밀리지 않게
import { Btn, FormSheet } from "../ui";
import { GrantConfirm, GrantFields } from "./GrantFields";
import { useGrantForm, type Fixed, type GrantKind } from "./useGrantForm";

type Props = {
  onClose: () => void;
  fixed?: Fixed;
  kind?: GrantKind;
  couponId?: string;
  toast: (message: string, isError?: boolean, opts?: { action?: { label: string; onClick: () => void } }) => void;
  onDone?: () => void; // 지급했다(일부만 들어간 것 포함) — 부른 화면이 다시 읽는다
};
export default function GrantSheet({ onClose, fixed, kind, couponId, toast, onDone }: Props) {
  const f = useGrantForm({ fixed, kind, couponId, say: toast, toast, onDone: (_at, ok) => { onDone?.(); if (ok) onClose(); } });
  return (
    <>
      <FormSheet open onClose={onClose} title="지급" sub={fixed?.name} width={600} busy={f.busy} onSubmit={f.submit}
        footer={
          <>
            <Btn variant="secondary" onClick={onClose}>취소</Btn>
            <Btn type="submit" busy={f.busy} disabled={!f.ready} className="!h-auto !min-h-10 !py-2 !whitespace-normal break-keep [overflow-wrap:anywhere]">{f.label}</Btn>
          </>
        }>
        <div style={{ minHeight: fixed ? 392 : 488 + Math.min(f.all ? 0 : f.to.people.length, 7) * 45 }}><GrantFields f={f} /></div>
      </FormSheet>
      <GrantConfirm f={f} />
    </>
  );
}
