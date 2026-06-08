import { NextResponse } from "next/server";
import { readSession } from "@/lib/auth0/session";
import {
  markMockStravaConnected,
  isMockStravaConnected,
} from "@/lib/store/mock-strava";

/**
 * POST /api/demo/mock-strava-connect
 *
 * Demo-only endpoint that flips the current user to "mock-connected" with
 * Strava. Used by the inline mocked OAuth card when the real Auth0
 * Management API is unreachable. Mirrors the shape of the real Strava
 * callback so the engine's recommendation flow can resume identically.
 */
export async function POST() {
  const session = await readSession();
  if (!session) {
    return NextResponse.json(
      { error: "unauthenticated" },
      { status: 401 }
    );
  }

  markMockStravaConnected(session.sub);

  return NextResponse.json(
    {
      status: "connected",
      mock: true,
      sub: session.sub,
    },
    { status: 200 }
  );
}

/**
 * GET /api/demo/mock-strava-connect
 *
 * Status check. Returns whether the current user has been flagged as
 * mock-connected. Useful for client side state recovery.
 */
export async function GET() {
  const session = await readSession();
  if (!session) {
    return NextResponse.json({ connected: false }, { status: 200 });
  }
  return NextResponse.json(
    { connected: isMockStravaConnected(session.sub), mock: true },
    { status: 200 }
  );
}
