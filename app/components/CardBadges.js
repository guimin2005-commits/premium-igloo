import ItemIcon from "./ItemIcon";
import { itemTypeColor } from "@/lib/items";
import { MAX_BADGES } from "@/lib/itemEffects";

// 📌 프로필 카드 배지 줄(2026-12-25 운영자 「아니 걍 랭크를 없애자」) — 이름 아래 「랭크 #N」 「상위 N%」가 있던 자리. 이름 옆은 이름이 길면 자리가 없다.
//    도트 배지(32 · 64칸)가 또렷하게 32px. 배지가 없으면 아무것도 그리지 않아 이름이 사진 가운데로 온다. room = 비어도 자리만 지킨다(세트 무대에서 벗겼을 때)
//    레벨 페이지 카드(app/level/page.js)와 미리보기 카드(app/arctic/CosmeticPreview)가 같이 쓴다. 순위는 랭킹 탭 「내 순위」 판에 있다
export default function CardBadges({ badges, room = false, className = "" }) {
  const list = Array.isArray(badges) ? badges.slice(0, MAX_BADGES) : [];
  if (!list.length && !room) return null;
  return (
    <span className={`flex items-center gap-1.5 h-8 ${className}`}>
      {list.map((b, i) => (
        <span key={b.itemId || i} title={b.name} aria-label={b.name} role="img" className="shrink-0 w-8 h-8">
          <ItemIcon icon={b.icon || ""} imageUrl={b.imageUrl || ""} type={b.type || "cosmetic"} size={32} color={b.color || itemTypeColor(b.type)} />
        </span>
      ))}
    </span>
  );
}
