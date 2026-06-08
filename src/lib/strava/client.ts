export type StravaActivity = {
  id: number;
  name: string;
  distance: number; // meters
  type: string; // e.g., "Run", "Ride", "Hike"
  start_date: string; // ISO 8601
  sport_type?: string; // e.g., "TrailRun", "Ride"
};

const activityCache = new Map<
  string,
  { activities: StravaActivity[]; fetchedAt: number }
>();
const CACHE_TTL = 5 * 60 * 1000; // 5 minutes

/**
 * Fetch recent activities from Strava API.
 * Includes 5-minute cache to reduce API calls during demo.
 */
export async function getRecentActivities(
  stravaToken: string,
  limit: number = 10
): Promise<StravaActivity[]> {
  // Check cache
  const cached = activityCache.get(stravaToken);
  if (cached && Date.now() - cached.fetchedAt < CACHE_TTL) {
    return cached.activities;
  }

  try {
    const response = await fetch(
      `https://www.strava.com/api/v3/athlete/activities?per_page=${limit}`,
      {
        headers: { Authorization: `Bearer ${stravaToken}` },
      }
    );

    if (!response.ok) {
      if (response.status === 401) {
        throw new Error("Strava token expired or invalid");
      }
      throw new Error(`Strava API error: ${response.status}`);
    }

    const data = (await response.json()) as Array<{
      id: number;
      name: string;
      distance: number;
      type: string;
      sport_type?: string;
      start_date: string;
    }>;

    const activities: StravaActivity[] = data.map((a) => ({
      id: a.id,
      name: a.name,
      distance: a.distance,
      type: a.type,
      start_date: a.start_date,
      sport_type: a.sport_type,
    }));

    // Cache result
    activityCache.set(stravaToken, { activities, fetchedAt: Date.now() });

    return activities;
  } catch (err) {
    const message = err instanceof Error ? err.message : "Unknown error";
    throw new Error(`Strava API call failed: ${message}`);
  }
}

/**
 * Clear the activity cache (useful for testing).
 */
export function clearActivityCache(): void {
  activityCache.clear();
}
