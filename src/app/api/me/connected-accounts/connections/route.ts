import { withMyAccount } from "@/lib/auth0/my-account-route";

export async function GET() {
  return withMyAccount(async (client) => {
    const result = await client.listAvailableConnections();
    return { items: result.items };
  });
}
