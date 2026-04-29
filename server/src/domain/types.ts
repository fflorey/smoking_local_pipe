export type StageType = "pipeline" | "activity";

export interface Stage {
  id: string;
  name: string;
  type: StageType;
  position: number;
}

export interface AppUser {
  id: string;
  username: string;
  displayName: string;
  email?: string;
}

export interface Opportunity {
  id: string;
  title: string;
  customerCompany: string;
  stage: string;
  owner: string;
  ownerUserId: string;
  ownerUsername: string;
  value: number;
  estimatedCloseDate: string;
  currency: "EUR";
  probability: 20 | 40 | 60 | 80 | 99;
  status: "open" | "won" | "lost";
  createdAt: string;
  updatedAt: string;
}

export interface ChecklistItem {
  id: string;
  label: string;
  done: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface Activity {
  id: string;
  opportunityId: string;
  title: string;
  description: string;
  type: string;
  status: string;
  dueDate: string | null;
  assignee: string;
  assigneeUserId: string;
  assigneeUsername: string;
  checklist: ChecklistItem[];
  createdAt: string;
  updatedAt: string;
}

export interface AppState {
  stages: Stage[];
  users: AppUser[];
  opportunities: Opportunity[];
  activities: Activity[];
  meta: {
    version: number;
    lastSavedAt: string | null;
  };
}

export interface CreateOpportunityInput {
  title: string;
  customerCompany: string;
  ownerUserId: string;
  value: number;
  estimatedCloseDate: string;
  currency?: Opportunity["currency"];
  probability: Opportunity["probability"];
  stage?: string;
  status?: Opportunity["status"];
}

export interface UpdateOpportunityInput {
  ownerUserId?: string;
  value?: number;
  estimatedCloseDate?: string;
  currency?: Opportunity["currency"];
  probability?: Opportunity["probability"];
  stage?: string;
  status?: Opportunity["status"];
}

export interface MoveOpportunityInput {
  stage: string;
}

export interface CreateActivityInput {
  title: string;
  description?: string;
  type: string;
  status?: string;
  dueDate?: string | null;
  assigneeUserId: string;
}

export interface UpdateActivityInput {
  title?: string;
  description?: string;
  type?: string;
  status?: string;
  dueDate?: string | null;
  assigneeUserId?: string;
}

export interface CreateChecklistItemInput {
  label: string;
}

export interface UpdateChecklistItemInput {
  label?: string;
  done?: boolean;
}
