import { Router } from "express";
import { z } from "zod";
import { previewOpportunityCsvImport } from "../domain/opportunityImport.js";
import type { MemoryStore } from "../store/memoryStore.js";

const createOpportunitySchema = z.object({
  title: z.string().min(1),
  customerCompany: z.string().min(1),
  ownerUserId: z.string().min(1),
  value: z.number().nonnegative(),
  estimatedCloseDate: z.string().date(),
  currency: z.literal("EUR").default("EUR"),
  probability: z.union([z.literal(20), z.literal(40), z.literal(60), z.literal(80), z.literal(99)]),
  stage: z.string().min(1).optional(),
  status: z.enum(["open", "won", "lost"]).optional(),
});

const updateOpportunitySchema = z.object({
  ownerUserId: z.string().min(1).optional(),
  value: z.number().nonnegative().optional(),
  estimatedCloseDate: z.string().date().optional(),
  currency: z.literal("EUR").optional(),
  probability: z.union([z.literal(20), z.literal(40), z.literal(60), z.literal(80), z.literal(99)]).optional(),
  stage: z.string().min(1).optional(),
  status: z.enum(["open", "won", "lost"]).optional(),
});

const moveOpportunitySchema = z.object({
  stage: z.string().min(1),
});

const importPreviewSchema = z.object({
  csv: z.string().min(1),
});

const importApplySchema = z.object({
  rows: z.array(createOpportunitySchema),
});

export function createOpportunitiesRouter(store: MemoryStore): Router {
  const router = Router();

  router.get("/", (_request, response) => {
    response.json({ data: store.listOpportunities() });
  });

  router.get("/export.csv", (_request, response) => {
    const opportunities = store.listOpportunities();
    const header = [
      "Title",
      "Customer Company",
      "Stage",
      "Owner",
      "Value",
      "Currency",
      "Probability",
      "Estimated Close Date",
      "Status",
      "Created At",
      "Updated At",
    ];

    const rows = opportunities.map((opportunity) => [
      opportunity.title,
      opportunity.customerCompany,
      opportunity.stage,
      opportunity.owner,
      String(opportunity.value),
      opportunity.currency,
      `${opportunity.probability}%`,
      opportunity.estimatedCloseDate,
      opportunity.status,
      opportunity.createdAt,
      opportunity.updatedAt,
    ]);

    const csv = [header, ...rows]
      .map((row) => row.map(escapeCsvValue).join(";"))
      .join("\n");

    const filename = `opportunities-${new Date().toISOString().slice(0, 10)}.csv`;
    response.setHeader("Content-Type", "text/csv; charset=utf-8");
    response.setHeader("Content-Disposition", `attachment; filename="${filename}"`);
    response.send(`\uFEFF${csv}\n`);
  });

  router.post("/import/preview", (request, response) => {
    const parsed = importPreviewSchema.safeParse(request.body);
    if (!parsed.success) {
      response.status(400).json({ error: parsed.error.flatten() });
      return;
    }

    const preview = previewOpportunityCsvImport(store.getState(), parsed.data.csv);
    response.json({ data: preview });
  });

  router.post("/import/apply", (request, response) => {
    const parsed = importApplySchema.safeParse(request.body);
    if (!parsed.success) {
      response.status(400).json({ error: parsed.error.flatten() });
      return;
    }

    try {
      const created = parsed.data.rows.map((input) => store.createOpportunity(input));
      response.status(201).json({ data: { created } });
    } catch (error) {
      response.status(400).json({ error: getErrorMessage(error) });
    }
  });

  router.post("/", (request, response) => {
    const parsed = createOpportunitySchema.safeParse(request.body);
    if (!parsed.success) {
      response.status(400).json({ error: parsed.error.flatten() });
      return;
    }

    try {
      const opportunity = store.createOpportunity(parsed.data);
      response.status(201).json({ data: opportunity });
    } catch (error) {
      response.status(400).json({ error: getErrorMessage(error) });
    }
  });

  router.patch("/:id", (request, response) => {
    const parsed = updateOpportunitySchema.safeParse(request.body);
    if (!parsed.success) {
      response.status(400).json({ error: parsed.error.flatten() });
      return;
    }

    try {
      const opportunity = store.updateOpportunity(request.params.id, parsed.data);
      response.json({ data: opportunity });
    } catch (error) {
      respondFromStoreError(response, error);
    }
  });

  router.post("/:id/move", (request, response) => {
    const parsed = moveOpportunitySchema.safeParse(request.body);
    if (!parsed.success) {
      response.status(400).json({ error: parsed.error.flatten() });
      return;
    }

    try {
      const opportunity = store.moveOpportunity(request.params.id, parsed.data);
      response.json({ data: opportunity });
    } catch (error) {
      respondFromStoreError(response, error);
    }
  });

  router.delete("/:id", (request, response) => {
    try {
      store.deleteOpportunity(request.params.id);
      response.json({ data: { id: request.params.id } });
    } catch (error) {
      respondFromStoreError(response, error);
    }
  });

  return router;
}

function escapeCsvValue(value: string): string {
  const normalized = value.replaceAll('"', '""');
  return `"${normalized}"`;
}

function respondFromStoreError(
  response: { status: (code: number) => { json: (body: unknown) => void } },
  error: unknown,
) {
  const message = getErrorMessage(error);
  const statusCode = message.startsWith("Unknown ") ? 404 : 400;
  response.status(statusCode).json({ error: message });
}

function getErrorMessage(error: unknown): string {
  return error instanceof Error ? error.message : "Unknown error";
}
