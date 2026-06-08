import { NextResponse } from "next/server";
import { toggleRole, getRoleOverride } from "@/lib/store/session-roles";

/**
 * POST /api/demo/toggle-role
 *
 * Demo-only endpoint to toggle between customer and support agent roles.
 * Used for live demo to show FGA in action without re-authenticating.
 *
 * Response:
 *   { role: "customer" | "support_agent", message: string }
 */
export async function POST() {
  try {
    const newRole = toggleRole();
    const message =
      newRole === "support_agent"
        ? "Switched to support agent role. You can now see orders for assigned customers."
        : "Switched to customer role.";

    return NextResponse.json(
      { role: newRole, message },
      { status: 200 }
    );
  } catch (err) {
    const message = err instanceof Error ? err.message : "Unknown error";
    return NextResponse.json(
      { error: message },
      { status: 500 }
    );
  }
}

/**
 * GET /api/demo/toggle-role
 *
 * Get current role.
 */
export async function GET() {
  const role = getRoleOverride();
  return NextResponse.json({ role: role ?? "customer" }, { status: 200 });
}
