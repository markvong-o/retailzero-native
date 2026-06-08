/**
 * Mock OAuth consent screen for linked account enrollment in DEMO_MODE.
 * Simulates the upstream IdP authorization flow by rendering a simple
 * consent page and postMessaging the authorization code back to the opener.
 */
import { NextResponse } from "next/server";

export async function GET(req: Request) {
  const { searchParams } = new URL(req.url);
  const connection = searchParams.get("connection") ?? "unknown";
  const auth_session = searchParams.get("auth_session") ?? "";

  if (!auth_session) {
    return new NextResponse("Missing auth_session parameter", { status: 400 });
  }

  const html = `
<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>Authorizing...</title>
  <style>
    * { margin: 0; padding: 0; box-sizing: border-box; }
    body {
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif;
      background: linear-gradient(135deg, #667eea 0%, #764ba2 100%);
      display: flex;
      align-items: center;
      justify-content: center;
      height: 100vh;
      padding: 20px;
    }
    .container {
      background: white;
      border-radius: 12px;
      box-shadow: 0 20px 60px rgba(0, 0, 0, 0.3);
      max-width: 420px;
      width: 100%;
      padding: 40px;
      text-align: center;
    }
    .logo {
      width: 48px;
      height: 48px;
      background: #667eea;
      border-radius: 8px;
      margin: 0 auto 20px;
      display: flex;
      align-items: center;
      justify-content: center;
      font-size: 24px;
      font-weight: bold;
      color: white;
    }
    h1 {
      font-size: 20px;
      color: #1a202c;
      margin-bottom: 12px;
    }
    p {
      font-size: 14px;
      color: #718096;
      line-height: 1.5;
      margin-bottom: 24px;
    }
    .spinner {
      display: inline-block;
      width: 20px;
      height: 20px;
      border: 3px solid #e2e8f0;
      border-radius: 50%;
      border-top-color: #667eea;
      animation: spin 0.8s linear infinite;
    }
    @keyframes spin {
      to { transform: rotate(360deg); }
    }
  </style>
</head>
<body>
  <div class="container">
    <div class="logo">✓</div>
    <h1>Authorizing ${connection}</h1>
    <p>Completing your authorization...</p>
    <div class="spinner"></div>
  </div>

  <script>
    (function() {
      // Simulate the OAuth redirect delay (800-1200 ms)
      const delay = 800 + Math.random() * 400;

      setTimeout(() => {
        // Post the authorization code back to the parent window
        const message = {
          kind: "rz_mock_account_link",
          auth_session: "${auth_session}",
          connection: "${connection}",
          code: "demo_code"
        };

        if (window.opener) {
          window.opener.postMessage(message, "*");
          window.close();
        } else {
          // Fallback: redirect if opened in main window
          window.location.href = "/me?connection=${connection}&code=demo_code&auth_session=${auth_session}";
        }
      }, delay);
    })();
  </script>
</body>
</html>
  `;

  return new NextResponse(html, {
    status: 200,
    headers: {
      "Content-Type": "text/html; charset=utf-8",
      "Cache-Control": "no-cache, no-store, must-revalidate",
    },
  });
}
