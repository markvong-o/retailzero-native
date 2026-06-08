/**
 * Shared helpers for /api/me/* proxy routes.
 *
 * Every internal route reads the session, instantiates the My Account client
 * with the persisted access_token, and translates MyAccountApiError into a
 * NextResponse so the client surface gets a consistent error shape.
 */
import { NextResponse } from "next/server";
import { readSession, type Session } from "./session";
import { MyAccountClient, MyAccountApiError } from "./my-account";

export async function withMyAccount<T>(
  fn: (client: MyAccountClient, session: Session) => Promise<T>
): Promise<NextResponse> {
  const session = await readSession();
  if (!session) {
    return NextResponse.json({ error: "unauthenticated" }, { status: 401 });
  }
  if (!session.access_token) {
    return NextResponse.json(
      { error: "missing_access_token", message: "Sign out and back in to refresh tokens." },
      { status: 401 }
    );
  }
  try {
    const client = new MyAccountClient(session.access_token);
    const result = await fn(client, session);
    return NextResponse.json(result ?? { ok: true });
  } catch (e: unknown) {
    if (e instanceof MyAccountApiError) {
      return NextResponse.json(
        {
          error: e.title ?? "my_account_error",
          status: e.status,
          detail: e.detail,
          validation_errors: e.validationErrors,
        },
        { status: e.status }
      );
    }
    return NextResponse.json(
      { error: "unexpected_error", message: (e as Error).message },
      { status: 500 }
    );
  }
}
