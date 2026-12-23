import { MongoClient, type Db } from "mongodb";

import { env } from "../config/env.js";

let client: MongoClient | null = null;
let database: Db | null = null;

export interface DatabaseHealth {
  status: "connected" | "disconnected" | "not_configured";
  dbName: string;
  latencyMs?: number;
}

export async function connectDatabase(): Promise<Db | null> {
  if (!env.mongodbUri) {
    console.warn(
      "[advancerex-db] MONGODB_URI is not set in backend/.env — running without MongoDB connection."
    );
    return null;
  }

  if (database) {
    return database;
  }

  const nextClient = new MongoClient(env.mongodbUri, {
    maxPoolSize: 20,
    minPoolSize: 2,
    serverSelectionTimeoutMS: 5000,
    retryWrites: true,
    w: "majority",
  });

  await nextClient.connect();
  await nextClient.db(env.mongodbDbName).command({ ping: 1 });

  client = nextClient;
  database = nextClient.db(env.mongodbDbName);

  console.log(
    `[advancerex-db] Connected to MongoDB database "${env.mongodbDbName}"`
  );
  return database;
}

export function getMongoClient(): MongoClient {
  if (!client) {
    throw new Error(
      "MongoDB client is not initialized. Set MONGODB_URI and call connectDatabase() first."
    );
  }
  return client;
}

export function getDb(): Db {
  if (!database) {
    throw new Error(
      "MongoDB database is not initialized. Set MONGODB_URI and call connectDatabase() first."
    );
  }
  return database;
}

export async function checkDatabaseHealth(): Promise<DatabaseHealth> {
  if (!env.mongodbUri) {
    return { status: "not_configured", dbName: env.mongodbDbName };
  }

  if (!database) {
    return { status: "disconnected", dbName: env.mongodbDbName };
  }

  const startedAt = Date.now();
  try {
    await database.command({ ping: 1 });
    return {
      status: "connected",
      dbName: env.mongodbDbName,
      latencyMs: Date.now() - startedAt,
    };
  } catch {
    return { status: "disconnected", dbName: env.mongodbDbName };
  }
}

export async function disconnectDatabase(): Promise<void> {
  if (!client) return;
  await client.close();
  client = null;
  database = null;
  console.log("[advancerex-db] MongoDB connection closed");
}
