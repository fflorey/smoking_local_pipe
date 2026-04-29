import { Router } from "express";
import type { MemoryStore } from "../store/memoryStore.js";
import { loadStateFromFile, type StateSaveQueue } from "../store/persistence.js";

export function createSystemRouter(store: MemoryStore, saveQueue: StateSaveQueue): Router {
  const router = Router();

  router.get("/state", (_request, response) => {
    response.json({ data: store.getState() });
  });

  router.get("/stages", (request, response) => {
    const type = request.query.type === "pipeline" || request.query.type === "activity"
      ? request.query.type
      : undefined;

    response.json({ data: store.listStages(type) });
  });

  router.get("/users", (_request, response) => {
    response.json({ data: store.listUsers() });
  });

  router.post("/save", async (_request, response, next) => {
    try {
      const savedAt = await saveQueue.save(store.getState());
      store.markSaved(savedAt);
      response.json({ data: { filePath: saveQueue.filePath, savedAt } });
    } catch (error) {
      next(error);
    }
  });

  router.post("/load", async (_request, response, next) => {
    try {
      const state = await loadStateFromFile(saveQueue.filePath);
      store.replaceState(state);
      response.json({ data: { filePath: saveQueue.filePath, state: store.getState() } });
    } catch (error) {
      next(error);
    }
  });

  return router;
}
