import { NextRequest, NextResponse } from "next/server";
import { guestSessionCookie, privateResponseHeaders, verifyGuestSession } from "./lib/guest-session-server";

export async function proxy(request: NextRequest) {
  const token = request.cookies.get(guestSessionCookie)?.value;
  const response = request.nextUrl.pathname !== "/dashboard" && token && (await verifyGuestSession(token)) === 200
    ? NextResponse.redirect(new URL("/dashboard", request.url))
    : NextResponse.next();
  response.headers.set("Cache-Control", privateResponseHeaders["Cache-Control"]);
  response.headers.append("Vary", "Cookie");
  return response;
}

export const config = { matcher: ["/", "/login", "/signup", "/dashboard"] };
