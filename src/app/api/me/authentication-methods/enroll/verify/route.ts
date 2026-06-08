import { z } from "zod";
import { NextResponse } from "next/server";
import { withMyAccount } from "@/lib/auth0/my-account-route";
import type { MyAccountApiError } from "@/lib/auth0/my-account";

const enrollVerifySchema = z.object({
  id: z.string().min(1),
  auth_session: z.string().min(1),
  otp_code: z.string().regex(/^\d{6}$/, "OTP code must be six digits"),
});

export async function POST(req: Request) {
  const parsed = enrollVerifySchema.safeParse(await req.json().catch(() => ({})));
  if (!parsed.success) {
    // Extract the OTP-specific error message if present; otherwise use a generic message.
    const otpError = parsed.error.flatten().fieldErrors.otp_code?.[0];
    const detail = otpError || "Invalid request format";

    return NextResponse.json(
      {
        type: "invalid_request",
        status: 400,
        title: "Invalid request",
        detail,
        validation_errors: parsed.error.flatten().fieldErrors,
      },
      { status: 400 }
    );
  }

  return withMyAccount(async (client, session) => {
    try {
      const result = await client.confirmAuthMethodEnrollment({
        ...parsed.data,
        sub: session.sub,  // Pass sub for DEMO_MODE session-scoped store lookup
      });
      return NextResponse.json(result, { status: 201 });
    } catch (e) {
      const err = e as MyAccountApiError | Error;
      if ("status" in err) {
        return NextResponse.json(
          {
            type: (err as any).type ?? "invalid_request",
            status: (err as any).status,
            title: (err as any).title ?? "Verification failed",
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
