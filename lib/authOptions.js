import DiscordProvider from "next-auth/providers/discord";
import CredentialsProvider from "next-auth/providers/credentials";
import { connectToDatabase } from "@/lib/mongodb";
import BotSetting from "@/models/BotSetting";
import { fetchGuildMember } from "@/lib/discordMember";
import { isBoosterMember } from "@/lib/booster";

// 📌 서포터즈 역할 ID — 환경변수가 있으면 그것, 없으면 관리자가 /admin/bot 역할 탭에서 지정한 값.
//    다른 역할과 달리 관리자가 사이트에서 바꿀 수 있어야 하므로 DB 를 본다.
//    조회에 실패하면 빈 문자열 → 서포터즈 아님으로 떨어진다 (10분 뒤 재확인).
async function resolveSupporterRoleId() {
  if (process.env.DISCORD_SUPPORTER_ROLE_ID) return process.env.DISCORD_SUPPORTER_ROLE_ID;
  try {
    await connectToDatabase();
    const doc = await BotSetting.findOne({ key: "main" }, { supporterRoleId: 1 }).lean();
    return doc?.supporterRoleId || "";
  } catch (e) {
    console.error("서포터즈 역할 ID 조회 실패:", e);
    return "";
  }
}

// 📌 로컬 확인용 로그인 — .env.local의 DEV_LOGIN=1 일 때만 켜진다.
//    .env* 는 커밋되지 않으므로 배포 환경에는 이 제공자가 아예 존재하지 않는다.
//    (디스코드 계정 없이 로그인 상태를 만들어, 로그인이 필요한 화면을 직접 열어보기 위한 용도)
//    환경 변수를 통째로 배포에 붙여넣는 실수에 대비해 주소가 로컬일 때만 켠다 (아무 이름으로나 로그인되므로)
const isLocalAuthUrl = /^https?:\/\/(localhost|127\.0\.0\.1|\[::1\])(:\d+)?(\/|$)/i.test(process.env.NEXTAUTH_URL || "");
const devLoginProvider =
  process.env.DEV_LOGIN === "1" && isLocalAuthUrl && !process.env.VERCEL
    ? [
        CredentialsProvider({
          id: "devlogin",
          name: "로컬 확인용 로그인",
          credentials: {
            name: { label: "닉네임", type: "text" },
            id: { label: "디스코드 ID", type: "text" },
          },
          async authorize(credentials) {
            return {
              id: credentials?.id || process.env.DEV_LOGIN_ID || "",
              name: credentials?.name || process.env.DEV_LOGIN_NAME || "",
              image: "",
            };
          },
        }),
      ]
    : [];

// 📌 NextAuth 설정을 공유 모듈로 분리 — 두 벌이다(맨 아래 authOptions 설명 참고)
//  - authRouteOptions: /api/auth/* 전용([...nextauth]/route.js). 로그인 · 세션 읽기 · 세션 갱신이 여기로 오고, 쿠키를 새로 쓸 수 있는 곳도 여기뿐이다
//  - authOptions: 그 밖의 서버 코드 getServerSession(authOptions)
export const authRouteOptions = {
  providers: [
    DiscordProvider({
      clientId: process.env.DISCORD_CLIENT_ID,
      clientSecret: process.env.DISCORD_CLIENT_SECRET,
      authorization: "https://discord.com/api/oauth2/authorize?scope=identify+guilds",
      // 📌 2026-10-09 23:47 무렵부터 디스코드가 로그인 복귀 주소에 iss=https://discord.com 을 붙인다(RFC 9207).
      //    openid-client 는 iss 가 오면 제공자 issuer 와 맞춰 보는데, 비어 있으면 "issuer must be configured on the issuer" 로
      //    모든 로그인이 OAuthCallback 오류가 됐다. 값은 https://discord.com/.well-known/openid-configuration 의 issuer
      issuer: "https://discord.com",
    }),
    ...devLoginProvider,
  ],
  // 📌 로그인 화면 · 오류 화면을 사이트 첫 화면으로 돌린다 — 기본값이면 취소 · 실패 때 next-auth 의 영어 화면(/api/auth/signin · error)이 떴다.
  //    "/" 에 ?error=코드(&callbackUrl=보던 주소)로 떨어지면 전역 레이아웃(app/ClientLayout.tsx)이 한국어 토스트를 띄우고 보던 주소로 돌려보낸다.
  //    (디스코드에서 취소 → Callback, 상태 확인 · 토큰 교환 실패 → OAuthCallback, 로그인 거부 → AccessDenied)
  pages: {
    signIn: "/",
    error: "/",
  },
  callbacks: {
    async jwt({ token, profile, user, account, trigger, session }) {
      // 로컬 확인용 로그인은 profile이 없으므로 user에서 ID를 받아둔다
      if (user?.id && !token.id) token.id = user.id;
      // 로컬 확인용 로그인은 입력한 이름을 지킨다 — 아래 역할 재확인이 그 ID 의 실제 사용자명으로 덮지 않게
      if (account?.provider === "devlogin") token.devLogin = true;

      // 📌 클라이언트에서 인증 업데이트 시 토큰에도 반영 — 확인 전 임시값이다. 아래 역할 확인이 실패하면 버리고 서버가 마지막으로 확인한 값으로 되돌린다
      //    (2026-10-04 — ARCTIC 구매 서버 검사가 isVerified 를 믿으므로, 클라이언트가 보낸 값이 확인 없이 남으면 안 된다)
      const confirmed = { isVerified: token.isVerified, hasScrimRole: token.hasScrimRole, isBooster: token.isBooster };
      if (trigger === "update" && session) {
        if (session.isVerified !== undefined) token.isVerified = session.isVerified;
        if (session.hasScrimRole !== undefined) token.hasScrimRole = session.hasScrimRole;
        if (session.isBooster !== undefined) token.isBooster = session.isBooster;
      }

      // 📌 인증/내전/부스터 역할 확인 — 최초 로그인 때, 그리고 10분마다 다시 본다
      //    (로그인 이후에 부스트를 시작해도 다시 로그인하지 않고 뱃지가 붙도록)
      const ROLE_TTL = 10 * 60 * 1000;
      const userId = profile?.id || token.id;
      const stale = !token.rolesCheckedAt || Date.now() - token.rolesCheckedAt > ROLE_TTL;

      // 세션 갱신(update — 인증·내전 권한을 받은 직후)도 곧바로 다시 본다. 클라이언트가 보낸 값은 확인 전 임시값이다
      const refresh = trigger === "update";

      if (userId && (profile || stale || refresh)) {
        token.id = userId;
        token.rolesCheckedAt = Date.now();
        try {
          const GUILD_ID = process.env.DISCORD_GUILD_ID;
          const AUTH_ROLE = process.env.DISCORD_AUTH_ROLE_ID;
          const SCRIM_ROLE = process.env.DISCORD_SCRIM_ROLE_ID;
          const BOOSTER_ROLE = process.env.DISCORD_BOOSTER_ROLE_ID;

          // 📌 멤버 조회는 인벤토리 · 내 XP 와 같은 캐시(lib/discordMember.js)를 쓴다 — API 요청마다 세션 확인이 겹쳐
          //    같은 조회가 한꺼번에 몰리면 디스코드가 429 로 막았다. 실패하면 마지막으로 받은 값(30분 이내)을 쓴다
          //    로그인 · 세션 갱신 때는 캐시를 건너뛴다 — 다른 인스턴스에 남은 지급 전 역할로 덮지 않게
          const r = await fetchGuildMember(userId, { fresh: !!profile || refresh });

          if (r.status === "ok" && !r.stale) {
            const memberData = r.member;
            token.isGuildMember = true; // 서버 입장 상태
            // 📌 이름도 여기서 갱신한다 — 디스코드에서 사용자명을 바꾼 유저가 재로그인 전까지 옛 이름으로 남았다(표시 · 관리자 판정).
            //    내 문의 · 지원서 · 알림은 ID 로 찾으므로 이름이 바뀌어도 그대로 보인다
            const uname = memberData.user?.username;
            if (uname && !token.devLogin) token.name = uname;
            // 📌 화면에 보이는 내 이름 = 서버 별명(2026-11-01 운영자 "페이지마다 닉네임 표기 다른 것 좀 통일해 · 서버 별명으로") — 봇 UserXp.displayName 과 같은 차례
            //    (서버 별명 → 디스코드 표시 이름 → 계정 이름). name 은 계정 이름 그대로 둔다(관리자 판정 · 조회가 쓴다)
            const nick = memberData.nick || memberData.user?.global_name || uname;
            if (nick && !token.devLogin) token.displayName = nick;
            // 📌 프로필 사진도 여기서 함께 갱신한다. 로그인 때 받은 사진 URL 은 아바타 해시가 박혀 있어
            //    유저가 디스코드에서 사진을 바꾸면 404 가 나고 화면에 빈 원만 남는다(재로그인 전까지).
            //    서버 전용 프로필 사진이 있으면 그것을, 없으면 계정 사진을, 그것도 없으면 기본 아바타를 쓴다.
            try {
              const ga = memberData.avatar;
              const ua = memberData.user?.avatar;
              token.picture = ga
                ? `https://cdn.discordapp.com/guilds/${GUILD_ID}/users/${userId}/avatars/${ga}.png?size=128`
                : ua
                ? `https://cdn.discordapp.com/avatars/${userId}/${ua}.png?size=128`
                : `https://cdn.discordapp.com/embed/avatars/${Number((BigInt(userId) >> 22n) % 6n)}.png`;
            } catch {}
            const roles = Array.isArray(memberData.roles) ? memberData.roles : [];
            token.isVerified = roles.includes(AUTH_ROLE);
            // 환경변수에 스크림 역할이 정의되어 있을 때만 검사
            token.hasScrimRole = SCRIM_ROLE ? roles.includes(SCRIM_ROLE) : false;
            // 부스터 확인 — 역할 ID(환경변수)와 디스코드가 직접 알려주는 부스트 시작일 중 하나만 있어도 부스터로 본다
            //   (배포 환경에 DISCORD_BOOSTER_ROLE_ID가 없어도 premium_since로 잡힌다)
            //   2026-10-24 판정은 공용 블록 하나(lib/booster.js ↔ bot/src/booster.js) — 시즌 패스 · 부스터 혜택 아이템과 같은 규칙
            token.isBooster = isBoosterMember(memberData, BOOSTER_ROLE || "");
            // 서포터즈 — 역할 ID 가 비어 있으면(미지정) 아무도 서포터즈가 아니다
            const SUPPORTER_ROLE = await resolveSupporterRoleId();
            token.isSupporter = SUPPORTER_ROLE ? roles.includes(SUPPORTER_ROLE) : false;
          } else if (r.status === "absent" && !r.stale) {
            // 📌 404 만이 "정말로 서버에 없는 유저"다
            token.isGuildMember = false;
            token.isVerified = false;
            token.hasScrimRole = false;
            token.isBooster = false;
            token.isSupporter = false;
          } else {
            // 📌 401·403·429(레이트리밋)·5xx 는 디스코드 쪽 사정이다.
            //    멀쩡히 서버에 있는 사람을 '미입장'으로 떨어뜨리면 안 된다 —
            //    이전 상태를 그대로 두고, 다음 요청 때 곧바로 다시 확인한다.
            console.error("길드 멤버 조회 실패 — 이전 상태 유지 후 재시도");
            if (refresh) Object.assign(token, confirmed); // 확인 못 한 클라이언트 임시값은 남기지 않는다
            token.rolesCheckedAt = Date.now() - ROLE_TTL + 60 * 1000; // 1분 뒤 재확인
          }
        } catch (e) {
          console.error("역할 확인 에러:", e);
          // 통신 자체가 실패한 경우 — 기존 상태를 유지하고 곧 다시 확인한다.
          // 최초 로그인이라 기존 상태가 없더라도 '미입장'으로 단정하지 않는다
          // (isGuildMember 를 false 로 박으면 입장 안내 화면이 잘못 뜬다).
          token.rolesCheckedAt = Date.now() - ROLE_TTL + 60 * 1000;
          if (refresh) Object.assign(token, confirmed); // 확인 못 한 클라이언트 임시값은 남기지 않는다
          if (profile) {
            token.isVerified = false;
            token.hasScrimRole = false;
            token.isBooster = false;
            token.isSupporter = false;
          }
        }
      }
      return token;
    },
    async session({ session, token }) {
      if (session.user) {
        session.user.id = token.id;
        session.user.isGuildMember = token.isGuildMember; // 서버 입장 여부
        session.user.isVerified = token.isVerified; // 기본 인증 상태
        session.user.hasScrimRole = token.hasScrimRole; // 내전 권한 상태
        session.user.isBooster = token.isBooster; // 부스터 상태
        if (token.picture) session.user.image = token.picture; // 갱신된 프로필 사진 (위 jwt 콜백 참고)
        session.user.isSupporter = !!token.isSupporter; // 서포터즈 역할 보유
        session.user.displayName = token.displayName || session.user.name || ""; // 화면에 보이는 이름(서버 별명) — lib/nick.js nickOf
      }
      return session;
    }
  },
};

// 📌 일반 API · 서버 화면용(getServerSession(authOptions)) — 쿠키 값을 읽기만 하고 디스코드에 묻지 않는다(2026-11-05 운영자 승인).
//    App Router 의 getServerSession 은 쿠키를 쓰지 못해(next-auth/next setCookie 가 빈 함수) 위 jwt 콜백이 갱신한 확인 시각이 저장되지 않았다.
//    그래서 10분 넘게 열어 둔 탭은 API 요청마다 멤버 조회를 불렀고, 멤버 조회 제한(1초 5번)에 걸려 429 가 났다.
//    역할 확인은 /api/auth/session(페이지 열 때 · 탭에 돌아올 때 · 세션 갱신)에서 한다. 구매처럼 지금 값이 필요한 곳은 isVerifiedNow
export const authOptions = {
  ...authRouteOptions,
  callbacks: { ...authRouteOptions.callbacks, jwt: ({ token }) => token },
};

// 📌 구매 · 결제 인증 검사 — 쿠키 값은 탭을 떠나지 않으면 묵으므로 디스코드에 직접 묻는다(받아 둔 값을 건너뛴다. 인증 직후 산 사람을 지급 전 역할로 막지 않게).
//    확인하지 못하면(429 · 장애) 쿠키 값을 쓴다 — 디스코드 사정으로 멀쩡한 회원의 구매를 막지 않는다(위 jwt 콜백의 "이전 상태 유지"와 같다)
export async function isVerifiedNow(session) {
  const userId = session?.user?.id;
  if (!userId) return false;
  const r = await fetchGuildMember(userId, { fresh: true }).catch(() => null);
  if (r?.status === "ok" && !r.stale) {
    const roles = Array.isArray(r.member?.roles) ? r.member.roles : [];
    return roles.includes(process.env.DISCORD_AUTH_ROLE_ID);
  }
  if (r?.status === "absent" && !r.stale) return false;
  return session.user.isVerified === true;
}
