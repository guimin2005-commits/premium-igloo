"use client";

// 📌 12/31 항해 기록 탭의 보상 그림(운영자 "여기 UI도 좀 바꾸고 · 항해일지 UI 좀 제발") — 이름 글자뿐이던 보상을 실제 모습으로.
//    카드 테두리 · 배경 = 내 프로필 카드에 입힌 모습, 프로필 테두리 = 내 사진에, 레벨바 = 막대 그대로, 배지 · 재화 = 도트 그림.
//    r = { kind, amount, itemId, days, label } (lib/explore slimOf) · item = view.rewardItems[itemId] (없으면 이름만)
import { memo } from "react";
import ItemIcon from "./ItemIcon";
import AvatarFrame, { frameSizeOf } from "./AvatarFrame";
import { barStyleOfKey, EcBar, GhostTrailBar, CloverVineBar } from "./SceneBack";
import { ProfileCardPreview, Avatar, FitBox } from "../arctic/CosmeticPreview";
import { CURRENCY_PIXEL } from "@/lib/currencyIcons";
import { itemTypeColor } from "@/lib/items";

const MONEY = { xp: "XP", point: "빙옥", fuel: "연료", tank: "연료 탱크" };
const RARITY_C = { uncommon: "#7fd6a0", rare: "#6db4ff", epic: "#c39bff", legendary: "#ffc35a", mythic: "#ff8fc8", relic: "#6ff0e2" };

// 이름 두 줄 — [이름, 분류, 색]
export const rewardText = (r, item) => {
  if (r.kind === "tank") return [`+${r.amount}칸`, MONEY.tank, "#fff"];
  if (r.kind === "fuel") return [`+${r.amount}칸`, MONEY.fuel, "#fff"];
  if (MONEY[r.kind]) return [Number(r.amount || 0).toLocaleString(), MONEY[r.kind], "#fff"];
  return [item?.name || r.label, [item?.kind || "아이템", r.days ? `${r.days}일` : ""].filter(Boolean).join(" "), RARITY_C[item?.rarity] || "#fff"];
};

// 보상이 여럿이면 카드 한 장에 같이 입힌다 — 첫 아이템의 꾸미기에 나머지 꾸미기를 얹는다(카드 꾸미기가 아니면 첫 아이템 그대로)
export const wearAll = (list, items) => {
  const all = list.map((r) => items?.[r.itemId]).filter((x) => x?.cosmetic), first = items?.[list[0]?.itemId];
  if (all.length < 2 || !all.some((x) => x.cosmetic.skin || x.cosmetic.scene)) return first;
  const pick = (k) => all.map((x) => x.cosmetic[k]).find(Boolean) || "";
  return { ...first, cosmetic: { ...first?.cosmetic, skin: pick("skin"), scene: pick("scene"), bar: pick("bar"), frame: pick("frame") } };
};

export function Pixel({ art, size }) {
  const W = art.rows[0].length, H = art.rows.length, rects = [];
  art.rows.forEach((row, y) => {
    for (let x = 0; x < W;) {
      const ch = row[x];
      if (!art.pal[ch]) { x++; continue; }
      let e = x;
      while (e + 1 < W && row[e + 1] === ch) e++;
      rects.push(<rect key={`${x}-${y}`} x={x} y={y} width={e - x + 1} height="1" fill={art.pal[ch]} />);
      x = e + 1;
    }
  });
  return <svg aria-hidden viewBox={`0 0 ${W} ${H}`} width={size} height={size} shapeRendering="crispEdges" style={{ display: "block" }}>{rects}</svg>;
}

function Bar({ bar }) {
  const k = barStyleOfKey(bar || "");
  if (k === "ghostTrail") return <div style={{ marginLeft: 12 }}><GhostTrailBar pct={64} /></div>;
  if (k === "cloverVine") return <CloverVineBar pct={64} />;
  if (String(k).startsWith("ec")) return <EcBar kind={k} pct={64} />;
  return <div style={{ height: 10, borderRadius: 5, background: "rgba(255,255,255,.12)", overflow: "hidden" }}><div style={{ width: "64%", height: "100%", background: "#e91e3f" }} /></div>;
}

// w × h 칸 가운데에 그린다(칸 크기는 바깥이 정한다 — 그림이 늦게 와도 아무것도 안 밀린다)
const RewardArt = memo(function RewardArt({ r, item, w, h, who, dim = false }) {
  const cos = item?.cosmetic || null, box = { position: "relative", width: w, height: h, flexShrink: 0, display: "flex", alignItems: "center", justifyContent: "center", filter: dim ? "brightness(.62) saturate(.8)" : "none" };
  if (cos?.skin || cos?.scene) return <span aria-hidden style={box}><FitBox pad={0.94} max={1}><ProfileCardPreview who={who} skin={cos.skin || ""} scene={cos.scene || ""} bar={cos.bar || undefined} frame={cos.frame || ""} /></FitBox></span>;
  if (cos?.frame) {
    const fs = frameSizeOf(68), s = Math.min(w, h, 280) / fs;
    return (
      <span aria-hidden style={box}>
        <span style={{ position: "relative", width: fs, height: fs, flexShrink: 0, transform: `scale(${s})` }}>
          <span style={{ position: "absolute", left: "50%", top: "50%", transform: "translate(-50%, -50%)" }}><Avatar who={who} px={68} text="text-2xl" /></span>
          <AvatarFrame frame={cos.frame} px={68} />
        </span>
      </span>
    );
  }
  if (cos?.bar) {
    const s = Math.min((w * 0.94) / 304, h / 40, 1.9);
    return <span aria-hidden style={box}><span style={{ width: 304, height: 40, flexShrink: 0, display: "flex", alignItems: "center", transform: `scale(${s})` }}><span style={{ display: "block", width: "100%" }}><Bar bar={cos.bar} /></span></span></span>;
  }
  // 도트 그림은 16 배수로만(칸이 고르게)
  const size = Math.max(16, Math.min(224, Math.floor((Math.min(w, h) * 0.8) / 16) * 16));
  return (
    <span aria-hidden style={box}>
      {r.kind === "xp" ? <ItemIcon icon="art:xp-bolt" size={size} /> : CURRENCY_PIXEL[r.kind] ? <Pixel art={CURRENCY_PIXEL[r.kind]} size={size} /> : <ItemIcon icon={item?.icon} imageUrl={item?.imageUrl} type={item?.type || "item"} size={size} color={item?.color || itemTypeColor(item?.type || "item")} />}
    </span>
  );
});
export default RewardArt;
