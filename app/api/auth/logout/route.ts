import { NextResponse } from "next/server";
import { SESSION_COOKIE, sessionCookieOptions } from "@/lib/auth";

export async function POST(request: Request) {
  const response = NextResponse.redirect(new URL("/logga-in", request.url), 303);
  response.cookies.set(SESSION_COOKIE, "", { ...sessionCookieOptions(request.url), maxAge: 0 });
  return response;
}
