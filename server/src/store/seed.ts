import { createLegacyUser } from "../domain/users.js";
import type { AppState } from "../domain/types.js";

export const defaultUsers = [
  "Arthur",
  "Claudia",
  "Friedemann",
  "Henning",
  "Martin",
  "Moritz",
  "Stephan",
  "Stephan (E)",
].map(createLegacyUser).sort((left, right) => left.displayName.localeCompare(right.displayName, "de"));

export const defaultPipelineStages = [
  { id: "lead", name: "Lead", type: "pipeline", position: 0 },
  { id: "identify", name: "Identify", type: "pipeline", position: 1 },
  { id: "qualify", name: "Qualify", type: "pipeline", position: 2 },
  { id: "plan-bid", name: "Plan Bid", type: "pipeline", position: 3 },
  { id: "propose", name: "Propose", type: "pipeline", position: 4 },
  { id: "client-decides", name: "Client Decides", type: "pipeline", position: 5 },
  { id: "negotiate-sign", name: "Negotiate / Sign", type: "pipeline", position: 6 },
] as const;

export const defaultActivityStages = [
  { id: "todo", name: "To Do", type: "activity", position: 1 },
  { id: "in-progress", name: "In Progress", type: "activity", position: 2 },
  { id: "blocked", name: "Blocked", type: "activity", position: 3 },
  { id: "done", name: "Done", type: "activity", position: 4 },
] as const;

export function createSeedState(): AppState {
  return {
    stages: [...defaultPipelineStages, ...defaultActivityStages],
    users: [...defaultUsers],
    opportunities: [],
    activities: [],
    meta: {
      version: 2,
      lastSavedAt: null,
    },
  };
}
