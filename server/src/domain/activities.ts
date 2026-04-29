import { findUserById } from "./users.js";
import type {
  Activity,
  AppState,
  AppUser,
  ChecklistItem,
  CreateActivityInput,
  CreateChecklistItemInput,
  Opportunity,
  UpdateActivityInput,
  UpdateChecklistItemInput,
} from "./types.js";

function nowIso(): string {
  return new Date().toISOString();
}

function createId(prefix: string): string {
  return `${prefix}_${crypto.randomUUID()}`;
}

export function ensureOpportunityExists(state: AppState, opportunityId: string): Opportunity {
  const opportunity = state.opportunities.find((item) => item.id === opportunityId);
  if (!opportunity) {
    throw new Error(`Unknown opportunity: ${opportunityId}`);
  }
  return opportunity;
}

function getRequiredUser(state: AppState, userId: string): AppUser {
  const user = findUserById(state.users, userId);
  if (!user) {
    throw new Error(`Unknown user: ${userId}`);
  }
  return user;
}

export function createActivity(
  state: AppState,
  opportunityId: string,
  input: CreateActivityInput,
): Activity {
  ensureOpportunityExists(state, opportunityId);
  const assignee = getRequiredUser(state, input.assigneeUserId);

  const timestamp = nowIso();

  return {
    id: createId("act"),
    opportunityId,
    title: input.title,
    description: input.description ?? "",
    type: input.type,
    status: input.status ?? "todo",
    dueDate: input.dueDate ?? null,
    assignee: assignee.displayName,
    assigneeUserId: assignee.id,
    assigneeUsername: assignee.username,
    checklist: [],
    createdAt: timestamp,
    updatedAt: timestamp,
  };
}

export function updateActivity(state: AppState, activity: Activity, input: UpdateActivityInput): Activity {
  const assignee = input.assigneeUserId ? getRequiredUser(state, input.assigneeUserId) : null;

  return {
    ...activity,
    ...input,
    assignee: assignee?.displayName ?? activity.assignee,
    assigneeUserId: assignee?.id ?? activity.assigneeUserId,
    assigneeUsername: assignee?.username ?? activity.assigneeUsername,
    updatedAt: nowIso(),
  };
}

export function createChecklistItem(input: CreateChecklistItemInput): ChecklistItem {
  const timestamp = nowIso();

  return {
    id: createId("chk"),
    label: input.label,
    done: false,
    createdAt: timestamp,
    updatedAt: timestamp,
  };
}

export function addChecklistItem(activity: Activity, input: CreateChecklistItemInput): Activity {
  const checklistItem = createChecklistItem(input);

  return {
    ...activity,
    checklist: [...activity.checklist, checklistItem],
    updatedAt: nowIso(),
  };
}

export function updateChecklistItem(activity: Activity, itemId: string, input: UpdateChecklistItemInput): Activity {
  const current = activity.checklist.find((item) => item.id === itemId);
  if (!current) {
    throw new Error(`Unknown checklist item: ${itemId}`);
  }

  const nextChecklist = activity.checklist.map((item) =>
    item.id === itemId
      ? {
          ...item,
          ...input,
          updatedAt: nowIso(),
        }
      : item,
  );

  return {
    ...activity,
    checklist: nextChecklist,
    updatedAt: nowIso(),
  };
}

export function deleteChecklistItem(activity: Activity, itemId: string): Activity {
  const exists = activity.checklist.some((item) => item.id === itemId);
  if (!exists) {
    throw new Error(`Unknown checklist item: ${itemId}`);
  }

  return {
    ...activity,
    checklist: activity.checklist.filter((item) => item.id !== itemId),
    updatedAt: nowIso(),
  };
}
