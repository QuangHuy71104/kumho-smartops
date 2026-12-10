import { existsSync } from "node:fs";
import process from "node:process";

if (!process.env.MIGRATION_DATABASE_URL?.trim() && existsSync(".env.local")) {
  process.loadEnvFile(".env.local");
}

const migrationDatabaseUrl = process.env.MIGRATION_DATABASE_URL?.trim();
if (!migrationDatabaseUrl) throw new Error("MIGRATION_DATABASE_URL is required in .env.local or the current environment.");

await import("./migrate.mjs");
process.env.DATABASE_URL = migrationDatabaseUrl;
await import("./seed-relational-data.mjs");
await import("./seed-work-center.mjs");
