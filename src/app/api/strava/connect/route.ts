import { NextResponse } from "next/server";
import { isStravaConnected } from "@/lib/auth0/strava-token";

/**
 * GET /api/strava/connect
 *
 * OAuth callback/initiation endpoint for Strava connection.
 * In this demo, assumes Strava is already configured as a custom OAuth connection
 * in Auth0, so we redirect to Auth0's login with connection=strava.
 *
 * Query params:
 *   action: "initiate" | "callback"
 *   code: OAuth code (from Strava callback)
 *   state: OAuth state
 */
export async function GET(req: Request) {
  const { searchParams } = new URL(req.url);
  const action = searchParams.get("action");

  if (action === "initiate") {
    // Redirect to Auth0 login with Strava connection
    const domain = process.env.AUTH0_DOMAIN;
    const clientId = process.env.AUTH0_CLIENT_ID;
    const redirectUri = `${new URL(req.url).origin}/api/strava/connect?action=callback`;

    if (!domain || !clientId) {
      return NextResponse.json(
        { error: "Not configured" },
        { status: 500 }
      );
    }

    const params = new URLSearchParams({
      client_id: clientId,
      redirect_uri: redirectUri,
      response_type: "code",
      scope: "openid profile email",
      connection: "strava",
      // This tells Auth0 to only authenticate with Strava (no fallback to other connections)
      login_hint: "strava-only",
    });

    const authUrl = `https://${domain}/authorize?${params.toString()}`;
    return NextResponse.redirect(authUrl);
  }

  if (action === "callback") {
    // Auth0 redirects here after user authorizes Strava
    // For demo, just confirm success and let parent window know
    const html = `
      <!DOCTYPE html>
      <html>
      <head>
        <title>Strava Connected</title>
      </head>
      <body>
        <p>Connection successful! You can close this window.</p>
        <script>
          window.opener.postMessage({ type: 'strava-connected' }, '*');
          window.close();
        </script>
      </body>
      </html>
    `;
    return new NextResponse(html, {
      headers: { "Content-Type": "text/html" },
    });
  }

  // GET without action: check connection status
  try {
    // For demo, we can't know the user ID from this endpoint without a session
    // So just return a generic endpoint info
    return NextResponse.json({
      message: "Strava connect endpoint ready",
      usage: "Use ?action=initiate to start OAuth flow",
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Unknown error";
    return NextResponse.json(
      { error: message },
      { status: 500 }
    );
  }
}
