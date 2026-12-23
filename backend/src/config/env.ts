import "dotenv/config";

const port = Number(process.env.PORT ?? 5000);

if (!Number.isInteger(port) || port <= 0) {
  throw new Error(`Invalid PORT value: ${process.env.PORT}`);
}

export const env = {
  nodeEnv: process.env.NODE_ENV ?? "development",
  port,
  corsOrigin: process.env.CORS_ORIGIN ?? "http://localhost:5173",
  mongodbUri: process.env.MONGODB_URI?.trim() ?? "",
  mongodbDbName: process.env.MONGODB_DB_NAME?.trim() || "advancerex",
} as const;
