import NextAuth from "next-auth";
import { authRouteOptions } from "@/lib/authOptions";

// 📌 역할 재확인(jwt 콜백)은 여기서만 돈다 — 쿠키를 새로 쓸 수 있는 곳이 여기뿐이다(lib/authOptions.js 맨 아래)
const handler = NextAuth(authRouteOptions);

export { handler as GET, handler as POST };
