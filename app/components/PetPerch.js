// 📌 펫 자리(2026-11-07 운영자 "일단 카드위") — 프로필 카드 윗선 오른쪽에 걸터앉는다. 카드는 overflow-hidden 이라 카드 바깥(감싸는 칸)에 얹는다.
//    그림은 이전 디자인 그대로(public/pets — 24칸 × 2배 = 48px, 눈 깜빡임은 SVG 안). 움직임은 그때 시안과 같은 숨쉬듯 들썩(1.8초). 움직임 줄이기면 멈춘다
const PET_CSS = `
@keyframes petBob { 0%, 100% { transform: translateY(0); } 50% { transform: translateY(-2px); } }
.pet-bob { animation: petBob 1.8s ease-in-out infinite; }
@media (prefers-reduced-motion: reduce) { .pet-bob { animation: none; } }
`;

export default function PetPerch({ pet, size = 48, className = "" }) {
  if (!pet?.art) return null;
  return (
    <span aria-hidden data-pet-perch className={`pointer-events-none select-none ${className}`} style={{ width: size, height: size }}>
      <style>{PET_CSS}</style>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={pet.art} alt="" width={size} height={size} className="pet-bob block" />
    </span>
  );
}
