import { mkdir, readFile, rename, unlink, writeFile } from "node:fs/promises";
import path from "node:path";
import { randomUUID } from "node:crypto";
import { normalizeUsers, resolveUser } from "../domain/users.js";
import type { Activity, AppState, ChecklistItem, Opportunity } from "../domain/types.js";
import { createSeedState, defaultActivityStages, defaultPipelineStages, defaultUsers } from "./seed.js";

export async function loadStateFromFile(filePath: string): Promise<AppState> {
  try {
    const raw = await readFile(filePath, "utf8");
    const parsed = JSON.parse(raw) as AppState;
    return normalizeState(parsed);
  } catch (error) {
    if (isMissingFile(error)) {
      return createSeedState();
    }
    throw error;
  }
}

function normalizeState(state: AppState): AppState {
  const pipelineStageMap = new Map<string, string>([
    ["lead", "lead"],
    ["qualified", "qualify"],
    ["quality", "qualify"],
    ["qualify", "qualify"],
    ["proposal", "propose"],
    ["propose", "propose"],
    ["won", "negotiate-sign"],
    ["identify", "identify"],
    ["plan-bid", "plan-bid"],
    ["client-decides", "client-decides"],
    ["negotiate-sign", "negotiate-sign"],
  ]);
  const activityStatusMap = new Map<string, string>([
    ["todo", "todo"],
    ["doing", "in-progress"],
    ["in-progress", "in-progress"],
    ["blocked", "blocked"],
    ["done", "done"],
  ]);
  const normalizedUsers = Array.isArray(state.users) ? normalizeUsers(state.users as unknown[]) : [];
  const users = normalizedUsers.length > 0 ? normalizedUsers : [...defaultUsers];
  const fallbackUser = users[0] ?? defaultUsers[0];
  const fallbackEstimatedCloseDate = "2026-12-31";

  return {
    ...state,
    stages: [...defaultPipelineStages, ...defaultActivityStages],
    users,
    opportunities: Array.isArray(state.opportunities)
      ? state.opportunities.map((opportunity) => normalizeOpportunity(opportunity, users, fallbackUser, pipelineStageMap, fallbackEstimatedCloseDate))
      : [],
    activities: Array.isArray(state.activities)
      ? state.activities.map((activity) => normalizeActivity(activity, users, fallbackUser, activityStatusMap))
      : [],
    meta: {
      version: 3,
      lastSavedAt: state.meta?.lastSavedAt ?? null,
    },
  };
}

function normalizeOpportunity(
  opportunity: Opportunity,
  users: AppState["users"],
  fallbackUser: AppState["users"][number],
  pipelineStageMap: Map<string, string>,
  fallbackEstimatedCloseDate: string,
): Opportunity {
  const owner = resolveUser(users, {
    userId: typeof (opportunity as Opportunity & { ownerUserId?: string }).ownerUserId === "string"
      ? (opportunity as Opportunity & { ownerUserId?: string }).ownerUserId
      : null,
    username: typeof (opportunity as Opportunity & { ownerUsername?: string }).ownerUsername === "string"
      ? (opportunity as Opportunity & { ownerUsername?: string }).ownerUsername
      : null,
    displayName: typeof opportunity.owner === "string" ? opportunity.owner : null,
  }) ?? fallbackUser;

  return {
    ...opportunity,
    stage: pipelineStageMap.get(opportunity.stage) ?? "lead",
    owner: owner.displayName,
    ownerUserId: owner.id,
    ownerUsername: owner.username,
    estimatedCloseDate:
      typeof opportunity.estimatedCloseDate === "string" && opportunity.estimatedCloseDate.length > 0
        ? opportunity.estimatedCloseDate
        : fallbackEstimatedCloseDate,
    currency: opportunity.currency === "EUR" ? "EUR" : "EUR",
    probability: [20, 40, 60, 80, 99].includes(Number(opportunity.probability))
      ? (Number(opportunity.probability) as 20 | 40 | 60 | 80 | 99)
      : 20,
  };
}

function normalizeActivity(
  activity: Activity,
  users: AppState["users"],
  fallbackUser: AppState["users"][number],
  activityStatusMap: Map<string, string>,
): Activity {
  const assignee = resolveUser(users, {
    userId: typeof (activity as Activity & { assigneeUserId?: string }).assigneeUserId === "string"
      ? (activity as Activity & { assigneeUserId?: string }).assigneeUserId
      : null,
    username: typeof (activity as Activity & { assigneeUsername?: string }).assigneeUsername === "string"
      ? (activity as Activity & { assigneeUsername?: string }).assigneeUsername
      : null,
    displayName: typeof activity.assignee === "string" ? activity.assignee : null,
  }) ?? fallbackUser;

  return {
    ...activity,
    status: activityStatusMap.get(activity.status) ?? "todo",
    assignee: assignee.displayName,
    assigneeUserId: assignee.id,
    assigneeUsername: assignee.username,
    checklist: Array.isArray((activity as Activity & { checklist?: ChecklistItem[] }).checklist)
      ? (activity as Activity & { checklist?: ChecklistItem[] }).checklist
          .filter((item): item is ChecklistItem & { label?: string; done?: boolean } => Boolean(item && typeof item === "object"))
          .map((item) => normalizeChecklistItem(item))
      : [],
  };
}

export async function saveStateToFile(filePath: string, state: AppState): Promise<string> {
  await mkdir(path.dirname(filePath), { recursive: true });
  const savedAt = new Date().toISOString();
  const nextState: AppState = {
    ...state,
    meta: {
      ...state.meta,
      version: 3,
      lastSavedAt: savedAt,
    },
  };

  const tempFilePath = `${filePath}.${process.pid}.${Date.now()}.${randomUUID()}.tmp`;

  try {
    await writeFile(tempFilePath, `${JSON.stringify(nextState, null, 2)}\n`, "utf8");
    await rename(tempFilePath, filePath);
    return savedAt;
  } catch (error) {
    await unlink(tempFilePath).catch(() => undefined);
    throw error;
  }
}

export class StateSaveQueue {
  private pending: Promise<void> = Promise.resolve();

  constructor(public readonly filePath: string) {}

  save(state: AppState): Promise<string> {
    const runSave = () => saveStateToFile(this.filePath, state);
    const result = this.pending.then(runSave, runSave);
    this.pending = result.then(() => undefined, () => undefined);
    return result;
  }
}

function isMissingFile(error: unknown): error is NodeJS.ErrnoException {
  if (!error || typeof error !== "object") {
    return false;
  }

  const candidate = error as NodeJS.ErrnoException;
  return candidate.code === "ENOENT";
}

function normalizeChecklistItem(item: ChecklistItem & { label?: string; done?: boolean }): ChecklistItem {
  const timestamp = new Date().toISOString();

  return {
    id: typeof item.id === "string" && item.id.length > 0 ? item.id : `chk_${crypto.randomUUID()}`,
    label: typeof item.label === "string" ? item.label : "",
    done: item.done === true,
    createdAt: typeof item.createdAt === "string" && item.createdAt.length > 0 ? item.createdAt : timestamp,
    updatedAt: typeof item.updatedAt === "string" && item.updatedAt.length > 0 ? item.updatedAt : timestamp,
  };
}
