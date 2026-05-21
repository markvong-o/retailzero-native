import { NextResponse } from "next/server";
import { readSession } from "@/lib/auth0/session";

export async function GET() {
  const s = await readSession();
  if (!s) return NextResponse.json({ authenticated: false });
  return NextResponse.json({ authenticated: true, user: s });
}
