"use client";

// 📌 제재 화면 · 제재 창 · 유저 조회가 같이 쓰는 것 — 기록 한 줄의 모양 · 기간 글자 · 해제 확인창. 종류 · 이름은 lib/sanctionKinds, 상태 판정은 서버(lib/sanctions.js)
import { useState } from "react";
import { SANCTION_LABEL } from "@/lib/sanctionKinds";
import { ConfirmDialog } from "../ui";

export type Say = (message: string, isError?: boolean) => void;
export type VcKind = "vcban" | "vcpanel" | "vcjoin";
export type ModKind = "warn" | "timeout" | "kick" | "ban" | VcKind;
export type Kind = "voice" | "xpstop" | ModKind;
export type RowState = "" | "on" | "reserved" | "ended" | "lifted" | "over";
// 기록 한 줄 — lib/sanctions.js sanctionRowOf
export type SRow = {
  id: string; userId: string; name: string; username: string; kind: Kind;
  from: string | null; until: string | null; endAt: string | null; reason: string; by: string;
  createdAt: string | null; liftedAt: string | null; liftedBy: string;
  state: RowState; active: boolean; record: boolean; visible: boolean;
  notice: { sent: boolean; dmSent: boolean };
};
export type Who = { userId: string; name: string; username?: string };
// lib/discordModeration.js memberModState — unknown = 디스코드에 묻지 못함
export type ModState = { present: boolean; timeoutUntil: string | null; banned: boolean; unknown?: boolean };
// XP 획득 중단 — active 막는 중 · reserved 예약 · ended 기간이 끝났지만 해제하지 않은 것(봇은 계속 제재 중으로 본다 — lib/xpStop.js xpStopRecord)
export type StopStatus = "active" | "reserved" | "ended";
export type XpStop = { from: string | null; until: string | null; by: string; reason: string; status: StopStatus };
export const STOP_META: Record<StopStatus, { chip: string; state: string; tone: "bad" | "neutral" }> = {
  active: { chip: "XP 중단", state: "중단 중", tone: "bad" },
  reserved: { chip: "XP 중단 예약", state: "예약", tone: "neutral" },
  ended: { chip: "XP 중단 끝남", state: "기간 끝남", tone: "neutral" },
};

const LABEL = SANCTION_LABEL as Record<string, string>;
export const labelOf = (k: string) => LABEL[k] || k;
export const KIND_CLS: Record<Kind, string> = {
  ban: "text-[#d01634]", kick: "text-[#d01634]", timeout: "text-[#b45309]", warn: "text-[#9a6a00]",
  xpstop: "text-[#7a3ea8]", voice: "text-[#7a3ea8]", vcban: "text-[#3157c8]", vcpanel: "text-[#3157c8]", vcjoin: "text-[#3157c8]",
};
// 단추 글자 — 옆 칸 아래 줄에 다른 단추와 나란히 들어가게 짧게
export const LIFT_LABEL: Partial<Record<Kind, string>> = {
  ban: "차단 해제", timeout: "타임아웃 해제", xpstop: "XP 중단 해제", voice: "정지 해제", vcban: "금지 해제", vcpanel: "금지 해제", vcjoin: "금지 해제",
};

export const msOf = (at: string | null | undefined) => (at ? new Date(at).getTime() || 0 : 0);
const kst = (at: string | number) => new Date(new Date(at).getTime() + 9 * 3600e3).toISOString();
// 「12.14 17:19」(KST) — 올해가 아니면 앞에 연도
export const dt = (at: string | null) => {
  if (!at) return "";
  const k = kst(at);
  const y = k.slice(0, 4) === kst(Date.now()).slice(0, 4) ? "" : `${k.slice(2, 4)}.`;
  return `${y}${Number(k.slice(5, 7))}.${Number(k.slice(8, 10))} ${k.slice(11, 16)}`;
};
// 기간 — 한 번으로 끝나는 것은 그 시각, 끝이 없으면 「…부터」, 있으면 두 줄로 나눌 [시작 ~, 끝](같은 날이면 끝은 시각만)
export function spanOf(r: Pick<SRow, "kind" | "from" | "endAt">): string[] {
  const from = dt(r.from);
  if (r.kind === "warn" || r.kind === "kick") return [from];
  if (!r.endAt) return [from ? `${from}부터` : "시작 모름"];
  const same = !!r.from && kst(r.from).slice(0, 10) === kst(r.endAt).slice(0, 10);
  return [`${from} ~`.trim(), same ? kst(r.endAt).slice(11, 16) : dt(r.endAt)];
}
// 상태 글자 — 걸려 있는 보통 것은 비운다(줄에 해제 단추가 있다)
export const STATE_TEXT: Record<RowState, string> = { "": "", on: "", reserved: "예약", ended: "기간 끝남", lifted: "해제", over: "끝남" };

// ── 해제 확인창 — 종류마다 부르는 곳이 다르다(레벨 제재는 유저 API, 나머지는 제재 API). 알림은 보내지 않는다 ──
export type Lift = { userId: string; name: string; kind: Kind; line?: string };
export function LiftDialog({ lift, onClose, onDone, toast }: { lift: Lift | null; onClose: () => void; onDone: (l: Lift) => void; toast: Say }) {
  const [busy, setBusy] = useState(false);
  const run = async () => {
    if (!lift || busy) return;
    const { userId, name, kind } = lift;
    const [url, body] = kind === "voice" ? ["/api/admin/users/voice-stop", { userId, off: false }]
      : kind === "xpstop" ? ["/api/admin/users/xp-stop", { userId, on: false }]
      : ["/api/admin/sanctions", { userId, name, action: kind === "timeout" ? "untimeout" : `un${kind}` }];
    setBusy(true);
    const r = await fetch(url as string, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) }).catch(() => null);
    const d = await r?.json().catch(() => null);
    setBusy(false);
    if (!r?.ok || !d?.success) return toast(d?.error || d?.message || "해제하지 못했습니다.", true);
    toast(d.message || "해제했습니다.");
    onDone(lift);
    onClose();
  };
  return (
    <ConfirmDialog open={!!lift} title={lift ? `${labelOf(lift.kind)} 해제` : ""} confirmLabel="해제" busy={busy} onCancel={onClose} onConfirm={run}
      body={lift ? (
        <>
          <p className="font-bold text-[#131313] break-keep">{lift.name}</p>
          {lift.line && <p className="mt-1 tabular-nums">{lift.line}</p>}
        </>
      ) : null} />
  );
}
