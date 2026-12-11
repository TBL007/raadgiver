import { randomUUID } from "node:crypto";
import { existsSync } from "node:fs";
import { loadEnvFile } from "node:process";
import { eq } from "drizzle-orm";
import { drizzle } from "drizzle-orm/mysql2";
import mysql from "mysql2/promise";
import { z } from "zod";
import * as schema from "@/db/schema";

// Scripts run outside Next.js, so load local env values explicitly.
for (const file of [".env.local", ".env"]) {
  if (existsSync(file)) {
    loadEnvFile(file);
  }
}

const databaseUrl = process.env.DATABASE_URL;

if (!databaseUrl) {
  throw new Error("DATABASE_URL is not set");
}

const emailSchema = z.email();
const nameSchema = z.string().trim().min(1).max(255);

/**
 * Reads the admin identity from the command line first and falls back to the
 * environment. Command line wins so two admins can be created in a row:
 *
 *   npm run admin:create -- fornavn.etternavn@example.com "Fornavn Etternavn"
 */
function readIdentity(): { email: string; name: string } {
  const [emailArg, ...nameArgs] = process.argv.slice(2);
  const rawEmail = emailArg ?? process.env.ADMIN_EMAIL ?? "";
  const rawName =
    nameArgs.join(" ").trim() || process.env.ADMIN_NAME?.trim() || "Administrator";

  const email = emailSchema.safeParse(rawEmail.trim().toLowerCase());
  const name = nameSchema.safeParse(rawName);

  if (!email.success) {
    throw new Error(
      "A valid email is required. Use `npm run admin:create -- <email> [name]` or set ADMIN_EMAIL.",
    );
  }

  if (!name.success) {
    throw new Error("Admin name must be between 1 and 255 characters.");
  }

  return { email: email.data, name: name.data };
}

async function createAdmin() {
  const { email, name } = readIdentity();
  const now = new Date();
  const pool = mysql.createPool({
    uri: databaseUrl,
    charset: "utf8mb4",
    timezone: "Z",
    connectionLimit: 1,
    allowPublicKeyRetrieval: process.env.NODE_ENV !== "production",
  });
  const db = drizzle(pool, { schema, mode: "default" });

  try {
    const existing = await db
      .select({ id: schema.user.id, role: schema.user.role })
      .from(schema.user)
      .where(eq(schema.user.email, email))
      .limit(1);

    if (existing[0]) {
      // Promote an existing account instead of creating a duplicate. The role
      // is the only thing that changes; the user keeps its sessions.
      await db
        .update(schema.user)
        .set({ name, role: "admin", emailVerified: true, updatedAt: now })
        .where(eq(schema.user.id, existing[0].id));

      console.info(
        existing[0].role === "admin"
          ? `Admin already exists: ${email} (${existing[0].id}). Name and verification updated.`
          : `Promoted existing user to admin: ${email} (${existing[0].id}).`,
      );
      return;
    }

    // Better Auth generates ids itself for accounts it creates. A UUID is the
    // same shape and keeps this insert compatible with the session tables.
    const id = randomUUID();

    await db.insert(schema.user).values({
      id,
      name,
      email,
      emailVerified: true,
      role: "admin",
      createdAt: now,
      updatedAt: now,
    });

    console.info(
      `Created admin: ${email} (${id}). Sign in at /logg-inn with a one-time code.`,
    );
  } finally {
    await pool.end();
  }
}

createAdmin().catch((error: unknown) => {
  console.error(
    "Could not create admin:",
    error instanceof Error ? error.message : error,
  );
  process.exitCode = 1;
});
