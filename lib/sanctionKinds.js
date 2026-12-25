// 📌 제재 종류 · 이름 — 관리 › 제재, 유저 조회, 서포터즈 「제재」가 이 한 곳을 쓴다. 모델 import 없음(화면에서도 읽는다)
//    디스코드(경고 · 타임아웃 · 추방 · 차단) · 레벨(XP 획득 중단 · 음성 XP 정지) · 음성채널(생성 · 조작판 · 입장 금지)
export const VC_KINDS = ["vcban", "vcpanel", "vcjoin"];
export const XP_KINDS = ["voice", "xpstop"];
// 「기록만 남기기」가 되는 종류 — 디스코드에서 직접 걸 수 있는 것(레벨 · 음성채널 제재는 기록이 곧 제재다)
export const RECORD_KINDS = ["warn", "timeout", "kick", "ban"];
export const SANCTION_KINDS = [...RECORD_KINDS, "xpstop", "voice", ...VC_KINDS];
export const SANCTION_LABEL = {
  warn: "경고", timeout: "타임아웃", kick: "추방", ban: "차단",
  xpstop: "XP 획득 중단", voice: "음성 XP 정지",
  vcban: "음성채널 생성 금지", vcpanel: "음성채널 조작판 금지", vcjoin: "음성채널 입장 금지",
};
// 지금 걸려 있는 상태 — on 진행 · reserved 예약 · ended 기간이 끝났는데 해제하지 않음(봇은 계속 제재 중으로 본다)
export const isLiveState = (state) => state === "on" || state === "reserved" || state === "ended";
// 목록에 보이는 사유 — 첫 줄(긴 안내문은 상세에서 전부)
export const firstLine = (text) => String(text || "").split("\n").map((s) => s.trim()).find(Boolean) || "";
