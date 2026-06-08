import { z } from "zod";
import { NextResponse } from "next/server";
import { withMyAccount } from "@/lib/auth0/my-account-route";
import type { MyAccountApiError } from "@/lib/auth0/my-account";

const enrollStartSchema = z.object({
  type: z.enum(["totp", "email", "phone"]),
  email: z.string().email().optional(),
  phone_number: z.string().regex(/^\+\d{1,15}$/).optional(),
  preferred_authentication_method: z.enum(["sms", "voice"]).optional(),
}).refine((data) => {
  if (data.type === "email") return !!data.email;
  if (data.type === "phone") return !!data.phone_number && !!data.preferred_authentication_method;
  return true;
}, {
  message: "Missing required fields for factor type",
});

export async function POST(req: Request) {
  const parsed = enrollStartSchema.safeParse(await req.json().catch(() => ({})));
  if (!parsed.success) {
    return NextResponse.json(
      {
        type: "invalid_request",
        status: 400,
        title: "Invalid request",
        detail: "Missing or invalid factor type",
        validation_errors: parsed.error.flatten().fieldErrors,
      },
      { status: 400 }
    );
  }

  // New factor enrollment uses a unified /enroll/start endpoint. Passkey enrollment
  // uses /passkey/start for backward compatibility with the chat auth gate, which
  // has been exercised in production and carries regression risk.
  return withMyAccount(async (client, session) => {
    try {
      const result = await client.startAuthMethodEnrollment({
        ...parsed.data,
        sub: session.sub,  // Pass sub for DEMO_MODE session-scoped store
      });
      return NextResponse.json(result, { status: 202 });
    } catch (e) {
      const err = e as MyAccountApiError | Error;
      if ("status" in err) {
        return NextResponse.json(
          {
            type: (err as any).type ?? "invalid_request",
            status: (err as any).status,
            title: (err as any).title ?? "Enrollment failed",
            detail: (err as any).detail ?? (err as any).message,
            validation_errors: (err as any).validationErrors,
          },
          { status: (err as any).status }
        );
      }
      throw e;
    }
  });
}
