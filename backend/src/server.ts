import app from "./app.js";
import { env } from "./config/env.js";
import { connectDatabase, disconnectDatabase } from "./db/client.js";
import { ensureIndexes } from "./db/indexes.js";

async function bootstrap(): Promise<void> {
  try {
    const db = await connectDatabase();
    if (db) {
      await ensureIndexes(db);
      console.log("[advancerex-db] Core MongoDB indexes verified");
    }
  } catch (error) {
    console.error("[advancerex-db] Failed to connect to MongoDB:", error);
  }

  const server = app.listen(env.port, () => {
    console.log(
      `[advancerex-backend] listening on http://localhost:${env.port} (${env.nodeEnv})`
    );
  });

  function shutdown(signal: string): void {
    console.log(`[advancerex-backend] ${signal} received, shutting down`);
    server.close(async () => {
      await disconnectDatabase();
      process.exit(0);
    });
  }

  process.on("SIGINT", () => shutdown("SIGINT"));
  process.on("SIGTERM", () => shutdown("SIGTERM"));
}

void bootstrap();
