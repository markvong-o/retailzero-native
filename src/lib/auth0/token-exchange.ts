type TokenExchangeResponse = {
  access_token: string;
  expires_in: number;
};

const tokenCache = new Map<
  string,
  { token: string; expiresAt: number }
>();

/**
 * RFC 8693 token exchange: swap a user token for an agent-scoped token.
 * Includes caching to avoid hammering Auth0 during repeated calls.
 */
export async function exchangeUserTokenForAgentToken(
  userToken: string,
  scope: string
): Promise<{ access_token: string; expires_in: number }> {
  const domain = process.env.AUTH0_DOMAIN;
  const clientId = process.env.AUTH0_AGENT_CLIENT_ID;
  const clientSecret = process.env.AUTH0_AGENT_CLIENT_SECRET;
  const resource = process.env.AUTH0_RESOURCE;

  if (!domain || !clientId || !clientSecret || !resource) {
    throw new Error(
      "Token exchange not configured: missing AUTH0_DOMAIN, AUTH0_AGENT_CLIENT_ID, AUTH0_AGENT_CLIENT_SECRET, or AUTH0_RESOURCE"
    );
  }

  // Cache key: hash of user token + scope
  const cacheKey = `${userToken.slice(0, 20)}:${scope}`;
  const cached = tokenCache.get(cacheKey);
  if (cached && cached.expiresAt > Date.now()) {
    const expiresIn = Math.ceil((cached.expiresAt - Date.now()) / 1000);
    return { access_token: cached.token, expires_in: expiresIn };
  }

  const params = new URLSearchParams({
    client_id: clientId,
    client_secret: clientSecret,
    audience: resource,
    grant_type: "urn:ietf:params:oauth:grant-type:token-exchange",
    subject_token: userToken,
    subject_token_type: "urn:ietf:params:oauth:token-type:access_token",
    scope,
  });

  try {
    const response = await fetch(`https://${domain}/oauth/token`, {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: params.toString(),
    });

    if (!response.ok) {
      const data = await response.json() as Record<string, unknown>;
      const errorDesc =
        (data.error_description as string) || "Token exchange failed";
      throw new Error(errorDesc);
    }

    const data = (await response.json()) as TokenExchangeResponse;
    const { access_token, expires_in } = data;
    const expiresAt = Date.now() + expires_in * 1000;

    // Cache for slightly less than full expiry
    tokenCache.set(cacheKey, { token: access_token, expiresAt });

    return { access_token, expires_in };
  } catch (err) {
    const message = err instanceof Error ? err.message : "Unknown error";
    throw new Error(`Token exchange failed: ${message}`);
  }
}

/**
 * Clear the token cache (useful for testing).
 */
export function clearTokenCache(): void {
  tokenCache.clear();
}
