import { NextResponse } from "next/server";
import { validateAgentToken } from "@/lib/auth0/token-validation";
import { getStravaToken, isStravaConnected } from "@/lib/auth0/strava-token";
import { getRecentActivities } from "@/lib/strava/client";

/**
 * GET /api/agent/strava-activities
 *
 * Backend API called by agent after exchanging token.
 * Fetches user's recent Strava activities via Token Vault.
 *
 * Headers:
 *   Authorization: Bearer <exchanged-token>
 *
 * Response (200):
 *   { activities: StravaActivity[] }
 *
 * Response (404):
 *   { error: "strava_not_connected" }
 */
export async function GET(req: Request) {
  try {
    // Extract authorization header
    const authHeader = req.headers.get("authorization");
    if (!authHeader?.startsWith("Bearer ")) {
      return NextResponse.json(
        { error: "missing_authorization" },
        { status: 401 }
      );
    }

    const token = authHeader.slice(7);

    // Validate and extract user ID from token
    let userId: string;
    try {
      const claims = await validateAgentToken(token);
      userId = claims.sub;
    } catch (err) {
      console.error("[strava-activities] Token validation failed:", err);
      return NextResponse.json(
        { error: "invalid_token" },
        { status: 401 }
      );
    }

    // Check if user has connected Strava
    const connected = await isStravaConnected(userId);
    if (!connected) {
      return NextResponse.json(
        { error: "strava_not_connected" },
        { status: 404 }
      );
    }

    // Get Strava token from Token Vault
    const stravaToken = await getStravaToken(userId);
    if (!stravaToken) {
      return NextResponse.json(
        { error: "strava_token_unavailable" },
        { status: 404 }
      );
    }

    // Fetch activities from Strava
    const activities = await getRecentActivities(stravaToken, 10);

    return NextResponse.json({ activities }, { status: 200 });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Unknown error";
    console.error("[strava-activities] Error:", message);
    return NextResponse.json(
      { error: "internal_server_error" },
      { status: 500 }
    );
  }
}
