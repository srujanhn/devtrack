import { NextResponse } from "next/server";
import { publicRoute } from "@/lib/api";
import { clearSession } from "@/lib/session";

export const POST = publicRoute(async () => {
  const response = NextResponse.json({ ok: true });
  clearSession(response);
  return response;
});
