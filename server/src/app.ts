import { existsSync } from "node:fs";
import path from "node:path";
import cors from "cors";
import express from "express";
import { createActivitiesRouter } from "./routes/activities.js";
import { createOpportunitiesRouter } from "./routes/opportunities.js";
import { createSystemRouter } from "./routes/system.js";
import type { MemoryStore } from "./store/memoryStore.js";
import type { StateSaveQueue } from "./store/persistence.js";

interface AppOptions {
  webDistPath?: string;
}

const apiPrefixes = ["/health", "/opportunities", "/system"];
const localWebOrigins = [/^http:\/\/localhost:\d+$/, /^http:\/\/127\.0\.0\.1:\d+$/];

export function createApp(store: MemoryStore, saveQueue: StateSaveQueue, options: AppOptions = {}) {
  const app = express();

  app.use(cors({
    origin(origin, callback) {
      if (!origin || localWebOrigins.some((pattern) => pattern.test(origin))) {
        callback(null, true);
        return;
      }

      callback(new Error(`CORS origin not allowed: ${origin}`));
    },
  }));
  app.use(express.json());

  app.get("/health", (_request, response) => {
    response.json({ status: "ok" });
  });

  app.use("/opportunities", createOpportunitiesRouter(store));
  app.use("/opportunities/:id/activities", createActivitiesRouter(store));
  app.use("/system", createSystemRouter(store, saveQueue));

  if (options.webDistPath && existsSync(options.webDistPath)) {
    const indexPath = path.join(options.webDistPath, "index.html");

    app.use(express.static(options.webDistPath));
    app.get("*", (request, response) => {
      if (apiPrefixes.some((prefix) => request.path === prefix || request.path.startsWith(`${prefix}/`))) {
        response.status(404).json({ error: "Not found" });
        return;
      }

      response.sendFile(indexPath);
    });
  }

  app.use((error: unknown, _request: express.Request, response: express.Response, _next: express.NextFunction) => {
    const message = error instanceof Error ? error.message : "Unexpected server error";
    response.status(500).json({ error: message });
  });

  return app;
}
