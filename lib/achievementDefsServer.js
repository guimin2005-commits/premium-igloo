// 📌 업적 목록 서버 읽기(2026-11-07) — 코드 표(lib/achievements ACHIEVEMENTS) 위에 관리 화면에서 고친 값(Setting "achievementDefs")을 덧씌운다.
//    초안 모드(localhost)는 초안을 덧씌운 값(catalogFindOne) — 고친 값은 「실사이트 반영」 때 본 사이트로.
//    30초 메모리 캐시 — 유저가 업적 창을 열 때마다 설정을 읽지 않게. 못 읽으면 직전 값, 한 번도 못 읽었으면 오류를 던진다
//    ⚠️ 첫 읽기 실패를 코드 표로 대신하지 않는다 — 끈 업적이 받아지고 낮춘 보상이 원래 값으로 나가며, 깬 기록은 영구히 남는다
//    봇은 이 목록을 읽지 않는다(업적 보상 XP 는 Payout source "achievement" 만 본다)
import Setting from "@/models/Setting";
import { catalogFindOne } from "@/lib/catalogDraft";
import { ACH_DEFS_KEY, activeAchievementDefs, mergeAchievementDefs } from "@/lib/achievements";

const TTL_MS = 30_000;
// 라우트마다 모듈이 따로 잡혀도 한 벌
const state = globalThis.__igAchievementDefs || (globalThis.__igAchievementDefs = { at: 0, value: null, pending: null, loaded: false });

export async function loadAchievementValue({ force = false } = {}) {
  if (!force && Date.now() - state.at < TTL_MS) return state.value;
  if (state.pending) return state.pending;
  state.pending = (async () => {
    try {
      const doc = await catalogFindOne(Setting, { key: ACH_DEFS_KEY }, { select: { value: 1 } });
      state.value = doc?.value || null;
      state.loaded = true;
      state.at = Date.now();
    } catch (e) {
      console.error("업적 목록 읽기 오류:", e);
      if (!state.loaded) throw e;
      state.at = Date.now(); // 직전 값이 있으면 그 값을 30초 더 쓴다
    } finally {
      state.pending = null;
    }
    return state.value;
  })();
  return state.pending;
}

// 저장 직후 — 방금 쓴 값을 바로 지금 값으로
export function rememberAchievementValue(value) {
  state.value = value || null;
  state.loaded = true;
  state.at = Date.now();
}

export const loadActiveAchievements = async () => activeAchievementDefs(await loadAchievementValue());
export const loadAllAchievements = async (opts) => mergeAchievementDefs(await loadAchievementValue(opts));
