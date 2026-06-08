/**
 * Metadata for each code showcase snippet.
 * Used by the server component to load code and pass to the client carousel.
 */

export type SnippetMetadata = {
  slug: string;
  order: number;
  filePath: string;
  startMarker: string;
  endMarker: string;
  narrativeTitle: string;
  narrativeBody: string;
  secondaryFiles?: Array<{ path: string; description: string }>;
  demoGuideSectionLink?: string;
};

export const SHOWCASE_SNIPPETS: SnippetMetadata[] = [
  {
    slug: "passkey",
    order: 0,
    filePath: "src/lib/auth0/passkeys.ts",
    startMarker: "SHOWCASE_START: passkey_native_api_call",
    endMarker: "SHOWCASE_END: passkey_native_api_call",
    narrativeTitle: "Native Passkeys API: /passkey/challenge issues the WebAuthn challenge",
    narrativeBody: `This is the Native Passkeys API call. POST https://{tenant}/passkey/challenge is the Auth0-specific endpoint that issues a fresh WebAuthn challenge in-app, with no redirect to Universal Login and no third-party WebAuthn library. Auth0 returns authn_params_public_key (the structure the browser hands directly to navigator.credentials.get()) and an auth_session token that binds the challenge to the next step. The realm scopes the credential store; organization narrows it for B2B tenants. The follow-up call posts the signed authn_response back to /oauth/token with the WebAuthn extension grant, and Auth0 mints access_token plus id_token in one round-trip.

The operational expense story is concrete. Challenge generation, credential storage, signature verification, attestation parsing, and replay protection all live behind this endpoint, so the application carries no WebAuthn machinery of its own. Time-to-market accelerates because tightening the passkey policy (require platform authenticators, require user verification, scope to an organization, restrict to a realm) is a tenant configuration change rather than a code release. The same /passkey/challenge call powers sign-in for consumer accounts, B2B users, and step-up ceremonies without forking the implementation.`,
    secondaryFiles: [
      {
        path: "src/app/api/auth/passkey/challenge/route.ts",
        description: "route handler that calls passkeyChallenge",
      },
      {
        path: "src/app/api/auth/passkey/verify/route.ts",
        description: "follow-up route that redeems the signed assertion at /oauth/token",
      },
      {
        path: "src/lib/auth0/config.ts",
        description: "AUTH0_PASSKEY_REALM, GRANT_WEBAUTHN, and Auth0 base URL helper",
      },
    ],
    demoGuideSectionLink: "Section 2: Native Passkeys API",
  },
  {
    slug: "myaccount",
    order: 1,
    filePath: "src/lib/auth0/my-account.ts",
    startMarker: "SHOWCASE_START: myaccount_authn_methods_crud",
    endMarker: "SHOWCASE_END: myaccount_authn_methods_crud",
    narrativeTitle: "My Account API: GET / PATCH / DELETE on /me/v1/authentication-methods",
    narrativeBody: `This is the My Account API surface in three calls. The base URL is https://{tenant}/me/v1, the bearer is the user-bound access_token minted at sign-in (reused, never re-exchanged), and the resource is /authentication-methods. GET returns the live factor list (passkeys, email, phone, TOTP, push). PATCH renames a single factor by id. DELETE removes one. Errors come back as RFC 7807 problem documents and are decoded into a typed MyAccountApiError so the UI shows the real validation_errors, title, and detail instead of a bare HTTP status.

The operational expense story is concrete. Factor lifecycle, MFA policy enforcement, recovery flows, and the audit trail all sit behind these endpoints. The application owns rendering and nothing else, so adding phone as a factor is one POST against the same /authentication-methods resource rather than a new database schema and a new recovery flow. Time-to-market accelerates because the same /me/v1 surface also powers connected-account linking, factor enrollment, and the entire profile page on top of one access_token. A team can ship account self-service on day one rather than building it.`,
    secondaryFiles: [
      {
        path: "src/app/api/me/authentication-methods/route.ts",
        description: "Next.js route handler that proxies listAuthenticationMethods",
      },
      {
        path: "src/app/api/me/authentication-methods/enroll/start/route.ts",
        description: "POST /me/v1/authentication-methods (factor enrollment start)",
      },
      {
        path: "src/app/me/MyProfileClient.tsx",
        description: "profile UI that renders the My Account responses",
      },
    ],
    demoGuideSectionLink: "Section 3: My Account API",
  },
  {
    slug: "token_vault",
    order: 2,
    filePath: "src/lib/auth0/strava-token.ts",
    startMarker: "SHOWCASE_START: token_vault_call",
    endMarker: "SHOWCASE_END: token_vault_call",
    narrativeTitle: "Token Vault: rotated third-party tokens read on demand",
    narrativeBody: `When the agent needs to call Strava on the user's behalf, this code reads the current access_token off the user's Auth0 record. The Management API endpoint at /api/v2/users/{userId} returns identities[], the list of linked social and OIDC connections. The Strava entry carries the live access_token that Token Vault has already refreshed in the background, so the value returned here is fresh on every read. The agent never persists the token, never tracks expiry, and never holds a refresh_token in application memory.

Operational expense drops because OAuth refresh logic, secure token storage, and revocation ceremonies all sit inside Auth0. The application carries no schema for third-party tokens, no key rotation, and no legal exposure beyond what Auth0 already covers. Time-to-market accelerates because adding a new third-party source (Apple Health, Garmin, a partner CRM) is a connection added in the Auth0 dashboard plus a small read like this one. The agent gains a new capability without an OAuth implementation review.`,
    secondaryFiles: [
      {
        path: "src/lib/auth0/token-exchange.ts",
        description: "RFC 8693 exchange used for agent-scoped tokens",
      },
      {
        path: "src/lib/agent/engine.ts",
        description: "fetchStravaActivities consumes the rotated token",
      },
    ],
    demoGuideSectionLink: "Section 4: Token Vault - Strava integration",
  },
  {
    slug: "ciba",
    order: 3,
    filePath: "src/lib/auth0/ciba.ts",
    startMarker: "SHOWCASE_START: ciba_initiate_call",
    endMarker: "SHOWCASE_END: ciba_initiate_call",
    narrativeTitle: "CIBA: out-of-band approval via /oauth/bc-authorize",
    narrativeBody: `When the cart crosses the high-value threshold, the agent posts to https://{tenant}/oauth/bc-authorize with grant_type set to the CIBA extension grant. The login_hint identifies the user, the binding_message is what shows up on the trusted device ("Approve $595 purchase from RetailZero"), and the response is an auth_req_id the application can poll. Auth0 fans out a Guardian push, waits for the user's tap, and resolves the polling endpoint with either an access_token (approved) or a structured error (denied, expired, pending).

Operational expense: PSD2 SCA, PCI DSS strong customer authentication, and the device-binding workflow all live inside the CIBA service and the Guardian client. The application never builds a second approval lane. Time-to-market: raising the threshold, adding a second binding policy, or reusing the same ceremony for sensitive data export are configuration moves rather than code releases. The same primitive scales from $500 trainers to wire transfers without forking the implementation.`,
    secondaryFiles: [
      {
        path: "src/app/api/orders/ciba-poll/route.ts",
        description: "polling endpoint that reads auth_req_id status",
      },
      {
        path: "src/lib/agent/engine.ts",
        description: "high-value threshold and CIBA initiation site",
      },
    ],
    demoGuideSectionLink: "Section 5: Async Authorization via CIBA",
  },
  {
    slug: "fga",
    order: 4,
    filePath: "src/lib/fga-client.ts",
    startMarker: "SHOWCASE_START: fga_check_call",
    endMarker: "SHOWCASE_END: fga_check_call",
    narrativeTitle: "FGA: relationship checks against the OpenFGA SDK",
    narrativeBody: `The agent calls this helper before returning any order. The OpenFGA SDK evaluates the tuple (user, relation, object) against the relation graph stored in the FGA tenant. The model defines can_view as "owner or customer->support_agent", so a support agent assigned to a customer inherits visibility on that customer's orders without any change to this call site. The cache layer keeps repeated checks cheap during a session.

Operational expense: authorization policy lives as tuples in OpenFGA, not in application code. Adding a "financial_auditor" role or a new sharing rule is a tuple write, performed by the team that owns the policy rather than the team that owns the code. There is no review cycle, no deploy, and no regression test for new access patterns. Time-to-market: customer success, fraud, and compliance teams can define new access scopes for support scenarios in hours rather than sprints. The application code stays unchanged across role additions.`,
    secondaryFiles: [
      {
        path: "src/app/api/orders/me/route.ts",
        description: "route that filters orders through checkOrderAccess",
      },
      {
        path: "src/lib/store/support-agents.ts",
        description: "support agent assignment seed used in the demo",
      },
    ],
    demoGuideSectionLink: "Section 7: Fine-Grained Authorization (FGA)",
  },
];
