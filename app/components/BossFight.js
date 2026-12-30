"use client";

// 📌 보스 「문지기」 전투 — 1인칭 자유 비행(11/16 운영자 "자유롭게 이동" → 자유 비행 · "총알 무한 자동" → 눌러야 쏨 + 과열 · 부스터 · 내 체력 띠 · 패턴 늘림)
//   전장 = 보스를 둘러싼 큰 공(반지름 1700 · 11/22 넓힘, 5단계는 줄어듦). 밖으로 나가면 밀려 들어온다
//   조작 — PC(11/16 FPS 자리): 마우스로 고개(화면을 한 번 누르면 마우스가 잠김 · Esc 로 풀리며 멈춤), W/A/S/D 앞 · 옆 · 뒤, Space 위 · C 아래,
//          Shift 부스터(누르는 동안 게이지가 닳음), 왼쪽 클릭 누르는 동안 쏨(탄창 60 · R 장전), E 누르는 동안 보스 쪽 고정, Esc 멈춤
//          기체 스킬(11/22 승인 "이대로 만들어"): Q 유도 미사일 · F 위상 회피(2칸 · 완벽 회피 = 느려짐 + 반격) · X 일식 어뢰(궁극기 — 직접 몰고 들어가 블랙홀 → 폭발). 코로나 조각 아이템은 안 씀
//          수리 키트(11/17): 단계마다 보스 체력 절반 아래 1개 확정 + 포탑 · 발전 드론 부술 때 10% — 닿으면 체력 +25
//   📌 11/16 개편 "총 갈기기만 해서 잡으면 끝" → 단계마다 약점 · 공략 하나(약점 금색 큰 숫자 · 장갑 회색 작은 숫자 1/5)
//          1 포탑 넷을 부숴야 엔진 노심이 열림 · 2 발전 드론 셋을 부수면 방어막 8초 꺼짐 · 3 충전구를 맞혀 레일포를 끊으면 3초 기절
//          4 눈 앞은 단단하고 뒤통수가 약점(노려보기 뒤 2초 굳음) · 5 검은 껍질을 미사일 · 코로나 폭발로 깨면 10초 노출
//          맞으면 조준점 둘레에 맞은 쪽 붉은 호 + 체력 옆에 공격 이름 · 화면 밖에서 오는 탄은 가장자리 경고
//          ⚠ Ctrl(Ctrl+W 탭 닫힘) · 오른쪽 클릭(브라우저 마우스 제스처)은 쓰지 않는다
//          폰(BossPad): 왼쪽 반 엄지 = 움직이기 스틱, 그 위 화살표 = 위아래, 오른쪽 반 끌기 = 고개(쏘기를 누른 채 끌어도), 쏘기 둘레에 부스터 · 회피 · 미사일 · 일식 · 고정(켜고 끔) · 장전
//   그림 — ./bossFP.js(도트 1인칭, 그래픽 손보기는 나중) · 소리 — lib/bossSfx · lib/bossBgm(웅장 + 긴박 + 우주)
//   결과는 부모가 서버로(onEnd → /api/explore/boss end, 연습은 서버 안 거침). 이 부품은 깬 단계 · 이김 · 쓴 코로나만 알린다
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { bossSfx as sfx, loadBossSamples } from "@/lib/bossSfx";
import { startBossBgm, stopBossBgm, setBossBgmLevel, applyBossBgmVolume } from "@/lib/bossBgm";
import { getBgmVolume, isBgmMuted, setBgmVolume, setBgmMuted } from "@/lib/exploreBgm";
import { getSfx, setSfx } from "@/lib/sfx";
import { makeBossFP, loadBossArt, flagWorld, V3, FLAG_S } from "./bossFP";
import { GUN, bakeGun, drawGuns } from "./bossGun3D";
import { bakeCockpit, drawCockpit } from "./bossCockpit";
import { drawHud } from "./bossHud";
import { BossNum } from "./bossNum";
import { FLAG_PTS, FLAG_HIT as FLAG_HIT_M } from "./bossFlagModel";
import { RINGS, ringNormal, ringFrame, ringPoint, RING_EYES } from "./bossEyeModel";
import { makeBoss3D } from "./boss3d";
import BossPause from "./BossPause";
import BossPad from "./BossPad";
import { bossFilm, FILM_SEC, FILM_CUES, bossEnding, END_SEC, END_LINES, END_CUES, loadStation, drawStation, stationReady } from "./bossFilm";
import { EXPLORE_ENDINGS } from "@/lib/exploreStory";
import { useAdminView } from "./AdminView";

// 📌 12/30 첫 도전 — 조작 연습(직접 해 보면 넘어감 · 글은 키와 동작 이름만) → 시작 애니(bossFilm.js) → 전투. 이 기기에서 한 번만, 관리 도구 「문지기 연습」은 볼 때마다
const PRE_KEY = "bossIntro";
const TUT = [
  { k: "move", name: "움직이기", keys: ["W", "A", "S", "D"], touch: "왼쪽 화면 끌기" },
  { k: "fire", name: "쏘기", keys: ["왼쪽 클릭"], touch: "쏘기" },
  { k: "phase", name: "회피", keys: ["F"], touch: "회피" },
  { k: "mis", name: "미사일", keys: ["Q"], touch: "미사일" },
  { k: "ult", name: "일식", keys: ["X"], touch: "일식" },
];

export const BOSS_STAGES = [
  // 11/19 운영자 "눈 뜸이 뭐냐 눈 뜸이.." — 단계 이름을 지금 공격에 맞게(1 일제사 · 2 방어막 + 들이받기 · 4 노려보기)
  { name: "일제 포격", hp: 1500, boss: "flag" },
  { name: "방벽 돌격", hp: 1650, boss: "flag" },
  { name: "함교 붕괴", hp: 1800, boss: "flag" },
  { name: "깨어난 시선", hp: 4000, boss: "eye" }, // 11/19 최종 보스답게 1800 → 4000 · 2000 → 6000(세 구간)
  { name: "지평선 붕괴", hp: 6000, boss: "eye" },
];
// 단계마다 체력 줄 색(기함은 갈수록 붉게 · 눈은 금빛 → 주황)
const LAYER = [{ col: "#b98cff", dark: "#7d4fc0" }, { col: "#ff7ad1", dark: "#b03f8c" }, { col: "#ff5a6e", dark: "#b02a3c" }, { col: "#ffc35a", dark: "#e8892e" }, { col: "#ff8a3d", dark: "#c4501b" }];
// 단계 결산 — 점수 · 등급
const stageScore = (st) => { const acc = st.shots ? st.hits / st.shots : 0, weakR = st.hits ? st.weak / st.hits : 0, sc = Math.round(1000 + Math.max(0, 90 - st.t) * 8 + acc * 600 + weakR * 600 + Math.max(0, 100 - st.taken) * 4); return { sc, acc, grade: sc >= 2600 ? "S" : sc >= 2100 ? "A" : sc >= 1600 ? "B" : "C" }; };
const mmss = (t) => `${Math.floor(t / 60)}:${String(Math.floor(t % 60)).padStart(2, "0")}`;
const BOSS_NAME = { flag: "잠식된 선발대 기함", eye: "지평선의 눈" };
// 단계마다 번갈아 나오는 공격(체력 반 아래면 사이 간격이 짧아지고 몇몇은 겹해진다)
// 📌 11/17 패턴 새로(운영자 "패턴이 재미가 단 한 개도 없어") — 모든 공격은 예고 → 피하기 → 반격 틈, 끝없이 나오는 탄 없음(사이 쉬는 틈)
//   1 측면 일제사(탄막 벽 세 겹 · 벽마다 틈) · 포탑 · 함재기 출격(다 잡으면 격납고 5초 약점)
//   2 들이받기(붉게 달아오름 + 1초 예고선 → 돌진 → 2초 비틀거림) · 기뢰(쏘면 연쇄 폭발) · 함재기 · 포탑
//   3 회전 레이저(함교에서 세 줄이 부채꼴로 쓸고 감) · 레일포(충전구 28타로 끊기) · 잔해 · 함재기
//   4 노려보기 · 시선 감옥(둘레 고리가 조여 옴, 틈 하나) · 눈 구슬(3초 쫓다 터짐) · 촉수 셋(부수면 눈이 움찔)
//   5 끌어당김 · 눈 구슬 · 노려보기 · 시선 감옥 · 촉수 · 일식 고리 — 체력 10% 아래면 쉬는 틈이 짧아짐
// 11/20 새 전투 규칙(승인) — 큰 공격 → 작은 공격 둘 → 큰 공격 … · 절반부터 새 공격이 섞이고 작은 공격 둘이 겹치기도 함(5단계는 늘 겹침)
//   큰 공격을 버티면 3초 약점: 1 스쳐 지나가기 → 포탑 과열(포탑이 다 깨졌으면 노심) / 2 충격파 → 방어막 꺼짐 / 3 레일포 저격 → 충전구 과열 / 4 노려보기 쏘는 동안 눈동자 / 5 동공 붕괴 터진 뒤 눈동자
const BIG = ["flyby", "ram", "rail", "abyss", "suck"]; // 11/22 눈 새 패턴(운영자 "패턴 그대로 만들어") — 4단계 심연 포격 · 5단계 지평선 흡입(예전 시선 쓸기 · 동공 붕괴 대신) // 11/22 2단계 큰 공격은 들이받기(충격파는 방어막이 다시 켜질 때만)
const SMALL = [["broadside", "launch"], ["launch", "mines"], ["rotor", "debris"], ["ringeyes", "watchers"], ["guil", "ringeyes", "tentacles"]]; // 12/23 운영자 승인 — 2단계는 큰 공격(들이받기)이 작은 공격에도 있어 셋 중 둘이 들이받기였음 → 함재기 · 기뢰 / 4 · 5단계는 큰 공격 둘이 번갈아 나오니 작은 공격에서 뺌
const BIG2 = [null, null, "rotor", "guil2", "abyss"], BIG2_HALF = [0, 0, 1, 0, 0]; // 번갈아 나오는 두 번째 큰 공격(3단계는 절반부터)
const CUE = { flyby: ["측면 사격", 1.1], ram: ["들이받기", 1.3], rail: ["레일포", 1.4], rotor: ["회전 레이저", 0.9], abyss: ["심연 포격", 1.4], suck: ["지평선 흡입", 3.0], guil2: ["고리 참수", 1.25] }; // 큰 공격 예고 — 이름 · 맞기 시작할 때까지(초, 띠가 줄어듦)
const RAM = { warn: 1.3, lock: 0.5, go: 1.1, v: 680 }, RWAVE = { warn: 0.7, v: 620, max: 780, tube: 26 }; // 11/22 눈 작은 공격 = 고리 눈 일제 사격 · 고리 참수 · 감시자 / 5단계는 심연 포격 · 고리 참수 · 고리 눈 · 촉수
const HALF_ADD = ["mines", null, null, null, null]; // 11/22 눈 단계는 그림판 배치대로(끌림은 지평선 흡입이 맡음)
const CONFLICT = { guil: ["ringeyes", "abyss", "guil"], ringeyes: ["guil", "ringeyes"], abyss: ["guil", "abyss", "suck"], suck: ["abyss", "suck"] }; // 같이 나오면 안 되는 것(바깥 고리를 둘이 같이 씀 · 큰 빛 둘)
const ABYSS = { warn: 1.4, lock: 0.5, fire: 2.0, turnW: 1.1, turnF: 0.2, r: 95 }, SUCK = { pull: 3.0, acc0: 120, acc1: 520, horizon: 300, shellV: 1500, shellMax: 2600 }, GUIL = { warn: 1.25, lock: 0.25, sweep: 1.35, back: 0.4, pad: 12, track: 230, next: 0.45 }, REYES = { warn: 0.6, gap: 0.3, v: 1080 }; // 11/22 2단계 「틈」(막 안에 들어가기) 없앰
// 5단계 구간(체력 66% · 15%) — 1 위 패턴 + 중력 / 2 전장 줄어듦 + 동공 붕괴 / 3 초신성(신경 마디 셋을 부숴 끊기)
const P5 = [["sweep", "ring2", "watchers", "tentacles", "orbs"], ["collapse", "sweep", "ring2", "watchers", "collapse", "tentacles"], ["orbs", "ring2"]];
const phase5 = (hp) => (hp > BOSS_STAGES[4].hp * 0.66 ? 0 : hp > BOSS_STAGES[4].hp * 0.15 ? 1 : 2);
const BEAM_EXT = 0.38, beamLen = (dt0) => 2600 * (0.04 + 0.96 * (1 - (1 - Math.min(1, Math.max(0, dt0 / BEAM_EXT))) ** 2)); // 11/22 빛 기둥이 뻗는 길이(그림 boss3dFx 와 같은 식) — 뻗은 데까지만 맞음
const PAT_DUR = { guil2: 7.6, abyss: 3.8, suck: 4.9, guil: 5.3, ringeyes: 1.6, flyby: 4.2, shock: 2.6, breach: 1.0, sweep: 3.2, watchers: 1.6, ring2: 3.0, collapse: 3.8, broadside: 2.6, turret: 1.4, launch: 1.2, ram: 3.4, mines: 1.6, rotor: 4.4, rail: 2.3, debris: 1.6, gaze: 2.5, cage: 3.4, orbs: 1.8, tentacles: 1.2, pull: 3.3, eclipse: 1.0, ring: 0.9, wall: 2.4 };
const DMG = { abyss: 42, suck: 48, guil: 30, wave: 30, sweep: 35, watcher: 25, ringorb: 14, nova: 50, node: 0, orb: 12, dart: 10, shard: 12, mine: 22, drone: 18, missile: 20, rail: 40, beam: 30, gaze: 35, body: 20, edge: 10, ram: 40, fighter: 15, chunk: 18, eyeorb: 18 };
const MAXHP = 100;
// 📌 11/16 운영자 "기본 쏘는 양도 너무 적고, 부스터 쿨은 너무 빠르게 돌고" — 연사 0.1 → 0.07초 · 과열까지 약 3초 → 5초(한 번 0.032 → 0.014) · 부스터 1.6 → 4초
//    "딜량도 좀.." — 한 발 피해 1.2(계속 맞히면 한 단계 약 1분)
// 부스터 — 가득 찬 게이지로 BOOST_SEC 초 동안 BOOST_SPD 로 날고, 떼면 0.4초 뒤부터 BOOST_FILL 초에 걸쳐 다시 참
export const BOOST_SEC = 2.4, BOOST_FILL = 7, BOOST_SPD = 820; // 11/17 "부스터도 너무 빨리 차지 않니" — 차는 시간 4 → 7초 · 떼고 1초 뒤부터
// 장전 — 탄창 MAG 발 · 장전 RELOAD 초
export const MAG = 54, RELOAD = 0.8; // 11/22 연사 빨라져 36 → 54(다 쓰는 데 4초쯤 그대로) // 11/20 묵직한 탄(한 발씩 번갈아 · 0.12초) — 예전 60발(두 발씩 0.07초) · 11/21 운영자 "장전 속도 너무 느려" → 장전 1.4 → 0.8초(탄창 갈아 끼우기 모션)
const BOLT = { dt: 0.075, dmg: 2.15, pw: 1.75, mob: 1.9 }; // 11/22 운영자 "평타 나가는 속도 · 발사가 너무 느림" → 0.12초 → 0.075초(초당 8 → 13발) · 한 발 피해는 그만큼 줄여 초당 피해는 그대로
// 기체 스킬 — Q 유도 미사일(쿨 8초 · 6발) · F 과부하 사격(쿨 18초 · 5초 동안 연사 2배 · 장전 없음 · 굵은 탄) · X 코로나 폭발(약점 피해 fill 만큼 · 가만있어도 passive 초에 다 참)
//   11/17 "궁이 너무 빨리 찬다" → fill 600 → 1500 · passive 100 → 240
export const SKILL = { mis: { cd: 8, n: 6 }, ov: { cd: 18, t: 5 }, ult: { fill: 0.9, passive: 240 } }; // 11/20 "궁극기도 너무 빨리 차" — fill = 단계 체력 비율
const KIT_HEAL = 25, KIT_LIFE = 14;
// 11/20 「빛 먹기」(승인) — 흡수 렌즈 · 반사 · 빛 조각 · 잡몹 빛 덩어리 · 일식(3칸 다 차야 · 단계 체력 25% + 약점 5초)
const ABS = { t: 0.4, perfect: 0.12, cd: 1.0, range: 190, cos: 0.6 }, LIGHT_PER = { bullet: 0.006, refl: 0.004 };
const DROP = { fighter: 0.025, drone: 0.02, watcher: 0.03, chunk: 0.01, eyeorb: 0.01, mine: 0.007, tentacle: 0.02, node: 0.017 };
const WARP = { fighter: 0.8, drone: 0.8, tentacle: 1.1, watcher: 1.1 }; // 11/22 운영자 "잡몹이 뿅 하고 생기지 말고 빌드업" — 이 시간 동안 그 자리에 빛이 모이고(충전 빛) 뒤쪽 45% 에 몸이 커지며 그려진 뒤 섬광과 함께 움직임(그동안 안 맞고 안 쏨 · 함재기 · 드론은 기함 구멍에 붙어 있다 튀어 나감) // 11/22 운영자 "잡몹 처치 궁극기 포인트 너무 많음" → 셋 중 하나로(전투기 7% → 2.5%)
const ECLIPSE = { dmg: 0.25, weak: 5, cone: 0.7 };
const ABSORBABLE = new Set(["orb", "ringorb", "dart", "shard", "missile", "eyeorb"]);
// 11/20 밸런스(승인) — 광자포는 단계 체력의 최대 10%(약점에 6초 유지) · 아무 데나 5%
// 📌 11/22 스킬 묶음(운영자 "스킬은 하나 밖에 없고" · "궁극기 좀 제발 그냥 바꿔라" → 설계 한 장 승인 "이대로 만들어")
//   F 위상 회피 — 누른 방향(없으면 가던 쪽 · 서 있으면 오른쪽)으로 0.25초 순간 이동 · 그동안 안 맞음 · 2칸(한 칸 4초씩 차례로 참)
//     맞기 직전 0.2초 안에 피하면 완벽 회피 = 0.5초 느려짐 + 반격 3초(내 탄 피해 2배) + 쓴 칸 돌려받음 + 일식 게이지 +8%
//   X 일식 어뢰(6초 광선 걷음) — 두 포신이 모여 0.35초 모음(거의 멈춤) → 어뢰 시점으로 최대 4초 조종(마우스 · 폰 끌기, 점점 빨라짐 · 내 기체는 안 맞음 · 다시 X 면 그 자리)
//     → 닿은 자리(보스에 닿으면 보스에 붙음) 블랙홀 1.2초 — 둘레 탄 · 잡몹을 빨아들임 → 일식 폭발 + 0.6초 느린 화면 → 내 자리로
//     피해: 열린 약점 25% + 약점 5초 / 몸통 12% / 빗나가면 빨아들이기만. 날아가는 동안 약점 시간은 멈춰 둠(열린 약점에 꽂으러 가는 사이 닫히지 않게)
const PHASE = { t: 0.3, dist: 450, n: 2, cd: 5.5, // 11/22 운영자 "회피 시간 늘리고 대신 더 멀리" → 다시 차는 시간 4 → 5.5초 · 거리 260 → 450 · 순간 이동 0.25 → 0.3초
  perfect: 0.2, slow: 0.5, ctr: 3, ult: 0.08 };
const TORP = { charge: 0.18, fly: 4, v0: 900, v1: 2600, // 11/22 운영자 "궁 더 빠르게 나가게" → 모음 0.35 → 0.18초 · 처음 380 → 900 · 끝 1500 → 2600(빨리 붙음)
  turn: 3.2, hole: 1.2, suck: 520, burst: 360, slow: 0.6, back: 0.45, weak: 0.25, body: 0.12, weakSec: 5 };
const TORP_FIXED = new Set(["slab", "tentacle", "watcher", "node"]); // 빨려 오지 않는 것(박혀 있음)
const STAGE_HEAL = 40; // 단계 깰 때 기체 수리
// 조작(11/19) — 마우스 한 칸에 SENS_BASE × 감도 배수(rad) · 고개는 위아래 PIT_MAX 까지(수평선 고정)
const SENS_BASE = 0.0012, PIT_MAX = 1.4, SENS_KEY = "bossSens";
const readSens = () => { try { const v = parseFloat(localStorage.getItem(SENS_KEY)); return v >= 0.3 && v <= 2.5 ? v : 1; } catch { return 1; } };
const DMG_NAME = { abyss: "심연 포격", suck: "지평선", guil: "고리 참수", wave: "충격파", sweep: "시선 쓸기", watcher: "감시자 눈", ringorb: "강착 고리", nova: "초신성", ram: "들이받기", fighter: "함재기", chunk: "잔해", eyeorb: "눈 구슬", tentacle: "촉수", orb: "탄", dart: "포탑 탄", shard: "파편", mine: "기뢰", drone: "드론", missile: "미사일", rail: "레일포", beam: "빛 기둥", gaze: "노려보기", body: "부딪힘", edge: "소용돌이" };
const TURRET_HP = 45, GEN_HP = 20, HULL_SEC = 14, CUT_NEED = 28, SHELL_HP = 6, BUBBLE_R = 260; // 11/22 운영자 "보호막 깨는 건 오래, 때릴 시간은 짧아 불쾌" → 발생기 30 → 20 · 꺼진 시간 8 → 14초
// 📌 11/22 평타(운영자 "평타에 콤보가 생긴다거나 전통 fps면 치명타 부분이라도" → 세 줄 안 "이대로 만들어")
//   치명타 부위(헤드샷) — 기함 함교 · 눈 동공 한가운데: 언제나 2배(장갑 무시) · 약점이 열린 동안이면 곱해서 4배 · 금색 큰 숫자 + 「딩」
//   콤보 — 보스를 맞힐 때마다 +1(치명타 +2) · 10콤보마다 피해 +10%(최대 +50%) · 1초 못 맞히면 끊김(장전 중엔 안 셈)
// 12/30 운영자 "눈까리 보스전 난이도 더 올려 · 치명타 때리기도 사실 너무 쉬워서" — 눈 단계만: 동공 치명타 반지름 60 → 34 · 약점 3 → 2초(WEAK_PUPIL) · 쉬는 틈 0.9 → 0.45초(EYE_GAP) · 4단계도 늘 겹침 · 추적 · 연사 · 피해 · 떠도는 폭 올림(예고 시간은 그대로)
const CRIT = { x: 2, eyeR: 34 }, COMBO = { step: 16, add: 0.1, max: 5, gap: 1 }; // 11/22 연사 빨라져 10 → 16맞힘마다 한 단(단 오르는 시간은 그대로)
const BRIDGE_HIT = FLAG_HIT_M.reduce((bi, h, i, a) => (h[1] === 0 && Math.hypot(h[0] - FLAG_PTS.bridge[0], h[2] - FLAG_PTS.bridge[2]) < Math.hypot(a[bi][0] - FLAG_PTS.bridge[0], a[bi][2] - FLAG_PTS.bridge[2]) ? i : bi), 0); // 함교 맞는 공
// 11/20 약점 — 큰 공격을 버틴 뒤 3초만 ×2 · 그 밖은 기함 장갑 ×0.3 · 눈 몸 ×1 · 공격 사이 0.9초 · 돌파 구멍(방어막) · 엄폐 잔해 판
const WEAK_SEC = 3, WEAK_PUPIL = 2, WEAK_X = 2, ARMOR_FLAG = 0.35, EYE_BODY = 1.25, PAT_GAP = 0.9, EYE_GAP = 0.45, GATE_COS = 0.77, SLAB_R = 70;
const WEAK_NAME = { turrets: "포탑 과열", core: "노심 노출", hull: "방어막 꺼짐", port: "충전구 과열", pupil: "눈동자 노출" };
// 11/19 기함 = flag5 승인 모형(bossFlagModel) — 찢긴 노심 · 레일포 충전구 · 포탑 넷 · 맞는 공
const CORE = FLAG_PTS.core, NOSE = FLAG_PTS.nose;
// 마우스 잠금 — 가속 없는 움직임(윈도 크롬이 가끔 크게 튀는 값을 줌 · 11/16 "시점이 튐")
const lockMouse = (el) => { if (!el?.requestPointerLock) return; const plain = () => { try { el.requestPointerLock()?.catch?.(() => {}); } catch {} }; try { const r = el.requestPointerLock({ unadjustedMovement: true }); if (r?.catch) r.catch(plain); } catch { plain(); } };
// 돌려 보기 — a 를 b 쪽으로 최대 ang(rad)
const turnToward = (a, b, ang) => { const d = Math.acos(clamp(V3.dot(a, b), -1, 1)); if (d <= ang || d < 1e-4) return b; return V3.norm(V3.add(a, V3.mul(V3.sub(b, a), ang / d))); };
const TAU = Math.PI * 2;
const ARENA = 2600, EYE_ARENA = 2000, EYE_MIN = 1250, FLOW_V = 240; // 11/29 운영자 "눈 보스전 때 좀 더 맵 크기를 줄여도" → 눈 단계(4 · 5)만 2600 → 2000(5단계 끝 1600 → 1250) · 넘어갈 때 초당 350 씩 좁혀 옴(arenaGoal) // 11/22 운영자 "맵 더 넓게 · 끝에 이유" → 1안 「폭풍의 눈」: 반지름 1700 → 2600(5단계 끝 1050 → 1600) · 끝 320 안에서 소용돌이 흐름에 옆으로 떠밀림(FLOW_V) // 11/22 운영자 "맵 제한 넓히던지 · 답답해" → 1200 → 1700(5단계 줄어드는 끝도 650 → 1050)
const C = { cy: "#00f0ff", cyL: "#c8feff", gold: "#ffc35a", cream: "#fff6dc", ink: "#05060f", red: "#ff6a8a", mag: "#ff5fae" };
const SP = { line: "rgba(127,233,255,.42)", hi: "#7fe9ff", fill: "rgba(8,10,30,.84)", sub: "#93a6cf", amber: "#ffc35a" };
const HIT_MAT = { fighter: "light", missile: "light", drone: "crystal", mine: "rock", chunk: "rock", slab: "rock", tentacle: "flesh", watcher: "flesh", eyeorb: "flesh", node: "flesh" }; // 12/24 맞는 재질마다 소리가 다름
const cutPoly = (k) => `polygon(${k}px 0, 100% 0, 100% calc(100% - ${k}px), calc(100% - ${k}px) 100%, 0 100%, 0 ${k}px)`;
const rnd = (a, b) => a + Math.random() * (b - a);
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const segDist = (p, a, b) => { const ab = V3.sub(b, a), t = clamp(V3.dot(V3.sub(p, a), ab) / (V3.dot(ab, ab) || 1), 0, 1); return V3.len(V3.sub(p, V3.add(a, V3.mul(ab, t)))); };
const randDir = () => { for (;;) { const d = [rnd(-1, 1), rnd(-1, 1), rnd(-1, 1)], l = V3.len(d); if (l > 0.2 && l <= 1) return V3.mul(d, 1 / l); } };
const FLAG_HIT = FLAG_HIT_M, PODS = FLAG_PTS.turrets, HULL_TOP = FLAG_PTS.hullTop;
const bgmLevel = (st) => (st <= 1 ? 1 : st === 2 ? 2 : st === 3 ? 2 : 3);

// 📌 보스 체력 띠(예전 판 유지 — 11/16 "보스바는 왜 바꿔") — 잘린 모서리 테 · 줄어드는 쪽은 오른쪽 · 방금 깎인 만큼 밝게 남았다가 따라 줄어듦 · 칸 눈금
//    11/17 "체력바 뒤에 체력바가 있고 그래야지" — 다음 단계 줄(under)이 뒤에 깔려 있어 지금 줄이 닳으면 드러남(몇 줄 남았는지 숫자는 안 보임)
function BossBar({ frac, lag, col, dark, under, ticks = 10, h = 12 }) {
  return (
    <div style={{ position: "relative", height: h + 4, clipPath: cutPoly(5), background: "rgba(127,233,255,.35)", padding: 2 }}>
      <div style={{ position: "relative", height: h, clipPath: cutPoly(4), background: under || "#0a0c1f", overflow: "hidden" }}>
        <i style={{ position: "absolute", left: 0, top: 0, bottom: 0, width: `${lag * 100}%`, background: "#fff6dc", opacity: 0.85 }} />
        <i style={{ position: "absolute", left: 0, top: 0, bottom: 0, width: `${frac * 100}%`, background: col, boxShadow: `inset 0 -${Math.max(2, Math.round(h / 4))}px 0 ${dark}, inset 0 2px 0 rgba(255,255,255,.28)` }} />
        {Array.from({ length: ticks - 1 }, (_, i) => <i key={i} style={{ position: "absolute", top: 0, bottom: 0, left: `${((i + 1) / ticks) * 100}%`, width: 1, background: "rgba(5,4,12,.55)" }} />)}
      </div>
    </div>
  );
}

// 📌 내 기체 체력 띠 — B 얇은 선 결(11/16 운영자 "b인데 좀 더 크게"): 바탕 가는 실선 위에 띠 · 양 끝 세로 눈금 · 줄어드는 쪽은 오른쪽 · 방금 깎인 만큼 밝게 남았다 따라 줄어듦
function HpBar({ frac, lag, col, dark, h = 12 }) {
  return (
    <div style={{ position: "relative", height: h + 8 }}>
      <i style={{ position: "absolute", left: 0, right: 0, top: "50%", height: 1, background: "rgba(201,195,255,.45)" }} />
      <i style={{ position: "absolute", left: 0, top: 0, bottom: 0, width: 2, background: "#c9c3ff", boxShadow: "0 0 0 1px #05040c" }} />
      <i style={{ position: "absolute", right: 0, top: 0, bottom: 0, width: 2, background: "#c9c3ff", boxShadow: "0 0 0 1px #05040c" }} />
      <div style={{ position: "absolute", left: 7, right: 7, top: 4, bottom: 4 }}>
        <i style={{ position: "absolute", left: 0, top: 0, bottom: 0, width: `${lag * 100}%`, background: "rgba(255,246,220,.85)" }} />
        <i style={{ position: "absolute", left: 0, top: 0, bottom: 0, width: `${frac * 100}%`, background: col, boxShadow: `0 0 0 1px #05040c, inset 0 -${Math.max(2, Math.round(h / 3))}px 0 ${dark}` }} />
      </div>
    </div>
  );
}

// 📌 11/22 운영자 HUD 시안 「C 계기」 고름 — 보스: 갈매기 토막 띠(줄면 토막째 꺼짐 · 방금 깎인 토막은 크림 · 빈 토막은 다음 단 색 흐리게) / 기체: 육각 숫자 + 눈금 스무 개 / 알림: 계기판 위 경고 띠(위험 = 빗금 · 회복 = 민트 · 잘함 = 금 · 그 밖 = 시안)
const INK_SH = "0 1px 0 #05040c, 1px 0 0 #05040c, -1px 0 0 #05040c, 0 -1px 0 #05040c";
function BossBarC({ frac, lag, col, under, phone }) {
  const N = phone ? 16 : 24, ch = phone ? 4 : 6;
  return (
    <div style={{ display: "flex", gap: phone ? 2 : 3, padding: phone ? 4 : 5, background: "rgba(8,10,30,.82)", borderTop: `2px solid ${SP.amber}` }}>
      {Array.from({ length: N }, (_, i) => { const f = clamp(frac * N - i, 0, 1), l = Math.max(f, clamp(lag * N - i, 0, 1)), e = under ? `${under}38` : "rgba(147,166,207,.16)", fp = (f * 100).toFixed(2), lp = (l * 100).toFixed(2); return <i key={i} style={{ display: "block", flex: 1, height: phone ? 10 : 14, clipPath: `polygon(0 0,calc(100% - ${ch}px) 0,100% 50%,calc(100% - ${ch}px) 100%,0 100%,${ch}px 50%)`, background: f >= 1 ? col : l <= 0 ? e : `linear-gradient(90deg,${col} 0 ${fp}%,${C.cream} ${fp}% ${lp}%,${e} ${lp}% 100%)` }} />; })}{/* 11/22 운영자 "실시간으로 다는 모습이 안 보임" — 칸 안에서도 바로 줄어듦(예전엔 칸째 꺼져 4%마다 움직임) */}
    </div>
  );
}
function CraftC({ hp, lag, shown, low, hurt, phone }) {
  if (!phone) return null; // 11/28 운영자 시안 A — PC 는 bossHud 가 계기판 왼쪽 아래 판으로 그림(계기판과 같이 흔들림)
  const on = low ? C.red : "#7fe9ff", e = "rgba(127,233,255,.14)";
  return (
    <div style={{ position: "relative", width: 218, height: 48, clipPath: "polygon(0 0,198px 0,218px 20px,218px 48px,0 48px)", background: "#5a6285", textShadow: "none" }}>
      <div style={{ position: "absolute", left: 0, top: 0, right: 0, bottom: 2, clipPath: "polygon(0 0,197px 0,216px 19px,216px 46px,0 46px)", background: "rgb(27,30,48)" }}>
        <span style={{ position: "absolute", left: 12, top: 4, fontSize: 12, lineHeight: 1, fontWeight: 900, color: "#93a6cf", letterSpacing: ".06em" }}>기체</span>
        <BossNum v={Math.ceil(shown)} h={18} col={low ? C.red : "#fff"} style={{ position: "absolute", left: 11, top: 20 }} />
        <span style={{ position: "absolute", left: 66, top: 5, fontSize: 12, lineHeight: 1, fontWeight: 900, color: C.red, whiteSpace: "nowrap" }}>{hurt}</span>
        <div style={{ position: "absolute", left: 66, top: 24, display: "flex", gap: 3 }}>
          {Array.from({ length: 10 }, (_, i) => { const f = clamp(hp / 10 - i, 0, 1), l = Math.max(f, clamp(lag / 10 - i, 0, 1)), fp = (f * 100).toFixed(1), lp = (l * 100).toFixed(1); return <i key={i} style={{ display: "block", width: 11, height: 10, transform: "skewX(-20deg)", boxShadow: "0 0 0 1px #05040c", background: f >= 1 ? on : l <= 0 ? e : `linear-gradient(90deg,${on} 0 ${fp}%,${C.cream} ${fp}% ${lp}%,${e} ${lp}% 100%)` }} />; })}
        </div>
      </div>
    </div>
  );
}
const CALL_COL = { danger: "#ff5a6e", heal: "#5dffb0", good: "#ffc35a", info: "#7fe9ff" };
function CallIcon({ t, s }) {
  if (t === "danger") return <svg width={s} height={Math.round(s * 0.88)} viewBox="0 0 16 14" style={{ display: "block" }}><path d="M8 .5L15.6 13.5H.4Z" fill="#ff5a6e" /><rect x="7.1" y="4.6" width="1.8" height="4.6" fill="#05040c" /><rect x="7.1" y="10.2" width="1.8" height="1.8" fill="#05040c" /></svg>;
  if (t === "heal") return <svg width={s} height={s} viewBox="0 0 14 14" style={{ display: "block" }}><path d="M5 1h4v4h4v4H9v4H5V9H1V5h4z" fill="#5dffb0" /></svg>;
  if (t === "good") return <svg width={s} height={s} viewBox="0 0 16 16" style={{ display: "block" }}><path d="M8 0L9.6 6.4 16 8 9.6 9.6 8 16 6.4 9.6 0 8 6.4 6.4Z" fill="#ffc35a" /></svg>;
  return <svg width={s} height={s} viewBox="0 0 14 14" style={{ display: "block" }}><path d="M7 1L13 7 7 13 1 7Z" fill="#7fe9ff" /></svg>;
}
function CallC({ call, phone }) {
  const col = CALL_COL[call.type] || CALL_COL.info, hz = call.type === "danger";
  const side = hz ? { width: phone ? 18 : 28, background: `repeating-linear-gradient(-45deg, ${col} 0 6px, #05040c 6px 12px)` } : { width: phone ? 6 : 8, background: col };
  return (
    <div style={{ position: "absolute", left: "50%", ...(phone ? { top: "23%" } : { bottom: 138 }), transform: "translateX(-50%)", pointerEvents: "none", animation: "bossCallIn .16s steps(3, end) both" }}>
      <style>{"@keyframes bossCueT{to{transform:scaleX(0)}}@keyframes bossCallIn{0%{opacity:0;transform:translateX(-50%) scaleY(.2)}100%{opacity:1;transform:translateX(-50%) scaleY(1)}}"}</style>
      <div style={{ display: "flex", alignItems: "stretch", height: phone ? 30 : 38, background: "rgba(8,10,30,.92)", borderTop: `2px solid ${col}`, borderBottom: `2px solid ${col}` }}>
        <i style={{ display: "block", ...side }} />
        <span style={{ display: "flex", alignItems: "center", gap: phone ? 8 : 10, padding: phone ? "0 14px" : "0 22px" }}>
          <CallIcon t={call.type} s={phone ? 13 : 16} />
          <span style={{ fontSize: phone ? 15 : 18, fontWeight: 900, color: "#fff", letterSpacing: ".08em", whiteSpace: "nowrap", textShadow: INK_SH }}>{call.text}</span>
        </span>
        <i style={{ display: "block", ...side }} />
      </div>
      {call.sec > 0 && <i style={{ display: "block", height: phone ? 4 : 5, background: "#fff6dc", transformOrigin: "50% 50%", animation: `bossCueT ${call.sec}s linear both` }} />}
    </div>
  );
}

// 📌 상태 효과 칩(11/19) — 아이콘 + 이름 + 줄어드는 띠(계속되는 상태는 띠가 꽉 참). 보스는 체력 줄 아래, 나는 체력 옆
const CHIP_ICON = {
  weak: "M7 1.6v2.6M7 9.8v2.6M1.6 7h2.6M9.8 7h2.6M7 4.6a2.4 2.4 0 1 1 0 4.8a2.4 2.4 0 1 1 0-4.8",
  shock: "M7 5.6a1.4 1.4 0 1 1 0 2.8a1.4 1.4 0 1 1 0-2.8M3.4 3.4a5.1 5.1 0 0 0 0 7.2M10.6 3.4a5.1 5.1 0 0 1 0 7.2M1.6 1.8a7.6 7.6 0 0 0 0 10.4M12.4 1.8a7.6 7.6 0 0 1 0 10.4",
  gate: "M7 1.5l4.8 2.8v5.4L7 12.5 2.2 9.7V4.3zM5.4 5.2h3.2v3.6H5.4z",
  edge: "M12 1.5v11M2 7h7.2M6.2 3.6L9.6 7 6.2 10.4",
  stun: "M7 2.5a4.5 4.5 0 1 1-4.3 3.2M7 5a2 2 0 1 1-1.9 1.4",
  tired: "M2 7q5 4 10 0M3.5 8.6l-1 1.6M7 9.6v1.8M10.5 8.6l1 1.6",
  core: "M2 3h10v8H2zM6 3l1.5 3-2 2 1.5 3",
  hangar: "M2 3h10v8H2zM6 3l1.5 3-2 2 1.5 3",
  shield: "M7 1.5l4.8 2.8v5.4L7 12.5 2.2 9.7V4.3z",
  shieldDown: "M7 1.5l4.8 2.8v2M11.8 8.5v1.2L7 12.5 2.2 9.7V4.3L5 2.7M6 5l2 2-1.5 2",
  shell: "M7 1.8a5.2 5.2 0 1 1 0 10.4A5.2 5.2 0 1 1 7 1.8M3 7h8M7 2v10",
  shellOpen: "M7 1.8a5.2 5.2 0 0 1 5.2 5.2M12 9.5A5.2 5.2 0 0 1 2 7M5.5 4.5l2 2.5-1.5 2.5",
  ov: "M2.5 3.5L6 7l-3.5 3.5M7 3.5L10.5 7 7 10.5",
  nova: "M7 1v3.2M7 9.8V13M1 7h3.2M9.8 7H13M2.8 2.8l2.2 2.2M9 9l2.2 2.2M2.8 11.2L5 9M9 5l2.2-2.2",
  pull: "M7 7m-1.4 0a1.4 1.4 0 1 0 2.8 0M7 3.2a3.8 3.8 0 1 1-3.8 3.8M7 .9A6.1 6.1 0 1 1 .9 7",
  ctr: "M1.8 9.8L7 4.2l5.2 5.6M4.2 12.4L7 9.4l2.8 3M7 1.2v1.6", // 반격(완벽 회피 뒤)
};
function Chips({ list, phone, align = "flex-start" }) {
  if (!list?.length) return null;
  return (
    <div style={{ display: "flex", gap: phone ? 5 : 6, justifyContent: align, flexWrap: "wrap" }}>
      {list.map((c) => (
        <div key={c.key} style={{ position: "relative", display: "flex", alignItems: "center", gap: 5, height: phone ? 22 : 26, padding: phone ? "0 8px 0 4px" : "0 10px 0 5px", clipPath: cutPoly(6), background: "rgba(5,4,12,.86)", boxShadow: `inset 0 0 0 1px ${c.col}66` }}>
          {/* 11/20 밤 "아이콘 다 고퀄리티로" — 잉크 테(굵은 짙은 선) 위에 색 선 · 안쪽 반투명 채움(닫힌 모양) */}
          <svg width={phone ? 16 : 18} height={phone ? 16 : 18} viewBox="-1.5 -1.5 17 17" fill="none" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
            <path d={CHIP_ICON[c.key] || CHIP_ICON.stun} stroke="#05040c" strokeWidth="4.4" />
            <path d={CHIP_ICON[c.key] || CHIP_ICON.stun} stroke={c.col} strokeWidth="2.1" fill={`${c.col}33`} />
          </svg>
          <span style={{ fontSize: phone ? 11 : 12, fontWeight: 900, color: "#fff", whiteSpace: "nowrap", lineHeight: phone ? "22px" : "26px" }}>{c.name}</span>
          <i style={{ position: "absolute", left: 0, bottom: 0, height: 2, width: `${c.fr * 100}%`, background: c.col }} />
        </div>
      ))}
    </div>
  );
}

export default function BossFight({ run, craft = "silver", phone: phoneIn = false, onEnd, onClose }) {
  // 📌 12/30 운영자 "걍 가로로 돌릴까 강제로" → 폰 보스전은 늘 가로. 세로로 들고 있으면 화면을 시계 방향 90도 눕혀 그리고(iOS 는 회전 잠금 API 가 없음), 폰을 돌려 화면이 가로가 되면 그대로.
  //    phone 은 열릴 때 정해 둠(돌리면 폭이 640 을 넘어 PC 판으로 바뀌던 것). 손가락 자리는 toLocal 로 눕힌 좌표로 바꿈
  //    12/31 펼친 폴드(1020x678) · 태블릿도 손가락이면 이 판 — 짧은 변 600 이상이면 PC 판(키보드 조작만)이 떠 터치로 움직일 수 없었다
  const [phone] = useState(() => phoneIn || (typeof window !== "undefined" && window.matchMedia("(pointer: coarse)").matches));
  const outRef = useRef(null), rotRef = useRef(false), [box, setBox] = useState(null);
  useLayoutEffect(() => {
    if (!phone) return undefined;
    const el = outRef.current, fit = () => { const w = el.clientWidth, h = el.clientHeight, rot = h > w; if (rotRef.current !== rot && G.current) G.current.stick = { move: null, look: null }; rotRef.current = rot; setBox((b) => (b && b.w === w && b.h === h ? b : { w, h, rot })); };
    fit(); const ro = new ResizeObserver(fit); ro.observe(el); return () => ro.disconnect();
  }, [phone]);
  const wrapRef = useRef(null), canvasRef = useRef(null), gunRef = useRef(null), hudCvRef = useRef(null), glRef = useRef(null);
  const [art, setArt] = useState(null);
  const from = Math.max(1, Math.min(5, run?.from || 1));
  const [hud, setHud] = useState({ stage: from, frac: 1, lag: 1, hp: MAXHP, hpLag: MAXHP, boost: 1, heat: 0, hot: false, mis: 0, sh: 0, shOn: false, ult: 0, hurtMsg: null, call: null, clear: null, down: false, banner: "", over: null, paused: false });
  const G = useRef(null);
  const hudRef = useRef(hud);
  const keys = useRef({});
  const [sens, setSens] = useState(readSens);
  const sensRef = useRef(sens);
  const setSensV = (v) => { sensRef.current = v; setSens(v); try { localStorage.setItem(SENS_KEY, String(v)); } catch {} };
  // 11/22 운영자 "ESC 누르면 설정창 만들어서 배경음악 효과음 조절 가능하게" — 멈춤 창에 배경음악 · 효과음 칸(0 = 끔 · 1~10). 항해 음악 · 사이트 효과음과 같은 설정(이 기기에 기억)
  const [bgmV, setBgmS] = useState(() => (typeof window === "undefined" || isBgmMuted() ? 0 : getBgmVolume()));
  const [sfxV, setSfxS] = useState(() => { const x = getSfx(); return x.off ? 0 : x.vol; });
  const setBgmV = (v) => { setBgmS(v); if (v <= 0) setBgmMuted(true, { quiet: true }); else { setBgmMuted(false, { quiet: true }); setBgmVolume(v); } applyBossBgmVolume(); };
  const setSfxV = (v) => { setSfxS(v); setSfx(v <= 0 ? { off: true } : { vol: v, off: false }); };
  const input = useRef({ fire: false, lock: false, up: false, down: false, boost: false, look: [0, 0] });
  const { admin: adminView } = useAdminView() || {}; // 11/22 관리자만 일시정지 창에 「다음 단계로」
  const ended = useRef(false);

  useEffect(() => { let alive = true; loadBossArt().then((a) => alive && setArt(a)); loadBossSamples(); return () => { alive = false; }; }, []);
  // 보스 음악 — 열리면 피어나고 닫히면 잦아듦(항해 음악은 ExploreWindow 가 멈춰 둠)
  useEffect(() => { startBossBgm(from >= 4 ? "eye" : "flag"); setBossBgmLevel(0, from >= 4); return () => stopBossBgm(); }, [from]); // 11/22 기함 곡 · 눈 곡(눈 단계부터 도전하면 처음부터 눈 곡)

  // ── 게임 상태 ──
  const fadeRef = useRef(null);
  const practice = !!run?.practice, again = !!run?.again;
  const reset = useCallback((pre = null) => {
    const wasLocked = !!G.current?.locked;
    const st = from - 1, kind = BOSS_STAGES[st].boss;
    const P0 = kind === "eye" ? [0, 80, 820] : [0, 60, 1500]; // 11/29 운영자 "시작할 때 함선이랑 나랑 마주보는 느낌으로 좀 멀리" — 기함 단계는 760 → 1500 에서 뱃머리와 마주 보고 시작
    G.current = {
      t: 0, dt: 0, stage: st, bossKind: kind, hp: BOSS_STAGES[st].hp, flash: 0, noHud: true, // 표시는 bossHud(매끈한 선)가 그림
      boss: { x: 0, y: 0, z: 0, yaw: kind === "eye" ? 2.2 : Math.atan2(P0[0], P0[2]), pitch: kind === "eye" ? 0 : Math.atan2(P0[1], Math.hypot(P0[0], P0[2])), rail: null, railAgain: false, dash: null, dashOff: [0, 0, 0], open: st >= 3 ? 0 : 1, gaze: null, pull: 0, face: null, stunT: 0, frozenT: 0, cut: 0, shell: { hp: SHELL_HP, open: 0, regrow: 0 } },
      p: { pos: P0, vel: [0, 0, 0], F: V3.norm(V3.mul(P0, -1)), Up: [0, 1, 0], yaw: Math.atan2(-P0[0], -P0[2]), pit: Math.asin(V3.norm(V3.mul(P0, -1))[1]), hp: MAXHP, inv: 2, fireT: 0, heat: 0, hot: false, boostE: 1, boostLock: false, boostIdle: 0, boosting: false, ammo: MAG, reloadT: 0, edgeT: 0, misCd: 0, ovCd: 0, ovT: 0, shieldT: 0, phN: PHASE.n, phCd: 0, phT: 0, ctrT: 0 },
      // 단계 공략 — 포탑(1) · 발전 드론 · 방어막(2) · 내 미사일 · 궁극기 게이지 · 맞은 쪽
      turrets: PODS.map((q) => ({ q, hp: TURRET_HP })), coreOpen: false, gens: [], shieldUp: true, winT: 0, weakT: 0, weakMax: 0, weakKind: "", shock: null, gate: null, inBubble: false, shieldR: BUBBLE_R, pm: [], kits: [], halfDrop: false, ult: 0, hurtT: 0, hurtDir: null, redT: 0, acc: { weak: 0, armor: 0, normal: 0, crit: 0 }, accAt: {},
      standoff: kind !== "eye", arena: kind === "eye" ? EYE_ARENA : ARENA, arenaGoal: kind === "eye" ? EYE_ARENA : ARENA, camPos: P0, camTarget: [0, 0, 0], camUp: [0, 1, 0], shake: 0,
      eb: [], pb: [], fx: [], beams: [], q: [], timers: {}, pat: { i: 0, wait: 2.2 }, beamN: 0, ringV: false, rain: 0, edge: false, lockOn: false, started: false,
      cleared: from - 1, coronaUsed: 0, bombT: 0, screenFlash: 0, chain: 0, score: 0, stat: { t: 0, shots: 0, hits: 0, weak: 0, taken: 0 }, clearFx: null, hold: 0,
      intro: st >= 3 ? 2.8 : 1.8, dead: false, won: false, deadT: 0, stick: { move: null, look: null }, mouse: null, aimCss: null, locked: false,
    };
    const G0 = G.current;
    G0.locked = wasLocked;
    G0.pre = pre;
    if (pre === "film") G0.filmT = 0;
    if (pre === "end") { G0.endT = 0; G0.won = true; G0.deadT = 9; G0.cleared = 5; }
    if (pre === "tut") { G0.intro = 0; G0.tut = { i: 0, begun: false, moved: 0, done: false, hold: 0 }; G0.boss.home = [0, 0, -60000]; G0.boss.z = -60000; } // 연습 동안 기함은 없음(아주 멀리 + 안 그림)
    ended.current = false;
    input.current = { fire: false, lock: false, up: false, down: false, boost: false, look: [0, 0] };
    if (st === 1) G.current.gens = [0, 1, 2].map((i) => ({ a: (i / 3) * TAU, h: rnd(-0.4, 0.4), hp: GEN_HP }));
    setHud({ stage: from, frac: 1, lag: 1, hp: MAXHP, hpLag: MAXHP, boost: 1, heat: 0, hot: false, mis: 0, sh: 0, shOn: false, ult: 0, hurtMsg: null, call: null, clear: null, down: false, banner: pre ? "" : BOSS_STAGES[from - 1].name, over: null, paused: false, pre, tut: 0, tutDone: false, line: "" });
  }, [from]);
  // 엔딩 — 결산 「계속」(이겼을 때) · 관리 도구 「엔딩 보기」(run.show)
  const endKind = useRef("door"), overRef = useRef(null);
  const playEnding = useCallback((kind, over) => { endKind.current = kind === "true" ? "true" : "door"; overRef.current = over; loadStation(); reset("end"); ended.current = true; }, [reset]);
  const show = run?.show || null;
  useEffect(() => {
    loadStation();
    if (show) { playEnding(show, null); return; }
    let seen = false;
    try { seen = localStorage.getItem(PRE_KEY) === "1"; } catch {}
    reset(from === 1 && !again && (practice || !seen) ? "tut" : null);
  }, [reset, from, practice, again, show, playEnding]);
  const onCloseRef = useRef(onClose);
  useEffect(() => { onCloseRef.current = onClose; }, [onClose]);

  const onEndRef = useRef(onEnd);
  useEffect(() => { onEndRef.current = onEnd; }, [onEnd]);
  const finish = useCallback(async (won) => {
    if (ended.current) return;
    ended.current = true;
    const g = G.current;
    if (document.pointerLockElement) document.exitPointerLock?.();
    const r = await onEndRef.current?.({ cleared: won ? 5 : g.cleared, won, corona: g.coronaUsed });
    setHud((h) => ({ ...h, down: false, over: { won, cleared: won ? 5 : g.cleared, st: g.stage, left: Math.max(0, g.hp / BOSS_STAGES[g.stage].hp), score: g.score, stages: g.stages || [], cur: won ? null : { t: g.stat.t, shots: g.stat.shots, hits: g.stat.hits, weak: g.stat.weak, taken: g.stat.taken }, from: from, result: r || null, by: won ? null : g.killedBy || null } }));
  }, []);
  const pause = useCallback((on) => {
    setHud((h) => (h.over ? h : { ...h, paused: on }));
    if (on && document.pointerLockElement) document.exitPointerLock?.();
    if (!on && !phone) lockMouse(wrapRef.current);
  }, [phone]);

  // ── 입력 — 키 · 마우스 잠금 ──
  useEffect(() => {
    const down = (e) => {
      const k = e.key.toLowerCase();
      if (["w", "a", "s", "d", "c", "e", "q", "r", "f", "x", "arrowup", "arrowdown", "arrowleft", "arrowright", " ", "shift"].includes(k)) e.preventDefault();
      if (k === "escape") { e.preventDefault(); setHud((h) => (h.over || h.paused || h.pre === "end" ? h : { ...h, paused: true })); return; }
      if (k === "enter") { if (G.current?.pre && !e.repeat) { e.preventDefault(); keys.current.skip = true; } return; }
      if (k === "q") { if (!e.repeat) keys.current.mis = true; return; }
      if (k === "f") { if (!e.repeat) keys.current.phase = true; return; } // 11/22 F 위상 회피(11/20 렌즈 뺀 자리)
      if (k === "x") { if (!e.repeat) keys.current.ult = true; return; }
      if (k === "shift") { keys.current.boost = true; return; }
      if (k === "r") { if (!e.repeat) keys.current.reload = true; return; }
      if (k === "e") { input.current.lock = true; return; }
      keys.current[k] = true;
    };
    const up = (e) => { const k = e.key.toLowerCase(); keys.current[k] = false; if (k === "e") input.current.lock = false; if (k === "shift") keys.current.boost = false; };
    const blur = () => { input.current.fire = false; input.current.lock = false; input.current.boost = false; keys.current.boost = false; setHud((h) => (h.over || h.pre === "end" ? h : { ...h, paused: true })); };
    const lockChange = () => {
      const g = G.current, on = document.pointerLockElement === wrapRef.current;
      if (g) g.locked = on;
      if (!on) { input.current.fire = false; input.current.lock = false; if (g && !g.dead && !g.won) setHud((h) => (h.over ? h : { ...h, paused: true })); }
    };
    // 한 번에 300 넘게 튀는 값은 버림(윈도 크롬 마우스 잠금이 가끔 주는 튐 — 11/16 "시점이 튐")
    const move = (e) => { if (document.pointerLockElement === wrapRef.current) { if (Math.abs(e.movementX) > 300 || Math.abs(e.movementY) > 300) return; input.current.look[0] += e.movementX; input.current.look[1] += e.movementY; } };
    const mdown = (e) => { if (document.pointerLockElement !== wrapRef.current) return; if (e.button === 0) input.current.fire = true; if (e.button === 2) input.current.lock = true; };
    const mup = (e) => { if (e.button === 0) input.current.fire = false; if (e.button === 2) input.current.lock = false; };
    window.addEventListener("keydown", down);
    window.addEventListener("keyup", up);
    window.addEventListener("blur", blur);
    document.addEventListener("pointerlockchange", lockChange);
    document.addEventListener("mousemove", move);
    document.addEventListener("mousedown", mdown);
    document.addEventListener("mouseup", mup);
    return () => {
      window.removeEventListener("keydown", down); window.removeEventListener("keyup", up); window.removeEventListener("blur", blur);
      document.removeEventListener("pointerlockchange", lockChange); document.removeEventListener("mousemove", move); document.removeEventListener("mousedown", mdown); document.removeEventListener("mouseup", mup);
      if (document.pointerLockElement) document.exitPointerLock?.();
    };
  }, []);
  // 멈춤 · 끝 화면에선 마우스를 풀어 둔다
  useEffect(() => { if ((hud.paused || hud.over) && document.pointerLockElement) document.exitPointerLock?.(); }, [hud.paused, hud.over]);
  const onPointer = useCallback((type, e) => {
    const g = G.current, cv = canvasRef.current;
    if (!g || !cv) return;
    const r = cv.getBoundingClientRect(), rot = rotRef.current, x = rot ? e.clientY - r.top : e.clientX - r.left, y = rot ? r.right - e.clientX : e.clientY - r.top;
    if (e.pointerType === "mouse") {
      if (type === "move") g.mouse = { x, y };
      if (type === "down") {
        if (document.pointerLockElement !== wrapRef.current) lockMouse(wrapRef.current);
        if (e.button === 0) input.current.fire = true;
        if (e.button === 2) input.current.lock = true;
      }
      if (type === "up" && e.button === 0) input.current.fire = false;
      if (type === "up" && e.button === 2) input.current.lock = false;
      return;
    }
    const S = g.stick;
    if (type === "down") {
      if (x < (rot ? r.height : r.width) / 2 && !S.move) S.move = { id: e.pointerId, ox: x, oy: y, x, y };
      else if (!S.look) S.look = { id: e.pointerId, x, y };
    } else if (type === "move") {
      if (S.move?.id === e.pointerId) { S.move.x = x; S.move.y = y; }
      if (S.look?.id === e.pointerId) { input.current.look[0] += (x - S.look.x) * 4.4; input.current.look[1] += (y - S.look.y) * 4.4; S.look.x = x; S.look.y = y; }
    } else for (const k of ["move", "look"]) if (S[k]?.id === e.pointerId) S[k] = null;
  }, []);

  // ── 고리 ──
  useEffect(() => {
    if (!art) return undefined;
    const cv = canvasRef.current, wrapEl = wrapRef.current, ctx = cv.getContext("2d"), gcv = gunRef.current, gctx = gcv.getContext("2d"), hcv = hudCvRef.current, hctx = hcv.getContext("2d");
    const R = makeBossFP(art, { land: phone });
    // 11/19 3D 판 — 캔버스마다 한 번만 만든다(WebGL2 없으면 null → 도트로 그림)
    const glcv = glRef.current;
    if (glcv.__r3 === undefined) { let off = false; try { off = localStorage.getItem("bossGl") === "0"; } catch {} try { glcv.__r3 = off ? null : makeBoss3D(glcv); } catch { glcv.__r3 = null; } } // bossGl=0 이면 예전 도트 그리기
    const r3 = glcv.__r3;
    glcv.style.display = r3 ? "block" : "none";
    const mkC = () => document.createElement("canvas"), lA = mkC(), lB = mkC(), aC = lA.getContext("2d"), bC = lB.getContext("2d");
    let W = 0, H = 0, dpr = 1, raf = 0, last = performance.now(), hudT = 0, uid = 0;
    // 3D 판이 무거우면(1.5초 동안 평균 한 장 24ms 넘음) 판 해상도를 반으로 — 느린 컴퓨터에서 렉 안 나게
    let glLite = false, frN = 0, frSum = 0;
    // 캔버스는 낮은 해상도 판 크기 그대로(CSS 로 키움 · 이미지 픽셀 그대로) — 매 장 큰 화면으로 다시 늘려 그리지 않게(11/16 렉)
    // 쌍포 겹 캔버스 — 기기 해상도(매끈한 3D · bossGun3D). 크기가 바뀌면 다시 굽는다(분홍 · 과열 두 장)
    let gun = null, gunKey = "", gunDirty = 0;
    const bake = () => { const dw = gcv.width, dh = gcv.height; gun = { pink: bakeGun(dw, dh, false, "pink", craft, phone), off: bakeGun(dw, dh, false, "off", craft, phone), ck: bakeCockpit(dw, dh, phone, craft), dw }; gunKey = ""; gunDirty = 0; };
    const size = () => { dpr = Math.min(3, window.devicePixelRatio || 1); W = wrapEl.clientWidth; H = wrapEl.clientHeight; const [lw, lh] = R.sizeFor(Math.round(W * dpr), Math.round(H * dpr)); cv.width = lw; cv.height = lh; lA.width = lB.width = lw; lA.height = lB.height = lh;
      if (r3) { const dw = Math.round(W * dpr), dh = Math.round(H * dpr), rs = Math.min(1, Math.sqrt(2.2e6 / Math.max(1, dw * dh))), sc = dpr * rs; try { r3.resize(Math.max(1, Math.round(dw * rs)), Math.max(1, Math.round(dh * rs)), sc < 1.5 && !glLite ? 2 : 1, sc); } catch { /* 판을 못 만들면 도트로 */ } } if (hcv.width !== Math.round(W * dpr) || hcv.height !== Math.round(H * dpr)) { hcv.width = Math.round(W * dpr); hcv.height = Math.round(H * dpr); } if (gcv.width !== Math.round(W * dpr) || gcv.height !== Math.round(H * dpr)) { gcv.width = Math.round(W * dpr); gcv.height = Math.round(H * dpr); gunKey = ""; if (gun) gunDirty = performance.now(); else bake(); } };
    size();
    const ro = new ResizeObserver(size);
    ro.observe(wrapEl);

    const g0 = () => G.current;
    const bossPos = () => { const b = g0().boss; return [b.x, b.y, b.z]; };
    const right = (p) => V3.norm(V3.cross(p.Up, p.F));
    const shoot = (o, dir, v, kind = "orb", extra = {}) => { const d = V3.norm(dir); g0().eb.push({ x: o[0], y: o[1], z: o[2], vx: d[0] * v, vy: d[1] * v, vz: d[2] * v, kind, r: { dart: 6, shard: 10, mine: 16, drone: 18, missile: 9 }[kind] || 9, life: 9, spin: rnd(0, TAU), id: uid++, born: g0().t, ...(WARP[kind] ? { warp: WARP[kind], warpMax: WARP[kind] } : {}), ...extra }); if (WARP[kind]) sfx.warp(); }; // born — 3D 판이 나오는 순간 커지며 생기게(11/21)
    const boom = (P, size = "M", Rw = 40, life = 0.7) => g0().fx.push({ kind: "boom", x: P[0], y: P[1], z: P[2], size, R: Rw, life, max: life });
    const spark = (P, gold = false) => g0().fx.push({ kind: "spark", x: P[0], y: P[1], z: P[2], gold, life: 0.18, max: 0.18 });
    const later = (sec, fn) => g0().q.push({ t: sec, fn });
    const every = (key, sec) => { const T = g0().timers; T[key] = (T[key] ?? rnd(0.3, sec * 0.6)) - g0().dt; if (T[key] <= 0) { T[key] += sec; return true; } return false; };
    // 보스 → 나 · 내 화면 가로 · 세로
    const frame = (o) => { const p = g0().p, D = V3.norm(V3.sub(p.pos, o)); let S = V3.cross(p.Up, D); if (V3.len(S) < 1e-4) S = V3.cross([0, 1, 0], D); S = V3.norm(S); return { D, S, U: V3.cross(D, S) }; };
    const ring = (o, n, v, vertical, extra) => { const { D, S, U } = frame(o), off = Math.random(), A = vertical ? U : S; for (let i = 0; i < n; i++) { const a = ((i + off) / n) * TAU; shoot(o, V3.add(V3.mul(D, Math.cos(a)), V3.mul(A, Math.sin(a))), v, "orb", extra); } sfx.ring(); };
    const pods = () => PODS.map((q) => flagWorld(g0().boss, q));
    const lead = (o, k = 0.5) => { const p = g0().p, d = V3.len(V3.sub(p.pos, o)); return V3.add(p.pos, V3.mul(p.vel, (d / 380) * k)); };
    // 조준점 밑 거리(11/19 "두 포 탄이 조준점에 정확히 모이게") — 내 눈에서 앞으로 쏜 줄이 처음 닿는 것
    const aimDist = () => {
      const g = g0(), p = g.p, b = g.boss, O = p.pos, D = p.F; let best = Infinity;
      const ray = (c, r) => { const oc = V3.sub(c, O), tc = V3.dot(oc, D); const d2 = V3.dot(oc, oc) - tc * tc; if (d2 > r * r) return; const th = Math.sqrt(r * r - d2), t = tc - th > 0 ? tc - th : tc + th; if (t > 0 && t < best) best = t; };
      if (!(g.intro > 0 || g.won || g.chain)) for (const [x, y, z, r] of hitSpheres()) ray([x, y, z], r);
      if (g.bossKind === "flag" && g.stage === 0) for (const t of g.turrets) if (t.hp > 0) ray(flagWorld(b, t.q), 9 * FLAG_S);
      if (g.bossKind === "flag" && g.stage === 1 && g.shieldUp && !g.inBubble) ray(bossPos(), g.shieldR || BUBBLE_R);
      for (const e of g.eb) if (e.hp && e.life > 0) ray([e.x, e.y, e.z], e.r + 8);
      return best < Infinity ? clamp(best, 140, 2400) : 900;
    };
    // 11/22 고리의 문지기 — 탄이 도는 고리 셋(그림과 같은 각도: bossEyeModel ringNormal · 같은 g.t · g.gateK)에 닿으면 장갑. 눈 크기 230 = boss3d EYE_R
    const ringHitAt = (q) => {
      const g = g0(), b = g.boss; if (g.bossKind !== "eye" || !(b.open > 0.5)) return false;
      const E = [b.x, b.y, b.z], fw = V3.norm(b.face || [0, 0, 1]); let rt = V3.cross([0, 1, 0], fw); rt = V3.len(rt) < 1e-3 ? [1, 0, 0] : V3.norm(rt); const up = V3.cross(fw, rt), d = V3.sub(q, E);
      for (let i = 0; i < RINGS.length; i++) { if (i === 2 && g.guilS > 0) continue; const fr = ringFrame(i, g.t, g.gateK || 0, g.flatK || 0, g.barrelK || 0), nm = fr.n, nW = V3.add(V3.add(V3.mul(rt, nm[0]), V3.mul(up, nm[1])), V3.mul(fw, nm[2])), dc = V3.sub(d, V3.mul(fw, fr.c[2] * 230)), dp = V3.dot(dc, nW), rad = V3.len(V3.sub(dc, V3.mul(nW, dp))) - RINGS[i].R * 230; if (Math.hypot(dp, rad) < (RINGS[i].w + RINGS[i].h) * 230 * 1.15) return true; }
      return false;
    };
    const hitSpheres = () => {
      const g = g0(), b = g.boss;
      if (g.bossKind === "eye") { if (!(b.open > 0.5)) return []; const f = b.face || [0, 0, 1]; let rt = V3.cross([0, 1, 0], f); rt = V3.len(rt) < 1e-3 ? [1, 0, 0] : V3.norm(rt); const c = [b.x, b.y, b.z], at = (k, r) => [...V3.add(c, V3.mul(rt, k)), r]; void at; return [[b.x, b.y, b.z, 150]]; } // 11/22 고리의 문지기 — 몸통 = 가운데 눈알(반지름 0.62 × 230) · 고리는 ringHitAt(장갑)
      return FLAG_HIT.map(([x, y, z, r]) => [...flagWorld(b, [x, y, z]), r * FLAG_S]);
    };
    // 맞음 — kind = 공격 이름(DMG_NAME) · src = 날아온 자리(조준점 둘레 붉은 호가 그쪽을 가리킴). 화면 전체 번쩍임은 없앰(가장자리 테만)
    const hurt = (dmg, kind = "orb", src = null) => {
      const g = g0(), p = g.p;
      if (g.dead || g.won || g.clearFx || g.torp) return false; // 11/22 일식 어뢰를 모는 동안(모음부터 돌아올 때까지) 내 기체는 안 맞음
      if (p.phT > 0) { if (!p.phPerf && kind !== "body" && kind !== "edge" && g.t - p.phAt <= PHASE.perfect) perfectDodge(); return false; } // 위상 회피 중 — 처음 0.2초에 공격이 닿았으면 완벽 회피(몸통 들이받기 · 전장 끝은 빼고)
      if (p.inv > 0) return false;
      if (p.shieldT > 0) { p.inv = 0.25; sfx.shieldHit(); return false; }
      p.hp = Math.max(0, p.hp - dmg); p.inv = 0.9; g.shake = 4 + dmg * 0.15; g.redT = 0.18; sfx.hurt(dmg); g.stat.taken += dmg;
      g.hurtT = 1; g.hurtDir = src ? V3.norm(V3.sub(src, p.pos)) : null;
      setHud((h) => ({ ...h, hurtMsg: { name: DMG_NAME[kind] || "탄", v: dmg, at: performance.now() } }));
      g.hurtMsg = { text: (DMG_NAME[kind] || "탄") + " −" + Math.round(dmg), at: g.t }; // 11/22 PC 계기판 날개(bossHud)가 읽음
      if (p.hp <= 0) { g.killedBy = { name: DMG_NAME[kind] || "탄", v: Math.round(dmg) }; g.dead = true; g.deadT = 0; g.screenFlash = 0.3; boom(p.pos, "L", 60, 1); sfx.boom(2); setHud((h) => ({ ...h, down: true })); }
      return true;
    };
    const call = (text, type = "info", sec = 0) => setHud((h) => ({ ...h, call: { text, type, sec, at: performance.now() } })); // 11/22 HUD C — 종류(danger 위험 · heal 회복 · good 잘함 · info)마다 경고 띠 색
    // 보스에 피해 — type: weak(금색 큰 숫자 · 무거운 소리 · 궁극기 차오름) · armor(회색 작은 숫자 · 「팅」) · normal
    const dealt = (v, pos, type) => {
      const g = g0();
      g.hp -= v; g.acc[type] = (g.acc[type] || 0) + v * 10; g.accAt[type] = pos; g.hitT = 0.1; if (type === "weak" || type === "crit") g.stat.weak += 1;
      if (!g.torp) gainUlt((v * (type === "weak" || type === "crit" ? 1.5 : 1)) / BOSS_STAGES[g.stage].hp);
      if (type === "crit") { g.flash = 0.06; g.critT = 0.16; sfx.head(); spark(pos, true); } // 11/22 치명타 부위 — 「딩」 · 금 X
      else if (type === "weak") { g.flash = 0.06; sfx.crit(g.bossKind === "eye" ? "eye" : "steel"); spark(pos, true); }
      else if (type === "armor") { sfx.ting(); g.fx.push({ kind: "spark", x: pos[0], y: pos[1], z: pos[2], gray: true, life: 0.14, max: 0.18 }); }
      else { g.flash = 0.06; sfx.hit(g.bossKind === "eye" ? "eye" : "steel"); spark(pos); }
    };
    const stageHp = () => BOSS_STAGES[g0().stage].hp;
    const bigHit = (frac, pos) => { const g = g0(), v = stageHp() * frac; g.hp -= v; g.fx.push({ kind: "num", x: pos[0], y: pos[1] + 30, z: pos[2], v: Math.round(v * 10), gold: true, jx: 0, life: 1.2, max: 1.2 }); };
    const spawnGens = () => { g0().gens = [0, 1, 2].map((i) => ({ a: (i / 3) * TAU + rnd(0, 1), h: rnd(-0.4, 0.4), hp: GEN_HP })); };
    const genPos = (gn) => { const b = g0().boss; return [b.x + Math.cos(gn.a) * 330, b.y + Math.sin(gn.a * 2) * 70 + gn.h * 120, b.z + Math.sin(gn.a) * 330]; };
    const eyeBack = () => { const b = g0().boss; return V3.add(bossPos(), V3.mul(b.face || [0, 0, -1], -170)); };
    // 수리 키트 — 떠 있다가 천천히 나에게 다가옴 · 닿으면 체력 +25 · 14초 뒤 사라짐
    const spawnKit = (pos) => { const g = g0(); g.kits.push({ x: pos[0], y: pos[1], z: pos[2], life: KIT_LIFE }); sfx.kit(); }; // 11/22 운영자 "수리키트를 굳이 표기해줘야 하나" — 생길 때 「수리 키트」 알림 뺌(주울 때 「기체 수리 +N」은 남김)
    const killTurret = (t) => { const g = g0(), w = flagWorld(g.boss, t.q); if (Math.random() < 0.1) spawnKit(w); t.hp = 0; boom(w, "L", 70, 0.9); sfx.boom(1); bigHit(0.05, w); const left = g.turrets.filter((x) => x.hp > 0).length; if (!left && !g.coreOpen) { g.coreOpen = true; sfx.stage(); } else call(`포탑 ${4 - left} / 4`); };
    const killGen = (gn) => { const g = g0(), w = genPos(gn); if (Math.random() < 0.1) spawnKit(w); gn.hp = 0; boom(w, "M", 55, 0.7); sfx.boom(1); if (g.gens.every((x) => x.hp <= 0) && g.shieldUp) { openWeak("hull", HULL_SEC); g.screenFlash = 0.24; g.screenFlashCol = "#bfefff"; g.shake = Math.max(g.shake, 20); boom(bossPos(), "L", 140, 0.9); sfx.shieldHit(); sfx.boom(2); call("방어막 붕괴", "good"); } }; // 11/22 마지막 발생기 → 방어막이 깨지고 HULL_SEC(14초) 동안 몸통 ×2
    const cutRail = () => { const g = g0(), b = g.boss; b.rail = null; b.railAgain = false; b.cut = 0; b.stunT = 3; boom(flagWorld(b, NOSE), "L", 60, 0.8); sfx.boom(1); };
    const breakShell = () => { const b = g0().boss; b.shell.open = 10; b.shell.regrow = 0; b.shell.hp = SHELL_HP; for (let i = 0; i < 6; i++) boom(V3.add(bossPos(), V3.mul(randDir(), rnd(120, 200))), "M", 50, 0.7); sfx.boom(2); };
    // 내 탄 · 미사일이 보스 쪽에 닿았을 때 — 단계 공략 부품(포탑 · 발전 드론 · 방어막 · 충전구 · 껍질)이 먼저 받는다. 받았으면 true
    const hitMech = (sp, power, fromMis) => {
      const g = g0(), b = g.boss, st = g.stage;
      if (g.bossKind === "flag") {
        if (st === 0) for (const t of g.turrets) { if (t.hp <= 0) continue; if (V3.len(V3.sub(sp, flagWorld(b, t.q))) < 9 * FLAG_S) { if (g.weakT > 0 && g.weakKind === "turrets") { t.hp -= power * WEAK_X; dealt(1.2 * WEAK_X * power, sp, "weak"); } else { t.hp -= power; g.acc.armor += power * 3; g.accAt.armor = sp; g.hitT = 0.1; sfx.ting(); g.fx.push({ kind: "spark", x: sp[0], y: sp[1], z: sp[2], gray: true, life: 0.14, max: 0.18 }); } if (t.hp <= 0) killTurret(t); return true; } }
        if (st === 1) {
          for (const gn of g.gens) { if (gn.hp <= 0) continue; if (V3.len(V3.sub(sp, genPos(gn))) < 26) { gn.hp -= power; g.acc.weak += power * 12; g.accAt.weak = sp; g.hitT = 0.1; sfx.crit(); spark(sp, true); if (gn.hp <= 0) killGen(gn); return true; } }
          if (g.shieldUp && !g.inBubble && V3.len(V3.sub(sp, bossPos())) < (g.shieldR || BUBBLE_R) && !(g.gate && V3.dot(V3.norm(V3.sub(sp, bossPos())), g.gate.dir) > GATE_COS)) { g.shieldPing = 0.12; (g.shieldHits = g.shieldHits || []).push({ d: V3.norm(V3.sub(sp, bossPos())), at: g.t }); if (g.shieldHits.length > 6) g.shieldHits.shift(); sfx.ting(); spark(sp); return "ping"; } // 방어막에 막힘(피해 없음 · 콤보 아님)
        }
        
        if (st === 2 && !fromMis && V3.len(V3.sub(sp, flagWorld(b, NOSE))) < 12 * FLAG_S) { bodyHit(sp, 1.2 * power); return true; }
      } else if (false) {
        if (fromMis) { b.shell.hp -= 1; boom(sp, "S", 30, 0.5); if (b.shell.hp <= 0) breakShell(); } else { g.acc.armor += 0.5; g.accAt.armor = sp; g.hp -= 0.05; g.hitT = 0.1; sfx.ting(); g.fx.push({ kind: "spark", x: sp[0], y: sp[1], z: sp[2], gray: true, life: 0.14, max: 0.18 }); }
        return true;
      }
      return false;
    };
    // 몸에 닿음 — 단계마다 약점 · 장갑
    const bodyHit = (sp, amt, crit = false) => {
      // 11/20 — 약점(큰 공격을 버틴 뒤 3초)만 ×2 · 기함 장갑 ×0.3 · 눈 몸 ×1 / 11/22 치명타 부위면 장갑 무시 ×2(약점이면 곱해서 ×4)
      const g = g0(), b = g.boss, st = g.stage, w = g.weakT > 0;
      const hit = (weak, base) => (crit ? dealt(amt * CRIT.x * (weak ? WEAK_X : 1), sp, "crit") : weak ? dealt(amt * WEAK_X, sp, "weak") : dealt(amt * base, sp, base === EYE_BODY ? "normal" : "armor"));
      if (g.bossKind === "flag") {
        if (st === 0) { const tr = g.turrets.find((t) => t.hp > 0 && V3.len(V3.sub(sp, flagWorld(b, t.q))) < 15 * FLAG_S); if (tr) { const hot = w && g.weakKind === "turrets"; tr.hp -= hot ? WEAK_X : 1; if (tr.hp <= 0) killTurret(tr); return hit(hot, ARMOR_FLAG); } }
        if (st === 0) return hit(w && g.weakKind === "core" && V3.len(V3.sub(sp, flagWorld(b, CORE))) < 15 * FLAG_S, ARMOR_FLAG);
        if (st === 1) return hit(w || g.inBubble, ARMOR_FLAG);
        return hit(w && g.weakKind === "port" && V3.len(V3.sub(sp, flagWorld(b, NOSE))) < 18 * FLAG_S, ARMOR_FLAG);
      }
      const front = V3.dot(V3.norm(V3.sub(sp, bossPos())), b.face || [0, 0, 1]) > 0.72;
      return hit(w && front, EYE_BODY);
    };
    // 치명타 부위 공(헤드샷) — 기함 함교 맞는 공 · 눈 동공 한가운데(눈을 떴을 때만) [x, y, z, 반지름]
    const critSphere = () => { const g = g0(), b = g.boss; if (g.intro > 0 || g.won || g.chain) return null; if (g.bossKind === "eye") return b.open > 0.5 ? [...V3.add(bossPos(), V3.mul(b.face || [0, 0, 1], 150)), CRIT.eyeR] : null; const h = FLAG_HIT[BRIDGE_HIT]; return [...flagWorld(b, [h[0], h[1], h[2]]), h[3] * FLAG_S]; };
    // 콤보 — 맞힐 때마다 +1(치명타 +2) · 10마다 단이 오름(소리 · 계기)
    const comboHit = (crit) => { const g = g0(), t0 = Math.min(COMBO.max, Math.floor((g.combo || 0) / COMBO.step)); g.combo = (g.combo || 0) + (crit ? 2 : 1); g.comboT = 0; g.comboPop = 0.12; const t1 = Math.min(COMBO.max, Math.floor(g.combo / COMBO.step)); if (t1 > t0) { g.comboUp = { t: 0, tier: t1 }; sfx.comboUp(t1); } };
    const comboMul = () => 1 + COMBO.add * Math.min(COMBO.max, Math.floor((g0().combo || 0) / COMBO.step));
    // 조준점 밑에 적이 있나(저절로 쏘기)
    const aimOn = () => { const g = g0(), p = g.p; if (g.intro > 0 || g.won || g.chain) return false; const O = p.pos, D = p.F; const hit = (c, r) => { const oc = V3.sub(c, O), tc = V3.dot(oc, D); if (tc <= 0 || tc > 2600) return false; return V3.dot(oc, oc) - tc * tc < r * r; }; for (const [x, y, z, r] of hitSpheres()) if (hit([x, y, z], r * 1.15 + 10)) return true; if (g.bossKind === "flag" && g.stage === 1 && g.shieldUp && hit(bossPos(), g.shieldR || BUBBLE_R)) return true; for (const e of g.eb) if (e.hp && e.life > 0 && e.kind !== "slab" && hit([e.x, e.y, e.z], (e.r || 9) + 14)) return true; return false; };
    // 반사 탄이 갈 자리 — 열린 약점(없으면 몸 가운데 · 눈은 눈동자)
    const weakAimPos = () => { const g = g0(), b = g.boss; if (g.bossKind === "eye") return V3.add(bossPos(), V3.mul(b.face || [0, 0, 1], 170)); if (g.weakT > 0) { if (g.weakKind === "turrets") { const t = g.turrets.find((x) => x.hp > 0); if (t) return flagWorld(b, t.q); } if (g.weakKind === "core") return flagWorld(b, CORE); if (g.weakKind === "port") return flagWorld(b, NOSE); } return bossPos(); };
    const addLight = (v, at, big) => { const g = g0(); (g.light = g.light || []).push({ x: at[0], y: at[1], z: at[2], v, big, t: 0 }); };
    // 게이지 — 칸(1/3)이 찰 때마다 소리 + 계기판 번쩍
    const gainUlt = (v) => { const g = g0(), a = g.ult; g.ult = Math.min(1, g.ult + v); const s0 = Math.floor(a * 3 + 1e-6), s1 = Math.floor(g.ult * 3 + 1e-6); if (s1 > s0) { g.segFx = { t: 0, n: s1 }; if (s1 < 3) sfx.ultSeg(s1); } };
    // 약점 3초 열기(큰 공격을 버텼을 때 · 궁극기가 처음 닿을 때) — 2단계는 방어막이 꺼짐
    const openWeak = (kind, sec = kind === "hull" ? 4.5 : kind === "pupil" ? WEAK_PUPIL : WEAK_SEC) => { // 11/20 자동 비행 — 2단계는 방어막 꺼진 동안만 들어가서 4.5초
      const g = g0(); g.weakKind = kind; g.weakT = Math.max(g.weakT || 0, sec); g.weakMax = g.weakT; if (kind === "hull") { g.shieldUp = false; g.inBubble = false; g.gate = null; } sfx.stage(); };
    const weakKindNow = () => { const g = g0(), st = g.stage; if (g.bossKind === "eye") return "pupil"; return st === 0 ? (g.turrets.some((t) => t.hp > 0) ? "turrets" : "core") : st === 1 ? "hull" : "port"; };
    // 3단계 엄폐 잔해 판 — 레일포를 막음(두 발에 부서짐) · 부서지면 5초 뒤 함교에서 새 판이 떨어져 나옴
    const spawnSlab = (i, fromBridge) => { const g = g0(); if (g.stage !== 2 || g.bossKind !== "flag") return; const a = (i / 4) * TAU + rnd(-0.4, 0.4), rr = rnd(380, 560), to = [Math.cos(a) * rr, rnd(-140, 140), Math.sin(a) * rr], from = fromBridge ? flagWorld(g.boss, FLAG_PTS.bridge) : to; g.eb.push({ x: from[0], y: from[1], z: from[2], vx: 0, vy: 0, vz: 0, kind: "slab", r: SLAB_R, hp: 2, life: 999, spin: rnd(0, TAU), id: uid++, form: fromBridge ? { from, to, t: 0, dur: 1.4 } : null }); };
    // 미사일 과녁 — 지금 단계의 약점(포탑 · 노심 · 발전 드론 · 충전구 · 눈 뒤 · 껍질)
    const misTarget = (i) => {
      const g = g0(), st = g.stage;
      if (g.bossKind === "flag") {
        if (st === 0) { const alive = g.turrets.filter((t) => t.hp > 0); if (alive.length) return { k: "turret", o: alive[i % alive.length] }; return { k: "core" }; }
        if (st === 2) return { k: "port" };
        return { k: "body" };
      }
      return { k: "eye" };
    };
    const misPos = (m) => {
      const g = g0(), b = g.boss;
      if (m.k === "enemy") return m.o.life > 0 && m.o.hp > 0 ? [m.o.x, m.o.y, m.o.z] : null;
      if (m.k === "turret") return m.o.hp > 0 ? flagWorld(b, m.o.q) : null;
      if (m.k === "gen") return m.o.hp > 0 ? genPos(m.o) : null;
      if (m.k === "core") return flagWorld(b, CORE);
      if (m.k === "port") return flagWorld(b, NOSE);
      if (m.k === "back") return eyeBack();
      if (g.bossKind === "eye") return V3.add(bossPos(), V3.mul(b.face || [0, 0, 1], 180));
      return V3.add(bossPos(), [0, 10, 0]);
    };
    const misHit = (m, at) => {
      const g = g0(), b = g.boss;
      boom(at, "S", 34, 0.55); sfx.boom(0);
      if (m.k === "enemy") { const e = m.o; if (e.life > 0 && e.hp > 0) { e.hp -= 6; if (e.hp <= 0) { e.life = 0; boom([e.x, e.y, e.z], "M", 50, 0.6); sfx.boom(0); onKill(e); } } return; }
      if (m.k === "turret" && m.o.hp > 0) { m.o.hp -= 8 * (g.weakT > 0 && g.weakKind === "turrets" ? WEAK_X : 1); g.acc.weak += 96; g.accAt.weak = at; if (m.o.hp <= 0) killTurret(m.o); return; }
      if (m.k === "gen" && m.o.hp > 0) { m.o.hp -= 8; g.acc.weak += 96; g.accAt.weak = at; if (m.o.hp <= 0) killGen(m.o); return; }
      
      if (hitMech(at, 1, true)) return;
      bodyHit(at, 10);
    };
    // ── 11/22 F 위상 회피 ──
    // 지금 자리에 그대로 있으면 T초 안에 맞을 것이 있나 — 탄 · 빛줄기 · 레일포 · 노려보기 · 감시자 · 들이받기 · 충격파 · 기뢰 · 눈 구슬 · 초신성
    const threatSoon = (P, T) => {
      const g = g0(), b = g.boss, bp = bossPos();
      for (const e of g.eb) {
        if (e.life <= 0) continue;
        const o = [e.x, e.y, e.z];
        if (e.kind === "watcher") { if (e.aim && e.aimT > -0.02 && e.aimT <= T && segDist(P, o, V3.add(o, V3.mul(e.aim, 2600))) < 24 + 8 + 10) return true; continue; }
        if (TORP_FIXED.has(e.kind)) continue;
        if (e.kind === "mine") { if (e.arm && e.arm <= T + 0.05 && V3.len(V3.sub(P, o)) < 110) return true; continue; }
        if (e.kind === "eyeorb" && e.t >= 3 - T && V3.len(V3.sub(P, o)) < 120) return true;
        const k = T + 0.05;
        if (segDist(P, o, V3.add(o, [e.vx * k, e.vy * k, e.vz * k])) < (e.r || 9) * 0.8 + 11 + 6) return true;
      }
      for (const bm of g.beams) for (let s = 0; s <= T + 1e-6; s += 0.05) {
        const tt = bm.t + s; if (tt < bm.warnT) continue; if (tt > bm.warnT + bm.swT) break;
        const sw = clamp((tt - bm.warnT) / bm.swT, 0, 1), ang = bm.a0 + (bm.a1 - bm.a0) * sw + (bm.off || 0), EP = V3.sub(P, bm.oPos || bp), nP = V3.norm(EP), dist = V3.len(EP), wd = bm.sweep ? 46 : 36;
        if (dist < beamLen(tt - bm.warnT) + wd && Math.abs(V3.dot(nP, bm.side)) < wd / dist && Math.abs(Math.atan2(V3.dot(nP, bm.ax), V3.dot(nP, bm.n0)) - ang) < (wd + 4) / dist) return true;
      }
      if (g.bossKind === "flag" && b.rail && b.rail.t > 0 && b.rail.t - T < 0.5 && b.rail.target) { const nose = flagWorld(b, NOSE); if (segDist(P, nose, V3.add(nose, V3.mul(V3.norm(V3.sub(b.rail.target, nose)), 3000))) < 22 + 8 + 10) return true; }
      if (g.bossKind === "eye" && b.gaze && b.gaze.t > 0 && b.gaze.t - T < 0.6) { const d = b.gaze.t > 1.0 ? b.face || b.gaze.dir : b.gaze.dir; if (d && segDist(P, bp, V3.add(bp, V3.mul(d, 2600))) < 26 + 8 + 10) return true; }
      if (b.ram && b.ram.dir && (b.ram.ph === "go" || b.ram.t < T) && !b.ram.hit && segDist(P, bp, V3.add(bp, V3.mul(b.ram.dir, RAM.v * T))) < (b.ram.w || 110) + 20) return true;
      if (b.rwave && !b.rwave.hit && b.rwave.t + T >= 0) { const d = V3.len(V3.sub(P, b.rwave.c)); if (d > b.rwave.R - RWAVE.tube && d < b.rwave.R + RWAVE.v * T + RWAVE.tube) return true; }
      if (b.guil && b.guil.z !== undefined && !b.guil.hit && Math.abs(b.guil.dr) < b.guil.tw && b.guil.z < 0 && b.guil.z + b.guil.vz * T > -30) return true; // 고리가 T초 안에 내 자리를 지나감
      if (g.shock) { const sk = g.shock, dP = V3.len(V3.sub(P, bp)), R0 = BUBBLE_R * 1.22, rw = (k) => R0 + (950 - R0) * (1 - (1 - k) * (1 - k)); if (sk.ph === "wave" && !sk.hit && dP < rw(Math.min(1, (sk.t + T) / 0.7)) + 30) return true; if (sk.ph === "charge" && sk.t >= 1.5 - T && dP < rw(clamp((sk.t + T - 1.5) / 0.7, 0, 1)) + 30) return true; }
      if (g.nova && g.nova.t < T) return true;
      return false;
    };
    // 12/23 들이받기 — 예전엔 방어막(260)이 먼저 밀어내서 맞는 범위(95)에 닿을 수가 없었음
    const ramW = () => { const g = g0(); return g.stage === 1 && g.shieldUp && !g.inBubble ? (g.shieldR || BUBBLE_R) + 14 : 110; };
    const ramHit = (bp) => { const g = g0(), R = g.boss.ram; if (!R || R.hit) return; if (!hurt(DMG.ram, "ram", bp)) { if (g.p.phT > 0) R.hit = true; return; } R.hit = true; const d = V3.sub(g.p.pos, bp); let sd = V3.sub(d, V3.mul(R.dir, V3.dot(d, R.dir))); sd = V3.len(sd) < 1 ? right(g.p) : V3.norm(sd); g.p.vel = V3.add(g.p.vel, V3.mul(sd, 900)); };
    const perfectDodge = () => {
      const g = g0(), p = g.p;
      if (p.phPerf) return;
      p.phPerf = true; p.phN = Math.min(PHASE.n, p.phN + 1); if (p.phN >= PHASE.n) p.phCd = 0;
      p.ctrT = PHASE.ctr; g.slowT = PHASE.slow; g.perfFx = { t: 0 };
      gainUlt(PHASE.ult); sfx.perfect(); call("완벽 회피", "good");
    };
    const startPhase = (dir) => {
      const g = g0(), p = g.p;
      p.phN -= 1; if (!(p.phCd > 0)) p.phCd = PHASE.cd;
      p.phT = PHASE.t; p.phDir = dir; p.phAt = g.t; p.phPerf = false;
      g.phaseFx = { t: 0, dir };
      sfx.phase();
      if (threatSoon(p.pos, PHASE.perfect)) perfectDodge();
    };
    // ── 11/22 X 일식 어뢰 ──
    // 지금 열린 약점 자리(없으면 빈 목록) · 고정(E) 때 어뢰가 꺾어 갈 곳
    const weakSpots = () => { const g = g0(), b = g.boss; if (!(g.weakT > 0)) return []; if (g.bossKind === "eye") return [V3.add(bossPos(), V3.mul(b.face || [0, 0, 1], 170))]; if (g.weakKind === "turrets") return g.turrets.filter((t) => t.hp > 0).map((t) => flagWorld(b, t.q)); if (g.weakKind === "core") return [flagWorld(b, CORE)]; if (g.weakKind === "port") return [flagWorld(b, NOSE)]; return []; };
    const torpAim = (P) => { const w = weakSpots(); if (w.length) return w.reduce((a, c) => (V3.len(V3.sub(c, P)) < V3.len(V3.sub(a, P)) ? c : a)); return g0().bossKind === "eye" ? bossPos() : V3.add(bossPos(), [0, 12, 0]); }; // 열린 약점 중 어뢰에서 가장 가까운 곳
    // 어뢰 뒤 위에서 보는 자리(살짝 위 · 어뢰가 화면 가운데 조금 아래)
    const torpCamFly = (T) => ({ C: V3.add(V3.sub(T.pos, V3.mul(T.F, 48)), V3.mul(T.Up, 8.5)), F: T.F, U: T.Up });
    // 카메라 — 날아가는 동안 어뢰 뒤 · 블랙홀이 열리면 그 자리에서 뒤로 물러나며(40 → 430) 전체를 봄 · 돌아올 땐 내 눈으로 0.45초에 섞임
    const torpCam = (T) => {
      if (T.ph === "charge") return null;
      if (T.ph === "fly") { const k = clamp(T.t / 0.3, 0, 1); return { ...torpCamFly(T), k: k * k * (3 - 2 * k) }; }
      const hk = T.ph === "hole" ? clamp(T.t / 0.55, 0, 1) : 1, D = 40 + 390 * (1 - (1 - hk) ** 3), C = V3.sub(T.H, V3.mul(T.cF, D));
      if (T.ph === "back") { const k = clamp(T.t / TORP.back, 0, 1); return { C, F: T.cF, U: T.cU, k: 1 - k * k * (3 - 2 * k) }; }
      return { C, F: T.cF, U: T.cU, k: 1 };
    };
    // 한 장마다 진짜 시간으로 단계를 넘기고, 세상 빠르기 배율을 돌려줌(모음 거의 멈춤 → 발사 뒤 0.25초에 원래대로 · 폭발 0.6초 느리게)
    const torpTime = (T, raw) => {
      T.t += raw;
      if (T.ph === "charge") { if (T.t >= TORP.charge) launchTorp(T); return 0.12; }
      if (T.ph === "fly") return T.t < 0.25 ? 0.12 + (T.t / 0.25) * 0.88 : 1;
      if (T.ph === "burst" || T.ph === "back") T.bt = (T.bt || 0) + raw; // 폭발부터 흐른 진짜 시간(그림)
      if (T.ph === "burst") return T.t < TORP.slow ? 0.25 + 0.75 * (T.t / TORP.slow) ** 2 : 1;
      return 1;
    };
    const launchTorp = (T) => {
      const g = g0(), p = g.p, gp = GUN(false), fc = (R.f * R.PX) / dpr;
      const o = V3.add(p.pos, V3.add(V3.mul(p.F, 74), V3.mul(p.Up, (-(H * gp.y - H / 2) * 74) / fc))); // 두 포구 가운데 앞
      Object.assign(T, { ph: "fly", t: 0, pos: o, F: p.F.slice(), Up: p.Up.slice(), yaw: p.yaw, pit: p.pit, wy: p.yaw, wp: p.pit, v: TORP.v0, roll: 0, trail: [o.slice()], tt: 0, from: o.slice() });
      g.shake = Math.max(g.shake, 14); g.screenFlash = 0.06; g.screenFlashCol = "#fff6dc";
      sfx.torpLaunch();
    };
    const torpHit = (A, B) => {
      const g = g0();
      if (g.intro > 0 || g.chain || g.won || g.clearFx) return null;
      for (const w of weakSpots()) if (segDist(w, A, B) < (g.bossKind === "eye" ? 70 : 12 * FLAG_S)) return { at: w, weak: true };
      for (const [x, y, z, r] of hitSpheres()) {
        const c = [x, y, z]; if (segDist(c, A, B) >= r + 6) continue;
        const ab = V3.sub(B, A), tq = clamp(V3.dot(V3.sub(c, A), ab) / (V3.dot(ab, ab) || 1), 0, 1), q = V3.add(A, V3.mul(ab, tq)), at = V3.add(c, V3.mul(V3.norm(V3.sub(q, c)), r));
        const near = weakSpots().some((w) => V3.len(V3.sub(w, at)) < (g.bossKind === "eye" ? 110 : 30 * FLAG_S)); // 열린 약점 바로 옆 몸통에 박아도 약점
        return { at, weak: g.weakT > 0 && (near || g.weakKind === "hull" || (g.bossKind === "eye" && V3.dot(V3.norm(V3.sub(at, bossPos())), g.boss.face || [0, 0, 1]) > 0.72)) };
      }
      return null;
    };
    const detonate = (T, hit) => {
      const g = g0(), cv = torpCamFly(T);
      Object.assign(T, { ph: "hole", t: 0, H: hit ? hit.at : T.pos.slice(), weak: !!(hit && hit.weak), body: !!hit, cF: cv.F, cU: cv.U, sucked: 0 });
      T.off = hit ? V3.sub(T.H, bossPos()) : null; // 보스에 닿았으면 보스에 붙어 같이 움직임
      g.shake = Math.max(g.shake, 12); sfx.torpHole();
    };
    // 조종 — 마우스(폰 끌기)만큼 가고 싶은 쪽이 돌고 어뢰는 초당 TORP.turn 까지 따라 꺾음(앞서 간 만큼은 1.2 rad 까지만) · 고정(E · 폰 단추)이면 약점(없으면 보스) 쪽으로 스스로 꺾음
    const torpFly = (T, yaw, pitch, dt, lock) => {
      const g = g0();
      T.wy += yaw; T.wp = clamp(T.wp - pitch, -1.45, 1.45);
      const wrap = (a) => { let d = ((a % TAU) + TAU) % TAU; if (d > Math.PI) d -= TAU; return d; };
      if (lock) { const D = V3.norm(V3.sub(torpAim(T.pos), T.pos)), k = Math.min(1, dt * 6); T.wy += wrap(Math.atan2(D[0], D[2]) - T.wy) * k; T.wp += (clamp(Math.asin(clamp(D[1], -1, 1)), -1.45, 1.45) - T.wp) * k; }
      let dy = wrap(T.wy - T.yaw), dp = T.wp - T.pit;
      if (Math.abs(dy) > 1.2) { dy = Math.sign(dy) * 1.2; T.wy = T.yaw + dy; }
      if (Math.abs(dp) > 1.2) { dp = Math.sign(dp) * 1.2; T.wp = T.pit + dp; }
      const ang = Math.hypot(dy * Math.cos(T.pit), dp), mx = TORP.turn * dt, s = ang > mx ? mx / ang : 1;
      T.yaw += dy * s; T.pit = clamp(T.pit + dp * s, -1.45, 1.45);
      T.roll += (clamp((-dy * s) / Math.max(dt, 1e-3) * 0.22, -0.8, 0.8) - T.roll) * Math.min(1, dt * 7);
      const cp = Math.cos(T.pit); T.F = [Math.sin(T.yaw) * cp, Math.sin(T.pit), Math.cos(T.yaw) * cp];
      { const Rt = V3.norm(V3.cross([0, 1, 0], T.F)); T.Up = V3.cross(T.F, Rt); }
      T.v = TORP.v0 + (TORP.v1 - TORP.v0) * Math.min(1, clamp(T.t / TORP.fly, 0, 1) * 2.5); // 11/22 1.6초면 최고 속도
      const A = T.pos; T.pos = V3.add(A, V3.mul(T.F, T.v * dt));
      T.tt -= dt; if (T.tt <= 0) { T.tt = 0.022; T.trail.push(T.pos.slice()); if (T.trail.length > 16) T.trail.shift(); }
      for (const e of g.eb) if (e.life > 0 && !e.hp && !TORP_FIXED.has(e.kind) && segDist([e.x, e.y, e.z], A, T.pos) < 16 + (e.r || 9)) { e.life = 0; spark([e.x, e.y, e.z], true); } // 지나가며 닿는 탄은 지움
      const hit = torpHit(A, T.pos);
      if (hit) detonate(T, hit); else if (T.t >= TORP.fly || V3.len(T.pos) > g.arena - 8) detonate(T, null);
    };
    // 일식 폭발 — 열린 약점 25% + 약점 5초 / 몸통 12% / 빗나가면 보스 피해 없음 · 둘레 360 안 잡몹 · 탄
    const burst = (T) => {
      const g = g0(), H0 = T.H, live = !g.chain && !g.clearFx && !g.won && !g.dead && g.intro <= 0;
      T.ph = "burst"; T.t = 0;
      if (T.body && live) {
        const v = stageHp() * (T.weak ? TORP.weak : TORP.body); g.hp -= v; g.hitT = 0.2;
        g.fx.push({ kind: "num", x: H0[0], y: H0[1] + 40, z: H0[2], v: Math.round(v * 10), gold: true, big: true, jx: 0, life: 1.8, max: 1.8 });
        if (T.weak) openWeak(weakKindNow(), TORP.weakSec);
      }
      const far = (P) => V3.len(V3.sub(P, H0));
      // 둘레 탄 · 잡몹만(포탑 · 발전 드론 같은 단계 부품은 안 건드림 — 보스 피해는 위 25% / 12% 그대로)
      for (const e of g.eb) { if (e.life <= 0 || e.kind === "slab" || far([e.x, e.y, e.z]) > TORP.burst) continue; if (e.hp) { e.hp -= 40; if (e.hp <= 0) { e.life = 0; boom([e.x, e.y, e.z], "M", 50, 0.6); onKill(e); } } else e.life = 0; }
      T.bt = 0; g.screenFlash = 0.1; g.screenFlashCol = "#fff6dc"; g.shake = 30; g.flash = 0.1;
      g.ecl = { H: H0.slice(), bt: 0, off: T.off ? T.off.slice() : null }; // 11/22 일식 폭발 A 「소용돌이 풀림」(운영자 고름) — 그림은 boss3dFx 가 bt(진짜 시간)로 끝까지(불구름 여섯은 뺌)
      sfx.eclipse();
    };
    // 단계 넘기기(블랙홀 → 폭발 → 돌아오기 → 끝) — 보스에 붙은 블랙홀은 보스를 따라감
    const torpWorld = (T) => {
      const g = g0();
      if ((T.ph === "hole" || T.ph === "burst") && T.off) T.H = V3.add(bossPos(), T.off);
      if (T.ph === "hole" && T.t >= TORP.hole) burst(T);
      else if (T.ph === "burst" && T.t >= TORP.slow) { T.ph = "back"; T.t = 0; }
      else if (T.ph === "back" && T.t >= TORP.back) { g.torp = null; g.p.inv = Math.max(g.p.inv, 0.6); }
    };
    const onKill = (e) => {
      const g = g0(), b = g.boss, at = [e.x, e.y, e.z];
      if (DROP[e.kind]) { gainUlt(DROP[e.kind]); g.p.hp = Math.min(MAXHP, g.p.hp + 3); }
      if (e.kind === "fighter") { if (Math.random() < 0.1) spawnKit(at);  }
      if (e.kind === "mine") { boom(at, "L", 90, 0.7); sfx.boom(1); for (const x of g.eb) { if (x.life <= 0 || x === e) continue; const d = V3.len(V3.sub([x.x, x.y, x.z], at)); if (d > 180) continue; if (x.kind === "mine") x.arm = Math.min(x.arm || 0.12, 0.12); else if (x.hp) { x.hp -= 6; if (x.hp <= 0) { x.life = 0; boom([x.x, x.y, x.z], "M", 50, 0.6); onKill(x); } } } for (const gn of g.gens) if (gn.hp > 0 && V3.len(V3.sub(genPos(gn), at)) < 200) { gn.hp -= 15; if (gn.hp <= 0) killGen(gn); } }
      if (e.kind === "tentacle") { boom(at, "L", 80, 0.8); sfx.boom(1);  }
      if (e.kind === "watcher") { boom(at, "M", 60, 0.7); if (g.watchOn && !g.eb.some((x) => x.kind === "watcher" && x.life > 0 && x !== e)) g.watchOn = false; }
      if (e.kind === "node") { boom(at, "L", 90, 0.8); sfx.boom(1); g.shake = Math.max(g.shake, 10); }
    };
    const banner = (st) => setHud((h) => ({ ...h, stage: st + 1, banner: BOSS_STAGES[st].name }));
    const nextStage = () => {
      const g = g0();
      g.cleared = g.stage + 1;
      if (g.stage >= 4) { g.won = true; g.deadT = 0; for (let i = 0; i < 7; i++) boom([rnd(-180, 180), rnd(-110, 110), rnd(-60, 60)], i % 2 ? "L" : "M", rnd(60, 110), rnd(0.7, 1.1)); g.screenFlash = 0.35; g.shake = 26; sfx.win(); return; }
      sfx.stage();
      const prev = BOSS_STAGES[g.stage].boss;
      g.stage += 1;
      g.hp = BOSS_STAGES[g.stage].hp;
      g.arenaGoal = BOSS_STAGES[g.stage].boss === "eye" ? EYE_ARENA : ARENA; // 11/29 눈 단계는 전장이 좁아짐(소용돌이 벽이 천천히 다가옴)
      { const hp0 = g.p.hp; g.p.hp = Math.min(MAXHP, g.p.hp + STAGE_HEAL); if (g.p.hp > hp0) { sfx.heal(); call(`기체 수리 +${Math.round(g.p.hp - hp0)}`, "heal"); } }
      g.eb.length = 0; g.beams.length = 0; g.q.length = 0; g.timers = {}; g.pat = { i: 0, wait: 2.2 }; g.p.inv = 1.5; g.rain = 0;
      Object.assign(g.boss, { sweeping: false, tear: 0, rail: null, railAgain: false, dash: null, gaze: null, ram: null, rwave: null, guil: null, abyss: null, suck: null, pull: 0, stunT: 0, frozenT: 0, cut: 0, shell: { hp: SHELL_HP, open: 9999, regrow: 0 }, flyby: null, flank: 0 });
      g.shieldUp = true; g.winT = 0; g.gens = []; g.halfDrop = false; g.weakT = 0; g.shock = null; g.gate = null; g.inBubble = false; g.shieldR = BUBBLE_R;
      if (g.stage === 1) spawnGens(); // 11/22 운영자 "2페이즈 패턴이 뭔지 모르겠음" → 「발생기 셋을 부숴 방어막을 깨고 8초 동안 몸통」 — 단계 시작부터 발생기 셋
      if (g.stage >= 1) for (const tr of g.turrets) tr.hp = 0;
      if (g.stage === 2) for (let i = 0; i < 4; i++) spawnSlab(i, false);
      if (prev === "flag" && BOSS_STAGES[g.stage].boss === "eye") { g.chain = 2.4; g.intro = 5; sfx.transition(); }
      else { g.intro = 1.4; banner(g.stage); setBossBgmLevel(bgmLevel(g.stage), g.stage >= 3); }
    };
    // ── 공격 시작 ──
    const cue = (k, sec) => { const c = CUE[k]; if (c) call(c[0], "danger", sec || c[1]); };
    const startPat = (name, big = false) => {
      const g = g0(), b = g.boss, half = g.hp < BOSS_STAGES[g.stage].hp / 2, P = g.p.pos;
      if (big) cue(name);
      if (name === "guil2") { const E0 = bossPos(), d = V3.sub(P, E0); b.guil = { t: 0, R: clamp(V3.len(d), 420, 1150), dW: V3.norm(d), big: true }; sfx.ring(); return; } // 큰 고리 참수 — 가로로 한 번, 세로로 한 번 → 눈동자 약점
      if (name === "rotor" && big) later(4.1, () => { if (g0().stage === 2) openWeak("port"); });
      // 스쳐 지나가기 — 1.1초 뱃머리를 돌려 겨눔(엔진 달아오름) → 내 옆 280을 스치며 빠르게 지나감 · 포탑 넷이 나를 쏨 → 지나간 뒤 포탑 과열 3초
      if (name === "flyby") { if (g.bossKind !== "flag") return; const home = b.home || bossPos(), toMe = V3.sub(P, home), dl = V3.len(toMe) || 1; let sd = V3.cross(V3.mul(toMe, 1 / dl), [0, 1, 0]); if (V3.len(sd) < 1e-3) sd = [1, 0, 0]; sd = V3.norm(sd); const sg = Math.random() < 0.5 ? 1 : -1, aim = V3.add(P, V3.mul(sd, sg * 280)); b.flyby = { side: V3.mul(sd, sg), ph: "warn", t: 1.1, dir: V3.norm(V3.sub(aim, home)), fireT: 0, n: 0, again: half }; sfx.railCharge(); return; }
      // 충격파 — 방어막이 1.5초 부풂 → 바깥으로 터져 950까지 퍼짐(그 안이면 맞음) → 방어막 꺼진 3초
      if (name === "shock") { if (!g.shieldUp || g.shock || g.gate) return; g.shock = { ph: "charge", t: 0, hit: false }; sfx.railCharge(); return; }
      // 돌파(절반부터) — 방어막에 나를 향한 구멍이 6초 열림 · 들어가면 안에서 쏘는 탄이 전부 약점 · 닫힐 때 안에 있으면 튕겨 나가며 맞음
      if (name === "breach") { if (!g.shieldUp || g.gate || g.shock) return; g.gate = { t: 6, dir: V3.norm(V3.sub(P, bossPos())) }; sfx.stage(); return; }
      if (name === "ring") { g.ringV = !g.ringV; ring(bossPos(), 24, 200, g.ringV); if (half) later(0.35, () => ring(bossPos(), 24, 200, !g.ringV)); }
      else if (name === "turret") { for (let k = 0; k < 4; k++) later(k * 0.13, () => { const alive = g.stage === 0 ? g.turrets.filter((t) => t.hp > 0) : g.turrets, use = alive.slice((k % 2) * 2, (k % 2) * 2 + 2).length ? alive.slice((k % 2) * 2, (k % 2) * 2 + 2) : alive.slice(0, 2), src = use.map((t) => flagWorld(g.boss, t.q)); use.forEach((t) => { t.kick = 1; }); if (!src.length) src.push(flagWorld(g.boss, CORE)); for (const o of src) { const d = V3.norm(V3.sub(lead(o), o)), mz = V3.add(o, V3.mul(d, 36)); shoot(mz, d, 380, "dart"); (g.muzzleFx = g.muzzleFx || []).push({ at: mz, r: 34, col: 1, rot: Math.random() * 3, life: 0.1 }); } sfx.missile(); }); }
      else if (name === "mines") { const hb = g.bossKind === "flag" ? flagWorld(g.boss, FLAG_PTS.hangar) : bossPos(); for (let i = 0; i < 8; i++) { const d = randDir(), o = V3.add(bossPos(), V3.mul(d, rnd(230, 480))); shoot(hb, randDir(), rnd(4, 14), "mine", { life: 14, hp: 1, arm: 0, form: { from: hb, to: o, t: 0, dur: 0.7 + i * 0.05 } }); } (g.muzzleFx = g.muzzleFx || []).push({ at: hb, r: 60, col: 1, rot: 0, life: 0.18 }); sfx.mine(); }
      else if (name === "drones") { if (g.eb.filter((e) => e.kind === "drone").length) return startPat("turret"); for (const q of PODS.slice(0, 3)) shoot(flagWorld(g0().boss, q), randDir(), 120, "drone", { life: 30, hp: 6, fireT: rnd(1, 2), anc: q }); sfx.drone(); }
      else if (name === "wall") {
        const o = bossPos(), { D, S, U } = frame(o), hx = Math.floor(rnd(1, 7)), hy = Math.floor(rnd(1, 7));
        for (let i = 0; i < 9; i++) for (let j = 0; j < 9; j++) { if ((i === hx || i === hx + 1) && (j === hy || j === hy + 1)) continue; const off = V3.add(V3.mul(S, (i - 4) * 70), V3.mul(U, (j - 4) * 70)); shoot(V3.add(V3.add(o, V3.mul(D, 120)), off), D, 190, "orb", { col: 1, life: 10 }); }
        sfx.wall();
      }
      else if (name === "rail") { b.rail = { t: 1.9, target: P.slice() }; b.railAgain = half; sfx.railCharge(); }
      else if (name === "missiles") { for (let i = 0; i < 6; i++) later(i * 0.12, () => { const o = flagWorld(g.boss, HULL_TOP[i % HULL_TOP.length]); shoot(o, V3.add([0, 1, 0], V3.mul(randDir(), 0.6)), 160, "missile", { life: 6, hp: 1 }); sfx.missile(); }); }
      else if (name === "dash") { b.dash = { t: 0.8, dir: V3.norm(V3.sub(P, bossPos())) }; sfx.boost(); }
      else if (name === "fans") { for (const k of [0, 0.5]) later(k, () => { for (const o of pods().slice(0, 2)) { const { S, U } = frame(o), base = V3.norm(V3.sub(lead(o, 0.3), o)); for (const s of [-1, 0, 1]) shoot(o, V3.add(base, V3.add(V3.mul(S, 0.1 * s), V3.mul(U, 0.04 * s))), 320, "dart"); } sfx.missile(); }); }
      else if (name === "broadside") { b.flank = 1.7; b.flankS = Math.random() < 0.5 ? 1 : -1; for (let w = 0; w < 3; w++) later(w * 0.75, () => { const o = bossPos(), { D, S, U } = frame(o), hx = Math.floor(rnd(1, 6)), hy = Math.floor(rnd(1, 6)); const mz = [16, -16].flatMap((y) => [y - 1.2, y + 1.2].map((yy) => flagWorld(g.boss, [37.4, yy, 2.1]))); let n = 0; for (let i = 0; i < 8; i++) for (let j = 0; j < 8; j++) { if ((i === hx || i === hx + 1) && (j === hy || j === hy + 1)) continue; const off = V3.add(V3.mul(S, (i - 3.5) * 80), V3.mul(U, (j - 3.5) * 80)), slot = V3.add(V3.add(o, V3.mul(D, 180)), off), from = mz[n++ % mz.length]; shoot(from, D, 230, "orb", { col: 1, life: 9, form: { from, to: slot, t: 0, dur: 0.45 + (n % 6) * 0.03 } }); } for (const m of mz) (g.muzzleFx = g.muzzleFx || []).push({ at: m, r: 46, col: 1, rot: Math.random() * 3, life: 0.14 }); g.shake = Math.max(g.shake, 5); sfx.wall(); sfx.boom(0); }); }
      else if (name === "launch") { const alive = g.eb.filter((e) => e.kind === "fighter").length; if (alive >= 5) return startPat("turret"); const id = (g.launchId = (g.launchId || 0) + 1), o = flagWorld(b, FLAG_PTS.hangar); for (let i = 0; i < 4; i++) later(i * 0.18, () => { shoot(o, V3.add(randDir(), [0, 0.6, 0]), 200, "fighter", { hp: 8, r: 16, life: 90, fireT: rnd(1.4, 2.4), orb: rnd(0, TAU), lid: id, anc: FLAG_PTS.hangar }); sfx.drone(); }); call("함재기 출격", "danger"); }
      else if (name === "ram") { b.ram = { ph: "warn", t: RAM.warn, hit: false, dir: V3.norm(V3.sub(P, bossPos())) }; sfx.railCharge(); }
      else if (name === "rotor") {
        const org = flagWorld(b, FLAG_PTS.bridge), R0 = right(g.p), n0 = V3.norm(V3.sub(P, org)), groups = half ? [1, -1] : [Math.random() < 0.5 ? 1 : -1];
        for (const sg of groups) for (const off of [-0.55, 0, 0.55]) g.beams.push({ k: "h", t: 0, warnT: 0.9, swT: 3.2, n0, ax: sg > 0 ? R0 : g.p.Up, side: sg > 0 ? g.p.Up : R0, a0: -sg * 1.25, a1: sg * 1.25, off, org: "bridge", fired: false });
        sfx.beamWarn();
      }
      else if (name === "debris") { for (let i = 0; i < 5; i++) later(i * 0.16, () => { const o = V3.add(bossPos(), V3.mul(randDir(), 60)); shoot(o, V3.sub(V3.add(lead(o, 0.4), V3.mul(randDir(), 90)), o), 230, "chunk", { hp: 3, r: 24, life: 8 }); sfx.boom(0); }); }
      else if (name === "cage") {
        const { D, S, U } = frame(bossPos()), gapS = Math.floor(rnd(0, 24)), gapU = Math.floor(rnd(0, 24));
        for (const [A, gap] of [[[S, D], gapS], [[U, D], gapU]]) for (let i = 0; i < 24; i++) { if (i === gap || i === (gap + 1) % 24 || i === (gap + 2) % 24) continue; const an = (i / 24) * TAU, dir = V3.add(V3.mul(A[0], Math.cos(an)), V3.mul(A[1], Math.sin(an))), o = V3.add(P, V3.mul(dir, 430)); shoot(o, V3.mul(dir, -1), 95, "orb", { life: 5.5 }); }
        sfx.ring();
      }
      else if (name === "orbs") { for (let i = 0; i < 6; i++) later(i * 0.12, () => { const o = V3.add(bossPos(), V3.mul(randDir(), 230)); shoot(o, V3.sub(o, bossPos()), 160, "eyeorb", { hp: 2, r: 16, life: 6, t: 0 }); sfx.drone(); }); }
      else if (name === "tentacles") { const alive = g.eb.filter((e) => e.kind === "tentacle").length; for (let i = alive; i < 3; i++) { let d = randDir(); if (V3.dot(d, V3.norm(V3.sub(P, bossPos()))) < -0.3) d = V3.mul(d, -1); const o = V3.add(bossPos(), V3.mul(d, rnd(380, 520))); shoot(o, [0, 0, 1], 0, "tentacle", { hp: 20, r: 34, life: 999, fireT: rnd(1, 2) }); } sfx.wall(); call("촉수", "danger"); }
      else if (name === "beam" || name === "beams2") {
        const R0 = right(g.p), kinds = name === "beams2" ? ["h", "v"] : [(g.beamN++ % 2) ? "v" : "h"];
        for (const k of kinds) { const s = Math.random() < 0.5 ? 1 : -1; g.beams.push({ k, t: 0, warnT: 1.1, swT: 1.2, n0: V3.norm(V3.sub(P, bossPos())), ax: k === "h" ? R0 : g.p.Up, side: k === "h" ? g.p.Up : R0, a0: s * 1.1, a1: -s * 1.1, fired: false }); }
        sfx.beamWarn();
      }
      else if (name === "eclipse") { g.ringV = !g.ringV; ring(bossPos(), 18, 175, g.ringV, { col: 2 }); if (half) later(0.4, () => ring(bossPos(), 18, 175, !g.ringV, { col: 2 })); }
      else if (name === "gaze") { b.gaze = { t: 2.0, dir: b.face || V3.norm(V3.sub(P, bossPos())), hit: false }; sfx.gaze(); }
      else if (name === "pull") { b.pull = 3.0; sfx.pull(); }
      // 시선 쓸기 — 가는 예고선 1초(나를 따라옴) → 굵은 빛줄기가 부채꼴로 쓸고 감 → (4단계) 끝나면 지쳐 뒤통수 5초
      else if (name === "sweep") { const sg = Math.random() < 0.5 ? 1 : -1; g.beams.push({ k: "h", t: 0, warnT: 1.0, swT: 1.6, n0: V3.norm(V3.sub(P, bossPos())), ax: right(g.p), side: g.p.Up, a0: -sg * 1.1, a1: sg * 1.1, org: "eye", sweep: true, fired: false }); sfx.gaze(); }
      // 감시자 눈 넷 — 전장 둘레에 떠서 차례로 붉은 예고선(1초)으로 겨누고 쏨 · 넷 다 부수면 본체가 지침
      else if (name === "abyss") { b.abyss = { t: 0, dir: V3.norm(V3.sub(P, bossPos())), fired: false, L: 0, on: false }; sfx.railCharge(); } // 11/22 심연 포격
      else if (name === "suck") { b.suck = { t: 0, ph: "pull", R: 0, hit: false }; openWeak("pupil", SUCK.pull); sfx.pull(); } // 11/22 지평선 흡입(빨려 드는 동안 눈동자 약점)
      else if (name === "guil") { const E0 = bossPos(), d = V3.sub(P, E0); b.guil = { t: 0, R: clamp(V3.len(d), 420, 1150), dW: V3.norm(d) }; sfx.ring(); } // 11/22 고리 참수
      else if (name === "ringeyes") { b.reyes = { t: 0, n: 0 }; sfx.drone(); } // 11/22 고리 눈 일제 사격
      else if (name === "watchers") { if (g.eb.some((e) => e.kind === "watcher")) return startPat("ring2"); const a0 = rnd(0, TAU); for (let i = 0; i < 4; i++) { const a = a0 + (i / 4) * TAU, o = [Math.cos(a) * 560, rnd(-170, 170), Math.sin(a) * 560]; shoot(o, [0, 0, 1], 0, "watcher", { hp: 14, r: 26, life: 26, ord: i, aimT: 1.6 + i * 1.15, t: 0 }); } g.watchOn = true; sfx.drone(); }
      // 강착 고리 — 눈 둘레에서 두 겹 탄 고리가 돌며 퍼짐(나를 지나는 판) · 틈 하나
      else if (name === "ring2") { const c = bossPos(), { D, S, U } = frame(c), gap = Math.floor(rnd(0, 44)), w = (Math.random() < 0.5 ? 1 : -1) * 0.32; for (const off of [-16, 16]) for (let i = 0; i < 44; i++) { if ((i - gap + 44) % 44 < 5) continue; g.eb.push({ x: c[0], y: c[1], z: c[2], vx: 0, vy: 0, vz: 0, kind: "ringorb", r: 9, life: 9, spin: 0, id: uid++, c, A: D, Bv: S, off: V3.mul(U, off), a: (i / 44) * TAU, rad: 240, w, col: 2 }); } sfx.ring(); }
      // 동공 붕괴 — 2초 세게 빨아들임 → 사방으로 탄 폭발
      else if (name === "collapse") { b.pull = 2.0; b.pullK = 1.8; sfx.pull(); later(2.0, () => { const o = bossPos(), n = 56; for (let i = 0; i < n; i++) { const y = 1 - ((i + 0.5) / n) * 2, r = Math.sqrt(1 - y * y), a = i * 2.39996; shoot(o, [Math.cos(a) * r, y, Math.sin(a) * r], 200, "orb", { col: 1, life: 8 }); } g.shake = Math.max(g.shake, 14); sfx.boom(2); if (g0().stage === 4) openWeak("pupil"); }); }
      else if (name === "rain") { g.rain = 2.5; }
    };

    // 차례 고르기 — 큰 공격 · 작은 공격 · 작은 공격(절반부터 새 공격 섞임 + 둘 겹침, 5단계는 늘 겹침, 마지막 15% 는 초신성 사이 가벼운 것만)
    const pickPats = (st, half) => {
      const g = g0(), ph5 = st === 4 ? phase5(g.hp) : -1, k = g.pat.i++ % 3;
      if (ph5 === 2) return [["ringeyes", "guil"][k % 2]];
      if (k === 0) { const alt = BIG2[st] && (!BIG2_HALF[st] || half); if (!alt) return [BIG[st]]; g.pat.b = (g.pat.b || 0) + 1; return [(g.pat.b % 2 === 1) === !!BIG2_HALF[st] ? BIG2[st] : BIG[st]]; } // 12/23 두 큰 공격이 번갈아(3단계는 절반이 되면 새 공격부터)
      const pool = SMALL[st].concat(half && HALF_ADD[st] ? [HALF_ADD[st]] : []).filter((x) => !(st === 2 && half && x === "rotor")).concat(st === 2 && half ? ["launch"] : []), a = pool[Math.floor(Math.random() * pool.length)];
      if (a !== "breach" && (st >= 3 || (half && Math.random() < 0.5))) { const rest = pool.filter((x) => x !== a && x !== "breach" && !(CONFLICT[a] || []).includes(x)); if (rest.length) return [a, rest[Math.floor(Math.random() * rest.length)]]; }
      return [a];
    };
    // ── 12/30 연습 한 단계씩 ── 표적은 가만히 있는 드론(tut) · 다 하면 시작 애니로
    const tutTargets = (n, dist, gap) => { const g = g0(), p = g.p, rt = right(p), F0 = V3.norm([p.F[0], p.F[1] * 0.3, p.F[2]]); for (let i = 0; i < n; i++) { const o = V3.add(p.pos, V3.add(V3.mul(F0, dist), V3.add(V3.mul(rt, (i - (n - 1) / 2) * gap), [0, i % 2 ? 34 : -6, 0]))); shoot(o, [0, 0, 1], 0, "drone", { life: 999, hp: 6, tut: true }); } sfx.drone(); };
    const tutStep = (dt) => {
      const g = g0(), p = g.p, T = g.tut, S = TUT[T.i], alive = g.eb.some((e) => e.tut && e.life > 0);
      if (T.done) { T.hold -= dt; if (T.hold <= 0) { if (T.i >= TUT.length - 1) { g.preEnd = true; return; } T.i += 1; T.begun = false; T.done = false; setHud((h) => ({ ...h, tut: T.i, tutDone: false })); } return; }
      if (!T.begun) {
        T.begun = true;
        if (S.k === "fire") tutTargets(2, 420, 130);
        if (S.k === "phase") { p.phN = PHASE.n; p.phAt = -9; T.at = g.t; }
        if (S.k === "mis") { p.misCd = 0; T.used = false; tutTargets(3, 520, 170); }
        if (S.k === "ult") { g.ult = 1; tutTargets(4, 900, 90); }
        return;
      }
      let ok = false;
      if (S.k === "move") { T.moved += V3.len(p.vel) * dt; ok = T.moved > 700; }
      else if (S.k === "fire") ok = !alive;
      else if (S.k === "phase") ok = p.phAt >= T.at;
      else if (S.k === "mis") { if (p.misCd > 0) T.used = true; if (!alive && !g.pm.length) { if (T.used) ok = true; else T.begun = false; } }
      else if (S.k === "ult") { if (g.coronaUsed > 0) ok = !g.torp; else g.ult = 1; }
      if (ok) { T.done = true; T.hold = 0.8; sfx.ultSeg(1); setHud((h) => ({ ...h, tutDone: true })); }
    };
    // 애니가 끝나거나 건너뛰면 — 조종석으로 툭 돌아와 단계 이름 띠부터
    const filmEnd = () => { const g = g0(); g.pre = null; g.film = null; g.screenFlash = 0.1; g.screenFlashCol = "#ffffff"; if (fadeRef.current) fadeRef.current.style.opacity = 0; try { localStorage.setItem(PRE_KEY, "1"); } catch {} setHud((h) => ({ ...h, pre: null, banner: BOSS_STAGES[g.stage].name })); };
    const filmStep = (dt) => {
      const g = g0(), t0 = g.filmT; g.filmT += dt;
      for (const [at, s] of FILM_CUES) if (t0 < at && g.filmT >= at) { if (s === "drone") sfx.wall(); else if (s === "clank") { sfx.shieldOn(); g.shake = Math.max(g.shake, 3); } else if (s === "on") { sfx.stage(); g.shake = Math.max(g.shake, 6); } else if (s === "servo") sfx.railCharge(); else if (s === "lock") sfx.lock(); }
      if (g.filmT >= FILM_SEC) { filmEnd(); return; }
      g.film = bossFilm(g.filmT);
      if (fadeRef.current) fadeRef.current.style.opacity = g.film.fade;
    };
    const endStep = (dt) => {
      const g = g0(), kind = endKind.current, t0 = g.endT; g.endT += dt;
      if (!(r3 && r3.ok) && kind === "true" && t0 < 13.4 && g.endT >= 13.4 && !stationReady() && (g.endWait = (g.endWait || 0) + dt) < 8) g.endT = t0; // 달 그림이 아직이면 암전에서 기다림
      for (const [at, s] of END_CUES[kind]) if (t0 < at && g.endT >= at) { if (s === "open") { sfx.wall(); sfx.stage(); } else if (s === "beep") sfx.lock(); else if (s === "shut") sfx.pull(); else if (s === "thud") sfx.boom(2); else if (s === "fly") sfx.boost(); else if (s === "lamp") sfx.ultSeg(1); else if (s === "home") sfx.win(); }
      if (g.endT >= END_SEC[kind]) { endDone(); return; }
      g.film = bossEnding(kind, g.endT);
      if (fadeRef.current) fadeRef.current.style.opacity = g.film.fade;
      const L = END_LINES[kind].filter(([a, b]) => g.endT >= a && g.endT < b).flatMap((x) => EXPLORE_ENDINGS[kind].lines.slice(x[2], x[3])).join("\n");
      if (L !== g.lineK) { g.lineK = L; setHud((h) => ({ ...h, line: L })); }
    };
    const endDone = () => { const g = g0(); if (g.closed) return; g.closed = true; if (fadeRef.current) fadeRef.current.style.opacity = 1; onCloseRef.current?.(overRef.current || {}); };
    const step = (now) => {
      raf = requestAnimationFrame(step);
      if (g0()?.preEnd) reset("film");
      const g = g0();
      if (!g) return;
      let dt = Math.min(0.05, (now - last) / 1000);
      if (r3 && !glLite && !document.hidden && hudT > 60) { frN++; frSum += now - last; if (frN >= 90) { if (frSum / frN > 24) { glLite = true; size(); } frN = 0; frSum = 0; } }
      last = now;
      if (hudRef.current.paused || hudRef.current.over) { dt = 0; input.current.look = [0, 0]; }
      // 단계 깸 — 1초 느리게 연쇄 폭발 → 바로 다음 단계(11/19 "보스전은 끊기지 않고 이어가야지 · 점수는 끝나고") · 단계 기록은 g.stages 에 모아 끝 화면에서
      if (g.clearFx && dt) {
        const c = g.clearFx, raw = dt;
        c.t += raw;
        if ((c.bt = (c.bt || 0) - raw) <= 0) { c.bt = 0.11; const q = FLAG_HIT[Math.floor(Math.random() * FLAG_HIT.length)], P2 = g.bossKind === "eye" ? V3.add([g.boss.x, g.boss.y, g.boss.z], V3.mul(randDir(), rnd(60, 220))) : flagWorld(g.boss, [q[0] + rnd(-12, 12), q[1] + rnd(-10, 10), q[2] + rnd(-4, 8)]); g.fx.push({ kind: "boom", x: P2[0], y: P2[1], z: P2[2], size: Math.random() < 0.4 ? "L" : "M", R: rnd(60, 120), life: 0.9, max: 0.9 }); if (Math.random() < 0.4) sfx.boom(1); }
        if (c.t >= 1.0) { const r = stageScore(g.stat); g.score += r.sc; (g.stages = g.stages || []).push({ name: BOSS_STAGES[g.stage].name, t: g.stat.t, acc: r.acc, weak: g.stat.hits ? g.stat.weak / g.stat.hits : 0, taken: g.stat.taken, grade: r.grade, sc: r.sc }); g.clearFx = null; g.stat = { t: 0, shots: 0, hits: 0, weak: 0, taken: 0 }; g.hp = 0; nextStage(); }
        else dt *= 0.35;
      }
      // 격추 — 1초 느리게
      if (g.dead && g.deadT < 1) dt *= 0.35;
      // 11/22 일식 어뢰 — 모음 0.35초(거의 멈춤) → 발사 뒤 0.25초에 원래 빠르기로 · 폭발 0.6초 느리게 / 완벽 회피 0.5초 느리게(끝 0.15초에 풀림)
      const raw = dt;
      if (g.torp && raw) dt *= torpTime(g.torp, raw);
      if (g.slowT > 0 && raw) { g.slowT = Math.max(0, g.slowT - raw); dt *= g.slowT > 0.15 ? 0.3 : 0.3 + (1 - g.slowT / 0.15) * 0.7; }
      if (g.phaseFx && raw) { g.phaseFx.t += raw; if (g.phaseFx.t > 0.35) g.phaseFx = null; }
      if (g.perfFx && raw) { g.perfFx.t += raw; if (g.perfFx.t > 0.7) g.perfFx = null; }
      if (g.ecl && raw) { g.ecl.bt += raw; if (g.ecl.off) g.ecl.H = V3.add(bossPos(), g.ecl.off); if (g.ecl.bt > 2) g.ecl = null; } // 일식 폭발 그림 시간(보스에 붙었으면 따라감)
      g.dt = dt; g.t += dt;
      if (g.pre && dt) {
        if (keys.current.skip) { keys.current.skip = false; if (g.pre === "tut") { reset("film"); return; } if (g.pre === "end") { endDone(); return; } filmEnd(); }
        else if (g.pre === "film") filmStep(dt);
        else if (g.pre === "end") endStep(dt);
        else tutStep(dt);
        if (g.pre === "film" || g.pre === "end") { input.current.look = [0, 0]; for (const k of ["mis", "phase", "ult", "reload"]) keys.current[k] = false; }
      }
      const p = g.p, b = g.boss, K = keys.current, I = input.current, st = g.stage, half = g.hp < BOSS_STAGES[st].hp / 2;

      // ── 나 — 고개 · 움직임 · 부스터 · 쏘기 ──
      if (dt && !g.dead && !g.won && g.pre !== "film") {
        // 고개: 잠긴 마우스 · 폰 끌기(쌓인 만큼) / 안 잠긴 마우스는 가운데서 벗어난 만큼 돈다
        const SEN = SENS_BASE * sensRef.current;
        let yaw = I.look[0] * SEN, pitch = I.look[1] * SEN;
        I.look = [0, 0];
        // 11/22 일식 어뢰를 모는 동안 — 고개 대신 어뢰가 돎(고정은 약점 쪽으로 스스로 꺾기)
        const T0 = g.torp, steer = !!T0 && T0.ph === "fly";
        if (steer) { torpFly(T0, yaw, pitch, dt, I.lock); yaw = 0; pitch = 0; }
        // 11/19 수평선 고정 — 좌우 = 몸 돌리기(yaw) · 위아래 = 고개(pit, ±80도). 위 방향은 늘 하늘 쪽이라 화면이 기울거나 뒤집히지 않음
        p.yaw += yaw; p.pit = clamp(p.pit - pitch, -PIT_MAX, PIT_MAX);
        // 보스 쪽 돌아보기(오른쪽 클릭 · E · 폰 단추 누르는 동안)
        g.lockOn = I.lock;
        if (I.lock && !T0) { const tgt = g.bossKind === "eye" ? bossPos() : V3.add(bossPos(), [0, 12, 0]), D = V3.norm(V3.sub(tgt, p.pos)), k = Math.min(1, dt * 8); let dy = ((Math.atan2(D[0], D[2]) - p.yaw) % TAU + TAU) % TAU; if (dy > Math.PI) dy -= TAU; p.yaw += dy * k; p.pit += (clamp(Math.asin(clamp(D[1], -1, 1)), -PIT_MAX, PIT_MAX) - p.pit) * k; }
        { const cp = Math.cos(p.pit); p.F = [Math.sin(p.yaw) * cp, Math.sin(p.pit), Math.cos(p.yaw) * cp]; const Rt = V3.norm(V3.cross([0, 1, 0], p.F)); p.Up = V3.cross(p.F, Rt); }
        // 움직임 — W/S 앞뒤 · A/D 옆(폰 스틱 위 = 앞)
        let mz = (K.w ? 1 : 0) - (K.s ? 1 : 0), mx = (K.d || K.arrowright ? 1 : 0) - (K.a || K.arrowleft ? 1 : 0);
        let my = (K[" "] || K.arrowup || I.up ? 1 : 0) - (K.c || K.arrowdown || I.down ? 1 : 0); // 11/22 Z 로 바꿨다가 운영자 "C가 나은 듯" → 다시 C
        const Sm = g.stick.move;
        if (Sm) { const dx = Sm.x - Sm.ox, dy = Sm.y - Sm.oy, m = Math.hypot(dx, dy); if (m > 6) { mx = dx / Math.max(m, 46); mz = -dy / Math.max(m, 46); } }
        if (T0) { mx = 0; mz = 0; my = 0; } // 어뢰 동안 기체는 멈춰 둠
        const Rt = right(p), SPD = craft === "silver" ? 340 : 315;
        let want = V3.add(V3.add(V3.mul(p.F, mz * SPD), V3.mul(Rt, mx * SPD)), [0, my * SPD, 0]);
        { const wl = V3.len(want); if (wl > SPD) want = V3.mul(want, SPD / wl); }
        // 11/22 F 위상 회피 — 누른 방향(없으면 가던 쪽 · 서 있으면 오른쪽)으로 0.25초 순간 이동(처음이 가장 빠르고 끝에 섬)
        if (K.phase) { K.phase = false; if (p.phN > 0 && !(p.phT > 0) && g.intro <= 0 && !g.chain && !T0) startPhase(mx || mz || my ? V3.norm(want) : V3.len(p.vel) > 80 ? V3.norm(p.vel) : Rt); else sfx.bad(); }
        const dashing = p.phT > 0;
        // 부스터 — 누르는 동안 게이지가 닳고 그만큼 빨라짐(11/16). 다 쓰면 1/4 찰 때까지 잠김
        const holdB = !T0 && (K.boost || I.boost);
        if (p.boostE <= 0) p.boostLock = true; else if (p.boostLock && p.boostE >= 0.25) p.boostLock = false;
        const boosting = !dashing && holdB && !p.boostLock && p.boostE > 0;
        if (dashing) {
          p.phT = Math.max(0, p.phT - dt);
          const k = p.phT / PHASE.t;
          p.vel = p.phT > 0 ? V3.mul(p.phDir, ((2 * PHASE.dist) / PHASE.t) * k + 120) : V3.mul(p.phDir, 260);
        } else if (boosting) {
          if (!p.boosting) sfx.boost();
          p.boostE = Math.max(0, p.boostE - dt / BOOST_SEC); p.boostIdle = 0;
          const dir = mx || mz || my ? V3.norm(want) : p.F;
          p.vel = V3.add(p.vel, V3.mul(V3.sub(V3.mul(dir, BOOST_SPD), p.vel), Math.min(1, dt * 14)));
          g.shake = Math.max(g.shake, 1.5);
        } else {
          if (holdB && p.boostLock && !p.boostBad) { sfx.bad(); p.boostBad = true; }
          if (!holdB) p.boostBad = false;
          p.boostIdle += dt; if (p.boostIdle > 1) p.boostE = Math.min(1, p.boostE + dt / BOOST_FILL);
          p.vel = V3.add(p.vel, V3.mul(V3.sub(want, p.vel), Math.min(1, dt * 16))); // 11/19 누르면 바로 붙고 떼면 바로 섬(예전 0.25초 미끄러짐)
        }
        p.boosting = boosting;
        // 부스터 쓰는 중 — 속도선(bossHud) · 시야 넓어짐(bossFP f) 을 부드럽게 켜고 끔
        g.boostFx = (g.boostFx || 0) + ((boosting ? 1 : 0) - (g.boostFx || 0)) * Math.min(1, dt * 8);
        // 끌어당기기(눈)
        if (b.pull > 0 && g.bossKind === "eye") { b.pull -= dt; p.vel = V3.add(p.vel, V3.mul(V3.norm(V3.sub(bossPos(), p.pos)), 300 * (b.pullK || 1) * dt)); if (b.pull <= 0) b.pullK = 1; }
        if (st === 4 && g.bossKind === "eye" && g.intro <= 0 && !g.chain) p.vel = V3.add(p.vel, V3.mul(V3.norm(V3.sub(bossPos(), p.pos)), 70 * dt)); // 5단계 중력(부스터로 버팀)
        p.pos = V3.add(p.pos, V3.mul(p.vel, dt));
        // 전장 공 — 밖으로 못 나감(5단계 줄어든 공 밖은 피해)
        const d = V3.len(p.pos);
        if (st !== 4 && g.arenaGoal && Math.abs(g.arena - g.arenaGoal) > 0.5) g.arena += clamp(g.arenaGoal - g.arena, -350 * dt, 350 * dt); // 11/29 단계가 바뀌면 벽이 초당 350 씩 따라감(5단계는 아래 체력 식)
        g.edge = d > g.arena - 160; g.edgeD = d; g.edgeHot = (st === 4 && g.arena < EYE_ARENA - 5) || g.arena > (g.arenaGoal || g.arena) + 5;
        if (g.edge) sfx.edge();
        { const k = clamp((d - (g.arena - 320)) / 320, 0, 1); if (k > 0 && d > 1) p.pos = V3.add(p.pos, V3.mul([-p.pos[2] / d, 0, p.pos[0] / d], FLOW_V * k * k * dt)); } // 11/22 소용돌이 흐름 — 끝 320 안에서 옆으로 떠밀림(방위가 느는 쪽 · 극 쪽은 약함)
        let pushOut = false;
        if (d > g.arena) { const n = V3.mul(p.pos, 1 / d); p.pos = V3.mul(n, g.arena); const vr = V3.dot(p.vel, n); if (vr > 0) p.vel = V3.sub(p.vel, V3.mul(n, vr)); if (vr > 12) { pushOut = true; p.edgeT += dt; if (p.edgeT > 1.5) { p.edgeT = 0; hurt(DMG.edge, "edge"); } } } // 11/22 "전장 밖 아닌데 전장 밖이라 함" — 줄어드는 벽이 나를 미는 건 피해 없음, 바깥으로 계속 밀고 나갈 때(1.5초)만 · 11/22 튕김(×1.4) 대신 벽에 붙어 흐름 따라 미끄러짐(튕기면 한 장 건너 닿아 열이 안 쌓였음)
        else if (p.edgeT > 0) p.edgeT = Math.max(0, p.edgeT - dt * 2); // 벽에서 떨어지면 쌓인 시간이 빠짐(예전엔 안 빠져서 잠깐씩 닿은 게 모여 맞음)
        g.edgeHeat = clamp((g.edgeHeat || 0) + (pushOut ? dt * 1.3 : -dt * 1.6), 0, 1); // 11/22 모든 단계 — 밀고 들어가면 소용돌이 벽이 달아오름(boss3d uAHot) · 1.5초 넘게 밀면 열 피해
        // 2단계 방어막 — 켜져 있으면 막 안으로 못 들어감(11/19 "방벽이 있으면서 그 안에 들어가지는 게 맞나"): 부딪히면 튕겨 나가고 맞은 자리 물결
        if (g.bossKind === "flag" && st === 1 && g.shieldUp) {
          const v = V3.sub(p.pos, bossPos()), l = V3.len(v), n = V3.mul(v, 1 / (l || 1)), SR = g.shieldR || BUBBLE_R, atGate = !!g.gate && V3.dot(n, g.gate.dir) > GATE_COS;
          if (g.inBubble) { if (l > SR + 20) g.inBubble = false; else if (l > SR - 16 && !atGate) { p.pos = V3.add(bossPos(), V3.mul(n, SR - 16)); const vr = V3.dot(p.vel, n); if (vr > 0) p.vel = V3.sub(p.vel, V3.mul(n, vr * 1.8)); } }
          else if (l < SR + 14) {
            if (atGate) { if (l < SR - 24) { g.inBubble = true; sfx.stage(); } }
            else { p.pos = V3.add(bossPos(), V3.mul(n, SR + 14)); const vr = V3.dot(p.vel, n); if (vr < 0) p.vel = V3.sub(p.vel, V3.mul(n, vr * 1.8)); p.vel = V3.add(p.vel, V3.mul(n, 120)); if (g.boss.ram && g.boss.ram.ph === "go") ramHit(bossPos()); if (!(g.bumpT > 0)) { g.bumpT = 0.35; (g.shieldHits = g.shieldHits || []).push({ d: n, at: g.t }); if (g.shieldHits.length > 6) g.shieldHits.shift(); sfx.shieldHit(); g.shake = Math.max(g.shake, 6); } }
          }
        }
        if (g.bumpT > 0) g.bumpT -= dt;
        // 보스 몸 — 부딪히면 밀려나며 다침
        for (const [x, y, z, r] of hitSpheres()) { const v = V3.sub(p.pos, [x, y, z]), l = V3.len(v), rr = r + (g.bossKind === "eye" ? 40 : 22); if (l < rr) { const n = V3.mul(v, 1 / (l || 1)); p.pos = V3.add([x, y, z], V3.mul(n, rr)); p.vel = V3.add(p.vel, V3.mul(n, 200)); if (g.boss.ram && g.boss.ram.ph === "go") ramHit([x, y, z]); else hurt(DMG.body, "body", [x, y, z]); } }
        if (p.inv > 0) p.inv -= dt;
        if (p.flashT > 0) p.flashT -= dt;
        // 쏘기 — 누르는 동안 계속 · 탄창 MAG 발 → 다 쓰거나 R 이면 RELOAD 초 장전(11/16 "차라리 장전이 나을 듯")
        p.fireT -= dt;
        if (K.reload) { K.reload = false; if (!p.reloadT && p.ammo < MAG) { p.reloadT = RELOAD; sfx.reload(); } }
        if (p.reloadT > 0) { p.reloadT = Math.max(0, p.reloadT - dt); if (!p.reloadT) { p.ammo = MAG; sfx.reloaded(); } }
        const ov = false, firing = I.fire && g.intro <= 0 && !g.chain && !T0 && !p.reloadT && p.ammo > 0, cx = p.ctrT > 0 ? 2 : 1; // 반격(완벽 회피 뒤 3초) — 탄 피해 2배
        if (firing && p.fireT <= 0) {
          p.fireT = BOLT.dt; p.idle = 0;
          if (!ov) { p.ammo -= 1; if (p.ammo <= 0) { p.reloadT = RELOAD; sfx.reload(); } }
          const up = p.Up, rt = right(p), aim = V3.add(p.pos, V3.mul(p.F, aimDist()));
          const gp = GUN(false), fc = (R.f * R.PX) / dpr, zd = 70;
          p.flashT = 0.06; p.lastSide = -(p.lastSide || 1);
          g.stat.shots += 1;
          for (const s of [p.lastSide]) { const ox = W * gp.x * s, oy = H * gp.y - H / 2, mv = g.craft3d && g.muzV ? g.muzV[s > 0 ? 0 : 1] : null, o = mv ? V3.add(p.pos, V3.add(V3.mul(p.F, mv[2] + 1), V3.add(V3.mul(rt, mv[0]), V3.mul(up, mv[1])))) : V3.add(p.pos, V3.add(V3.mul(p.F, zd), V3.add(V3.mul(rt, (ox * zd) / fc), V3.mul(up, (-oy * zd) / fc)))), dir = V3.norm(V3.sub(aim, o)); g.pb.push({ x: o[0], y: o[1], z: o[2], vx: dir[0] * 5200, vy: dir[1] * 5200, vz: dir[2] * 5200, life: 0.45, big: false, dmg: BOLT.dmg * cx, pw: BOLT.pw * cx, mob: BOLT.mob * cx, ctr: cx > 1, o0: o }); /* 11/16 탄 2400 → 3200 · 11/22 "총 나가는 속도 느림" → 5200(사거리 2340) */ }
          sfx.shot(p.lastSide); // 11/22 번갈아 쏘는 총 쪽으로 살짝
        }
        // ── 기체 스킬 ──
        const ready = g.intro <= 0 && !g.chain && !T0;
        // F 위상 회피 칸 — 비면 한 칸씩 4초 · 반격 시간
        if (p.phN < PHASE.n) { p.phCd -= dt; if (p.phCd <= 0) { p.phN += 1; p.phCd = p.phN < PHASE.n ? PHASE.cd : 0; } } else p.phCd = 0;
        if (p.ctrT > 0) p.ctrT = Math.max(0, p.ctrT - dt);
        p.misCd = Math.max(0, p.misCd - dt); p.ovCd = Math.max(0, p.ovCd - dt);
        // 궁극기는 빛(흡수 · 반사 · 잡몹 빛 덩어리)으로만 참
        // 흡수 — 오른쪽 클릭(Q): 렌즈 0.4초 · 앞 원뿔 190 안 보스 탄을 빨아들여 빛 조각 → 게이지 · 처음 0.12초는 반사(약점으로 되돌림) · 재사용 1초
        p.absCd = Math.max(0, (p.absCd || 0) - dt);
        if (K.absorb) { K.absorb = false; if (p.absCd <= 0 && ready) { p.absT = ABS.t; p.absCd = ABS.cd; sfx.absorb(); } else sfx.bad(); }
        if (p.absT > 0) {
          p.absT -= dt; const perfect = ABS.t - p.absT <= ABS.perfect;
          for (const e of g.eb) {
            if (e.life <= 0 || !ABSORBABLE.has(e.kind) || e.form) continue;
            const v = V3.sub([e.x, e.y, e.z], p.pos), l = V3.len(v); if (l > ABS.range || V3.dot(v, p.F) < l * ABS.cos) continue;
            e.life = 0; const at = [e.x, e.y, e.z];
            if (perfect) { const d = V3.norm(V3.sub(weakAimPos(), at)); g.pb.push({ x: at[0], y: at[1], z: at[2], vx: d[0] * 2200, vy: d[1] * 2200, vz: d[2] * 2200, life: 1.4, big: true, refl: true, dmg: 4 }); gainUlt(LIGHT_PER.refl); sfx.reflect(); }
            else { gainUlt(LIGHT_PER.bullet); sfx.absorbTick(); }
          }
        }
        // 빛 조각 · 빛 덩어리 — 내 총으로 날아들어 게이지(덩어리는 수리 조금)
        for (const lt of g.light || []) { lt.t += dt; const tg = V3.add(p.pos, V3.mul(p.F, 40)), d = V3.sub(tg, [lt.x, lt.y, lt.z]), l = V3.len(d), sp = lt.big && lt.t < 0.3 ? 40 : Math.min(2600, 500 + lt.t * 3200); if (l < 30 || lt.t > 2.5) { lt.done = true; gainUlt(lt.v); if (lt.big) { p.hp = Math.min(MAXHP, p.hp + 5); sfx.kit(); } continue; } const m = V3.mul(d, Math.min(1, (sp * dt) / l)); lt.x += m[0]; lt.y += m[1]; lt.z += m[2]; }
        if (g.light) g.light = g.light.filter((lt) => !lt.done);
        if (g.segFx) { g.segFx.t += dt; if (g.segFx.t > 0.5) g.segFx = null; }
        if (g.ult >= 1 && !g.ultReady && !g.torp) { g.ultReady = true; sfx.ultReady(); }
        // Q 유도 미사일 — 양 포구에서 번갈아 6발, 지금 단계 약점으로
        if (K.mis) { K.mis = false; if (p.misCd <= 0 && ready) { p.misCd = SKILL.mis.cd; g.misLock = { t: 0.7, at: g.t }; const cand = [], addC = (m, P0) => { if (!P0) return; const d = V3.sub(P0, p.pos), l = V3.len(d); if (l < 1) return; const a = Math.acos(clamp(V3.dot(V3.mul(d, 1 / l), p.F), -1, 1)); if (a < 1.4) cand.push({ m, a }); };
          for (const e of g.eb) if (e.hp > 0 && e.life > 0 && e.kind !== "slab" && !(e.warp > 0)) addC({ k: "enemy", o: e }, [e.x, e.y, e.z]);
          if (g.bossKind === "flag" && g.stage === 0 && !g.pre) for (const tr of g.turrets) if (tr.hp > 0) addC({ k: "turret", o: tr }, flagWorld(g.boss, tr.q));
          for (const gn of g.gens || []) if (gn.hp > 0) addC({ k: "gen", o: gn }, genPos(gn));
          if (!g.pre) { const bt = misTarget(0); addC(bt, misPos(bt)); }
          cand.sort((x, y) => x.a - y.a); const top = cand.slice(0, 3), pick = top.length ? Array.from({ length: SKILL.mis.n }, (_, i) => top[Math.floor(i / 2) % top.length].m) : [];
          g.misLock.list = [...new Set(pick.map((m) => (m.k === "enemy" ? m.o : null)))]; /* 11/22 운영자 "Q 에임 근처에 있는 것부터 타겟 · 안 되면 그다음 옆에 있는 것" — 잡몹 · 포탑 · 발생기 · 보스 약점을 조준점 각도 순으로 줄 세워 가까운 셋에 두 발씩(예전엔 26도 안 잡몹만 보고 나머지는 보스로) */ const rt = right(p), gp = GUN(false), fc = (R.f * R.PX) / dpr; for (let i = 0; i < SKILL.mis.n; i++) later(i * 0.07, () => { const s2 = i % 2 ? 1 : -1, o = V3.add(p.pos, V3.add(V3.mul(p.F, 70), V3.add(V3.mul(rt, (W * gp.x * s2 * 70) / fc), V3.mul(p.Up, (-(H * gp.y - H / 2) * 70) / fc)))), d0 = V3.norm(V3.add(p.F, V3.add(V3.mul(p.Up, 0.35), V3.mul(rt, s2 * 0.3)))); g.pm.push({ ...(pick[i] || misTarget(i)), x: o[0], y: o[1], z: o[2], v: V3.mul(d0, 520), life: 3.2 }); sfx.missileOut(); }); } else sfx.bad(); }
        // F 과부하 사격 — 5초 동안 연사 2배 · 장전 없음(장전 중이었으면 바로 채움) · 굵은 탄
        if (K.sh) { K.sh = false; if (p.ovCd <= 0 && ready) { p.ovCd = SKILL.ov.cd; p.ovT = SKILL.ov.t; p.reloadT = 0; p.ammo = MAG; sfx.overdrive(); } else sfx.bad(); }
        if (p.ovT > 0) p.ovT -= dt;
        // 보스 체력 절반 아래 — 수리 키트 1개 확정
        if (!g.halfDrop && ready && g.hp < BOSS_STAGES[st].hp / 2) { g.halfDrop = true; const bp = bossPos(); spawnKit(V3.add(bp, V3.mul(V3.norm(V3.sub(p.pos, bp)), 220))); }
        for (const k of g.kits) { k.life -= dt; const d = V3.sub(p.pos, [k.x, k.y, k.z]), l = V3.len(d); if (l < 70) { k.life = 0; p.hp = Math.min(MAXHP, p.hp + KIT_HEAL); sfx.heal(); call(`기체 수리 +${KIT_HEAL}`, "heal"); continue; } if (l > 1) { const v = V3.mul(d, Math.min(45, l) * dt / l); k.x += v[0]; k.y += v[1]; k.z += v[2]; } }
        g.kits = g.kits.filter((k) => k.life > 0);
        // X 일식 어뢰(11/22 승인 — 6초 광선 걷음) — 게이지가 다 차면 모음 → 발사 · 날아가는 동안 다시 X 면 그 자리에서 블랙홀
        if (K.ult) {
          K.ult = false;
          if (T0) { if (T0.ph === "fly" && T0.t > 0.12) detonate(T0, null); }
          else if (g.ult >= 1 && ready && !(p.phT > 0)) { g.ult = 0; g.ultReady = false; g.coronaUsed++; g.torp = { ph: "charge", t: 0 }; sfx.torpCharge(); }
          else sfx.bad();
        }
      }
      const P = p.pos;
      // 카메라 — 내 눈(11/22 일식 어뢰 동안은 어뢰 뒤 · 블랙홀 앞으로 섞어 옮김)
      if (g.torp && dt) torpWorld(g.torp);
      { const cv = g.torp ? torpCam(g.torp) : null, k = cv ? cv.k : 0, mix = (a, c) => V3.add(a, V3.mul(V3.sub(c, a), k));
        const C0 = k > 0 ? mix(P, cv.C) : P, F0 = k > 0 ? V3.norm(mix(p.F, cv.F)) : p.F, U0 = k > 0 ? V3.norm(mix(p.Up, cv.U)) : p.Up;
        g.camPos = C0; g.camUp = U0; g.camTarget = V3.add(C0, V3.mul(F0, 100)); g.torpView = k; g.weakView = g.torp && g.torp.ph === "fly" ? weakSpots() : null; if (g.film) { g.camPos = g.film.C; g.camTarget = g.film.T; g.camUp = [0, 1, 0]; } }
      g.aimCss = { x: W / 2, y: H / 2 };

      // ── 보스 ──
      if (dt && !g.won) {
        if (g.intro > 0 && !g.pre) g.intro -= dt;
        for (const ev of g.q) ev.t -= dt;
        const due = g.q.filter((ev) => ev.t <= 0);
        g.q = g.q.filter((ev) => ev.t > 0);
        if (!g.chain && !g.dead) for (const ev of due) ev.fn();
        // 기함 → 눈: 몸 곳곳이 터지고 → 번쩍 → 눈이 뜬다
        if (g.chain > 0) {
          g.chain -= dt; g.shake = Math.max(g.shake, 10);
          if (every("chain", 0.09)) { const k = 1 - g.chain / 2.4, side = Math.random() < 0.5 ? 1 : -1; boom(flagWorld(b, [-12 + side * k * 40 + rnd(-5, 5), rnd(-13, 13), rnd(-6, 8) - k * 10 * side]), Math.random() < 0.45 ? "L" : "M", rnd(50, 95), rnd(0.6, 0.95)); if (Math.random() < 0.5) sfx.boom(1); }
          if (g.chain <= 0) { g.chain = 0; g.bossKind = "eye"; b.open = 0; g.screenFlash = 0.32; g.screenFlashCol = C.cream; g.intro = 2.8; g.timers = {}; banner(g.stage); setBossBgmLevel(bgmLevel(g.stage), true); }
        }
        const live = g.intro <= 0 && !g.dead && !g.chain && !g.clearFx && !g.pre;
        if (g.hangarOpen > 0) g.hangarOpen -= dt;
        if (live && !g.started) { g.started = true; setBossBgmLevel(bgmLevel(st), st >= 3); }
        // 공격 차례
        if (b.stunT > 0) { b.stunT -= dt; if (every("stun", 0.08)) { const q = FLAG_HIT[Math.floor(Math.random() * FLAG_HIT.length)]; spark(flagWorld(b, [q[0] + rnd(-10, 10), q[1] + rnd(-10, 10), q[2] + rnd(-3, 6)]), true); } }
        // 2단계 — 방어막이 꺼진 동안(winT) 지나면 다시 켜지고 발전 드론 셋이 새로 뜸
        // 11/20 약점 3초 · 2단계 방어막(충격파 → 꺼짐 → 약점 끝나면 다시 켜짐) · 돌파 구멍
        if (g.weakT > 0 && !(g.torp && (g.torp.ph === "charge" || g.torp.ph === "fly"))) { g.weakT -= dt; if (g.weakT <= 0) { g.weakT = 0; if (st === 1 && !g.shieldUp) { g.shieldUp = true; sfx.wall(); spawnGens(); if (!g.shock) { g.shock = { ph: "charge", t: 0, hit: false }; sfx.railCharge(); } } } } // 11/22 어뢰가 날아가는 동안은 약점 시간을 멈춰 둠
        if (g.shock && live) { const sk = g.shock; sk.t += dt; if (sk.ph === "charge") { g.shieldR = BUBBLE_R * (1 + 0.22 * Math.min(1, sk.t / 1.5)); g.shake = Math.max(g.shake, sk.t * 2); if (sk.t >= 1.5) { sk.ph = "wave"; sk.t = 0; sfx.bomb(); g.shake = Math.max(g.shake, 16); } } else { const k = Math.min(1, sk.t / 0.7), R0 = BUBBLE_R * 1.22, Rw = R0 + (950 - R0) * (1 - (1 - k) * (1 - k)); g.shieldR = Rw; const dP = V3.len(V3.sub(P, bossPos())); if (!sk.hit && dP < Rw + 30) { sk.hit = true; hurt(DMG.wave, "wave", bossPos()); } if (k >= 1) { g.shock = null; g.shieldR = BUBBLE_R; } } }
        if (g.gate) { g.gate.t -= dt; if (g.gate.t <= 0 || !g.shieldUp) { if (g.inBubble && g.shieldUp) { const n = V3.norm(V3.sub(P, bossPos())); p.pos = V3.add(bossPos(), V3.mul(n, BUBBLE_R + 40)); p.vel = V3.add(p.vel, V3.mul(n, 260)); hurt(DMG.wave, "wave", bossPos()); } g.inBubble = false; g.gate = null; sfx.wall(); } }
        if (st === 1) for (const gn of g.gens) { gn.a += dt * 0.5; gn.pos = genPos(gn); }
        if (live) { if (!b.flyby && !b.ram && !b.rwave) g.pat.wait -= dt; if (g.pat.wait <= 0) { const isBig = g.pat.i % 3 === 0 && !(st === 4 && phase5(g.hp) === 2), names = pickPats(st, half); for (const nm of names) startPat(nm, isBig); g.pat.wait = Math.max(...names.map((nm) => (nm === "flyby" || nm === "ram" ? 1.6 : PAT_DUR[nm] || 1.5))) + (st === 4 && phase5(g.hp) === 2 ? 0.3 : st >= 3 ? EYE_GAP : PAT_GAP); } }
        if (g.bossKind === "flag") {
          // 무거운 함선(11/17 "너무 걍 막움직여") — 내 옆 자리(450~650)를 골라 크게 돌아 지나감 · 천천히 가속 · 9~13초마다(닿으면 바로) 다음 자리
          const home = b.home || [0, 0, 0];
          if (g.standoff && g.intro <= 0 && !g.pre) g.standoff = false; // 11/29 시작 대치 — 시작 연출 동안 기함은 제자리에서 나를 마주 봄(연출이 끝나면 평소대로 움직임)
          b.wpT = (b.wpT ?? 0) - dt;
          if (!b.wp || b.wpT <= 0 || V3.len(V3.sub(b.wp, home)) < 80) { const toMe = V3.norm(V3.sub(P, home)); let side = V3.norm(V3.cross(toMe, [0, 1, 0])); if (Math.random() < 0.5) side = V3.mul(side, -1); let w = V3.add(P, V3.add(V3.mul(side, st === 1 ? rnd(320, 440) : rnd(450, 650)), [0, rnd(-160, 160), 0])); if (V3.len(w) > 750) w = V3.mul(V3.norm(w), 750); b.wp = w; b.wpT = rnd(9, 13); }
          const goal = b.wp, toGo = V3.sub(goal, home), dl = V3.len(toGo), vmax = g.standoff || b.stunT > 0 || (b.ram && b.ram.ph === "warn") ? 0 : st === 2 ? 190 : 165;
          const want = dl > 1 ? V3.mul(toGo, Math.min(vmax, dl * 1.4) / dl) : [0, 0, 0];
          if (b.flyby) {
            const fb = b.flyby; fb.t -= dt;
            if (fb.ph === "warn") { b.vel = V3.mul(b.vel || [0, 0, 0], Math.pow(0.15, dt)); if (fb.t <= 0) { fb.ph = "run"; fb.t = clamp((V3.len(V3.sub(P, home)) + 700) / 780, 1.8, 3.2); sfx.boost(); g.shake = Math.max(g.shake, 10); } }
            else {
              b.vel = V3.mul(fb.dir, 780); fb.fireT -= dt;
              if (fb.fireT <= 0 && !g.dead) { fb.fireT = 0.09; const alive = g.turrets.filter((t) => t.hp > 0), tr = alive.length ? alive[fb.n % alive.length] : null, o = tr ? flagWorld(b, tr.q) : pods()[fb.n % 4]; fb.n++; if (tr) tr.kick = 1; shoot(o, V3.sub(lead(o, 0.35), o), 440, "dart"); if (fb.n % 3 === 0) sfx.missile(); }
              if (fb.t <= 0 || (V3.len(home) > 1050 && V3.dot(home, fb.dir) > 0)) {
                if (fb.again && !g.dead) { const to = V3.sub(P, home), l = V3.len(to) || 1; let sd = V3.cross(V3.mul(to, 1 / l), [0, 1, 0]); sd = V3.len(sd) < 1e-3 ? [1, 0, 0] : V3.norm(sd); if (V3.dot(sd, fb.side || sd) > 0) sd = V3.mul(sd, -1); b.flyby = { ph: "warn", t: 1.1, dir: V3.norm(V3.sub(V3.add(P, V3.mul(sd, 280)), home)), fireT: 0, n: 0, again: false }; sfx.railCharge(); cue("flyby"); } // 12/23 절반부터 — 되돌아와 반대쪽을 한 번 더
                else { b.flyby = null; b.wp = null; openWeak(weakKindNow()); }
              }
            }
          } else b.vel = V3.add(b.vel || [0, 0, 0], V3.mul(V3.sub(want, b.vel || [0, 0, 0]), Math.min(1, dt * 0.7)));
          if (b.ram) b.vel = b.ram.ph === "go" ? [0, 0, 0] : V3.mul(b.vel, Math.pow(0.02, dt)); // 예고한 길에서 옆으로 흐르지 않게
          b.home = g.chain ? home : V3.add(home, V3.mul(b.vel, dt));
          const drift = b.home;
          if (b.dash) { b.dash.t -= dt; if (b.dash.t > 0) b.dashOff = V3.add(b.dashOff, V3.mul(b.dash.dir, 560 * dt)); else { b.dashOff = V3.mul(b.dashOff, Math.pow(0.12, dt)); if (V3.len(b.dashOff) < 4) b.dash = null; } }
          // 들이받기 — 1초 붉게 달아오르며 나를 겨눔(앞 0.65초는 따라옴) → 1.1초 돌진 → 2초 비틀거림(약점)
          if (b.rwave) { const w = b.rwave; w.t += dt; if (w.t >= 0) { if (!w.on) { w.on = true; sfx.bomb(); g.shake = Math.max(g.shake, 14); } const R0 = w.R; w.R = 60 + w.t * RWAVE.v; const d = V3.len(V3.sub(P, w.c)); if (!w.hit && d > R0 - RWAVE.tube && d < w.R + RWAVE.tube) { w.hit = true; hurt(DMG.wave, "wave", w.c); } if (w.R > RWAVE.max) b.rwave = null; } }
          if (b.ram) { b.ram.t -= dt; if (b.ram.ph === "warn") { b.ram.w = ramW(); if (b.ram.t > RAM.lock) b.ram.dir = V3.norm(V3.sub(P, V3.add(drift, b.dashOff))); else if (!b.ram.lk) { b.ram.lk = true; sfx.lock(); } if (b.ram.t <= 0) { b.ram.ph = "go"; b.ram.t = RAM.go; sfx.boost(); g.shake = Math.max(g.shake, 8); } } else { b.dashOff = V3.add(b.dashOff, V3.mul(b.ram.dir, RAM.v * dt)); const bp = V3.add(drift, b.dashOff); if (ramW() > 200 ? V3.len(V3.sub(P, bp)) < ramW() + 10 : hitSpheres().some(([x, y, z, q]) => V3.len(V3.sub(P, [x, y, z])) < q + 30)) ramHit(bp); if (b.ram.t <= 0) { b.ram = null; if (half && st === 1) { b.rwave = { t: -RWAVE.warn, c: bp, R: 0, hit: false }; call("충격파", "danger", RWAVE.warn); sfx.railCharge(); } b.dash = { t: 0, dir: [0, 0, 0] }; sfx.boom(1); } } }
          [b.x, b.y, b.z] = V3.add(drift, b.dashOff);
          const face = Math.atan2(P[0] - b.x, P[2] - b.z), lift = Math.atan2(P[1] - b.y, Math.hypot(P[0] - b.x, P[2] - b.z)), yaw0 = b.yaw;
          if (b.flyby && !g.chain) { const fy = Math.atan2(b.flyby.dir[0], b.flyby.dir[2]); let dd = ((fy - b.yaw) % TAU + TAU) % TAU; if (dd > Math.PI) dd -= TAU; b.yaw += clamp(dd, -dt * 1.3, dt * 1.3); b.pitch += clamp(clamp(Math.asin(clamp(b.flyby.dir[1], -1, 1)), -0.6, 0.6) - b.pitch, -dt * 0.9, dt * 0.9); }
          else if (b.flank > 0 && !g.chain) { b.flank -= dt; let dd = ((face + b.flankS * 1.2 - b.yaw) % TAU + TAU) % TAU; if (dd > Math.PI) dd -= TAU; b.yaw += clamp(dd, -dt * 1.1, dt * 1.1); }
          else if ((st === 2 || (b.ram && b.ram.ph === "warn")) && !g.chain) { let dd = ((face - b.yaw) % TAU + TAU) % TAU; if (dd > Math.PI) dd -= TAU; if (!(b.rail && b.rail.t < 0.9)) { b.yaw += clamp(dd, -dt * 0.8, dt * 0.8); b.pitch += clamp(clamp(lift, -1.1, 1.1) - b.pitch, -dt * 0.7, dt * 0.7); } }
          else if (!g.chain) {
            // 뱃머리는 가는 쪽으로
            const v = b.vel || [0, 0, 0], sp = Math.hypot(v[0], v[2]);
            if (sp > 20) { let dd = ((Math.atan2(v[0], v[2]) - b.yaw) % TAU + TAU) % TAU; if (dd > Math.PI) dd -= TAU; b.yaw += clamp(dd, -dt * 0.5, dt * 0.5); }
            b.pitch += clamp(clamp(Math.atan2(v[1], sp + 1) * 0.6, -0.6, 0.6) - b.pitch, -dt * 0.6, dt * 0.6);
          }
          // 기울기 — 도는 빠르기만큼 안쪽으로(무거운 함선이 선회하며 몸을 눕힘) · 비틀거릴 땐 흔들림
          if (dt) { b.yawRate = (b.yawRate || 0) + ((b.yaw - yaw0) / dt - (b.yawRate || 0)) * Math.min(1, dt * 3); const want = clamp(-b.yawRate * 1.4, -0.5, 0.5) + (b.stunT > 0 ? Math.sin(g.t * 9) * 0.12 : 0); b.roll = (b.roll || 0) + (want - (b.roll || 0)) * Math.min(1, dt * 1.6); }
          if (live) {
            // 레일포 — 1.4초 나를 따라 겨누고 → 0.4초 고정(화면 테 분홍) → 0.5초 쏨. 반 아래는 한 번 더
            if (b.rail) {
              const was = b.rail.t;
              b.rail.t -= dt;
              if (b.rail.t > 0.9) b.rail.target = P.slice();
              if (was > 0.9 && b.rail.t <= 0.9) sfx.lock();
              if (was > 0.5 && b.rail.t <= 0.5) sfx.railFire();
              if (b.rail.t <= 0) { b.rail = null; if (b.railAgain) { b.railAgain = false; b.rail = { t: 1.4, target: P.slice() }; sfx.railCharge(); } else openWeak("port"); }
              else if (b.rail.t < 0.5) {
                const nose = flagWorld(b, NOSE); b.rail.target = V3.add(b.rail.target, V3.mul(V3.sub(P, b.rail.target), Math.min(1, dt * 1.1))); const dir = V3.norm(V3.sub(b.rail.target, nose));
                let len = 3000, blk = null;
                for (const e of g.eb) { if (e.kind !== "slab" || e.life <= 0) continue; const oc = V3.sub([e.x, e.y, e.z], nose), tc = V3.dot(oc, dir); if (tc <= 0) continue; const d2 = V3.dot(oc, oc) - tc * tc; if (d2 < e.r * e.r) { const th = tc - Math.sqrt(e.r * e.r - d2); if (th < len) { len = th; blk = e; } } }
                b.rail.nose = nose; b.rail.dir = dir; b.rail.len = len;
                if (blk && !b.rail.hitSlab) { b.rail.hitSlab = true; blk.hp -= 1; boom(V3.add(nose, V3.mul(dir, len)), "L", 70, 0.7); sfx.boom(1); if (blk.hp <= 0) { blk.life = 0; for (let k = 0; k < 4; k++) boom(V3.add([blk.x, blk.y, blk.z], V3.mul(randDir(), 50)), "M", 60, 0.7); later(5, () => spawnSlab(Math.floor(Math.random() * 4), true)); } }
                const tp = V3.dot(V3.sub(P, nose), dir); if (tp > 0 && tp < len && segDist(P, nose, V3.add(nose, V3.mul(dir, len))) < 22 + 8) hurt(DMG.rail, "rail", nose); g.shake = Math.max(g.shake, 6);
              }
            }
          }
        } else {
          // 천천히 떠돎(5단계는 더 크게) — 처음 뜰 땐 기함이 터진 자리에서 가운데 쪽으로 미끄러져 옴
          if (!(b.frozenT > 0)) { const k = st === 4 ? 1.6 : 1, goal = [Math.sin(g.t * 0.5) * 190 * k, Math.sin(g.t * 0.77) * 110 * k, Math.cos(g.t * 0.41) * 170 * k]; const e = Math.min(1, dt * 1.1); b.x += (goal[0] - b.x) * e; b.y += (goal[1] - b.y) * e; b.z += (goal[2] - b.z) * e; }
          b.open = Math.min(1, b.open + dt / 2.4);
          { const toP = V3.norm(V3.sub(P, bossPos())); if (!b.face) b.face = toP; if (b.frozenT > 0) b.frozenT = 0; if (!b.sweeping && !b.abyss) b.face = turnToward(b.face, toP, (b.gaze && b.gaze.t > 1.0 ? 3 : st === 3 ? 0.8 : 0.6) * dt); }
          { const want = (b.gaze && b.gaze.t > 0) || b.sweeping || b.abyss || (g.nova && g.nova.t > 0) ? 1 : 0; g.gateK = (g.gateK || 0) + (want - (g.gateK || 0)) * Math.min(1, dt * 2.5); } // 11/22 고리의 문지기 — 큰 공격(노려보기 · 시선 쓸기 · 초신성)을 모으는 동안 고리 셋이 정면으로 겹쳐 「문」
          // 📌 11/22 눈 새 패턴 넷(그림판 승인) — 진행 · 맞힘 · 고리 자세(g.barrelK 포신 · g.flatK 납작 · g.guilS/M 참수 · g.ringEyesK 고리 눈)
          { const E0 = bossPos(), fwE = V3.norm(b.face || [0, 0, 1]); let rtE = V3.cross([0, 1, 0], fwE); rtE = V3.len(rtE) < 1e-3 ? [1, 0, 0] : V3.norm(rtE); const upE = V3.cross(fwE, rtE);
            const toM = (v) => [V3.dot(v, rtE), V3.dot(v, upE), V3.dot(v, fwE)], toW = (m) => V3.add(V3.add(V3.mul(rtE, m[0]), V3.mul(upE, m[1])), V3.mul(fwE, m[2])), ez = (x) => 1 - (1 - x) * (1 - x);
            // 1 심연 포격 — 예고 1.4초(고리가 포신처럼 줄 서고 눈동자에 빛) → 2.4초 눈동자 굵기 빛 기둥(초당 14도로 나를 따라옴) → 눈동자 3초 약점
            const A = b.abyss;
            if (A) { A.t += dt; const fire = A.t >= ABYSS.warn; A.dir = turnToward(A.dir, V3.norm(V3.sub(P, E0)), dt * (fire ? ABYSS.turnF : A.t < ABYSS.warn - ABYSS.lock ? ABYSS.turnW : 0)); b.face = A.dir; A.O = V3.add(E0, V3.mul(A.dir, 112)); A.on = fire; // 11/22 "피하기 너무 힘들다" — 쏘기 0.5초 전부터 조준 고정 · 쏘는 동안 초당 7도
              if (fire && !A.fired) { A.fired = true; sfx.beam(); sfx.boom(2); g.shake = Math.max(g.shake, 20); }
              if (fire) { const ex = clamp((A.t - ABYSS.warn) / 0.3, 0, 1); A.L = 2600 * (0.05 + 0.95 * ez(ex)); g.shake = Math.max(g.shake, 5); if (!A.hit && segDist(P, A.O, V3.add(A.O, V3.mul(A.dir, A.L))) < ABYSS.r + 8 && hurt(DMG.abyss, "abyss", A.O)) { A.hit = true; const dd = V3.sub(P, A.O), pp = V3.sub(dd, V3.mul(A.dir, V3.dot(dd, A.dir))), pl = V3.len(pp); p.vel = V3.add(p.vel, V3.mul(pl > 1 ? V3.mul(pp, 1 / pl) : right(p), 950)); } } // 한 번 맞으면 기둥 밖으로 튕겨 나감(예전엔 무적 0.9초마다 35씩 다시 맞음)
              if (A.t >= ABYSS.warn + ABYSS.fire) { b.abyss = null; openWeak("pupil"); } }
            g.barrelK = (g.barrelK || 0) + ((b.abyss ? 1 : 0) - (g.barrelK || 0)) * Math.min(1, dt * 3.2);
            // 2 지평선 흡입 — 3초 끌어당김(점점 셈 · 눈 가까이 300 안이면 40 + 튕김) → 공 모양 충격파(초당 1500 · 닿으면 30) → 눈동자 3초 약점
            const Sk = b.suck;
            if (Sk) { Sk.t += dt; const dP = V3.sub(P, E0), dl = V3.len(dP) || 1;
              if (Sk.ph === "pull") { const acc = SUCK.acc0 + (SUCK.acc1 - SUCK.acc0) * clamp(Sk.t / SUCK.pull, 0, 1); p.vel = V3.sub(p.vel, V3.mul(dP, (acc * dt) / dl));
                if (dl < SUCK.horizon) { hurt(DMG.suck, "suck", E0); p.vel = V3.mul(dP, 1100 / dl); }
                if (dl < SUCK.horizon || Sk.t >= SUCK.pull) { Sk.ph = "spit"; Sk.R = 160; Sk.t = 0; sfx.boom(2); g.shake = Math.max(g.shake, 24); g.screenFlash = 0.16; g.screenFlashCol = "#ffd0e8"; } }
              else { const R0 = Sk.R; Sk.R += SUCK.shellV * dt; if (!Sk.hit && dl > R0 - 26 && dl < Sk.R + 26) { Sk.hit = true; hurt(DMG.wave, "wave", E0); } if (Sk.R > SUCK.shellMax) { b.suck = null; openWeak("pupil"); } } }
            g.flatK = (g.flatK || 0) + ((b.suck && b.suck.ph === "pull" ? 1 : 0) - (g.flatK || 0)) * Math.min(1, dt * 3.5);
            // 3 고리 참수 — 바깥 고리가 내 거리(R)만큼 커짐 1초(나를 정면으로 봄) → 1.6초 동안 나를 지나는 판으로 반 바퀴 휩씀(테두리 30 · 구멍 안 · 거리 밖은 안전) → 0.4초 돌아옴
            // 12/30 운영자 "주변 링이 회전하면서 타격하는 거 별 위협이 안 돼" — 휘두르는 동안에도(나를 지날 때까지) 거리 R 이 초당 track 만큼 나를 따라옴 · 줄어들지 않고 바로 다음 베기(작은 것 가로 → 세로 · 큰 것 가로 → 세로 → 비스듬히, 다음 예고 0.8초)
            const Gl = b.guil;
            if (Gl) { Gl.t += dt; if (Gl.t < GUIL.warn - GUIL.lock) { const d0 = V3.sub(P, E0); Gl.R = clamp(V3.len(d0), 420, 1150); Gl.dW = V3.norm(d0); } else if (!Gl.lk) { Gl.lk = true; sfx.lock(); }
              if (Gl.lk && Gl.t < GUIL.warn + GUIL.sweep / 2) { const dR = clamp(V3.len(V3.sub(P, E0)), 420, 1150) - Gl.R; Gl.R += clamp(dR, -GUIL.track * dt, GUIL.track * dt); }
              const Rm = RINGS[2].R * 230, tw = Gl.t, sMax = Gl.R / Rm;
              const t0 = Gl.n ? GUIL.next : 0, s0 = Gl.s0 || 1;
              const sc = tw < GUIL.warn ? s0 + (sMax - s0) * ez((tw - t0) / (GUIL.warn - t0)) : tw < GUIL.warn + GUIL.sweep ? sMax : 1 + (sMax - 1) * (1 - clamp((tw - GUIL.warn - GUIL.sweep) / GUIL.back, 0, 1));
              const ph = tw < GUIL.warn ? -Math.PI / 2 : tw < GUIL.warn + GUIL.sweep ? -Math.PI / 2 + Math.PI * ((tw - GUIL.warn) / GUIL.sweep) : Math.PI / 2;
              let dm = toM(Gl.dW); { const l = Math.hypot(...dm) || 1; dm = dm.map((v) => v / l); }
              let Am = V3.cross(dm, [0, 1, 0]); Am = V3.len(Am) < 1e-3 ? [1, 0, 0] : V3.norm(Am); if (Gl.n) { const Av = V3.norm(V3.cross(dm, Am)); Am = Gl.n === 1 ? Av : V3.norm(V3.add(Am, Av)); } Gl.Aw = toW(Am); const Cm = V3.cross(Am, dm), Bm = V3.add(V3.mul(dm, Math.cos(ph)), V3.mul(Cm, Math.sin(ph))), Nm = V3.cross(Am, Bm);
              g.guilS = sc; g.guilM = [...Am, ...Bm, ...Nm];
              if (tw >= GUIL.warn && tw < GUIL.warn + GUIL.sweep) { const Nw = toW(Nm), d = V3.sub(P, E0), z = V3.dot(d, Nw), rp = V3.len(V3.sub(d, V3.mul(Nw, z))); const rw = RINGS[2].w * 230 * sc + GUIL.pad, hz = RINGS[2].h * 230 * 1.6 + GUIL.pad, z0 = Gl.zp ?? z, vz = (z - z0) / Math.max(dt, 1e-3), front = V3.dot(d, toW(Bm)) > 0; Gl.zp = z; Gl.dr = rp - Rm * sc; Gl.tw = rw; Gl.vz = Math.abs(vz); Gl.z = front ? -Math.abs(z) * (z * vz < 0 ? 1 : -1) : undefined; if (!Gl.hit && Math.abs(Gl.dr) < rw && (Math.abs(z) < hz || z * z0 < 0)) { Gl.hit = true; hurt(DMG.guil, "guil", E0); } if (!Gl.sw) { Gl.sw = true; sfx.railFire(); } }
              if (tw >= GUIL.warn + GUIL.sweep && (Gl.n || 0) < (Gl.big ? 2 : 1)) { const d = V3.sub(P, E0); b.guil = { t: GUIL.next, n: (Gl.n || 0) + 1, s0: sMax, R: clamp(V3.len(d), 420, 1150), dW: V3.norm(d), big: Gl.big }; sfx.ring(); if (Gl.big) cue("guil2", GUIL.warn - GUIL.next); }
              else if (tw >= GUIL.warn + GUIL.sweep + GUIL.back) { b.guil = null; if (Gl.big) openWeak("pupil"); g.guilS = 0; } }
            else g.guilS = 0;
            // 4 고리 눈 일제 사격 — 0.6초 고리 눈이 붉게 뜸 → 안쪽 고리부터 0.3초 간격 세 번, 고리 눈마다 내 자리로 한 발
            const Re = b.reyes;
            if (Re) { Re.t += dt; while (Re.n < 3 && Re.t >= REYES.warn + Re.n * REYES.gap) { const i = Re.n, N = RING_EYES[i]; for (let k = 0; k < N; k++) { const pm = ringPoint(i, (k / N) * Math.PI * 2, g.t, g.gateK || 0, g.flatK || 0, g.barrelK || 0), o = V3.add(E0, V3.mul(toW(pm), 230)); shoot(o, V3.sub(P, o), REYES.v, "dart"); } sfx.missile(); Re.n += 1; } if (Re.t >= REYES.warn + 3 * REYES.gap + 0.2) b.reyes = null; }
            g.ringEyesK = (g.ringEyesK || 0) + ((b.reyes && b.reyes.n < 3 ? 1 : 0) - (g.ringEyesK || 0)) * Math.min(1, dt * 8);
          }
          if (st === 4) { const sh = b.shell; if (sh.open > 0) { sh.open -= dt; if (sh.open <= 0) { sh.regrow = 1.2; sh.hp = SHELL_HP; sfx.wall(); } } else if (sh.regrow > 0) sh.regrow -= dt; }
          if (st === 4) {
            const H5 = BOSS_STAGES[4].hp, ph = phase5(g.hp);
            g.arena = ph === 0 ? EYE_ARENA : ph === 1 ? EYE_MIN + (EYE_ARENA - EYE_MIN) * clamp((g.hp - H5 * 0.15) / (H5 * 0.51), 0, 1) : EYE_MIN;
            g.bhNear = 1 - (g.arena - EYE_MIN) / (EYE_ARENA - EYE_MIN); // 하늘 블랙홀이 다가옴(boss3d)
            if (g.phase5 === undefined) g.phase5 = ph;
            if (ph !== g.phase5) { g.phase5 = ph; b.tear = ph; g.screenFlash = 0.22; g.screenFlashCol = "#ffd0e8"; g.shake = 26; sfx.transition(); g.pat = { i: 0, wait: 2.4 }; for (const e of g.eb) if (e.kind === "orb" || e.kind === "ringorb") e.life = 0; if (ph === 2) { b.shell.open = 9999; g.novaCd = 2.5; } }
            // 초신성 — 8초 모음, 눈 표면 신경 마디 셋을 다 부수면 끊김(지침 4초) · 못 끊으면 큰 피해 + 다시 모음
            if (ph === 2 && live) {
              if (!g.nova) { g.novaCd = (g.novaCd ?? 2.5) - dt; if (g.novaCd <= 0) { g.nova = { t: 8 }; for (let i = 0; i < 3; i++) { const a = (i / 3) * TAU + rnd(0, 1); shoot(bossPos(), [0, 0, 1], 0, "node", { hp: 26, r: 30, life: 99, na: a, nb: rnd(-0.5, 0.5) }); } sfx.railCharge(); } }
              else { g.nova.t -= dt; if (!g.eb.some((e) => e.kind === "node" && e.life > 0)) { g.nova = null; g.novaCd = 7; openWeak("pupil"); g.shake = 18; sfx.boom(2); bigHit(0.06, bossPos()); } else if (g.nova.t <= 0) { g.nova = null; g.novaCd = 5; for (const e of g.eb) if (e.kind === "node") e.life = 0; p.inv = 0; hurt(DMG.nova, "nova", bossPos()); g.screenFlash = 0.35; g.screenFlashCol = "#ffffff"; g.shake = 34; sfx.bomb(); } }
            }
          }
          if (live) {
            if (false && st === 4 && every("spiral", 0.13)) { const o = bossPos(), { D, S, U } = frame(o); for (const k of [0, TAU / 3, (2 * TAU) / 3]) { const a = -g.t * 1.7 + k; shoot(o, V3.add(D, V3.mul(V3.add(V3.mul(S, Math.cos(a)), V3.mul(U, Math.sin(a))), 0.38)), 190, "orb", { col: 2 }); } }
            // 탄 비 — 내 뒤쪽 공 벽에서 눈 쪽으로 빨려 들어감
            if (g.rain > 0) { g.rain -= dt; if (every("rain", 0.06)) { const away = V3.norm(P); let d = randDir(); if (V3.dot(d, away) < 0.15) d = V3.norm(V3.add(d, V3.mul(away, 1.2))); const o = V3.mul(d, g.arena * 0.95); shoot(o, V3.sub(V3.mul(randDir(), 120), o), 260, "orb", { col: 2, life: 9 }); } }
            // 노려보기 — 1초 나를 따라봄 → 0.4초 고정 → 0.6초 쏨(눈 시선 줄 밖으로 피함)
            if (b.gaze) { const was = b.gaze.t; b.gaze.t -= dt; if (b.gaze.t > 1.0) b.gaze.dir = b.face;  if (was > 1.0 && b.gaze.t <= 1.0) sfx.lock(); if (was > 0.6 && b.gaze.t <= 0.6) sfx.railFire(); if (b.gaze.t <= 0) b.gaze = null; else if (b.gaze.t < 0.6 && segDist(P, bossPos(), V3.add(bossPos(), V3.mul(b.gaze.dir, 2600))) < 26 + 8) hurt(DMG.gaze, "gaze", bossPos()); } // 판정 = 그려진 빛줄기 굵기(반지름 26) + 내 기체 8(11/16 "맞지도 않았는데 맞았다" — 예전 원뿔 0.11 rad 는 800 거리에서 90 넓이)
          }
        }
        // 빛 기둥 · 회전 레이저 — 처음 내 자리(n0)를 지나는 판(n0 · ax) 위를 쓸고 지나감, 판에서 벗어나면(side 쪽) 산다 · 나온 자리 = 함교(회전 레이저) 또는 눈
        for (const bm of g.beams) {
          bm.t += dt;
          const org = bm.org === "bridge" && g.bossKind === "flag" ? flagWorld(b, FLAG_PTS.bridge) : g.bossKind === "eye" ? V3.add(bossPos(), V3.mul(b.face || bm.dir || [0, 0, 1], 112)) : bossPos(); bm.oPos = org; // 11/22 "레이저가 눈에서 안 나감" → 눈 보스는 눈동자 앞(중심 + 얼굴 쪽 112)에서
          const EP = V3.sub(P, org), nP = V3.norm(EP), sw = clamp((bm.t - bm.warnT) / bm.swT, 0, 1);
          bm.warn = bm.t < bm.warnT;
          if (!bm.warn && !bm.fired) { bm.fired = true; sfx.beam(); if (bm.sweep && st === 3) openWeak("pupil"); }
          const ang = bm.a0 + (bm.a1 - bm.a0) * sw + (bm.off || 0);
          bm.dir = V3.norm(V3.add(V3.mul(bm.n0, Math.cos(ang)), V3.mul(bm.ax, Math.sin(ang))));
          if (bm.sweep) { b.sweeping = true; b.face = bm.warn ? turnToward(b.face || bm.dir, bm.dir, dt * 3.2) : bm.dir; } // 11/22 "레이저 쓸 때 확 돌아감" — 예고 동안 쓸기 시작 쪽으로 천천히 돌아감(예전엔 63도를 한 번에 휙)
          if (!bm.warn) { const off = Math.abs(V3.dot(nP, bm.side)), my = Math.atan2(V3.dot(nP, bm.ax), V3.dot(nP, bm.n0)), dist = V3.len(EP), wd = bm.sweep ? 46 : 36; if (dist < beamLen(bm.t - bm.warnT) + wd && off < wd / dist && Math.abs(my - ang) < (wd + 4) / dist) hurt(bm.sweep ? DMG.sweep : DMG.beam, bm.sweep ? "sweep" : "beam", org); }
        }
        for (const bm of g.beams) if (bm.sweep && bm.t >= bm.warnT + bm.swT) { b.sweeping = false; }
        g.beams = g.beams.filter((bm) => bm.t < bm.warnT + bm.swT);
      }
      // ── 탄 · 기뢰 · 드론 · 미사일 ──
      if (dt) {
        const HL = g.torp && g.torp.ph === "hole" && g.torp.H ? g.torp : null;
        for (const e of g.eb) {
          // 11/22 잡몹 빌드업 — 모이는 동안은 멈춤(기함 구멍에서 나오는 건 구멍을 따라감) · 끝나면 섬광 · 「퐁」 · 함재기 · 드론은 튀어 나감
          if (e.warp > 0) { e.warp -= dt; if (e.anc && g.bossKind === "flag" && g.boss) { const w = flagWorld(g.boss, e.anc); e.x = w[0]; e.y = w[1]; e.z = w[2]; } if (!e.popped && e.warp <= (e.warpMax || 1) * 0.1) { e.popped = true; (g.muzzleFx = g.muzzleFx || []).push({ at: [e.x, e.y, e.z], r: e.kind === "drone" ? 18 : e.kind === "tentacle" ? 32 : e.kind === "watcher" ? 28 : 21, col: e.kind === "tentacle" || e.kind === "watcher" ? 1 : 0, rot: Math.random() * 6.28, life: 0.12 }); sfx.warpPop(); } if (e.warp <= 0) { e.warp = 0; if (e.kind === "fighter" || e.kind === "drone") { const l = Math.hypot(e.vx, e.vy, e.vz) || 1, k = 520 / l; e.vx *= k; e.vy *= k; e.vz *= k; } } continue; }
          if (e.kind === "missile") { const want = V3.norm(V3.sub(P, [e.x, e.y, e.z])), cur = V3.norm([e.vx, e.vy, e.vz]), nd = V3.norm(V3.add(cur, V3.mul(V3.sub(want, cur), Math.min(1, dt * 1.6)))), sp = Math.min(300, V3.len([e.vx, e.vy, e.vz]) + 200 * dt); [e.vx, e.vy, e.vz] = V3.mul(nd, sp); if (Math.random() < 0.3) g.fx.push({ kind: "spark", x: e.x, y: e.y, z: e.z, gold: true, life: 0.12, max: 0.18 }); }
          if (e.kind === "drone" && !e.tut) { const want = V3.norm(V3.sub(P, [e.x, e.y, e.z])); const v = V3.add([e.vx, e.vy, e.vz], V3.mul(want, 420 * dt)), l = V3.len(v); [e.vx, e.vy, e.vz] = l > 250 ? V3.mul(v, 250 / l) : v; e.fireT -= dt; if (e.fireT <= 0 && !g.dead) { e.fireT = 2.2; shoot([e.x, e.y, e.z], V3.sub(P, [e.x, e.y, e.z]), 300, "dart"); } }
          // 함재기 — 내 둘레 420 고리를 돌며(높낮이 섞어) 1.4~2.4초마다 앞질러 쏨
          if (e.kind === "fighter") { e.orb += dt * 0.8; const ringP = V3.add(P, [Math.cos(e.orb) * 420, Math.sin(e.orb * 1.3) * 160, Math.sin(e.orb) * 420]), want = V3.norm(V3.sub(ringP, [e.x, e.y, e.z])), v = V3.add([e.vx, e.vy, e.vz], V3.mul(want, 520 * dt)), l = V3.len(v); [e.vx, e.vy, e.vz] = l > 290 ? V3.mul(v, 290 / l) : v; e.fireT -= dt; if (e.fireT <= 0 && !g.dead) { e.fireT = rnd(1.4, 2.4); const o = [e.x, e.y, e.z]; shoot(o, V3.sub(lead(o, 0.6), o), 340, "dart"); } }
          // 눈 구슬 — 3초 쫓아옴(쏘면 터짐) → 터짐
          if (e.kind === "eyeorb") { e.t += dt; const want = V3.norm(V3.sub(P, [e.x, e.y, e.z])), cur = V3.norm([e.vx, e.vy, e.vz]), sp2 = Math.min(230, V3.len([e.vx, e.vy, e.vz]) + 120 * dt); [e.vx, e.vy, e.vz] = V3.mul(V3.norm(V3.add(cur, V3.mul(V3.sub(want, cur), Math.min(1, dt * 2.2)))), sp2); }
          // 촉수 — 박혀서 2.2초마다 쏨
          if (e.kind === "watcher") { e.t += dt; e.y += Math.sin(e.t * 1.7 + e.ord) * 12 * dt; e.aimT -= dt; if (e.aimT < 1.0) { if (e.aimT > 0.3) e.aim = V3.norm(V3.sub(P, [e.x, e.y, e.z])); if (e.aimT <= 0 && !g.dead) { const o = [e.x, e.y, e.z]; if (segDist(P, o, V3.add(o, V3.mul(e.aim, 2600))) < 24 + 8) hurt(DMG.watcher, "watcher", o); e.shotT = 0.16; e.aimT = 3.4; sfx.railFire(); } } else e.aim = null; if (e.shotT > 0) e.shotT -= dt; }
          if (e.kind === "ringorb") { e.a += e.w * dt; e.rad += 175 * dt; const q = V3.add(V3.add(e.c, V3.mul(V3.add(V3.mul(e.A, Math.cos(e.a)), V3.mul(e.Bv, Math.sin(e.a))), e.rad)), e.off); [e.x, e.y, e.z] = q; if (e.rad > 1500) e.life = 0; }
          if (e.kind === "node") { const bp = bossPos(), f = b.face || [0, 0, 1], u = [0, 1, 0], s2 = V3.norm(V3.cross(u, f)), u2 = V3.cross(f, s2), d = V3.norm(V3.add(V3.mul(f, 0.55), V3.add(V3.mul(s2, Math.cos(e.na) * 0.85), V3.mul(u2, Math.sin(e.na) * 0.85 + e.nb * 0.2)))); [e.x, e.y, e.z] = V3.add(bp, V3.mul(d, 245)); e.vx = 0; e.vy = 0; e.vz = 0; }
          if (e.kind === "tentacle") { e.vx = 0; e.vy = 0; e.vz = 0; e.fireT -= dt; if (e.fireT <= 0 && !g.dead && !g.clearFx) { e.fireT = 1.6; const o = [e.x, e.y, e.z]; shoot(o, V3.sub(lead(o, 0.5), o), 380, "dart"); sfx.missile(); } }
          // 11/22 일식 어뢰 블랙홀 — 둘레 520 안 탄 · 잡몹이 소용돌이치며 빨려 듦(가까울수록 빠르게) · 한가운데 닿으면 사라짐(잡몹은 터짐)
          if (HL && e.life > 0 && !TORP_FIXED.has(e.kind)) {
            const dx = HL.H[0] - e.x, dy = HL.H[1] - e.y, dz = HL.H[2] - e.z, d = Math.hypot(dx, dy, dz);
            if (d < TORP.suck) {
              if (e.form) e.form = null;
              if (e.kind === "ringorb") e.kind = "orb";
              const n = [dx / (d || 1), dy / (d || 1), dz / (d || 1)], tg = V3.norm(V3.cross(n, HL.cF)), q = 1 - d / TORP.suck, sp = 240 + 1500 * q * q, sw = 0.42 * clamp((d - 60) / 260, 0, 1); // 가까울수록 곧장 빨려 듦(돌기만 하는 궤도에 갇히지 않게)
              const want = V3.add(V3.mul(n, sp * (1 - sw * 0.35)), V3.mul(tg, sp * sw)), kk = Math.min(1, dt * (9 + 24 * q));
              e.vx += (want[0] - e.vx) * kk; e.vy += (want[1] - e.vy) * kk; e.vz += (want[2] - e.vz) * kk;
              if (d < 40 + (e.r || 9) * 0.6) { e.life = 0; HL.sucked = (HL.sucked || 0) + 1; if (e.hp) { boom([e.x, e.y, e.z], "S", 30, 0.5); onKill(e); } continue; }
            }
          }
          if (e.form) { const f = e.form; f.t += dt; const k = Math.min(1, f.t / f.dur), ek = 1 - (1 - k) * (1 - k) * (1 - k); [e.x, e.y, e.z] = V3.add(f.from, V3.mul(V3.sub(f.to, f.from), ek)); if (k >= 1) e.form = null; }
          else { e.x += e.vx * dt; e.y += e.vy * dt; e.z += e.vz * dt; }
          e.life -= dt; e.spin += dt * (e.kind === "drone" ? 8 : e.kind === "slab" ? 0.12 : 5);
          const dist = Math.hypot(e.x - P[0], e.y - P[1], e.z - P[2]);
          if (e.kind === "eyeorb" && e.t >= 3) { e.life = 0; boom([e.x, e.y, e.z], "M", 70, 0.6); sfx.boom(0); if (dist < 120) hurt(DMG.eyeorb, "eyeorb", [e.x, e.y, e.z]); continue; }
          if (e.kind === "slab") { if (dist < e.r + 12) { const n = V3.norm(V3.sub(p.pos, [e.x, e.y, e.z])); p.pos = V3.add([e.x, e.y, e.z], V3.mul(n, e.r + 12)); } continue; }
          if (e.kind === "tentacle" || e.kind === "watcher" || e.kind === "node") continue;
          if (e.kind === "mine") {
            if (!e.arm && dist < 120) { e.arm = 0.7; sfx.mineArm(); }
            if (e.arm) { e.arm -= dt; if (e.arm <= 0) { e.life = 0; boom([e.x, e.y, e.z], "M", 70, 0.6); sfx.boom(1); if (dist < 110) hurt(DMG.mine, "mine", [e.x, e.y, e.z]); for (let k = 0; k < 8; k++) shoot([e.x, e.y, e.z], randDir(), 220, "shard", { life: 3 }); } }
            continue;
          }
          if (!g.dead && dist < e.r * 0.8 + 11) { e.life = 0; const sl = Math.hypot(e.vx, e.vy, e.vz) || 1; if (hurt(DMG[e.kind] || DMG.orb, e.kind, [e.x - (e.vx / sl) * 200, e.y - (e.vy / sl) * 200, e.z - (e.vz / sl) * 200]) && (e.kind === "missile" || e.kind === "drone")) { boom([e.x, e.y, e.z], "M", 50, 0.6); sfx.boom(0); } }
        }
        g.eb = g.eb.filter((e) => e.life > 0 && Math.hypot(e.x, e.y, e.z) < ARENA + 400);
        const spheres = g.intro > 0 || g.won || g.chain ? [] : hitSpheres(), cs = critSphere(), targets = g.eb.filter((e) => e.hp && e.kind !== "slab" && !(e.warp > 0));
        for (const s of g.pb) {
          const ox = s.x, oy = s.y, oz = s.z;
          s.x += s.vx * dt; s.y += s.vy * dt; s.z += s.vz * dt; s.life -= dt;
          const n = Math.max(1, Math.ceil(Math.hypot(s.x - ox, s.y - oy, s.z - oz) / 20));
          for (let k = 1; k <= n && s.life > 0; k++) {
            const q = [ox + ((s.x - ox) * k) / n, oy + ((s.y - oy) * k) / n, oz + ((s.z - oz) * k) / n];
            let done = false;
            for (const e of targets) if (e.life > 0 && e.id !== s.lastHit && Math.hypot(q[0] - e.x, q[1] - e.y, q[2] - e.z) < e.r + 8) { if (s.big) s.lastHit = e.id; else s.life = 0; e.hp -= s.mob || 1; spark(q); g.hitT = 0.1; sfx.hit(HIT_MAT[e.kind] || "steel"); if (e.hp <= 0) { e.life = 0; boom([e.x, e.y, e.z], e.kind === "drone" || e.kind === "fighter" ? "M" : "S", e.kind === "drone" || e.kind === "fighter" ? 50 : 30, 0.6); sfx.boom(0); onKill(e); } done = true; break; }
            if (done) break;
            if (g.intro > 0 || g.won || g.chain) continue;
            const cm = comboMul(), hm = hitMech(q, (s.pw || (s.refl ? 3 : 1)) * cm, false);
            if (hm) { s.life = 0; g.stat.hits += 1; if (hm !== "ping") comboHit(false); break; }
            if (ringHitAt(q)) { s.life = 0; g.stat.hits += 1; dealt((s.dmg || 1.2) * cm * ARMOR_FLAG, q, "armor"); g.fx.push({ kind: "spark", x: q[0], y: q[1], z: q[2], gray: true, life: 0.14, max: 0.18 }); sfx.ting(); comboHit(false); break; } // 11/22 고리에 막힘(장갑 ×0.35)
            if (cs && Math.hypot(q[0] - cs[0], q[1] - cs[1], q[2] - cs[2]) < cs[3]) { s.life = 0; g.stat.hits += 1; bodyHit(q, (s.dmg || 1.2) * cm, true); comboHit(true); break; } // 11/22 치명타 부위(헤드샷)를 먼저 봄
            for (const [x, y, z, r] of spheres) if (Math.hypot(q[0] - x, q[1] - y, q[2] - z) < r) { s.life = 0; g.stat.hits += 1; bodyHit(q, (s.dmg || 1.2) * cm); comboHit(false); break; }
          }
        }
        g.pb = g.pb.filter((s) => s.life > 0);
        if (g.hp <= 0 && !g.won && !g.dead && !g.chain && !g.clearFx) { g.clearFx = { t: 0, shown: false }; g.eb.length = 0; g.beams.length = 0; g.pm = []; g.rain = 0; g.screenFlash = 0.08; g.screenFlashCol = "#ffffff"; g.shake = 22; sfx.boom(2); }
        if (g.stat && !g.clearFx && g.intro <= 0 && !g.chain) g.stat.t += dt;
        if (g.hitT > 0) g.hitT -= dt;
        // 11/22 치명타 X · 콤보(톡 커짐 · 단 오름 · 끊김) 시간 — 1초 못 맞히면 끊김(장전 중엔 안 셈)
        if (g.critT > 0) g.critT -= dt;
        if (g.comboPop > 0) g.comboPop -= dt;
        if (g.comboUp) { g.comboUp.t += dt; if (g.comboUp.t > 0.6) g.comboUp = null; }
        if (g.comboBreak) { g.comboBreak.t += dt; if (g.comboBreak.t > 0.5) g.comboBreak = null; }
        if (g.combo > 0) { if (!(g.p.reloadT > 0)) g.comboT = (g.comboT || 0) + dt; if (g.comboT > COMBO.gap) { if (g.combo >= 3) g.comboBreak = { t: 0, n: g.combo }; g.combo = 0; g.comboT = 0; } }
        for (const m of g.pm) {
          m.life -= dt;
          const T = misPos(m);
          if (!T) { const n = misTarget(0); Object.assign(m, n); }
          const sp = Math.min(1100, V3.len(m.v) + 900 * dt), want = T ? V3.norm(V3.sub(T, [m.x, m.y, m.z])) : V3.norm(m.v);
          m.v = V3.mul(V3.norm(V3.add(V3.norm(m.v), V3.mul(V3.sub(want, V3.norm(m.v)), Math.min(1, dt * 7)))), sp);
          m.x += m.v[0] * dt; m.y += m.v[1] * dt; m.z += m.v[2] * dt;
          m.tt = (m.tt || 0) - dt; if (m.tt <= 0) { m.tt = 0.03; (m.trail = m.trail || []).push([m.x, m.y, m.z]); if (m.trail.length > 9) m.trail.shift(); }
          // 11/22 운영자 "Q 로켓 디자인도" — 날아가는 동안 매 장 반쯤 뿌리던 시안 불티(여섯 갈래 빛살 · 쏜 자리 가까이선 크게 겹쳐 「야자잎」처럼 보였음)를 뺌 → 3D 미사일 모형 + 엔진 빛 + 연기 줄만
          if (T && Math.hypot(m.x - T[0], m.y - T[1], m.z - T[2]) < 34) { m.life = 0; misHit(m, T); }
        }
        g.pm = g.pm.filter((m) => m.life > 0);
        g.dmgT = (g.dmgT || 0) - dt;
        if (g.dmgT <= 0) { for (const k of ["crit", "weak", "normal", "armor"]) { const v = Math.round(g.acc[k] || 0), at = g.accAt[k]; if (v >= 1 && at) g.fx.push({ kind: "num", x: at[0], y: at[1], z: at[2], v, gold: k === "weak" || k === "crit", crit: k === "crit", gray: k === "armor", jx: rnd(-8, 8), life: 0.75, max: 0.75 }); g.acc[k] = 0; } g.dmgT = 0.22; }
        if (g.hurtT > 0) g.hurtT -= dt;
        if (g.redT > 0) g.redT -= dt;
        if (g.shieldPing > 0) g.shieldPing -= dt;
        if (g.muzzleFx) { for (const f of g.muzzleFx) f.life -= dt; g.muzzleFx = g.muzzleFx.filter((f) => f.life > 0); }
        for (const tr of g.turrets || []) if (tr.kick > 0) tr.kick = Math.max(0, tr.kick - dt * 5);
        for (const f of g.fx) f.life -= dt;
        g.fx = g.fx.filter((f) => f.life > 0);
        if (g.flash > 0) g.flash -= dt;
        if (g.bombT > 0) g.bombT -= dt;
        if (g.wave) { g.wave.t += dt; if (g.wave.t > 0.9) g.wave = null; }
        if (g.screenFlash > 0) g.screenFlash -= dt;
        g.shake *= Math.pow(0.02, dt);
        if ((g.dead || g.won) && g.pre !== "end") { g.deadT += dt; if (g.deadT > 1.8) finish(g.won); }
      }
      // ── 그리기 ──
      const gl3 = r3 && r3.ok;
      if (g.film && !g.film.noBoss) { const m = g.film; b.x = m.pos[0]; b.y = m.pos[1]; b.z = m.pos[2]; b.yaw = 0; b.pitch = 0; }
      g.hpMaxP = MAXHP; g.craft = craft; g.reloadMax = RELOAD; g.magN = MAG; g.phCdMax = PHASE.cd; g.comboStep = COMBO.step; g.craft3d = !!gl3; g.flagWorld = flagWorld; g.hpMax = BOSS_STAGES[g.stage].hp; // 3D 판이면 쌍포 · 기수도 3D 판이 그림(11/19 새 총)
      R.draw(ctx, g, { dw: Math.round(W * dpr), dh: Math.round(H * dpr), dpr, aim: g.aimCss, stick: null, dt, layers: gl3 ? { a: aC, b: bC } : null });
      if (g.pre === "tut") g.bgWrecks = []; // 연습 표적이 잔해와 헷갈리지 않게
      if (g.film && g.film.noBoss) { if (g.film.calm) g.bgWrecks = []; if (gl3) { ctx.clearRect(0, 0, cv.width, cv.height); } else { if (g.film.calm) { ctx.fillStyle = "#0a0a24"; ctx.fillRect(0, 0, cv.width, cv.height); } drawStation(ctx, cv.width, cv.height, g.film); } }
      if (gl3 && !r3.render(g, R, lA, lB, dt)) glcv.style.display = "none";
      // 쌍포 — 바뀐 게 있을 때만 다시 그림(쏘는 동안 반동 · 불꽃 · 과열 깜빡임)
      if (gunDirty && now - gunDirty > 160) bake();
      if (gun && !gunDirty) {
        const vis = !g.dead && !g.film && !(g.won && g.deadT > 0.4) && !((g.torpView || 0) > 0.02), firing = p.flashT > 0, blink = p.hot && Math.floor(now / 125) % 2 === 0;
        // 장전 — 포가 툭 내려가(탄창 빼기) → 잠깐 흔들 → 올라오며 살짝 넘침(철컥) · 11/19 "장전 모션도 없고" 크게
        const rk = p.reloadT > 0 ? 1 - p.reloadT / RELOAD : 1, ez = (x) => 1 - (1 - x) * (1 - x);
        const rl = p.reloadT <= 0 ? 0 : rk < 0.22 ? ez(rk / 0.22) : rk < 0.7 ? 1 + 0.05 * Math.sin(rk * 70) : rk < 0.9 ? 1 - ((rk - 0.7) / 0.2) * 1.18 : -0.18 * (1 - (rk - 0.9) / 0.1);
        const dip = Math.round(rl * gun.dw * 0.075);
        // 흔들림 — 내 움직임 반대로 조금 늦게 따라옴(관성) + 맞음 · 부스터 흔들림
        const sw = (g.sway = g.sway || [0, 0]), vr = V3.dot(p.vel, right(p)), vu = V3.dot(p.vel, p.Up), e8 = Math.min(1, (dt || 0.016) * 7);
        sw[0] += (clamp(-vr * 0.02, -16, 16) - sw[0]) * e8; sw[1] += (clamp(vu * 0.016 + (p.boosting ? 4 : 0), -12, 12) - sw[1]) * e8;
        const shk = g.shake > 0.8 ? Math.min(14, g.shake * 0.45) : 0, ox = Math.round((sw[0] + rnd(-shk, shk)) * dpr), oy = Math.round((sw[1] + rnd(-shk, shk)) * dpr);
        g.ckOff = [ox, oy];
        const key = vis ? (firing ? "f" + now : "s" + dip) + (blink ? "o" : "p") + ox + "," + oy : "x";
        if (key !== gunKey) {
          gunKey = key;
          gctx.setTransform(1, 0, 0, 1, 0, 0); gctx.clearRect(0, 0, gcv.width, gcv.height);
          if (vis) { drawGuns(gctx, blink ? gun.off : gun.pink, gun.dw, { kick: firing ? Math.round(gun.dw * 0.01) : 0, flash: firing, flashLeft: GUN(false).x * (p.lastSide || 1) < 0, dip, ox, oy, flashOnly: g.craft3d, flashAt: g.craft3d && g.muzS ? (() => { const m = g.muzS[(p.lastSide || 1) > 0 ? 0 : 1]; return [m[0] * gcv.width, m[1] * gcv.height]; })() : null }); drawCockpit(gctx, gun.ck, ox, oy); }
        }
      }
      drawHud(hctx, g, R, { dw: hcv.width, dh: hcv.height, dpr, phone });
      // 상태 칩 — 값이 새로 커지면 그때 길이를 처음 길이로
      const stx = (g.stx = g.stx || {}), chip = (key, name, v, col, kind, keep = false) => { if (!(v > 0) && !keep) { stx[key] = 0; return null; } if (!keep && v > (stx[key] || 0) + 0.05) stx[key + "M"] = v; stx[key] = v; return { key, name, v: keep ? 1 : v, fr: keep ? 1 : clamp(v / (stx[key + "M"] || v), 0, 1), col, kind }; };
      const bossChips = g.dead || g.won || g.chain || g.intro > 0 ? [] : [
        chip("weak", WEAK_NAME[g.weakKind] || "약점", g.weakT, "#ffc35a", "bad"),
        chip("shield", st === 1 ? "발생기 " + (g.gens || []).filter((x) => x.hp > 0).length : "방어막", st === 1 && g.shieldUp && !g.shock ? 1 : 0, "#7fe9ff", "good", st === 1 && g.shieldUp && !g.shock),
        chip("shock", "충격파", g.shock && g.shock.ph === "charge" ? 1.5 - g.shock.t : 0, "#ff5fae", "good"),
        chip("gate", "돌파", g.gate ? g.gate.t : 0, "#ffc35a", "bad"),
        chip("nova", "초신성", g.nova ? g.nova.t : 0, "#ff5fae", "good"),
      ].filter(Boolean);
      const myChips = [chip("ctr", "반격", p.ctrT, "#ffc35a", "good"),chip("pull", "끌림", g.bossKind === "eye" ? b.pull : 0, "#ff5fae", "bad"), chip("edge", g.edgeHot ? "소용돌이가 좁혀짐" : "소용돌이", g.edge ? 1 : 0, "#ff5fae", "bad", !!g.edge)].filter(Boolean);
      const chipKey = (l) => l.map((c) => c.key + Math.round(c.fr * 20)).join(",");
      if ((hudT += 1) % 4 === 0) setHud((h) => {
        const H0 = BOSS_STAGES[g.stage].hp, ph5 = g.stage === 4 ? phase5(g.hp) : -1, cuts = [[0.66, 1], [0.15, 0.66], [0, 0.15]];
        const frac = ph5 < 0 ? Math.max(0, g.hp / H0) : clamp((g.hp / H0 - cuts[ph5][0]) / (cuts[ph5][1] - cuts[ph5][0]), 0, 1), stage = g.chain ? h.stage : g.stage + 1, boost = Math.round(p.boostE * 50) / 50, heat = 0;
        if (frac < h.frac - 1e-6) g.lagAt = g.t; const lag = stage !== h.stage ? frac : Math.max(frac, g.t - (g.lagAt ?? -9) < 0.45 ? h.lag : h.lag - 0.012), hpLag = Math.max(p.hp, h.hpLag - 1.2); // 11/22 크림 = 맞히는 동안 쌓인 피해(0.45초 안 맞히면 줄어듦)
        const mis = Math.ceil(p.misCd), sh = (p.absCd || 0) > 0 ? 1 : 0, shOn = (p.absT || 0) > 0, ult = Math.floor(g.ult * 40) / 40, ph = p.phN, phCd = Math.round((p.phCd || 0) * 10) / 10;
        const ck = chipKey(bossChips) + "|" + chipKey(myChips);
        void ph5;
        if (ph5 !== h.ph5) { h = { ...h, ph5, lag: frac }; }
        return h.frac === frac && h.lag === lag && h.hp === p.hp && h.hpLag === hpLag && h.stage === stage && h.boost === boost && h.heat === heat && h.hot === p.hot && h.mis === mis && h.sh === sh && h.shOn === shOn && h.ult === ult && h.ph === ph && h.phCd === phCd && h.torp === !!g.torp && h.ck === ck ? h : { ...h, frac, lag, hp: p.hp, hpLag, stage, boost, heat, hot: p.hot, mis, sh, shOn, ult, ph, phCd, torp: !!g.torp, ck, bossChips, myChips };
      });
    };
    raf = requestAnimationFrame(step);
    return () => { cancelAnimationFrame(raf); ro.disconnect(); };
  }, [art, phone, craft, finish, reset]);

  useEffect(() => { hudRef.current = hud; }, [hud]);
  useEffect(() => { if (!hud.hurtMsg) return undefined; const id = setTimeout(() => setHud((h) => ({ ...h, hurtMsg: null })), 1400); return () => clearTimeout(id); }, [hud.hurtMsg]);
  useEffect(() => { if (!hud.call) return undefined; const id = setTimeout(() => setHud((h) => ({ ...h, call: null })), hud.call.sec ? hud.call.sec * 1000 + 250 : 1600); return () => clearTimeout(id); }, [hud.call]);
  useEffect(() => { if (!hud.banner) return undefined; const id = setTimeout(() => setHud((h) => ({ ...h, banner: "" })), 2200); return () => clearTimeout(id); }, [hud.banner]);

  const st = hud.stage - 1, kind = BOSS_STAGES[Math.max(0, Math.min(4, st))].boss;
  const low = hud.hp <= 30;
  // 스킬 칸 — 이름 · 키 · 남은 쿨(초) · 궁극기는 차오른 만큼
  const skills = [
    { k: "mis", key: "Q", name: "미사일", cd: hud.mis, col: C.cyL },
    { k: "phase", key: "F", name: "회피", cd: hud.ph > 0 ? 0 : Math.ceil(hud.phCd || 0), n: hud.ph ?? 2, fillN: hud.ph < 2 ? 1 - (hud.phCd || 0) / 4 : 1, col: C.cyL },
    { k: "ult", key: "X", name: "일식", fill: hud.torp ? 1 : hud.ult, col: C.cyL }, // 어뢰를 모는 동안은 켜진 채 — 다시 누르면 그 자리에서 터짐
  ];
  const film = hud.pre === "film" || hud.pre === "end", lines = hud.pre === "end" && hud.line ? hud.line.split("\n") : [], tut = hud.pre === "tut" ? TUT[hud.tut || 0] : null;
  const paused = hud.paused || hud.over;
  const ink = "0 1px 0 #05040c, 1px 0 0 #05040c, -1px 0 0 #05040c, 0 -1px 0 #05040c";
  const tree = (
    <div ref={wrapRef} data-boss="" onContextMenu={(e) => e.preventDefault()} style={{ position: "absolute", ...(box?.rot ? { left: box.w, top: 0, width: box.h, height: box.w, transform: "rotate(90deg)", transformOrigin: "0 0" } : { inset: 0 }), background: "#08061a", overflow: "hidden", touchAction: "none", userSelect: "none", cursor: phone || paused ? "default" : "crosshair" }}>
      {(hud.down || (hud.over && !hud.over.won)) && <style>{"[data-boss] > canvas{filter:grayscale(1) brightness(.85)}"}</style>}
      {/* 3D 판(하늘 · 블랙홀 · 보스) — 맨 아래 */}
      <canvas ref={glRef} style={{ position: "absolute", inset: 0, width: "100%", height: "100%", pointerEvents: "none" }} />
      <canvas
        ref={canvasRef}
        style={{ position: "absolute", inset: 0, width: "100%", height: "100%", imageRendering: "pixelated" }}
        onPointerDown={(e) => { if (e.pointerType !== "mouse") e.currentTarget.setPointerCapture?.(e.pointerId); onPointer("down", e); }}
        onPointerMove={(e) => onPointer("move", e)}
        onPointerUp={(e) => onPointer("up", e)}
        onPointerCancel={(e) => onPointer("up", e)}
        onPointerLeave={(e) => { if (e.pointerType === "mouse" && G.current) G.current.mouse = null; }}
      />
      {/* 쌍포(매끈한 3D · 기기 해상도) — 누르기는 아래 캔버스가 받음 */}
      <canvas ref={gunRef} style={{ position: "absolute", inset: 0, width: "100%", height: "100%", pointerEvents: "none" }} />
      {/* 화면 표시(매끈한 선 · 기기 해상도) */}
      <canvas ref={hudCvRef} style={{ position: "absolute", inset: 0, width: "100%", height: "100%", pointerEvents: "none" }} />
      {/* 위 — 보스: 이름(왼쪽) · 단계 이름(오른쪽) · 체력 줄(오른쪽부터 줄어듦 · 뒤에 다음 줄). 단계 수 마름모는 뺌(11/17 "스포도 아니고") */}
      {!hud.pre && <div style={{ position: "absolute", ...(phone ? { left: "50%", top: 8, transform: "translateX(-50%)", width: 420 } : { left: "50%", top: 12, transform: "translateX(-50%)", width: 680 }), pointerEvents: "none", textShadow: ink }}>
        {/* 11/22 HUD C 계기 — 이름 탭(▶) · 단계 이름 / 갈매기 토막 띠 */}
        <div style={{ display: "flex", alignItems: "flex-end", gap: 8 }}>
          <span style={{ display: "flex", alignItems: "center", gap: 7, padding: phone ? "3px 14px 3px 8px" : "4px 18px 4px 12px", background: "rgba(8,10,30,.9)", clipPath: "polygon(0 0,calc(100% - 10px) 0,100% 100%,0 100%)" }}>
            <span style={{ fontSize: phone ? 9 : 11, color: SP.amber, fontWeight: 900 }}>▶</span>
            <span style={{ fontSize: phone ? 13 : 17, fontWeight: 900, color: "#fff", letterSpacing: ".03em", whiteSpace: "nowrap" }}>{BOSS_NAME[kind]}</span>
          </span>
          <span style={{ marginLeft: "auto", fontSize: phone ? 12 : 15, fontWeight: 900, color: SP.amber, letterSpacing: ".06em", whiteSpace: "nowrap", padding: phone ? "3px 8px 3px 14px" : "4px 10px 4px 18px", lineHeight: 1.2, background: "rgba(8,10,30,.9)", clipPath: "polygon(10px 0,100% 0,100% 100%,0 100%)" }}>{BOSS_STAGES[Math.max(0, st)].name}</span>
        </div>
        <BossBarC frac={hud.frac} lag={hud.lag} col={LAYER[Math.max(0, Math.min(4, st))].col} under={st === 4 ? (hud.ph5 >= 0 && hud.ph5 < 2 ? ["#ff5a6e", "#ff2e63"][hud.ph5] : null) : st >= 0 && st < 4 && BOSS_STAGES[st + 1].boss === BOSS_STAGES[st].boss ? LAYER[st + 1].col : null} phone={phone} />
        <div style={{ marginTop: phone ? 6 : 8 }}><Chips list={hud.bossChips} phone={phone} align="center" /></div>
      </div>}
      {/* 일시정지 */}
      <button type="button" aria-label="일시정지" onClick={() => pause(true)} style={{ position: "absolute", left: phone ? 12 : 16, top: phone ? 12 : 16, width: phone ? 36 : 40, height: phone ? 32 : 36, clipPath: cutPoly(8), background: SP.line, border: 0, cursor: "pointer", display: "flex", alignItems: "center", justifyContent: "center", gap: 4 }}>
        <span style={{ position: "absolute", inset: 1, clipPath: cutPoly(7.5), background: SP.fill }} />
        <i style={{ position: "relative", width: 4, height: 13, background: "#e6efff" }} /><i style={{ position: "relative", width: 4, height: 13, background: "#e6efff" }} />
      </button>
      {/* 내 기체 — 큰 숫자 + 「기체」 + 띠(부스터 · 포 열은 조준점 옆 게이지) */}
      {!film && <div style={{ position: "absolute", ...(phone ? { left: 0, top: 58 } : { left: 58, bottom: 134 }), pointerEvents: "none", textShadow: ink }}>
        {/* 11/22 운영자 시안 A 「계기판으로」 — PC 는 계기판 왼쪽 날개(bossCockpit 판 · bossHud 글 · 칸)가 그리고 칩만 날개 위, 폰은 같은 결 판(CraftC) */}
        <CraftC hp={(hud.hp / MAXHP) * 100} lag={(hud.hpLag / MAXHP) * 100} shown={hud.hp} low={low} hurt={hud.hurtMsg ? `${hud.hurtMsg.name} −${hud.hurtMsg.v}` : ""} phone={phone} />
        <div style={{ marginTop: 6, paddingLeft: phone ? 12 : 0 }}><Chips list={hud.myChips} phone={phone} /></div>
      </div>}
      <style>{"@keyframes bossUltReady{0%{filter:brightness(1)}100%{filter:brightness(1.7)}}"}</style>
      {/* 폰 조작부 — 스틱 · 위아래 · 쏘기 둘레 부채꼴(BossPad). PC 는 계기판(bossHud) */}
      {phone && !film && <BossPad rot={rotRef} G={G} input={input} keys={keys} skills={skills} tut={tut?.k} mag={MAG} />}
      {/* 공략 알림 */}
      {hud.call && !hud.over && !hud.banner && <CallC key={hud.call.at} call={hud.call} phone={phone} />}
      {/* 단계 시작 타이틀(11/17 "1/5 잠식된 포격 이게 뭐냐") — 가운데서 열리는 잉크 띠 · 위아래 금 빗금 · 보스 이름 작게 + 단계 이름 크게(단계 수 없음) */}
      <style>{"@keyframes bossTitleBand{0%{transform:scaleY(0)}12%{transform:scaleY(1)}88%{transform:scaleY(1)}100%{transform:scaleY(0)}}@keyframes bossTitleText{0%,10%{opacity:0;letter-spacing:.4em}26%{opacity:1;letter-spacing:.06em}86%{opacity:1}96%,100%{opacity:0}}"}</style>
      {hud.banner && !hud.over && (
        <div key={hud.banner + hud.stage} style={{ position: "absolute", left: 0, right: 0, top: phone ? "27%" : "31%", height: phone ? 96 : 136, pointerEvents: "none", animation: "bossTitleBand 2.2s linear both" }}>
          <div style={{ position: "absolute", inset: 0, background: "rgba(5,4,12,.8)", borderTop: "1px solid rgba(255,195,90,.4)", borderBottom: "1px solid rgba(255,195,90,.4)" }} />
          {[0, 1].map((i) => <div key={i} style={{ position: "absolute", left: "50%", transform: "translateX(-50%)", width: phone ? "80%" : 1040, height: 10, [i ? "bottom" : "top"]: -11, background: "repeating-linear-gradient(-45deg, #ffc35a 0 8px, #05040c 8px 16px)", outline: "1px solid #05040c" }} />)}
          <div style={{ position: "relative", height: "100%", display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", gap: phone ? 6 : 10, animation: "bossTitleText 2.2s linear both", whiteSpace: "nowrap" }}>
            <span style={{ fontSize: phone ? 11 : 14, fontWeight: 900, color: SP.amber, letterSpacing: ".4em" }}>{BOSS_NAME[kind]}</span>
            <span style={{ fontSize: phone ? 34 : 60, fontWeight: 900, color: "#fff", lineHeight: 1, textShadow: ink }}>{hud.banner}</span>
          </div>
        </div>
      )}
      {/* 12/30 시작 애니 — 위아래 검은 띠 · 장면 사이 어둠 */}
      <div ref={fadeRef} style={{ position: "absolute", inset: 0, background: "#05040c", opacity: film ? 1 : 0, pointerEvents: "none" }} />
      {[0, 1].map((i) => <div key={"bar" + i} style={{ position: "absolute", left: 0, right: 0, [i ? "bottom" : "top"]: 0, height: phone ? "15%" : "11%", background: "#05040c", transform: film ? "none" : `translateY(${i ? 101 : -101}%)`, transition: "transform .45s cubic-bezier(.3,.7,.2,1)", pointerEvents: "none" }} />)}
      {/* 12/30 엔딩 글 — 장면마다 한 줄 */}
      <style>{"@keyframes bossEndLine{from{opacity:0;transform:translateY(6px)}to{opacity:1;transform:none}}"}</style>
      {lines.length > 0 && <div style={{ position: "absolute", left: 0, right: 0, bottom: 0, height: phone ? "15%" : "11%", padding: "0 20px", display: "flex", flexDirection: "column", justifyContent: "center", textAlign: "center", pointerEvents: "none" }}>{lines.map((x, i) => <p key={x} style={{ marginTop: i ? (phone ? 0 : 2) : 0, fontSize: phone ? 15 : 24, fontWeight: 900, lineHeight: phone ? 1.4 : 1.5, textWrap: "balance", color: x.startsWith("「") ? "#ffe2a8" : "#fff", wordBreak: "keep-all", animation: "bossEndLine .6s ease both" }}>{x}</p>)}</div>}
      {/* 12/30 조작 연습 — 키 · 동작 이름 · 다섯 칸 */}
      {tut && !hud.over && (
        <div style={{ position: "absolute", left: phone ? "max(50%, 332px)" : "50%", top: phone ? 76 : 92, transform: "translateX(-50%)", pointerEvents: "none", display: "flex", flexDirection: "column", alignItems: "center", gap: phone ? 10 : 14 }}>
          <div key={tut.k} style={{ display: "flex", alignItems: "center", gap: phone ? 12 : 18, padding: phone ? "12px 18px" : "16px 28px", background: "rgba(5,4,12,.86)", borderTop: `2px solid ${hud.tutDone ? C.cyL : SP.amber}`, whiteSpace: "nowrap" }}>
            {phone ? tut.touch !== tut.name && <span style={{ fontSize: 13, fontWeight: 900, color: SP.amber, lineHeight: "24px" }}>{tut.touch}</span>
              : <span style={{ display: "flex", gap: 6 }}>{tut.keys.map((x) => <span key={x} style={{ minWidth: 40, height: 40, padding: "0 12px", boxSizing: "border-box", display: "flex", alignItems: "center", justifyContent: "center", fontSize: 17, fontWeight: 900, color: "#1a1000", background: hud.tutDone ? C.cyL : SP.amber, clipPath: cutPoly(7) }}>{x}</span>)}</span>}
            <span style={{ fontSize: phone ? 18 : 26, fontWeight: 900, color: "#fff", lineHeight: phone ? "24px" : "40px" }}>{tut.name}</span>
          </div>
          <div style={{ display: "flex", gap: 6 }}>{TUT.map((x, i) => <i key={x.k} style={{ width: phone ? 28 : 40, height: 5, background: i < (hud.tut || 0) || (i === hud.tut && hud.tutDone) ? C.cyL : i === (hud.tut || 0) ? SP.amber : "rgba(201,195,255,.3)" }} />)}</div>
        </div>
      )}
      {hud.pre && !hud.over && !hud.paused && (
        <button type="button" onPointerDown={(e) => { e.stopPropagation(); keys.current.skip = true; }} style={{ position: "absolute", right: phone ? 12 : 20, top: phone ? 12 : 16, height: 36, padding: "0 14px", display: "flex", alignItems: "center", gap: 8, background: "rgba(8,10,30,.9)", border: 0, clipPath: cutPoly(8), color: "#e6efff", fontSize: 13, fontWeight: 900, cursor: "pointer", whiteSpace: "nowrap" }}>{!phone && <span style={{ color: SP.amber }}>Enter</span>}건너뛰기</button>
      )}
      {/* 일시정지 창 */}
      {hud.paused && !hud.over && (
        <BossPause low={phone} stage={BOSS_STAGES[Math.max(0, Math.min(4, st))].name} bgm={bgmV} setBgm={setBgmV} vol={sfxV} setVol={setSfxV} sens={sens} setSens={setSensV}
          onResume={() => pause(false)}
          onSkip={adminView ? () => { const g = G.current; if (g && !g.dead && !g.won && !g.chain && !g.clearFx) g.hp = 0; pause(false); } : null}
          onQuit={() => { const g = G.current; if (g) g.dead = true; finish(false); }} />
      )}
      {/* 끝 — 결과 화면(11/19) */}
      {hud.over && (() => {
        const o = hud.over, won = o.won, rows = o.stages || [], st = Math.max(0, Math.min(4, o.st ?? 0));
        const all = [...rows.map((r) => ({ t: r.t, taken: r.taken, acc: r.acc, weak: r.weak })), ...(o.cur ? [{ t: o.cur.t, taken: o.cur.taken, acc: o.cur.shots ? o.cur.hits / o.cur.shots : 0, weak: o.cur.hits ? o.cur.weak / o.cur.hits : 0 }] : [])];
        const sum = (k) => all.reduce((a, r) => a + (r[k] || 0), 0), avg = (k) => (all.length ? sum(k) / all.length : 0);
        const per = rows.length ? rows.reduce((a, r) => a + r.sc, 0) / rows.length : 0, grade = !rows.length ? "-" : per >= 2600 ? "S" : per >= 2100 ? "A" : per >= 1600 ? "B" : "C";
        const gcol = (gr) => (gr === "S" ? SP.amber : gr === "A" ? C.cyL : "#fff");
        const head = won ? SP.amber : C.red, f0 = Math.max(1, o.from || 1);
        return (
          <div style={{ position: "absolute", inset: 0, background: "rgba(4,4,12,.9)", display: "flex", alignItems: "center", justifyContent: "center", padding: phone ? 14 : 24, cursor: "default", textShadow: ink }}>
            <style>{"@keyframes bossResIn{0%{opacity:0;transform:translateY(14px)}100%{opacity:1;transform:none}}@keyframes bossResBand{0%{transform:scaleX(0)}100%{transform:scaleX(1)}}"}</style>
            <div style={{ width: "100%", maxWidth: phone ? 640 : 780, display: "flex", flexDirection: "column", alignItems: "center", gap: phone ? 12 : 20 }}>
              {/* 띠 — 금 빗금(격추는 붉은) + 작은 글자 + 큰 제목 */}
              <div style={{ position: "relative", width: "100%", padding: phone ? "10px 0" : "22px 0", textAlign: "center", background: "rgba(5,4,12,.85)", borderTop: `1px solid ${head}66`, borderBottom: `1px solid ${head}66`, animation: "bossResBand .35s ease-out both" }}>
                {[0, 1].map((i) => <div key={i} style={{ position: "absolute", left: "50%", transform: "translateX(-50%)", width: "92%", height: 8, [i ? "bottom" : "top"]: -9, background: `repeating-linear-gradient(-45deg, ${head} 0 8px, #05040c 8px 16px)` }} />)}
                <p style={{ fontSize: phone ? 11 : 13, fontWeight: 900, color: head, letterSpacing: ".4em" }}>{won ? "격파" : "격추"}</p>
                <p style={{ marginTop: phone ? 6 : 8, fontSize: phone ? 24 : 38, fontWeight: 900, color: "#fff", lineHeight: 1.15 }}>{won ? "지평선의 문이 열렸다" : `「${BOSS_STAGES[st].name}」에서 격추`}</p>
                {!won && o.by && <p style={{ marginTop: phone ? 6 : 8, fontSize: phone ? 12 : 14, fontWeight: 800, color: C.red }}>마지막 피해 {o.by.name} -{o.by.v}</p>}
              </div>
              {/* 다섯 단계 길 */}
              <div style={{ width: "100%", display: "grid", gridTemplateColumns: "repeat(5, 1fr)", position: "relative", animation: "bossResIn .4s .1s ease-out both" }}>
                <i style={{ position: "absolute", left: "10%", right: "10%", top: phone ? 15 : 19, height: 2, background: "rgba(201,195,255,.25)" }} />
                {BOSS_STAGES.map((sg, i) => {
                  const r = rows[i - (f0 - 1)], dead = !won && i === st, skip = i < f0 - 1, z = phone ? 30 : 38;
                  const col = r ? gcol(r.grade) : dead ? C.red : "rgba(201,195,255,.35)";
                  return (
                    <div key={i} style={{ position: "relative", display: "flex", flexDirection: "column", alignItems: "center", gap: phone ? 6 : 8, opacity: skip ? 0.45 : 1 }}>
                      <div style={{ width: z, height: z, transform: "rotate(45deg)", background: r ? "rgba(255,195,90,.16)" : dead ? "rgba(255,106,138,.16)" : "#0a0a1a", boxShadow: `inset 0 0 0 2px ${col}`, display: "flex", alignItems: "center", justifyContent: "center" }}>
                        <span style={{ transform: "rotate(-45deg)", fontSize: phone ? 13 : 16, fontWeight: 900, color: col }}>{r ? r.grade : dead ? "✕" : i + 1}</span>
                      </div>
                      <span style={{ fontSize: phone ? 10 : 12, fontWeight: 900, color: r || dead ? "#fff" : SP.sub, textAlign: "center", lineHeight: 1.25, wordBreak: "keep-all" }}>{sg.name}</span>
                      <span style={{ fontSize: phone ? 10 : 12, fontWeight: 800, color: r ? SP.amber : dead ? C.red : "transparent", fontVariantNumeric: "tabular-nums" }}>{r ? "+" + r.sc.toLocaleString() : dead ? `남은 체력 ${Math.round((o.left || 0) * 100)}%` : "-"}</span>
                    </div>
                  );
                })}
              </div>
              {/* 전체 기록 + 총점 */}
              <div style={{ width: "100%", display: "flex", alignItems: "stretch", gap: phone ? 8 : 12, animation: "bossResIn .4s .2s ease-out both" }}>
                <div style={{ flex: 1, display: "grid", gridTemplateColumns: "repeat(4, 1fr)", gap: 1, background: "rgba(127,233,255,.18)", clipPath: cutPoly(10) }}>
                  {[["걸린 시간", mmss(sum("t"))], ["명중", Math.round(avg("acc") * 100) + "%"], ["약점", Math.round(avg("weak") * 100) + "%"], ["받은 피해", Math.round(sum("taken"))]].map(([l, v]) => (
                    <div key={l} style={{ background: "rgba(8,10,30,.94)", padding: phone ? "10px 4px" : "14px 6px", textAlign: "center" }}>
                      <p style={{ fontSize: phone ? 10 : 12, fontWeight: 800, color: SP.sub }}>{l}</p>
                      <p style={{ marginTop: 4, fontSize: phone ? 16 : 22, fontWeight: 900, color: "#fff", fontVariantNumeric: "tabular-nums" }}>{v}</p>
                    </div>
                  ))}
                </div>
                <div style={{ display: "flex", alignItems: "center", justifyContent: "center", gap: phone ? 12 : 16, padding: phone ? "0 16px" : "0 22px", background: "rgba(8,10,30,.94)", clipPath: cutPoly(10), boxShadow: "inset 0 0 0 1px rgba(255,195,90,.35)" }}>
                  <span style={{ fontSize: phone ? 44 : 60, fontWeight: 900, lineHeight: 1, color: gcol(grade) }}>{grade}</span>
                  <div>
                    <p style={{ fontSize: phone ? 10 : 12, fontWeight: 800, color: SP.sub }}>점수</p>
                    <p style={{ fontSize: phone ? 24 : 30, fontWeight: 900, color: SP.amber, fontVariantNumeric: "tabular-nums", lineHeight: 1.1 }}>{(o.score || 0).toLocaleString()}</p>
                  </div>
                </div>
              </div>
              {o.result?.error && <p style={{ color: C.red, fontSize: 13, fontWeight: 800 }}>{o.result.error}</p>}
              <div style={{ display: "flex", gap: 10, animation: "bossResIn .4s .35s ease-out both" }}>
                {!won && !o.result?.error && <button type="button" onClick={() => onClose?.(o, { retry: true })} style={{ height: phone ? 44 : 50, width: phone ? 150 : 190, clipPath: cutPoly(10), background: SP.hi, border: 0, color: "#06101e", fontSize: 16, fontWeight: 900, cursor: "pointer" }}>다시 도전</button>}
                <button type="button" onClick={() => { if (won && !o.result?.error) { sfx.ultSeg(1); playEnding(o.result?.ending, o); } else onClose?.(o); }} style={won ? { height: phone ? 44 : 50, width: 190, clipPath: cutPoly(10), background: SP.hi, border: 0, color: "#06101e", fontSize: 16, fontWeight: 900, cursor: "pointer" } : { height: phone ? 44 : 50, width: phone ? 120 : 150, clipPath: cutPoly(10), background: "rgba(127,233,255,.16)", border: 0, color: "#e6efff", fontSize: 15, fontWeight: 900, cursor: "pointer" }}>{won ? "계속" : "나가기"}</button>
              </div>
            </div>
          </div>
        );
      })()}
      {!art && <p style={{ position: "absolute", inset: 0, display: "flex", alignItems: "center", justifyContent: "center", color: SP.sub, fontWeight: 800 }}>불러오는 중</p>}
    </div>
  );
  // 폰 — 항해 창 밖(화면 전체)에 띄움: 돌리는 동안 창 크기가 바뀌어도 그대로
  return phone ? createPortal(<div ref={outRef} style={{ position: "fixed", inset: 0, zIndex: 9990, background: "#05040c", overflow: "hidden", touchAction: "none" }}>{tree}</div>, document.body) : tree;
}
