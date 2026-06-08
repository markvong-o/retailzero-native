/**
 * Session role override for demo purposes. Allows viewers to toggle between
 * "customer" and "support_agent" roles without re-authentication. This simulates
 * different FGA access levels for the live demo.
 */
let currentRoleOverride: "customer" | "support_agent" | null = null;

export function setRoleOverride(
  role: "customer" | "support_agent" | null
): void {
  currentRoleOverride = role;
}

export function getRoleOverride(): "customer" | "support_agent" | null {
  return currentRoleOverride;
}

export function toggleRole(): "customer" | "support_agent" {
  if (currentRoleOverride === "support_agent") {
    currentRoleOverride = "customer";
  } else {
    currentRoleOverride = "support_agent";
  }
  return currentRoleOverride;
}
