import path from "node:path";
import { fileURLToPath } from "node:url";
import { createApp } from "./app.js";
import { MemoryStore } from "./store/memoryStore.js";
import { loadStateFromFile, StateSaveQueue } from "./store/persistence.js";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const port = Number(process.env.PORT ?? 3001);
const autosaveIntervalMs = Number(process.env.AUTOSAVE_INTERVAL_MS ?? 0);
const stateFilePath = process.env.STATE_FILE_PATH ?? path.resolve(__dirname, "../data/app-state.json");
const webDistPath = process.env.WEB_DIST_PATH ?? path.resolve(__dirname, "../../web/dist");

async function main() {
  const initialState = await loadStateFromFile(stateFilePath);
  const store = new MemoryStore(initialState);
  const saveQueue = new StateSaveQueue(stateFilePath);

  const app = createApp(store, saveQueue, { webDistPath });

  const server = app.listen(port, () => {
    console.log(`Server listening on http://localhost:${port}`);
    console.log(`State file: ${stateFilePath}`);
    console.log(`Web assets: ${webDistPath}`);
  });

  let autosaveTimer: NodeJS.Timeout | undefined;

  if (autosaveIntervalMs > 0) {
    autosaveTimer = setInterval(async () => {
      try {
        const savedAt = await saveQueue.save(store.getState());
        store.markSaved(savedAt);
      } catch (error) {
        console.error("Autosave failed", error);
      }
    }, autosaveIntervalMs);
  }

  const shutdown = async (signal: string) => {
    if (autosaveTimer) {
      clearInterval(autosaveTimer);
    }

    try {
      const savedAt = await saveQueue.save(store.getState());
      store.markSaved(savedAt);
      console.log(`State saved on ${signal}`);
    } catch (error) {
      console.error(`Failed to save state on ${signal}`, error);
    }

    server.close(() => {
      process.exit(0);
    });
  };

  process.on("SIGINT", () => void shutdown("SIGINT"));
  process.on("SIGTERM", () => void shutdown("SIGTERM"));
}

void main().catch((error) => {
  console.error("Failed to start server", error);
  process.exit(1);
});
