"use client";

// 📌 인벤토리 창 — 시즌 3 부터 새 창(Inventory), 그 전은 예전 창(InventoryOld). 여는 곳은 모두 여기서 가져다 쓴다(스위치 useSeason3Look).
//    보유 묶음 · 착용 카드 같은 도우미는 Inventory.js 하나. 시즌 3 이 열린 뒤에는 이 파일과 InventoryOld 를 지우고 Inventory 에서 바로 가져오면 된다
import dynamic from "next/dynamic";
import { BagOverlay as NewBag, InventoryPopup as NewPopup } from "./Inventory";
import { useSeason3Look } from "./useSeason3Look";

const OldBag = dynamic(() => import("./InventoryOld").then((m) => m.BagOverlay), { ssr: false });
const OldPopup = dynamic(() => import("./InventoryOld").then((m) => m.InventoryPopup), { ssr: false });

export function BagOverlay(props) {
  const look = useSeason3Look();
  return look == null ? null : look ? <NewBag {...props} /> : <OldBag {...props} />;
}
export function InventoryPopup(props) {
  const look = useSeason3Look();
  return look == null ? null : look ? <NewPopup {...props} /> : <OldPopup {...props} />;
}
