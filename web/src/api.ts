import type { Activity, AppState, Opportunity, OpportunityImportInput, OpportunityImportPreview, Stage } from "./types";

const baseUrl = import.meta.env.VITE_API_BASE_URL ?? "http://localhost:3001";

export class ApiError extends Error {
  constructor(message: string, readonly status: number) {
    super(message);
    this.name = "ApiError";
  }
}

async function request<T>(pathname: string, init?: RequestInit): Promise<T> {
  const response = await fetch(`${baseUrl}${pathname}`, {
    headers: {
      "Content-Type": "application/json",
      ...(init?.headers ?? {}),
    },
    ...init,
  });

  const payload = (await response.json()) as { data?: T; error?: string };

  if (!response.ok) {
    throw new ApiError(payload.error ?? `Request failed: ${response.status}`, response.status);
  }

  if (payload.data === undefined) {
    throw new ApiError("Malformed API response", response.status);
  }

  return payload.data;
}

export function getState(): Promise<AppState> {
  return request<AppState>("/system/state");
}

export function getStages(type?: "pipeline" | "activity"): Promise<Stage[]> {
  const query = type ? `?type=${type}` : "";
  return request<Stage[]>(`/system/stages${query}`);
}

export function createOpportunity(input: {
  title: string;
  customerCompany: string;
  ownerUserId: string;
  value: number;
  estimatedCloseDate: string;
  currency: "EUR";
  probability: 20 | 40 | 60 | 80 | 99;
}): Promise<Opportunity> {
  return request<Opportunity>("/opportunities", {
    method: "POST",
    body: JSON.stringify(input),
  });
}

export function moveOpportunity(id: string, stage: string): Promise<Opportunity> {
  return request<Opportunity>(`/opportunities/${id}/move`, {
    method: "POST",
    body: JSON.stringify({ stage }),
  });
}

export function updateOpportunity(
  id: string,
  input: {
    ownerUserId: string;
    value: number;
    estimatedCloseDate: string;
    currency: "EUR";
    probability: 20 | 40 | 60 | 80 | 99;
    stage?: string;
    status?: "open" | "won" | "lost";
  },
): Promise<Opportunity> {
  return request<Opportunity>(`/opportunities/${id}`, {
    method: "PATCH",
    body: JSON.stringify(input),
  });
}

export function deleteOpportunity(id: string): Promise<{ id: string }> {
  return request<{ id: string }>(`/opportunities/${id}`, {
    method: "DELETE",
  });
}

export function previewOpportunityImport(csv: string): Promise<OpportunityImportPreview> {
  return request<OpportunityImportPreview>("/opportunities/import/preview", {
    method: "POST",
    body: JSON.stringify({ csv }),
  });
}

export function applyOpportunityImport(rows: OpportunityImportInput[]): Promise<{ created: Opportunity[] }> {
  return request<{ created: Opportunity[] }>("/opportunities/import/apply", {
    method: "POST",
    body: JSON.stringify({ rows }),
  });
}

export function getActivities(opportunityId: string): Promise<Activity[]> {
  return request<Activity[]>(`/opportunities/${opportunityId}/activities`);
}

export function createActivity(
  opportunityId: string,
  input: {
    title: string;
    description?: string;
    type: string;
    dueDate?: string | null;
    assigneeUserId: string;
  },
): Promise<Activity> {
  return request<Activity>(`/opportunities/${opportunityId}/activities`, {
    method: "POST",
    body: JSON.stringify(input),
  });
}

export function updateActivity(
  opportunityId: string,
  activityId: string,
  input: {
    status?: string;
    title?: string;
    description?: string;
    type?: string;
    dueDate?: string | null;
    assigneeUserId?: string;
  },
): Promise<Activity> {
  return request<Activity>(`/opportunities/${opportunityId}/activities/${activityId}`, {
    method: "PATCH",
    body: JSON.stringify(input),
  });
}

export function addActivityChecklistItem(
  opportunityId: string,
  activityId: string,
  input: { label: string },
): Promise<Activity> {
  return request<Activity>(`/opportunities/${opportunityId}/activities/${activityId}/checklist`, {
    method: "POST",
    body: JSON.stringify(input),
  });
}

export function updateActivityChecklistItem(
  opportunityId: string,
  activityId: string,
  itemId: string,
  input: { label?: string; done?: boolean },
): Promise<Activity> {
  return request<Activity>(`/opportunities/${opportunityId}/activities/${activityId}/checklist/${itemId}`, {
    method: "PATCH",
    body: JSON.stringify(input),
  });
}

export function deleteActivityChecklistItem(
  opportunityId: string,
  activityId: string,
  itemId: string,
): Promise<Activity> {
  return request<Activity>(`/opportunities/${opportunityId}/activities/${activityId}/checklist/${itemId}`, {
    method: "DELETE",
  });
}

export function deleteActivity(opportunityId: string, activityId: string): Promise<{ id: string }> {
  return request<{ id: string }>(`/opportunities/${opportunityId}/activities/${activityId}`, {
    method: "DELETE",
  });
}

export function saveState(): Promise<{ filePath: string; savedAt: string }> {
  return request("/system/save", {
    method: "POST",
  });
}

export function loadState(): Promise<{ filePath: string; state: AppState }> {
  return request("/system/load", {
    method: "POST",
  });
}

export function getOpportunitiesExportUrl(): string {
  return `${baseUrl}/opportunities/export.csv`;
}
