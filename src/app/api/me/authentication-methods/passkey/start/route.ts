import { withMyAccount } from "@/lib/auth0/my-account-route";

export async function POST() {
  return withMyAccount(async (client) => {
    const session = await client.startPasskeyEnrollment();
    return session;
  });
}
