import { NextResponse } from "next/server";
import { publicView, readSession } from "@/lib/auth0/session";

export async function GET() {
  const s = await readSession();
  if (!s) return NextResponse.json({ authenticated: false });
  // Strip access_token before crossing the network boundary back to the browser.
  return NextResponse.json({ authenticated: true, user: publicView(s) });
}
