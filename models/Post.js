import mongoose from "mongoose";

const PostSchema = new mongoose.Schema({
  author: { type: String, required: true },
  category: { type: String, required: true },
  recruitSubCategory: { type: String, default: "staff" },
  title: { type: String, required: true },
  content: { type: String, default: "" },
  
  // 📌 공지사항 전용 데이터 항목 추가
  isImportant: { type: Boolean, default: false }, // 기존 데이터 호환용
  noticeTag: { type: String, default: "NONE" }, // "NONE", "필독", "중요"
  isPinned: { type: Boolean, default: false }, // 최상단 고정 여부
  
  eventTag: { type: String, default: "NONE" },
  bannerUrl: { type: String, default: "" },
  bannerInBody: { type: Boolean, default: true }, // 이벤트 글 보기 화면에 배너를 그릴지(목록 카드에는 늘 나온다) — 2026-10-25
  eventPeriod: { type: String, default: "" },

  // 📌 대회 전용 데이터 항목
  // ⚠️ tournamentType 은 남겨두되 새 글에서는 쓰지 않는다 — 대회 하나를 글 두 개로 쪼개던 원인.
  //    값이 없으면 아래 phase 를 이 값에서 유추한다 (모집→접수, 대진표→진행).
  tournamentType: { type: String, default: "모집" },
  // 📌 대회는 글 하나가 단계를 따라 진행된다: 접수 → 팀배정 → 연습 → 당일 → 종료
  tournamentPhase: { type: String, default: "" },
  tournamentTeamDay: { type: String, default: "" },  // 팀 배정일 (경매하는 날)
  tournamentEventDay: { type: String, default: "" }, // 대회 당일 (8강~결승을 하루에)
  tournamentAuctionId: { type: String, default: "" },// 팀을 만든 경매
  tournamentSchedule: {
    type: [{ label: String, start: String, end: String }], // 리그 상세 일정 (팀원 배정, 스크림, 본선 등)
    default: [],
  },
  tournamentGame: { type: String, default: "" },   // 영문 부제 (예: LEAGUE OF LEGENDS)
  tournamentPrize: { type: String, default: "" },  // 보상 및 상금
  tournamentDate: { type: String, default: "" },   // 리그 일정 텍스트
  tournamentStatus: { type: String, default: "예정됨" }, // 진행중 / 예정됨 / 종료됨
  tournamentLink: { type: String, default: "" },   // 참가 신청 링크
  tournamentBracket: { type: String, default: "" },// 대진표 텍스트 (라운드명: / A vs B > 승자)
  // 📌 대진표 공개 여부 — 연습 주간에 미리 짜두고 당일에 공개하는 흐름을 위해 둔다.
  //    대회 당일·종료 단계에서는 이 값과 무관하게 항상 공개된다 (lib/tournamentPhase.js).
  tournamentBracketPublic: { type: Boolean, default: false },
  // 📌 대회 참가 설문 (구글폼 형식) — 질문/선택지/필수 여부
  survey: {
    enabled: { type: Boolean, default: false },
    title: { type: String, default: "" },
    desc: { type: String, default: "" },
    closed: { type: Boolean, default: false },   // 접수 마감
    // 📌 개인정보 수집·이용 안내 + 동의 — 관리자가 대회마다 직접 작성한다.
    //    enabled면 설문 제출 전 반드시 동의해야 하며, 동의 내용은 응답에 그대로 보존된다.
    privacy: {
      enabled: { type: Boolean, default: false },
      title: { type: String, default: "" },
      body: { type: String, default: "" },          // 안내 본문 (줄바꿈 그대로 표시)
      confirmLabel: { type: String, default: "" },  // 체크박스 옆 동의 문구
    },
    questions: {
      type: [{
        qid: String,                              // 질문 고유 id
        type: { type: String, default: "short" }, // short(단답) / long(장문) / single(객관식) / multi(복수선택) / note(설명만)
        label: String,
        desc: { type: String, default: "" },      // 문항 부가 설명 (note 타입은 본문)
        required: { type: Boolean, default: false },
        options: { type: [String], default: [] }, // 객관식 선택지
        etc: { type: Boolean, default: false },   // '기타(직접 입력)' 허용
      }],
      default: [],
    },
  },
  tournamentWinner: { type: String, default: "" }, // 우승팀/우승자 (명예의 전당 표시용)
  tournamentWinnerId: { type: String, default: "" }, // 우승자 디스코드 사용자 ID (복사용)

  recruitRole: { type: String, default: "" },
  recruitIntro: { type: String, default: "" }, // 📌 구인 소개(2026-12-07) — 상세 맨 위 「소개」, 줄 그대로(글머리 기호 안 붙임)
  recruitPeriod: { type: String, default: "" },
  recruitTasks: { type: String, default: "" },
  recruitQual: { type: String, default: "" },
  recruitExtra: { type: String, default: "" },
  recruitBenefits: { type: String, default: "" }, // 📌 구인 활동 혜택(2026-12-07) — 상세 맨 끝 「활동 혜택」, 다른 칸처럼 글머리 기호
  publishAt: { type: Date, default: null }, // 📌 예약 발행 시각 (null이면 즉시 공개)
  // 📌 글 가리기 — 지우지 않고 목록·상세에서 감춘다. 관리자에게만 보인다.
  hidden: { type: Boolean, default: false },
  // 📌 옛 디스코드 공지 웹훅 표시 — 더 쓰지 않는다(옛 글에 남은 값). 지금은 대기열 models/NoticeAnnounce.js 를 봇이 보낸다
  noticeWebhookAt: { type: Date, default: null },
  createdAt: { type: Date, default: Date.now },
});

export default mongoose.models.Post || mongoose.model("Post", PostSchema);