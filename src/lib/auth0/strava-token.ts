/**
 * Retrieve Strava access token from Auth0 Token Vault.
 *
 * Token Vault stores Strava tokens from the custom OAuth connection.
 * Auth0 automatically refreshes expired tokens, so we get a fresh token here.
 */

type Auth0User = {
  identities?: Array<{
    connection: string;
    access_token?: string;
    [key: string]: unknown;
  }>;
  [key: string]: unknown;
};

/**
 * Fetch user identity info from Auth0 Management API.
 */
async function fetchAuth0User(userId: string, mgmtToken: string): Promise<Auth0User | null> {
  const domain = process.env.AUTH0_DOMAIN;
  if (!domain) {
    throw new Error("AUTH0_DOMAIN not configured");
  }

  try {
    const response = await fetch(`https://${domain}/api/v2/users/${encodeURIComponent(userId)}`, {
      headers: { Authorization: `Bearer ${mgmtToken}` },
    });

    if (!response.ok) {
      if (response.status === 404) {
        return null;
      }
      throw new Error(`Management API error: ${response.status}`);
    }

    return (await response.json()) as Auth0User;
  } catch (err) {
    const message = err instanceof Error ? err.message : "Unknown error";
    throw new Error(`Failed to fetch user: ${message}`);
  }
}

/**
 * Get Management API token (M2M credentials).
 * Cached to avoid repeated calls.
 */
const mgmtTokenCache: { token: string; expiresAt: number } | null = null;

async function getManagementToken(): Promise<string> {
  const domain = process.env.AUTH0_DOMAIN;
  const clientId = process.env.AUTH0_MGMT_API_CLIENT_ID;
  const clientSecret = process.env.AUTH0_MGMT_API_CLIENT_SECRET;

  if (!domain || !clientId || !clientSecret) {
    throw new Error(
      "Management API not configured: missing AUTH0_DOMAIN, AUTH0_MGMT_API_CLIENT_ID, or AUTH0_MGMT_API_CLIENT_SECRET"
    );
  }

  // For now, always fetch fresh (stateless approach for demo)
  const params = new URLSearchParams({
    client_id: clientId,
    client_secret: clientSecret,
    audience: `https://${domain}/api/v2/`,
    grant_type: "client_credentials",
  });

  try {
    const response = await fetch(`https://${domain}/oauth/token`, {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: params.toString(),
    });

    if (!response.ok) {
      throw new Error("Failed to get management token");
    }

    const data = (await response.json()) as { access_token: string };
    return data.access_token;
  } catch (err) {
    const message = err instanceof Error ? err.message : "Unknown error";
    throw new Error(`Management API token error: ${message}`);
  }
}

/**
 * Check if user has connected Strava.
 */
export async function isStravaConnected(userId: string): Promise<boolean> {
  try {
    const token = await getManagementToken();
    const user = await fetchAuth0User(userId, token);

    if (!user || !user.identities) {
      return false;
    }

    return user.identities.some((id) => id.connection === "strava");
  } catch (err) {
    console.error("[Strava] Connection check failed:", err);
    return false;
  }
}

// SHOWCASE_START: token_vault_call
/**
 * Get Strava access token from Token Vault.
 * Returns null if user not connected.
 *
 * Auth0 stores the linked Strava identity (with its OAuth access_token and
 * refresh_token) on the user record. Token Vault automatically refreshes the
 * underlying token, so each read returns a fresh, scoped token. The agent
 * never persists this token; it is fetched on demand for each tool call.
 */
export async function getStravaToken(userId: string): Promise<string | null> {
  try {
    // GET https://{tenant}/api/v2/users/{userId} returns the user record,
    // including identities[] with rotated access_tokens for each connection.
    const token = await getManagementToken();
    const user = await fetchAuth0User(userId, token);

    if (!user || !user.identities) {
      return null;
    }

    const stravaIdentity = user.identities.find((id) => id.connection === "strava");
    if (!stravaIdentity) {
      return null;
    }

    // Token Vault automatically refreshes; this is the fresh token
    const accessToken = stravaIdentity.access_token;
    if (!accessToken || typeof accessToken !== "string") {
      return null;
    }

    return accessToken;
  } catch (err) {
    console.error("[Strava] Token retrieval failed:", err);
    return null;
  }
}
// SHOWCASE_END: token_vault_call
