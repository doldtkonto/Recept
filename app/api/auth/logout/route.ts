import { NextResponse } from "next/server";
import { SESSION_COOKIE, sessionCookieOptions } from "@/lib/auth";

export async function POST(request: Request) {
  const response = NextResponse.redirect(new URL("/logga-in", request.url), 303);
  response.cookies.set(SESSION_COOKIE, "", { ...sessionCookieOptions(), maxAge: 0 });
  // Töm webbläsarens cache och lagring för kokboken (t.ex. cachade receptbilder).
  // Inte "cookies": det skulle logga ut från alla sajter på skyddas.se.
  response.headers.set("Clear-Site-Data", '"cache", "storage"');
  return response;
}
