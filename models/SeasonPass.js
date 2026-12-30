import mongoose from "mongoose";

// 📌 시즌 패스 설정 — 관리자가 등록하는 단일 문서(key: "main"). BotSetting 과 같은 방식.
//    진행도는 새 재화가 아니라 "이번 시즌에 번 XP"(UserXp.xp - passBaseXp)를 그대로 쓴다.
//    보상 kind — xp(봇 Payout 큐로 지급) | point(사이트가 직접 지급) | role(봇 Purchase 큐로 역할 지급)
//                | item(아이템 등록의 아이템 — Purchase 로 인벤토리에 들어가고, 역할이 있으면 봇이 붙인다. days > 0 이면 기간제)
//    📌 티어의 무료 · 프리미엄 칸은 각각 보상 목록이다(트랙당 최대 4개 — lib/seasonPass.js 의 MAX_REWARDS). 빈 보상(none)은 저장하지 않는다.
//       2026-09 이전 문서는 칸 하나가 보상 객체 하나였다 — 읽는 쪽(normalizeTiers)이 [객체] 로 읽는다(none 이면 []).
//       그래서 이 문서는 늘 .lean() 으로 읽고 normalizeTiers 를 거친다(스키마로 되살려 쓰지 않는다).
const RewardSchema = new mongoose.Schema(
  {
    kind: { type: String, default: "none", enum: ["none", "xp", "point", "role", "item"] },
    amount: { type: Number, default: 0 },    // xp·point 일 때 지급량
    roleId: { type: String, default: "" },   // role 일 때 지급할 역할
    roleName: { type: String, default: "" }, // 표시용 (역할 이름이 바뀌어도 라벨은 남게)
    itemId: { type: String, default: "" },   // item 일 때 지급할 아이템(models/Item)
    itemName: { type: String, default: "" }, // 표시용 스냅샷
    // 📌 item 일 때 기간(일) — 0 = 무기한(옛 문서는 칸이 없어 0 으로 읽는다). 상한은 lib/seasonPass.js 의 MAX_REWARD_DAYS.
    //    수령하면 상점 기간제 구매와 같은 Purchase(days · expiresAt · renewOf · startsAt)가 생기고, 만료는 봇이 회수한다
    days: { type: Number, default: 0 },
  },
  { _id: false } // 티어에 박히는 값일 뿐이라 개별 id 를 만들지 않는다
);

const TierSchema = new mongoose.Schema(
  {
    // 📌 tid — 티어의 안정 식별자("t1", "t2" …). 수령 기록(UserXp.passClaimed*)이 이 값을 담는다.
    //    배열 인덱스나 level 은 쓸 수 없다: 관리자가 시즌 도중 티어를 중간에 하나 끼워 넣으면
    //    뒤쪽 인덱스가 전부 한 칸씩 밀려, 이미 받은 티어가 "미수령"으로 돌아가 같은 보상을 두 번 받는다.
    //    티어 추가는 시즌 중에 흔히 일어나는 정상 조작이므로 위치와 무관한 id 가 필요하다.
    //    발급·보존은 lib/seasonPass.js 의 normalizeTiers 가 맡는다 (한 번 붙은 tid 는 절대 바뀌지 않는다).
    tid: { type: String, default: "" },
    level: { type: Number, default: 1 },  // 1..N — 저장할 때 need 순서대로 다시 매긴다 (표시용, 식별자가 아니다)
    need: { type: Number, default: 0 },   // 이 티어에 도달하는 데 필요한 시즌 XP
    free: { type: [RewardSchema], default: () => [] },
    paid: { type: [RewardSchema], default: () => [] },
  },
  { _id: false }
);

const SeasonPassSchema = new mongoose.Schema({
  key: { type: String, required: true, unique: true, default: "main" },
  // 관리자가 켜기 전에는 패스를 노출하지 않는다 — 티어를 다 채우기 전에 새는 걸 막는 기본 꺼짐
  enabled: { type: Boolean, default: false },
  // 프리미엄 트랙 해금가 — XP 단위로 저장한다(다른 가격 계산과 단위를 맞추려고). 결제는 빙옥만:
  //    xpToPoint(unlockPrice) 빙옥(lib/pointRate.js). 서버 부스터는 사지 않아도 자동으로 열린다(lib/seasonPass.js)
  unlockPrice: { type: Number, default: 50000 },
  // 이벤트 할인 — salePrice(XP 단위) · saleUntil(이 시각이 되면 끝). 둘 다 있고 정가보다 싸야 적용된다(lib/seasonPass.js passPriceOf)
  //    2026-12-31 운영자 "이벤트로 시즌 패스 할인 해서 50개 · 3월달까지"(시즌 3 정가 100 빙옥)
  salePrice: { type: Number, default: 0 },
  saleUntil: { type: Date, default: null },
  // 티어는 need 오름차순으로만 저장된다 (정렬·검증은 lib/seasonPass.js 의 normalizeTiers)
  tiers: { type: [TierSchema], default: [] },
  // 다음에 발급할 tid 번호 — 삭제된 티어의 tid 를 재사용하지 않으려고 문서에 들고 다닌다.
  // (재사용하면 지운 티어를 받았던 유저의 기록이 새 티어의 수령 기록으로 둔갑한다)
  nextTid: { type: Number, default: 1 },
  updatedAt: { type: Date, default: Date.now },
});

export default mongoose.models.SeasonPass || mongoose.model("SeasonPass", SeasonPassSchema);
