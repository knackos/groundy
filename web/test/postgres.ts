import { randomBytes } from "node:crypto";
import { fileURLToPath } from "node:url";
import { PostgreSqlContainer } from "@testcontainers/postgresql";
import { Pool } from "pg";
import { migrate } from "@/db/migrate";

const path = (relative: string) =>
  fileURLToPath(new URL(relative, import.meta.url));

export const MIGRATIONS = path("../../db/migrations");

/** A migrated PostgreSQL in a container, with the owner and the read-only role of the web app. */
export async function startTestDatabase(): Promise<{
  admin: Pool;
  reader: Pool;
  stop(): Promise<void>;
}> {
  const readerPassword = randomBytes(12).toString("hex");
  const container = await new PostgreSqlContainer("postgres:18-alpine")
    .withEnvironment({ GROUNDY_READ_PASSWORD: readerPassword })
    .withCopyFilesToContainer([
      {
        source: path("../../db/init/01-roles.sql"),
        target: "/docker-entrypoint-initdb.d/01-roles.sql",
      },
    ])
    .start();

  const admin = new Pool({ connectionString: container.getConnectionUri() });
  const reader = new Pool({
    host: container.getHost(),
    port: container.getPort(),
    database: container.getDatabase(),
    user: "groundy_read",
    password: readerPassword,
  });
  await migrate(admin, MIGRATIONS);
  return {
    admin,
    reader,
    async stop() {
      await Promise.all([admin.end(), reader.end()]);
      await container.stop();
    },
  };
}
