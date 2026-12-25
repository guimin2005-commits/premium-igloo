// 📌 Purchase 한 건이 어디서 왔는지 — 값을 내고 산 건은 itemId 가 상품 id(24자리), 보상 · 지급 · 뽑기는 아래 표지 글자다.
//    관리 구매 내역(app/api/shop/orders) · 유저 조회 구매 탭(app/api/admin/users) · 인벤토리 회수(app/api/admin/users/inventory)가 같은 목록을 쓴다.
//    새 보상 경로를 만들면(itemId 에 새 표지) 여기에도 넣는다 — 빠지면 구매 내역에 0 XP 줄로 뜬다
export const FREE_ITEM_IDS = ["grant", "season-pass", "event-pass", "goedam", "goedam-ticket", "invite", "explore"];
export const isPaidPurchase = (p) => !FREE_ITEM_IDS.includes(String(p?.itemId || ""));
