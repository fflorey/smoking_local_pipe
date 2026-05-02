export interface Stage {
  id: string;
  name: string;
  type: "pipeline" | "activity";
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

export interface OpportunityImportInput {
  title: string;
  customerCompany: string;
  ownerUserId: string;
  value: number;
  estimatedCloseDate: string;
  currency: "EUR";
  probability: 20 | 40 | 60 | 80 | 99;
  stage?: string;
  status?: "open" | "won" | "lost";
}

export interface OpportunityImportNewRow {
  rowId: string;
  rowNumber: number;
  input: OpportunityImportInput;
}

export interface OpportunityImportDuplicateRow extends OpportunityImportNewRow {
  existingOpportunityId: string;
  existingOpportunityTitle: string;
  existingCustomerCompany: string;
}

export interface OpportunityImportInvalidRow {
  rowId: string;
  rowNumber: number;
  raw: Record<string, string>;
  errors: string[];
}

export interface OpportunityImportPreview {
  newRows: OpportunityImportNewRow[];
  duplicateRows: OpportunityImportDuplicateRow[];
  invalidRows: OpportunityImportInvalidRow[];
}
