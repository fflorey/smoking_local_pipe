import { Router } from "express";
import type { Request, Response } from "express";
import { z } from "zod";
import type { MemoryStore } from "../store/memoryStore.js";

const createActivitySchema = z.object({
  title: z.string().min(1),
  description: z.string().optional(),
  type: z.string().min(1),
  status: z.string().min(1).optional(),
  dueDate: z.string().datetime().nullable().optional(),
  assigneeUserId: z.string().min(1),
});

const updateActivitySchema = createActivitySchema.partial();
const createChecklistItemSchema = z.object({
  label: z.string().trim().min(1),
});
const updateChecklistItemSchema = z
  .object({
    label: z.string().trim().min(1).optional(),
    done: z.boolean().optional(),
  })
  .refine((value) => value.label !== undefined || value.done !== undefined, {
    message: "Checklist update requires at least one field",
  });

export function createActivitiesRouter(store: MemoryStore): Router {
  const router = Router({ mergeParams: true });

  router.get("/", (request: Request<{ id: string }>, response: Response) => {
    try {
      const activities = store.listActivities(request.params.id);
      response.json({ data: activities });
    } catch (error) {
      respondFromStoreError(response, error);
    }
  });

  router.post("/", (request: Request<{ id: string }>, response: Response) => {
    const parsed = createActivitySchema.safeParse(request.body);
    if (!parsed.success) {
      response.status(400).json({ error: parsed.error.flatten() });
      return;
    }

    try {
      const activity = store.createActivity(request.params.id, parsed.data);
      response.status(201).json({ data: activity });
    } catch (error) {
      respondFromStoreError(response, error);
    }
  });

  router.patch("/:activityId", (request: Request<{ id: string; activityId: string }>, response: Response) => {
    const parsed = updateActivitySchema.safeParse(request.body);
    if (!parsed.success) {
      response.status(400).json({ error: parsed.error.flatten() });
      return;
    }

    try {
      const activity = store.updateActivity(request.params.id, request.params.activityId, parsed.data);
      response.json({ data: activity });
    } catch (error) {
      respondFromStoreError(response, error);
    }
  });

  router.post(
    "/:activityId/checklist",
    (request: Request<{ id: string; activityId: string }>, response: Response) => {
      const parsed = createChecklistItemSchema.safeParse(request.body);
      if (!parsed.success) {
        response.status(400).json({ error: parsed.error.flatten() });
        return;
      }

      try {
        const activity = store.addChecklistItem(request.params.id, request.params.activityId, parsed.data);
        response.status(201).json({ data: activity });
      } catch (error) {
        respondFromStoreError(response, error);
      }
    },
  );

  router.patch(
    "/:activityId/checklist/:itemId",
    (request: Request<{ id: string; activityId: string; itemId: string }>, response: Response) => {
      const parsed = updateChecklistItemSchema.safeParse(request.body);
      if (!parsed.success) {
        response.status(400).json({ error: parsed.error.flatten() });
        return;
      }

      try {
        const activity = store.updateChecklistItem(
          request.params.id,
          request.params.activityId,
          request.params.itemId,
          parsed.data,
        );
        response.json({ data: activity });
      } catch (error) {
        respondFromStoreError(response, error);
      }
    },
  );

  router.delete(
    "/:activityId/checklist/:itemId",
    (request: Request<{ id: string; activityId: string; itemId: string }>, response: Response) => {
      try {
        const activity = store.deleteChecklistItem(request.params.id, request.params.activityId, request.params.itemId);
        response.json({ data: activity });
      } catch (error) {
        respondFromStoreError(response, error);
      }
    },
  );

  router.delete("/:activityId", (request: Request<{ id: string; activityId: string }>, response: Response) => {
    try {
      store.deleteActivity(request.params.id, request.params.activityId);
      response.json({ data: { id: request.params.activityId } });
    } catch (error) {
      respondFromStoreError(response, error);
    }
  });

  return router;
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
