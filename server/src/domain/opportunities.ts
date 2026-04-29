import { findUserById } from "./users.js";
import type {
  AppState,
  AppUser,
  CreateOpportunityInput,
  MoveOpportunityInput,
  Opportunity,
  Stage,
  UpdateOpportunityInput,
} from "./types.js";

function nowIso(): string {
  return new Date().toISOString();
}

function createId(prefix: string): string {
  return `${prefix}_${crypto.randomUUID()}`;
}

function getPipelineStage(state: AppState, stageId?: string): Stage {
  if (stageId) {
    const stage = state.stages.find((item) => item.id === stageId && item.type === "pipeline");
    if (!stage) {
      throw new Error(`Unknown pipeline stage: ${stageId}`);
    }
    return stage;
  }

  const defaultStage = [...state.stages]
    .filter((item) => item.type === "pipeline")
    .sort((left, right) => left.position - right.position)[0];

  if (!defaultStage) {
    throw new Error("No pipeline stages configured");
  }

  return defaultStage;
}

function getRequiredUser(state: AppState, userId: string): AppUser {
  const user = findUserById(state.users, userId);
  if (!user) {
    throw new Error(`Unknown user: ${userId}`);
  }
  return user;
}

export function createOpportunity(state: AppState, input: CreateOpportunityInput): Opportunity {
  const timestamp = nowIso();
  const stage = getPipelineStage(state, input.stage);
  const owner = getRequiredUser(state, input.ownerUserId);

  return {
    id: createId("opp"),
    title: input.title,
    customerCompany: input.customerCompany,
    stage: stage.id,
    owner: owner.displayName,
    ownerUserId: owner.id,
    ownerUsername: owner.username,
    value: input.value,
    estimatedCloseDate: input.estimatedCloseDate,
    currency: input.currency ?? "EUR",
    probability: input.probability,
    status: input.status ?? "open",
    createdAt: timestamp,
    updatedAt: timestamp,
  };
}

export function updateOpportunity(
  state: AppState,
  opportunity: Opportunity,
  input: UpdateOpportunityInput,
): Opportunity {
  if (input.stage) {
    getPipelineStage(state, input.stage);
  }

  const owner = input.ownerUserId ? getRequiredUser(state, input.ownerUserId) : null;

  return {
    ...opportunity,
    ...input,
    owner: owner?.displayName ?? opportunity.owner,
    ownerUserId: owner?.id ?? opportunity.ownerUserId,
    ownerUsername: owner?.username ?? opportunity.ownerUsername,
    updatedAt: nowIso(),
  };
}

export function moveOpportunity(
  state: AppState,
  opportunity: Opportunity,
  input: MoveOpportunityInput,
): Opportunity {
  const stage = getPipelineStage(state, input.stage);

  return {
    ...opportunity,
    stage: stage.id,
    updatedAt: nowIso(),
  };
}
