import { resolveUser } from "./users.js";
import type { AppState, CreateOpportunityInput, Opportunity, Stage } from "./types.js";

export interface OpportunityImportNewRow {
  rowId: string;
  rowNumber: number;
  input: CreateOpportunityInput;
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

const requiredHeaders = ["Title", "Customer Company"];

export function previewOpportunityCsvImport(state: AppState, csv: string): OpportunityImportPreview {
  const parsed = parseCsv(csv);
  const preview: OpportunityImportPreview = {
    newRows: [],
    duplicateRows: [],
    invalidRows: [],
  };

  const missingHeaders = requiredHeaders.filter((header) => !parsed.headers.includes(header));
  if (missingHeaders.length > 0) {
    return {
      ...preview,
      invalidRows: [
        {
          rowId: "file",
          rowNumber: 1,
          raw: {},
          errors: [`Missing required CSV header(s): ${missingHeaders.join(", ")}`],
        },
      ],
    };
  }

  for (const row of parsed.rows) {
    const rowId = `row-${row.rowNumber}`;
    const parsedRow = parseOpportunityRow(state, row.values, row.rowNumber, rowId);

    if ("errors" in parsedRow) {
      preview.invalidRows.push(parsedRow);
      continue;
    }

    const duplicate = findDuplicateOpportunity(state.opportunities, parsedRow.input);
    if (duplicate) {
      preview.duplicateRows.push({
        ...parsedRow,
        existingOpportunityId: duplicate.id,
        existingOpportunityTitle: duplicate.title,
        existingCustomerCompany: duplicate.customerCompany,
      });
      continue;
    }

    preview.newRows.push(parsedRow);
  }

  return preview;
}

function parseOpportunityRow(
  state: AppState,
  raw: Record<string, string>,
  rowNumber: number,
  rowId: string,
): OpportunityImportNewRow | OpportunityImportInvalidRow {
  const errors: string[] = [];
  const title = getCell(raw, "Title");
  const customerCompany = getCell(raw, "Customer Company");
  const stageCell = getCell(raw, "Stage");
  const ownerCell = getCell(raw, "Owner");
  const valueCell = getCell(raw, "Value");
  const currencyCell = getCell(raw, "Currency") || "EUR";
  const probabilityCell = getCell(raw, "Probability");
  const estimatedCloseDateCell = getCell(raw, "Estimated Close Date");
  const statusCell = getCell(raw, "Status") || "open";

  if (!title) {
    errors.push("Title is required");
  }
  if (!customerCompany) {
    errors.push("Customer Company is required");
  }

  const stage = resolvePipelineStage(state.stages, stageCell);
  if (!stage) {
    errors.push(stageCell ? `Unknown stage: ${stageCell}` : "Stage is required");
  }

  const owner = resolveUser(state.users, {
    userId: ownerCell,
    username: ownerCell,
    displayName: ownerCell,
  });
  if (!owner) {
    errors.push(ownerCell ? `Unknown owner: ${ownerCell}` : "Owner is required");
  }

  const value = parseEuroNumber(valueCell);
  if (value === null || value < 0) {
    errors.push("Value must be a non-negative number");
  }

  if (currencyCell !== "EUR") {
    errors.push("Currency must be EUR");
  }

  const probability = parseProbability(probabilityCell);
  if (!probability) {
    errors.push("Probability must be one of 20, 40, 60, 80, or 99");
  }

  const estimatedCloseDate = normalizeDate(estimatedCloseDateCell);
  if (!estimatedCloseDate) {
    errors.push("Estimated Close Date must use YYYY-MM-DD or DD.MM.YYYY");
  }

  const status = parseStatus(statusCell);
  if (!status) {
    errors.push("Status must be open, won, or lost");
  }

  if (errors.length > 0 || !stage || !owner || value === null || !probability || !status || !estimatedCloseDate) {
    return {
      rowId,
      rowNumber,
      raw,
      errors,
    };
  }

  return {
    rowId,
    rowNumber,
    input: {
      title,
      customerCompany,
      stage: stage.id,
      ownerUserId: owner.id,
      value,
      estimatedCloseDate,
      currency: "EUR",
      probability,
      status,
    },
  };
}

function parseCsv(csv: string): { headers: string[]; rows: Array<{ rowNumber: number; values: Record<string, string> }> } {
  const text = csv.replace(/^\uFEFF/, "").replace(/\r\n/g, "\n").replace(/\r/g, "\n");
  const records = parseCsvRecords(text).filter((record) => record.some((cell) => cell.trim().length > 0));
  const headers = records[0]?.map((header) => header.trim()) ?? [];
  const rows = records.slice(1).map((record, index) => {
    const values: Record<string, string> = {};
    headers.forEach((header, headerIndex) => {
      values[header] = record[headerIndex]?.trim() ?? "";
    });

    return {
      rowNumber: index + 2,
      values,
    };
  });

  return { headers, rows };
}

function parseCsvRecords(text: string): string[][] {
  const delimiter = detectDelimiter(text);
  const records: string[][] = [];
  let record: string[] = [];
  let cell = "";
  let quoted = false;

  for (let index = 0; index < text.length; index += 1) {
    const char = text[index];
    const next = text[index + 1];

    if (char === '"') {
      if (quoted && next === '"') {
        cell += '"';
        index += 1;
      } else {
        quoted = !quoted;
      }
      continue;
    }

    if (!quoted && char === delimiter) {
      record.push(cell);
      cell = "";
      continue;
    }

    if (!quoted && char === "\n") {
      record.push(cell);
      records.push(record);
      record = [];
      cell = "";
      continue;
    }

    cell += char;
  }

  record.push(cell);
  records.push(record);

  return records;
}

function detectDelimiter(text: string): ";" | "," {
  const firstLine = text.split(/\r?\n/, 1)[0] ?? "";
  const semicolonCount = (firstLine.match(/;/g) ?? []).length;
  const commaCount = (firstLine.match(/,/g) ?? []).length;
  return semicolonCount >= commaCount ? ";" : ",";
}

function getCell(row: Record<string, string>, name: string): string {
  return row[name]?.trim() ?? "";
}

function resolvePipelineStage(stages: Stage[], value: string): Stage | null {
  const normalized = normalizeText(value);
  if (!normalized) {
    return null;
  }

  return stages.find((stage) =>
    stage.type === "pipeline" && (normalizeText(stage.id) === normalized || normalizeText(stage.name) === normalized)
  ) ?? null;
}

function findDuplicateOpportunity(opportunities: Opportunity[], input: CreateOpportunityInput): Opportunity | null {
  const title = normalizeText(input.title);
  const customerCompany = normalizeText(input.customerCompany);
  return opportunities.find((opportunity) =>
    normalizeText(opportunity.title) === title && normalizeText(opportunity.customerCompany) === customerCompany
  ) ?? null;
}

function normalizeText(value: string): string {
  return value.trim().replace(/\s+/g, " ").toLowerCase();
}

function parseEuroNumber(value: string): number | null {
  const normalized = value.trim().replace(/\./g, "").replace(",", ".");
  if (!normalized) {
    return null;
  }

  const parsed = Number(normalized);
  return Number.isFinite(parsed) ? parsed : null;
}

function parseProbability(value: string): Opportunity["probability"] | null {
  const parsed = Number(value.replace("%", "").trim());
  return [20, 40, 60, 80, 99].includes(parsed) ? parsed as Opportunity["probability"] : null;
}

function normalizeDate(value: string): string | null {
  const trimmed = value.trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) {
    return trimmed;
  }

  const germanDate = /^(\d{1,2})\.(\d{1,2})\.(\d{2}|\d{4})$/.exec(trimmed);
  if (!germanDate) {
    return null;
  }

  const day = Number(germanDate[1]);
  const month = Number(germanDate[2]);
  const year = germanDate[3].length === 2 ? 2000 + Number(germanDate[3]) : Number(germanDate[3]);
  const date = new Date(Date.UTC(year, month - 1, day));

  if (
    date.getUTCFullYear() !== year ||
    date.getUTCMonth() !== month - 1 ||
    date.getUTCDate() !== day
  ) {
    return null;
  }

  return `${String(year).padStart(4, "0")}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
}

function parseStatus(value: string): Opportunity["status"] | null {
  if (value === "open" || value === "won" || value === "lost") {
    return value;
  }

  return null;
}
