// Maps customer ID to support agent user ID
const supportAgentMap = new Map<string, string>();

// Seed with demo assignment so viewers can toggle to support role and see FGA in action
function seedDemo() {
  supportAgentMap.set("demo_cust_1", "auth0|demo_support_agent");
  supportAgentMap.set("demo_cust_2", "auth0|demo_support_agent_2");
}

seedDemo();

export function assignSupportAgent(customerId: string, agentUserId: string): void {
  supportAgentMap.set(customerId, agentUserId);
}

export function getSupportAgent(customerId: string): string | undefined {
  return supportAgentMap.get(customerId);
}

export function getCustomersForAgent(agentUserId: string): string[] {
  const customers: string[] = [];
  for (const [customerId, assignedAgent] of supportAgentMap.entries()) {
    if (assignedAgent === agentUserId) {
      customers.push(customerId);
    }
  }
  return customers;
}

export function getAllAssignments(): Map<string, string> {
  return new Map(supportAgentMap);
}
