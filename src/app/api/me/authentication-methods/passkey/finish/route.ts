import { z } from "zod";
import { NextResponse } from "next/server";
import { withMyAccount } from "@/lib/auth0/my-account-route";

const schema = z.object({
  auth_session: z.string(),
  authn_response: z.object({
    id: z.string(),
    rawId: z.string(),
    type: z.literal("public-key"),
    authenticatorAttachment: z.enum(["platform", "cross-platform"]).optional(),
    response: z.object({
      clientDataJSON: z.string(),
      attestationObject: z.string(),
    }),
    clientExtensionResults: z.record(z.string(), z.unknown()).optional(),
  }),
});

export async function POST(req: Request) {
  const parsed = schema.safeParse(await req.json().catch(() => ({})));
  if (!parsed.success) {
    return NextResponse.json(
      { error: "invalid_request", details: parsed.error.flatten() },
      { status: 400 }
    );
  }
  return withMyAccount(async (client) => {
    const method = await client.confirmPasskeyEnrollment(parsed.data);
    return { method };
  });
}
