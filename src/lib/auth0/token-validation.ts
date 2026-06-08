import { jwtVerify, createRemoteJWKSet } from "jose";

type TokenClaims = {
  sub: string;
  scope?: string;
  aud?: string | string[];
};

const jwksCache = new Map<
  string,
  { jwks: ReturnType<typeof createRemoteJWKSet>; cached: number }
>();
const JWKS_CACHE_TTL = 60_000; // 1 minute

/**
 * Get or create a JWKS remote set for the given Auth0 domain.
 * Caches the JWKS endpoint to avoid repeated network calls.
 */
function getJWKSForDomain(domain: string) {
  const cached = jwksCache.get(domain);
  if (cached && Date.now() - cached.cached < JWKS_CACHE_TTL) {
    return cached.jwks;
  }

  const jwks = createRemoteJWKSet(
    new URL(`https://${domain}/.well-known/jwks.json`)
  );
  jwksCache.set(domain, { jwks, cached: Date.now() });
  return jwks;
}

/**
 * Validate a JWT token issued by Auth0's token exchange.
 * Verifies the signature and extracts claims.
 */
export async function validateAgentToken(
  token: string
): Promise<{ sub: string; scope: string[] }> {
  const domain = process.env.AUTH0_DOMAIN;
  if (!domain) {
    throw new Error("AUTH0_DOMAIN not configured");
  }

  try {
    const jwks = getJWKSForDomain(domain);
    const { payload } = await jwtVerify(token, jwks);

    const claims = payload as TokenClaims;
    if (!claims.sub) {
      throw new Error("Token missing 'sub' claim");
    }

    const scope = (claims.scope ?? "").split(" ").filter(Boolean);

    return {
      sub: claims.sub,
      scope,
    };
  } catch (err) {
    const message = err instanceof Error ? err.message : "Unknown error";
    throw new Error(`Token validation failed: ${message}`);
  }
}

/**
 * Clear the JWKS cache (useful for testing).
 */
export function clearJWKSCache(): void {
  jwksCache.clear();
}
