import { NextResponse } from "next/server";
import { z } from "zod";
import { pollCIBAApproval } from "@/lib/auth0/ciba";
import { updateOrderCIBAApproved } from "@/lib/store/orders";

// Store in-flight CIBA requests to avoid re-polling Auth0 multiple times
const cibaPollMap = new Map<
  string,
  { status: string; timestamp: number; result?: Record<string, unknown> }
>();

const schema = z.object({
  auth_req_id: z.string(),
  orderId: z.string(),
});

/**
 * POST /api/orders/ciba-poll
 *
 * Browser polls this endpoint to check CIBA approval status.
 * Returns 202 while pending, 200 if approved, 400 if denied/expired.
 *
 * Request:
 *   { auth_req_id: string, orderId: string }
 *
 * Response (200 - approved):
 *   { status: "approved", access_token: string }
 *
 * Response (202 - pending):
 *   { status: "pending" }
 *
 * Response (400 - denied/expired):
 *   { status: "denied" | "expired" }
 */
export async function POST(req: Request) {
  try {
    const parsed = schema.safeParse(await req.json());
    if (!parsed.success) {
      return NextResponse.json(
        { error: "invalid_request" },
        { status: 400 }
      );
    }

    const { auth_req_id, orderId } = parsed.data;

    // Check if we have a cached result from a previous poll
    const cached = cibaPollMap.get(auth_req_id);
    if (
      cached &&
      cached.status !== "pending" &&
      Date.now() - cached.timestamp < 60_000
    ) {
      // Return cached final result
      return NextResponse.json(cached.result, { status: 200 });
    }

    // Poll Auth0
    const result = await pollCIBAApproval(auth_req_id);

    // Cache the result
    cibaPollMap.set(auth_req_id, {
      status: result.status,
      timestamp: Date.now(),
      result,
    });

    if (result.status === "pending") {
      // 202 Accepted: still waiting
      return NextResponse.json({ status: "pending" }, { status: 202 });
    }

    if (result.status === "approved") {
      // 200 OK: user approved
      // Update order to mark CIBA approved
      if (orderId) {
        updateOrderCIBAApproved(orderId);
      }
      return NextResponse.json(
        {
          status: "approved",
          access_token: result.access_token,
          expires_in: result.expires_in,
        },
        { status: 200 }
      );
    }

    // 400 Bad Request: denied or expired
    return NextResponse.json(
      { status: result.status },
      { status: 400 }
    );
  } catch (err) {
    console.error("[ciba-poll] Error:", err);
    return NextResponse.json(
      { error: "internal_server_error" },
      { status: 500 }
    );
  }
}
