/**
 * My Profile page.
 *
 * Server component. Reads the session cookie, instantiates a MyAccountClient
 * with the persisted access_token, and parallel-fetches every resource the
 * tabbed client component needs. Redirects to "/" if there is no session.
 *
 * Why server-side first: the My Account API is bearer-authenticated and the
 * access_token never crosses the network boundary back to the browser. The
 * server proxies every subsequent mutation through /api/me/*.
 */
import { redirect } from "next/navigation";
import { decodeJwt } from "jose";
import { readSession } from "@/lib/auth0/session";
import { MyAccountClient } from "@/lib/auth0/my-account";
import { MyProfileClient } from "./MyProfileClient";

export const dynamic = "force-dynamic";

export default async function MePage() {
  const session = await readSession();
  if (!session) redirect("/");

  const client = new MyAccountClient(session.access_token);

  // Decode the token claims so the page can show audience/scopes when a tab is
  // empty. Decode-only, never verified here: this is for diagnostics, the API
  // call itself is what validates the token upstream.
  let tokenClaims: Record<string, unknown> | null = null;
  try {
    tokenClaims = decodeJwt(session.access_token) as Record<string, unknown>;
  } catch {
    tokenClaims = null;
  }

  // Parallelize the four reads. Each captures both the parsed list and the
  // raw HTTP body so the UI can show what came back when an empty tab is
  // suspicious. A rejection means HTTP error (401/403/etc).
  const [methodsRes, factorsRes, accountsRes, connectionsRes] = await Promise.allSettled([
    client.listAuthenticationMethods(),
    client.listFactors(),
    client.listConnectedAccounts(),
    client.listAvailableConnections(),
  ]);

  return (
    <MyProfileClient
      profile={{
        sub: session.sub,
        email: session.email,
        name: session.name,
        picture: session.picture,
        method: session.method,
      }}
      diagnostics={{
        tokenAudience: extractAudience(tokenClaims),
        tokenScopes: extractScopes(tokenClaims),
        tokenIssuer: typeof tokenClaims?.iss === "string" ? (tokenClaims.iss as string) : undefined,
        tokenExpUnix: typeof tokenClaims?.exp === "number" ? (tokenClaims.exp as number) : undefined,
        atExp: session.at_exp,
      }}
      initial={{
        methods: methodsRes.status === "fulfilled" ? methodsRes.value.items : [],
        methodsRaw: methodsRes.status === "fulfilled" ? methodsRes.value.raw : null,
        methodsError: methodsRes.status === "rejected" ? errorDetail(methodsRes.reason) : undefined,
        factors: factorsRes.status === "fulfilled" ? factorsRes.value.items : [],
        factorsRaw: factorsRes.status === "fulfilled" ? factorsRes.value.raw : null,
        factorsError: factorsRes.status === "rejected" ? errorDetail(factorsRes.reason) : undefined,
        accounts: accountsRes.status === "fulfilled" ? accountsRes.value.items : [],
        accountsRaw: accountsRes.status === "fulfilled" ? accountsRes.value.raw : null,
        accountsError: accountsRes.status === "rejected" ? errorDetail(accountsRes.reason) : undefined,
        connections: connectionsRes.status === "fulfilled" ? connectionsRes.value.items : [],
        connectionsRaw: connectionsRes.status === "fulfilled" ? connectionsRes.value.raw : null,
        connectionsError: connectionsRes.status === "rejected" ? errorDetail(connectionsRes.reason) : undefined,
      }}
    />
  );
}

function extractAudience(claims: Record<string, unknown> | null): string[] {
  if (!claims) return [];
  const aud = claims.aud;
  if (typeof aud === "string") return [aud];
  if (Array.isArray(aud)) return aud.filter((x): x is string => typeof x === "string");
  return [];
}

function extractScopes(claims: Record<string, unknown> | null): string[] {
  if (!claims) return [];
  const scope = claims.scope;
  if (typeof scope === "string") return scope.split(/\s+/).filter(Boolean);
  if (Array.isArray(scope)) return scope.filter((x): x is string => typeof x === "string");
  return [];
}

function errorDetail(e: unknown): { message: string; status?: number; type?: string } {
  if (e && typeof e === "object") {
    const o = e as { detail?: string; title?: string; message?: string; status?: number; type?: string };
    return {
      message: o.detail ?? o.title ?? o.message ?? "Could not load this section",
      status: o.status,
      type: o.type,
    };
  }
  if (e instanceof Error) return { message: e.message };
  return { message: "Could not load this section" };
}
