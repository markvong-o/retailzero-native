import { withMyAccount } from "@/lib/auth0/my-account-route";
import { getOrCreateDemoSession } from "@/lib/auth0/my-account";
import { DEMO_MODE } from "@/lib/auth0/config";

export async function GET() {
  return withMyAccount(async (client, session) => {
    const result = await client.listAuthenticationMethods();

    // In DEMO_MODE, merge session-enrolled factors
    if (DEMO_MODE && session.sub) {
      const demoSession = getOrCreateDemoSession(session.sub);
      const merged = [...result.items, ...demoSession.enrolled];
      return { items: merged };
    }

    return { items: result.items };
  });
}
