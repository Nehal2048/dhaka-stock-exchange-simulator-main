import { NextRequest, NextResponse } from "next/server";
import { guestSessionCookie, privateResponseHeaders, verifyGuestSession } from "@/lib/guest-session-server";

function isSameOrigin(request: NextRequest) {
  const origin = request.headers.get("origin");
  if (!origin) return false;
  try {
    return new URL(origin).host === request.headers.get("host") &&
      new URL(origin).protocol === request.nextUrl.protocol;
  } catch {
    return false;
  }
}

function reply(status: number) {
  return new NextResponse(null, { status, headers: privateResponseHeaders });
}

export async function PUT(request: NextRequest) {
  if (!isSameOrigin(request)) return reply(403);
  const token = /^Bearer ([^\s]+)$/i.exec(request.headers.get("authorization") ?? "")?.[1];
  if (!token) return reply(401);
  const status = await verifyGuestSession(token);
  if (status !== 200) return reply(status === 401 || status === 403 ? status : 503);

  const response = reply(204);
  response.cookies.set(guestSessionCookie, token, {
    httpOnly: true,
    secure: request.nextUrl.protocol === "https:",
    sameSite: "lax",
    path: "/",
    maxAge: 86_400,
  });
  return response;
}

export function DELETE(request: NextRequest) {
  if (!isSameOrigin(request)) return reply(403);
  const response = reply(204);
  response.cookies.set(guestSessionCookie, "", {
    httpOnly: true,
    secure: request.nextUrl.protocol === "https:",
    sameSite: "lax",
    path: "/",
    maxAge: 0,
  });
  return response;
}
