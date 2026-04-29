import {
  addChecklistItem,
  createActivity,
  deleteChecklistItem,
  ensureOpportunityExists,
  updateActivity,
  updateChecklistItem,
} from "../domain/activities.js";
import { createOpportunity, moveOpportunity, updateOpportunity } from "../domain/opportunities.js";
import { resolveUser } from "../domain/users.js";
import type {
  Activity,
  AppState,
  AppUser,
  CreateActivityInput,
  CreateChecklistItemInput,
  CreateOpportunityInput,
  MoveOpportunityInput,
  Opportunity,
  UpdateActivityInput,
  UpdateChecklistItemInput,
  UpdateOpportunityInput,
} from "../domain/types.js";
import { createSeedState } from "./seed.js";

export class MemoryStore {
  private state: AppState;

  constructor(initialState: AppState = createSeedState()) {
    this.state = initialState;
  }

  getState(): AppState {
    return structuredClone(this.state);
  }

  listUsers(): AppUser[] {
    return [...this.state.users];
  }

  replaceUsers(users: AppUser[]): AppUser[] {
    const nextUsers = [...new Map(users.map((user) => [user.id, user])).values()]
      .sort((left, right) => left.displayName.localeCompare(right.displayName, "de"));

    if (nextUsers.length === 0) {
      throw new Error("Cannot replace users with an empty list");
    }

    this.state.users = nextUsers;
    this.state.opportunities = this.state.opportunities.map((opportunity) => {
      const owner = resolveUser(nextUsers, {
        userId: opportunity.ownerUserId,
        username: opportunity.ownerUsername,
        displayName: opportunity.owner,
      });

      return owner
        ? {
            ...opportunity,
            owner: owner.displayName,
            ownerUserId: owner.id,
            ownerUsername: owner.username,
          }
        : opportunity;
    });
    this.state.activities = this.state.activities.map((activity) => {
      const assignee = resolveUser(nextUsers, {
        userId: activity.assigneeUserId,
        username: activity.assigneeUsername,
        displayName: activity.assignee,
      });

      return assignee
        ? {
            ...activity,
            assignee: assignee.displayName,
            assigneeUserId: assignee.id,
            assigneeUsername: assignee.username,
          }
        : activity;
    });

    return this.listUsers();
  }

  replaceState(nextState: AppState): AppState {
    this.state = structuredClone(nextState);
    return this.getState();
  }

  listOpportunities(): Opportunity[] {
    return [...this.state.opportunities];
  }

  getOpportunity(id: string): Opportunity | undefined {
    return this.state.opportunities.find((item) => item.id === id);
  }

  createOpportunity(input: CreateOpportunityInput): Opportunity {
    const opportunity = createOpportunity(this.state, input);
    this.state.opportunities.push(opportunity);
    return opportunity;
  }

  updateOpportunity(id: string, input: UpdateOpportunityInput): Opportunity {
    const current = this.getOpportunityOrThrow(id);
    const next = updateOpportunity(this.state, current, input);
    this.state.opportunities = this.state.opportunities.map((item) => (item.id === id ? next : item));
    return next;
  }

  deleteOpportunity(id: string): void {
    this.getOpportunityOrThrow(id);
    this.state.opportunities = this.state.opportunities.filter((item) => item.id !== id);
    this.state.activities = this.state.activities.filter((item) => item.opportunityId !== id);
  }

  moveOpportunity(id: string, input: MoveOpportunityInput): Opportunity {
    const current = this.getOpportunityOrThrow(id);
    const next = moveOpportunity(this.state, current, input);
    this.state.opportunities = this.state.opportunities.map((item) => (item.id === id ? next : item));
    return next;
  }

  listActivities(opportunityId: string): Activity[] {
    ensureOpportunityExists(this.state, opportunityId);
    return this.state.activities.filter((item) => item.opportunityId === opportunityId);
  }

  createActivity(opportunityId: string, input: CreateActivityInput): Activity {
    const activity = createActivity(this.state, opportunityId, input);
    this.state.activities.push(activity);
    return activity;
  }

  updateActivity(opportunityId: string, activityId: string, input: UpdateActivityInput): Activity {
    const current = this.getActivityOrThrow(opportunityId, activityId);
    const next = updateActivity(this.state, current, input);
    this.state.activities = this.state.activities.map((item) => (item.id === activityId ? next : item));
    return next;
  }

  addChecklistItem(opportunityId: string, activityId: string, input: CreateChecklistItemInput): Activity {
    const current = this.getActivityOrThrow(opportunityId, activityId);
    const next = addChecklistItem(current, input);
    this.state.activities = this.state.activities.map((item) => (item.id === activityId ? next : item));
    return next;
  }

  updateChecklistItem(
    opportunityId: string,
    activityId: string,
    itemId: string,
    input: UpdateChecklistItemInput,
  ): Activity {
    const current = this.getActivityOrThrow(opportunityId, activityId);
    const next = updateChecklistItem(current, itemId, input);
    this.state.activities = this.state.activities.map((item) => (item.id === activityId ? next : item));
    return next;
  }

  deleteChecklistItem(opportunityId: string, activityId: string, itemId: string): Activity {
    const current = this.getActivityOrThrow(opportunityId, activityId);
    const next = deleteChecklistItem(current, itemId);
    this.state.activities = this.state.activities.map((item) => (item.id === activityId ? next : item));
    return next;
  }

  deleteActivity(opportunityId: string, activityId: string): void {
    this.getActivityOrThrow(opportunityId, activityId);
    this.state.activities = this.state.activities.filter(
      (item) => !(item.id === activityId && item.opportunityId === opportunityId),
    );
  }

  listStages(type?: "pipeline" | "activity") {
    return type ? this.state.stages.filter((item) => item.type === type) : [...this.state.stages];
  }

  markSaved(savedAt: string): void {
    this.state.meta.lastSavedAt = savedAt;
  }

  private getOpportunityOrThrow(id: string): Opportunity {
    const opportunity = this.getOpportunity(id);
    if (!opportunity) {
      throw new Error(`Unknown opportunity: ${id}`);
    }
    return opportunity;
  }

  private getActivityOrThrow(opportunityId: string, activityId: string): Activity {
    ensureOpportunityExists(this.state, opportunityId);

    const activity = this.state.activities.find(
      (item) => item.id === activityId && item.opportunityId === opportunityId,
    );

    if (!activity) {
      throw new Error(`Unknown activity: ${activityId}`);
    }

    return activity;
  }
}
