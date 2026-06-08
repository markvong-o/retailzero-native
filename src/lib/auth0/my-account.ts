/**
 * Auth0 My Account API client (Early Access).
 *
 *   Base:        https://${AUTH0_DOMAIN}/me/v1/
 *   Audience:    https://${AUTH0_DOMAIN}/me/
 *   Auth:        Bearer (or DPoP) access_token minted at sign-in
 *
 * Errors come back as RFC 7807 problem documents:
 *   { type, status, title, detail, validation_errors? }
 *
 * The user-bound access_token persisted in the session cookie is used directly
 * here. There is no second exchange or service-to-service hop, so the My
 * Profile page renders with one round-trip per resource.
 */
import { AUTH0_DOMAIN, DEMO_MODE, auth0Url } from "./config";

const ME_BASE = "/me/v1";

// -------------------- Domain types --------------------
export type AuthMethodType =
  | "passkey"
  | "email"
  | "phone"
  | "totp"
  | "push-notification"
  | "recovery-code"
  | "webauthn-platform"
  | "webauthn-roaming";

export type AuthenticationMethod = {
  id: string;
  type: AuthMethodType;
  name?: string;
  identity_user_id?: string;
  usage?: "first-factor" | "second-factor" | "mfa" | string;
  confirmed?: boolean;
  created_at?: string;
  last_auth_at?: string;
  // Passkey-specific fields
  credential_device_type?: "single-device" | "multi-device" | string;
  credential_backed_up?: boolean;
  authenticator_attachment?: "platform" | "cross-platform";
  // Email/phone fields
  email?: string;
  phone_number?: string;
  // TOTP/push
  preferred_authentication_method?: string;
};

export type Factor = {
  type: string;
  enabled?: boolean;
};

export type ConnectedAccount = {
  id: string;
  connection: string;
  identity_user_id?: string;
  access_type?: "online" | "offline";
  scopes?: string[];
  created_at?: string;
  expires_at?: string;
};

export type ConnectionDescriptor = {
  name: string;
  strategy: string;
  display_name?: string;
  scopes?: string[];
};

export type CreateConnectedAccountResponse = {
  auth_session: string;
  connect_uri: string;
  connect_params?: Record<string, unknown>;
  expires_in?: number;
};

export type Page<T> = {
  // Auth0 typically returns either an array directly or a wrapper with a list.
  // We surface a normalized shape: { items, next } regardless.
  items: T[];
  next?: string;
};

// -------------------- Errors --------------------
export class MyAccountApiError extends Error {
  readonly status: number;
  readonly type?: string;
  readonly title?: string;
  readonly detail?: string;
  readonly validationErrors?: unknown;
  constructor(args: {
    status: number;
    type?: string;
    title?: string;
    detail?: string;
    validationErrors?: unknown;
    fallback: string;
  }) {
    super(args.detail ?? args.title ?? args.fallback);
    this.name = "MyAccountApiError";
    this.status = args.status;
    this.type = args.type;
    this.title = args.title;
    this.detail = args.detail;
    this.validationErrors = args.validationErrors;
  }
}

// -------------------- Demo fixtures --------------------

// Hard-coded DEMO_MODE fixtures for factor enrollment
const DEMO_TOTP_SECRET = "JBSWY3DPEHPK3PXP";
const DEMO_OTP = "654321";

// Per-session store for DEMO_MODE: sub -> { pending, enrolled }
const demoFactorSessions = new Map<
  string,
  {
    pending: Map<string, { id: string; auth_session: string }>;
    enrolled: AuthenticationMethod[];
  }
>();

// Per-session store for DEMO_MODE: sub -> linked connected accounts. Resets on
// server restart, mirrors the in-memory factor enrollment pattern. Seeded with
// demoConnectedAccounts() and populated by the mock link flow.
const demoSessionLinkedAccounts = new Map<string, ConnectedAccount[]>();

function getOrCreateDemoSession(sub: string) {
  if (!demoFactorSessions.has(sub)) {
    demoFactorSessions.set(sub, { pending: new Map(), enrolled: [] });
  }
  return demoFactorSessions.get(sub)!;
}

function getOrCreateDemoLinkedAccounts(sub: string): ConnectedAccount[] {
  if (!demoSessionLinkedAccounts.has(sub)) {
    demoSessionLinkedAccounts.set(sub, []);
  }
  return demoSessionLinkedAccounts.get(sub)!;
}

function demoAuthMethods(): AuthenticationMethod[] {
  return [
    {
      id: "am_demo_passkey_01",
      type: "passkey",
      name: "MacBook Pro · Touch ID",
      usage: "first-factor",
      confirmed: true,
      credential_device_type: "single-device",
      credential_backed_up: false,
      authenticator_attachment: "platform",
      created_at: "2026-04-12T16:42:11.000Z",
      last_auth_at: "2026-05-19T09:18:42.000Z",
    },
    {
      id: "am_demo_email_01",
      type: "email",
      email: "you@runnerworld.com",
      usage: "first-factor",
      confirmed: true,
      created_at: "2026-04-12T16:38:02.000Z",
    },
  ];
}

function demoFactors(): Factor[] {
  return [
    { type: "passkey", enabled: true },
    { type: "email", enabled: true },
    { type: "totp", enabled: false },
    { type: "push-notification", enabled: false },
  ];
}

function demoConnectedAccounts(): ConnectedAccount[] {
  return [
    {
      id: "ca_demo_google_01",
      connection: "google-oauth2",
      identity_user_id: "you@runnerworld.com",
      access_type: "offline",
      scopes: ["email", "profile"],
      created_at: "2026-04-15T10:11:22.000Z",
    },
  ];
}

function demoConnections(): ConnectionDescriptor[] {
  return [
    {
      name: "google-oauth2",
      strategy: "google-oauth2",
      display_name: "Google",
      scopes: ["email", "profile"],
    },
    {
      name: "github",
      strategy: "github",
      display_name: "GitHub",
      scopes: ["read:user"],
    },
    {
      name: "apple",
      strategy: "apple",
      display_name: "Apple",
    },
    {
      name: "strava",
      strategy: "oauth2",
      display_name: "Strava",
      scopes: ["activity:read"],
    },
  ];
}

// -------------------- Internal fetch wrapper --------------------
type FetchOpts = {
  method?: "GET" | "POST" | "PATCH" | "DELETE";
  body?: unknown;
  query?: Record<string, string | number | undefined>;
};

async function call<T>(
  accessToken: string,
  path: string,
  opts: FetchOpts = {}
): Promise<T> {
  const search = opts.query
    ? "?" +
      Object.entries(opts.query)
        .filter(([, v]) => v !== undefined && v !== "")
        .map(
          ([k, v]) => `${encodeURIComponent(k)}=${encodeURIComponent(String(v))}`
        )
        .join("&")
    : "";
  const url = auth0Url(`${ME_BASE}${path}${search}`);

  const headers: Record<string, string> = {
    accept: "application/json",
    authorization: `Bearer ${accessToken}`,
  };
  if (opts.body !== undefined) headers["content-type"] = "application/json";

  // Mask the token in logs to a 12-char tail so concurrent requests can be
  // correlated without leaking the bearer.
  const tokenTail = accessToken.slice(-12);
  console.log(
    `[my-account:request] ${opts.method ?? "GET"} ${url} bearer=...${tokenTail}`
  );

  const r = await fetch(url, {
    method: opts.method ?? "GET",
    headers,
    body: opts.body !== undefined ? JSON.stringify(opts.body) : undefined,
    cache: "no-store",
  });

  const text = await r.text();
  const json = text ? safeJson(text) : null;

  console.log(
    `[my-account:response] ${r.status} ${r.statusText} ${url}`,
    text.length > 600 ? text.slice(0, 600) + "...(truncated)" : text
  );

  if (!r.ok) {
    const problem = (json ?? {}) as {
      type?: string;
      title?: string;
      detail?: string;
      validation_errors?: unknown;
    };
    throw new MyAccountApiError({
      status: r.status,
      type: problem.type,
      title: problem.title,
      detail: problem.detail,
      validationErrors: problem.validation_errors,
      fallback: `${path}: ${r.status}`,
    });
  }
  // 204 No Content (DELETE happy path) returns null safely.
  return json as T;
}

function safeJson(text: string): unknown {
  try {
    return JSON.parse(text);
  } catch {
    return null;
  }
}

/**
 * Best-effort normalizer for paginated responses. Different My Account
 * endpoints have used different envelopes during EA: bare arrays, `data: [...]`,
 * `items: [...]`, or a domain-specific key like `authentication_methods: [...]`
 * or `factors: [...]`. We pick the first array-valued top-level property so a
 * tenant tweak doesn't silently empty the UI.
 */
function asPage<T>(raw: unknown): Page<T> {
  if (Array.isArray(raw)) return { items: raw as T[] };
  if (raw && typeof raw === "object") {
    const r = raw as Record<string, unknown>;
    const next = typeof r.next === "string" ? r.next : undefined;
    // Prefer well-known wrappers first to keep the choice deterministic when
    // multiple arrays exist (e.g., a top-level `data` and a `_links.related`).
    for (const key of [
      "data",
      "items",
      "authentication_methods",
      "factors",
      "accounts",
      "connected_accounts",
      "connections",
    ]) {
      if (Array.isArray(r[key])) {
        return { items: r[key] as T[], next };
      }
    }
    // Fall back to any array-valued property, biased toward longer arrays so a
    // sibling "_links: []" doesn't win over the real payload.
    let best: T[] | null = null;
    for (const v of Object.values(r)) {
      if (Array.isArray(v) && (!best || v.length > best.length)) {
        best = v as T[];
      }
    }
    if (best) return { items: best, next };
  }
  return { items: [] };
}

// -------------------- Public client --------------------
/**
 * Result wrapper with the raw response attached. Lets callers display the
 * exact JSON Auth0 returned when an empty list looks suspicious (parser
 * mismatch, missing scopes, tenant config) without re-fetching.
 */
export type MyAccountResult<T> = { items: T[]; raw: unknown };

export class MyAccountClient {
  constructor(private accessToken: string) {}

  // ---- Authentication methods ----

  // SHOWCASE_START: myaccount_authn_methods_crud
  /**
   * List the user's authentication methods.
   *
   *   GET https://{tenant}/me/v1/authentication-methods
   *   Authorization: Bearer <user access_token>
   *
   * The user-bound access_token minted at sign-in is reused as the bearer; no
   * second exchange or service-to-service hop. Auth0 returns the live factor
   * list (passkeys, email, phone, TOTP, push) in one round-trip.
   */
  async listAuthenticationMethods(): Promise<MyAccountResult<AuthenticationMethod>> {
    if (DEMO_MODE) {
      const items = demoAuthMethods();
      return { items, raw: items };
    }
    const raw = await call<unknown>(this.accessToken, "/authentication-methods");
    return { items: asPage<AuthenticationMethod>(raw).items, raw };
  }

  /**
   * Rename a single authentication method (e.g. "MacBook Pro · Touch ID").
   *
   *   PATCH https://{tenant}/me/v1/authentication-methods/{id}
   *   Authorization: Bearer <user access_token>
   *   Body: { "name": "..." }
   *
   * 4xx responses come back as RFC 7807 problem documents; the call() wrapper
   * decodes them into MyAccountApiError so the UI shows the real reason
   * (validation_errors, type, title, detail) instead of a bare HTTP status.
   */
  async renameAuthenticationMethod(
    id: string,
    name: string
  ): Promise<AuthenticationMethod> {
    if (DEMO_MODE) {
      const m = demoAuthMethods().find((x) => x.id === id);
      return { ...(m ?? { id, type: "passkey" }), name };
    }
    return await call<AuthenticationMethod>(
      this.accessToken,
      `/authentication-methods/${encodeURIComponent(id)}`,
      { method: "PATCH", body: { name } }
    );
  }

  /**
   * Remove an authentication method from the user.
   *
   *   DELETE https://{tenant}/me/v1/authentication-methods/{id}
   *   Authorization: Bearer <user access_token>
   *
   * Auth0 enforces the policy ceiling: the request fails with a problem
   * document if removing this factor would leave the account with no
   * first-factor or below the tenant's MFA minimum. The application never
   * encodes that policy itself.
   */
  async deleteAuthenticationMethod(id: string): Promise<void> {
    if (DEMO_MODE) return;
    await call<null>(
      this.accessToken,
      `/authentication-methods/${encodeURIComponent(id)}`,
      { method: "DELETE" }
    );
  }
  // SHOWCASE_END: myaccount_authn_methods_crud

  // ---- Factor enrollment (TOTP, email, phone) ----

  async startAuthMethodEnrollment(args: {
    type: "totp" | "email" | "phone";
    email?: string;
    phone_number?: string;
    preferred_authentication_method?: "sms" | "voice";
    sub?: string;
  }): Promise<{
    id: string;
    auth_session: string;
    barcode_uri?: string;
    manual_input_code?: string;
    demo_otp?: string;
  }> {
    if (DEMO_MODE) {
      const id =
        args.type === "totp"
          ? `totp|demo_${Math.random().toString(36).slice(2, 8)}`
          : args.type === "email"
            ? `email|demo_${Math.random().toString(36).slice(2, 8)}`
            : `phone|demo_${Math.random().toString(36).slice(2, 8)}`;

      const auth_session =
        "Fe26.2**" +
        btoa(
          JSON.stringify({
            demo: true,
            type: args.type,
            iat: Date.now(),
          })
        ).replace(/=/g, "");

      const artifact = {
        id,
        auth_session,
        ...(args.type === "totp" && {
          barcode_uri: `otpauth://totp/RetailZero:${args.email || "user"}?secret=${DEMO_TOTP_SECRET}&issuer=RetailZero&algorithm=SHA1&digits=6&period=30`,
          manual_input_code: DEMO_TOTP_SECRET,
        }),
        ...(["email", "phone"].includes(args.type) && {
          demo_otp: DEMO_OTP,
        }),
      };

      // Store in session for confirm to retrieve
      const session = getOrCreateDemoSession(args.sub || "demo_user");
      session.pending.set(id, { id, auth_session });

      return artifact;
    }
    return await call(this.accessToken, "/authentication-methods", {
      method: "POST",
      body: {
        type: args.type,
        email: args.email,
        phone_number: args.phone_number,
        preferred_authentication_method: args.preferred_authentication_method,
      },
    });
  }

  async confirmAuthMethodEnrollment(args: {
    id: string;
    auth_session: string;
    otp_code: string;
    sub?: string;
  }): Promise<AuthenticationMethod> {
    if (DEMO_MODE) {
      const session = getOrCreateDemoSession(args.sub || "demo_user");
      const pending = session.pending.get(args.id);

      if (!pending) {
        throw new MyAccountApiError({
          status: 400,
          type: "invalid_request",
          detail: "No pending enrollment found",
          fallback: "Enrollment not found",
        });
      }

      // Validate OTP based on type (infer from id prefix)
      const factorType = args.id.split("|")[0];
      if (["email", "phone"].includes(factorType) && args.otp_code !== DEMO_OTP) {
        throw new MyAccountApiError({
          status: 400,
          type: "invalid_otp_code",
          detail: "OTP code did not match",
          fallback: "Invalid OTP code",
        });
      }
      // For TOTP, accept any 6-digit code

      // Create confirmed method
      const method: AuthenticationMethod = {
        id: args.id,
        type: factorType as AuthMethodType,
        confirmed: true,
        created_at: new Date().toISOString(),
        usage: "mfa",
        ...(factorType === "email" && { email: "demo@example.com" }),
        ...(factorType === "phone" && { phone_number: "+15551234567" }),
      };

      // Store in enrolled
      session.enrolled.push(method);
      session.pending.delete(args.id);

      return method;
    }
    return await call<AuthenticationMethod>(
      this.accessToken,
      `/authentication-methods/${encodeURIComponent(args.id)}/verify`,
      { method: "POST", body: { auth_session: args.auth_session, otp_code: args.otp_code } }
    );
  }

  /**
   * Step 1 of in-profile passkey enrollment. Returns the registration options
   * the browser feeds to navigator.credentials.create().
   */
  async startPasskeyEnrollment(): Promise<{
    auth_session: string;
    authn_params_public_key: unknown;
  }> {
    if (DEMO_MODE) {
      return {
        auth_session: "demo.me.enroll." + Math.random().toString(36).slice(2),
        authn_params_public_key: {
          challenge: "ZGVtby1jaGFsbGVuZ2U",
          rp: { id: AUTH0_DOMAIN || "localhost", name: "RetailZero" },
          pubKeyCredParams: [
            { type: "public-key", alg: -7 },
            { type: "public-key", alg: -257 },
          ],
          user: {
            id: "ZGVtby11c2Vy",
            name: "you@runnerworld.com",
            displayName: "Demo User",
          },
          authenticatorSelection: {
            residentKey: "required",
            userVerification: "preferred",
          },
          timeout: 60_000,
        },
      };
    }
    return await call(this.accessToken, "/authentication-methods", {
      method: "POST",
      body: { type: "passkey" },
    });
  }

  /**
   * Step 2 of in-profile passkey enrollment. Confirms the credential the
   * browser produced. Returns the new authentication-method record.
   */
  async confirmPasskeyEnrollment(args: {
    auth_session: string;
    authn_response: unknown;
  }): Promise<AuthenticationMethod> {
    if (DEMO_MODE) {
      return {
        id: "am_demo_passkey_" + Math.random().toString(36).slice(2, 6),
        type: "passkey",
        name: "New passkey",
        confirmed: true,
        usage: "first-factor",
        credential_device_type: "single-device",
        authenticator_attachment: "platform",
        created_at: new Date().toISOString(),
      };
    }
    return await call<AuthenticationMethod>(
      this.accessToken,
      "/authentication-methods/confirm",
      { method: "POST", body: args }
    );
  }

  // ---- Factors ----

  async listFactors(): Promise<MyAccountResult<Factor>> {
    if (DEMO_MODE) {
      const items = demoFactors();
      return { items, raw: items };
    }
    const raw = await call<unknown>(this.accessToken, "/factors");
    return { items: asPage<Factor>(raw).items, raw };
  }

  // ---- Connected accounts ----

  async listConnectedAccounts(sub?: string): Promise<MyAccountResult<ConnectedAccount>> {
    if (DEMO_MODE) {
      const base = demoConnectedAccounts();
      const sessionLinked = sub ? getOrCreateDemoLinkedAccounts(sub) : [];
      // Avoid duplicating accounts by ID
      const seenIds = new Set(base.map((a) => a.id));
      const sessionOnly = sessionLinked.filter((a) => !seenIds.has(a.id));
      const items = [...base, ...sessionOnly];
      return { items, raw: items };
    }
    const raw = await call<unknown>(
      this.accessToken,
      "/connected-accounts/accounts"
    );
    return { items: asPage<ConnectedAccount>(raw).items, raw };
  }

  async listAvailableConnections(): Promise<MyAccountResult<ConnectionDescriptor>> {
    if (DEMO_MODE) {
      const items = demoConnections();
      return { items, raw: items };
    }
    const raw = await call<unknown>(
      this.accessToken,
      "/connected-accounts/connections"
    );
    return { items: asPage<ConnectionDescriptor>(raw).items, raw };
  }

  /**
   * Begin linking a third-party account. Returns a URI the browser opens (or
   * a popup hosts) to complete the upstream consent flow. Auth0 then calls
   * back with an auth_session that completeConnectedAccount() finalizes.
   */
  async createConnectedAccountRequest(args: {
    connection: string;
    scopes?: string[];
    redirect_uri: string;
  }): Promise<CreateConnectedAccountResponse> {
    if (DEMO_MODE) {
      const auth_session = "demo.ca." + Math.random().toString(36).slice(2);
      const params = new URLSearchParams({
        connection: args.connection,
        auth_session,
      });
      return {
        auth_session,
        connect_uri: `/api/demo/mock-account-link?${params.toString()}`,
        expires_in: 600,
      };
    }
    return await call<CreateConnectedAccountResponse>(
      this.accessToken,
      "/connected-accounts",
      { method: "POST", body: args }
    );
  }

  async completeConnectedAccountRequest(args: {
    auth_session: string;
    code?: string;
    state?: string;
    sub?: string;
    connection?: string;
  }): Promise<ConnectedAccount> {
    if (DEMO_MODE) {
      if (!args.sub || !args.connection) {
        throw new MyAccountApiError({
          status: 400,
          type: "invalid_request",
          detail: "Missing sub or connection in demo mode",
          fallback: "Invalid request",
        });
      }

      // Create deterministic connected account entry
      const id = `ca_session_${args.connection}_${Math.random()
        .toString(36)
        .slice(2, 8)}`;
      const account: ConnectedAccount = {
        id,
        connection: args.connection,
        identity_user_id: "athlete_demo_42",
        access_type: "offline",
        scopes: ["activity:read"],
        created_at: new Date().toISOString(),
      };

      // Store in session
      const linked = getOrCreateDemoLinkedAccounts(args.sub);
      linked.push(account);

      // If linking Strava, mark as connected so chat sees it immediately
      if (args.connection === "strava") {
        const { markMockStravaConnected } = await import("@/lib/store/mock-strava");
        markMockStravaConnected(args.sub);
      }

      return account;
    }
    return await call<ConnectedAccount>(
      this.accessToken,
      "/connected-accounts/complete",
      { method: "POST", body: args }
    );
  }

  async deleteConnectedAccount(
    id: string,
    sub?: string
  ): Promise<void> {
    if (DEMO_MODE) {
      if (!sub) return; // Skip if we can't identify the user

      const linked = getOrCreateDemoLinkedAccounts(sub);
      const idx = linked.findIndex((a) => a.id === id);
      if (idx >= 0) {
        const removed = linked.splice(idx, 1)[0];
        // If deleting Strava, also clear the chat connection state
        if (removed.connection === "strava") {
          const { unmarkMockStravaConnected } = await import("@/lib/store/mock-strava");
          unmarkMockStravaConnected(sub);
        }
      }
      return;
    }
    await call<null>(
      this.accessToken,
      `/connected-accounts/accounts/${encodeURIComponent(id)}`,
      { method: "DELETE" }
    );
  }
}

// Export for use in routes and other modules
export { getOrCreateDemoSession, demoFactorSessions, getOrCreateDemoLinkedAccounts, demoSessionLinkedAccounts };
