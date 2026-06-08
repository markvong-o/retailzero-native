/**
 * Browser-side factor enrollment ceremony helpers.
 * These are wrappers around the server routes, handling error translation
 * and providing a clean Promise-based API to UI components.
 */

export async function startFactorEnrollment(input: {
  type: "totp" | "email" | "phone";
  email?: string;
  phone_number?: string;
  channel?: "sms" | "voice";
}): Promise<{
  id: string;
  auth_session: string;
  barcode_uri?: string;
  manual_input_code?: string;
  demo_otp?: string;
}> {
  const r = await fetch("/api/me/authentication-methods/enroll/start", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      type: input.type,
      email: input.email,
      phone_number: input.phone_number,
      preferred_authentication_method: input.channel,
    }),
  });

  if (!r.ok) {
    const body = await r.json().catch(() => ({}));
    throw {
      status: r.status,
      detail: body.detail || "Could not start enrollment",
      ...body,
    };
  }

  return r.json();
}

export async function confirmFactorEnrollment(input: {
  id: string;
  auth_session: string;
  otp_code: string;
}): Promise<{
  id: string;
  type: string;
  confirmed: boolean;
  created_at: string;
  [key: string]: unknown;
}> {
  const r = await fetch("/api/me/authentication-methods/enroll/verify", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(input),
  });

  if (!r.ok) {
    const body = await r.json().catch(() => ({}));
    throw {
      status: r.status,
      detail: body.detail || "Could not verify enrollment",
      ...body,
    };
  }

  return r.json();
}
