type CIBAInitResponse = {
  auth_req_id: string;
  expires_in: number;
};

type CIBAPollResponse = {
  access_token?: string;
  token_type?: string;
  expires_in?: number;
  error?: string;
};

// SHOWCASE_START: ciba_initiate_call
/**
 * Initiate a CIBA request for high-value orders.
 * Returns auth_req_id that browser will poll.
 */
export async function initiateCIBA(
  userId: string,
  bindingMessage: string,
  scope: string
): Promise<string> {
  const domain = process.env.AUTH0_DOMAIN;
  const clientId = process.env.AUTH0_AGENT_CLIENT_ID;
  const clientSecret = process.env.AUTH0_AGENT_CLIENT_SECRET;

  if (!domain || !clientId || !clientSecret) {
    throw new Error(
      "CIBA not configured: missing AUTH0_DOMAIN, AUTH0_AGENT_CLIENT_ID, or AUTH0_AGENT_CLIENT_SECRET"
    );
  }

  // POST https://{tenant}/oauth/bc-authorize with the CIBA grant. Auth0 routes
  // a Guardian push to the user identified by login_hint, displays the
  // binding_message on the device, and returns an auth_req_id we can poll.
  const params = new URLSearchParams({
    client_id: clientId,
    client_secret: clientSecret,
    grant_type: "urn:openid:params:grant-type:ciba",
    scope,
    login_hint: `auth0|${userId}`,
    binding_message: bindingMessage,
  });

  try {
    const response = await fetch(`https://${domain}/oauth/bc-authorize`, {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: params.toString(),
    });

    if (!response.ok) {
      const data = await response.json() as Record<string, unknown>;
      const errorDesc =
        (data.error_description as string) || "CIBA initiation failed";
      throw new Error(errorDesc);
    }

    const data = (await response.json()) as CIBAInitResponse;
    return data.auth_req_id;
  } catch (err) {
    const message = err instanceof Error ? err.message : "Unknown error";
    throw new Error(`CIBA initiation failed: ${message}`);
  }
}
// SHOWCASE_END: ciba_initiate_call

/**
 * Poll Auth0 for CIBA approval status.
 * Called by browser endpoint to check if user approved on their phone.
 *
 * Returns:
 * - { status: "pending" } if still waiting
 * - { status: "approved", access_token, expires_in } if approved
 * - { status: "denied" } if user denied
 * - { status: "expired" } if request expired
 */
export async function pollCIBAApproval(
  authReqId: string
): Promise<{
  status: "pending" | "approved" | "denied" | "expired";
  access_token?: string;
  expires_in?: number;
}> {
  const domain = process.env.AUTH0_DOMAIN;
  const clientId = process.env.AUTH0_AGENT_CLIENT_ID;
  const clientSecret = process.env.AUTH0_AGENT_CLIENT_SECRET;

  if (!domain || !clientId || !clientSecret) {
    throw new Error("CIBA not configured");
  }

  const params = new URLSearchParams({
    grant_type: "urn:openid:params:grant-type:ciba",
    client_id: clientId,
    client_secret: clientSecret,
    auth_req_id: authReqId,
  });

  try {
    const response = await fetch(`https://${domain}/oauth/token`, {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: params.toString(),
    });

    const data = (await response.json()) as CIBAPollResponse;

    // Handle specific CIBA errors
    if (data.error) {
      if (data.error === "authorization_pending") {
        return { status: "pending" };
      }
      if (data.error === "access_denied") {
        return { status: "denied" };
      }
      if (data.error === "expired_token") {
        return { status: "expired" };
      }
      throw new Error(`CIBA error: ${data.error}`);
    }

    if (!response.ok) {
      throw new Error("CIBA poll failed");
    }

    // Success: got access token
    return {
      status: "approved",
      access_token: data.access_token,
      expires_in: data.expires_in,
    };
  } catch (err) {
    const message = err instanceof Error ? err.message : "Unknown error";
    console.error("[CIBA] Poll failed:", message);
    throw err;
  }
}
