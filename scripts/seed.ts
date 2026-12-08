import { existsSync } from "node:fs";
import { loadEnvFile } from "node:process";
import { inArray } from "drizzle-orm";
import { drizzle } from "drizzle-orm/mysql2";
import mysql from "mysql2/promise";
import * as schema from "@/db/schema";

// The seed script runs outside Next.js, so load local env values explicitly.
for (const file of [".env.local", ".env"]) {
  if (existsSync(file)) {
    loadEnvFile(file);
  }
}

const databaseUrl = process.env.DATABASE_URL;

if (!databaseUrl) {
  throw new Error("DATABASE_URL is not set");
}

const pool = mysql.createPool({
  uri: databaseUrl,
  charset: "utf8mb4",
  connectionLimit: 5,
  allowPublicKeyRetrieval: process.env.NODE_ENV !== "production",
});

const db = drizzle(pool, { schema, mode: "default" });

const seedUsers = [
  {
    id: "seed-admin",
    name: "Administrator",
    email: "admin@example.com",
    role: "admin" as const,
  },
  {
    id: "seed-advisor-ola",
    name: "Ola Nordmann",
    email: "ola.nordmann@example.com",
    role: "advisor" as const,
  },
  {
    id: "seed-advisor-kari",
    name: "Kari Nordmann",
    email: "kari.nordmann@example.com",
    role: "advisor" as const,
  },
];

const seedAdvisors = [
  {
    userId: "seed-advisor-ola",
    title: "Rådgiver for studiespørsmål",
    phone: "61234567",
  },
  {
    userId: "seed-advisor-kari",
    title: "Rådgiver for karriere og praksis",
    phone: "61234568",
  },
];

const seedCategories = [
  {
    name: "Studieveiledning",
    description: "Spørsmål om studievalg, opptak og studiehverdagen.",
    sortOrder: 10,
  },
  {
    name: "Karriereveiledning",
    description: "Hjelp med jobbsøking, CV og videre karrierevalg.",
    sortOrder: 20,
  },
  {
    name: "Praksis og utplassering",
    description: "Spørsmål om praksisplass og utplassering i bedrift.",
    sortOrder: 30,
  },
];

const seedLocations = [
  {
    name: "Hamar – Storgata 10",
    address: "Storgata 10, 2317 Hamar",
  },
  {
    name: "Lillehammer – Kirkegata 5",
    address: "Kirkegata 5, 2609 Lillehammer",
  },
];

async function seed() {
  const now = new Date();

  for (const seedUser of seedUsers) {
    await db
      .insert(schema.user)
      .values({
        ...seedUser,
        emailVerified: true,
        updatedAt: now,
      })
      .onDuplicateKeyUpdate({
        set: {
          name: seedUser.name,
          role: seedUser.role,
          emailVerified: true,
          updatedAt: now,
        },
      });
  }

  for (const seedAdvisor of seedAdvisors) {
    await db
      .insert(schema.advisor)
      .values({
        ...seedAdvisor,
        active: true,
        updatedAt: now,
      })
      .onDuplicateKeyUpdate({
        set: {
          title: seedAdvisor.title,
          phone: seedAdvisor.phone,
          active: true,
          disabledAt: null,
          updatedAt: now,
        },
      });
  }

  for (const seedCategory of seedCategories) {
    await db
      .insert(schema.category)
      .values({ ...seedCategory, active: true, updatedAt: now })
      .onDuplicateKeyUpdate({
        set: {
          description: seedCategory.description,
          sortOrder: seedCategory.sortOrder,
          active: true,
          updatedAt: now,
        },
      });
  }

  for (const seedLocation of seedLocations) {
    await db
      .insert(schema.location)
      .values({ ...seedLocation, active: true, updatedAt: now })
      .onDuplicateKeyUpdate({
        set: {
          address: seedLocation.address,
          active: true,
          updatedAt: now,
        },
      });
  }

  const advisorRows = await db
    .select({ id: schema.advisor.id, userId: schema.advisor.userId })
    .from(schema.advisor)
    .where(
      inArray(
        schema.advisor.userId,
        seedAdvisors.map((advisor) => advisor.userId),
      ),
    );

  const advisorIds = advisorRows.map((advisor) => advisor.id);
  const olaAdvisorId = advisorRows.find(
    (advisor) => advisor.userId === "seed-advisor-ola",
  )?.id;
  const kariAdvisorId = advisorRows.find(
    (advisor) => advisor.userId === "seed-advisor-kari",
  )?.id;

  const categoryRows = await db
    .select({ id: schema.category.id, name: schema.category.name })
    .from(schema.category);
  const locationRows = await db
    .select({ id: schema.location.id, name: schema.location.name })
    .from(schema.location);

  const categoryIdByName = new Map(
    categoryRows.map((category) => [category.name, category.id]),
  );
  const locationIdByName = new Map(
    locationRows.map((location) => [location.name, location.id]),
  );

  const hamarId = locationIdByName.get("Hamar – Storgata 10");
  const lillehammerId = locationIdByName.get("Lillehammer – Kirkegata 5");

  if (
    advisorIds.length === 0 ||
    !olaAdvisorId ||
    !kariAdvisorId ||
    !hamarId ||
    !lillehammerId
  ) {
    throw new Error("Seed data is incomplete");
  }

  // Rules and category links have no natural unique key, so rebuild them for
  // the seeded advisors only. Existing bookings are left untouched.
  await db
    .delete(schema.advisorCategory)
    .where(inArray(schema.advisorCategory.advisorId, advisorIds));
  await db
    .delete(schema.availabilityRule)
    .where(inArray(schema.availabilityRule.advisorId, advisorIds));

  const advisorCategoryLinks = [
    {
      advisorId: olaAdvisorId,
      categoryId: categoryIdByName.get("Studieveiledning"),
    },
    {
      advisorId: olaAdvisorId,
      categoryId: categoryIdByName.get("Karriereveiledning"),
    },
    {
      advisorId: kariAdvisorId,
      categoryId: categoryIdByName.get("Studieveiledning"),
    },
    {
      advisorId: kariAdvisorId,
      categoryId: categoryIdByName.get("Praksis og utplassering"),
    },
  ].filter(
    (link): link is { advisorId: number; categoryId: number } =>
      link.categoryId !== undefined,
  );

  if (advisorCategoryLinks.length > 0) {
    await db.insert(schema.advisorCategory).values(advisorCategoryLinks);
  }

  await db.insert(schema.availabilityRule).values([
    {
      advisorId: olaAdvisorId,
      weekday: 1,
      startMinute: 9 * 60,
      endMinute: 15 * 60,
      locationId: hamarId,
      updatedAt: now,
    },
    {
      advisorId: olaAdvisorId,
      weekday: 3,
      startMinute: 9 * 60,
      endMinute: 15 * 60,
      locationId: hamarId,
      updatedAt: now,
    },
    {
      advisorId: olaAdvisorId,
      weekday: 5,
      startMinute: 9 * 60,
      endMinute: 12 * 60,
      locationId: lillehammerId,
      updatedAt: now,
    },
    {
      advisorId: kariAdvisorId,
      weekday: 2,
      startMinute: 10 * 60,
      endMinute: 16 * 60,
      locationId: lillehammerId,
      updatedAt: now,
    },
    {
      advisorId: kariAdvisorId,
      weekday: 4,
      startMinute: 10 * 60,
      endMinute: 16 * 60,
      locationId: lillehammerId,
      updatedAt: now,
    },
  ]);

  console.info("Seed completed", {
    users: seedUsers.length,
    advisors: advisorIds.length,
    categories: categoryRows.length,
    locations: locationRows.length,
  });
}

seed()
  .catch((error: unknown) => {
    console.error("Seed failed", error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await pool.end();
  });
