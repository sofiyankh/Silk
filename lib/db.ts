import { PrismaClient } from "@prisma/client";

declare global {
  var prisma: PrismaClient | undefined;
}

// In development, talk to Postgres directly (DIRECT_URL) instead of through
// Supabase's PgBouncer pooler. The pooler is tuned for many short-lived
// serverless invocations (connection_limit=1) and starves a single long-lived
// dev server of connections, surfacing as P2024 "Timed out fetching a new
// connection from the connection pool". Production keeps using DATABASE_URL.
function resolveDatabaseUrl(): string | undefined {
  if (process.env.NODE_ENV !== "production" && process.env.DIRECT_URL) {
    return process.env.DIRECT_URL;
  }
  return process.env.DATABASE_URL;
}

export const db =
  globalThis.prisma ||
  new PrismaClient({
    datasources: { db: { url: resolveDatabaseUrl() } },
    log: process.env.NODE_ENV === "development" ? ["error", "warn"] : ["error"],
  });

if (process.env.NODE_ENV !== "production") {
  globalThis.prisma = db;
}
