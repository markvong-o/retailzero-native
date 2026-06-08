/**
 * Local-only Strava connection simulation. Used when Auth0 Management API
 * is not configured (so Token Vault cannot return a real Strava access
 * token). The engine treats users in this set as if they had connected
 * Strava through the real OAuth flow, and serves a fixed activity feed.
 */

const mockConnected = new Set<string>();

export function markMockStravaConnected(userId: string): void {
  mockConnected.add(userId);
}

export function unmarkMockStravaConnected(userId: string): void {
  mockConnected.delete(userId);
}

export function isMockStravaConnected(userId: string): boolean {
  return mockConnected.has(userId);
}

export type MockStravaActivity = {
  name: string;
  distance: number; // meters
  type: string;
  start_date: string;
};

/**
 * Returns a deterministic activity feed shaped like the real Strava API
 * payload. Mixes road and trail so the recommendation logic produces a
 * varied product grid.
 */
export function getMockStravaActivities(): MockStravaActivity[] {
  const now = Date.now();
  const day = 24 * 60 * 60 * 1000;
  return [
    {
      name: "Saturday Long Run",
      distance: 18200,
      type: "Run",
      start_date: new Date(now - 1 * day).toISOString(),
    },
    {
      name: "Tempo Workout",
      distance: 10500,
      type: "Run",
      start_date: new Date(now - 3 * day).toISOString(),
    },
    {
      name: "Headlands Trail Loop",
      distance: 8400,
      type: "TrailRun",
      start_date: new Date(now - 5 * day).toISOString(),
    },
    {
      name: "Recovery Shakeout",
      distance: 5200,
      type: "Run",
      start_date: new Date(now - 6 * day).toISOString(),
    },
  ];
}
