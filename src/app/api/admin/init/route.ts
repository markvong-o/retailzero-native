import { NextResponse } from "next/server";
import { seedFGADemo } from "@/lib/fga-setup";

/**
 * Admin initialization endpoint for demo setup.
 * Idempotent; safe to call multiple times.
 * In production, this would be a deployment hook or background job.
 */
export async function POST() {
  try {
    await seedFGADemo();
    return NextResponse.json(
      { ok: true, message: "FGA demo seeding complete" },
      { status: 200 }
    );
  } catch (err) {
    const message = err instanceof Error ? err.message : "Unknown error";
    console.error("[init] Failed:", message);
    return NextResponse.json(
      { ok: false, message },
      { status: 500 }
    );
  }
}
