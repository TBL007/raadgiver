import { existsSync } from "node:fs";
import { loadEnvFile } from "node:process";
import { eq, inArray } from "drizzle-orm";
import { drizzle } from "drizzle-orm/mysql2";
import mysql from "mysql2/promise";
import * as schema from "@/db/schema";

// The seed script runs outside Next.js, so load local env values explicitly.
for (const file of [".env.local", ".env"]) {
  if (existsSync(file)) {
    loadEnvFile(file);
  }
}

const isProduction = process.env.NODE_ENV === "production";

// Seed data contains known test accounts and must never run against a
// production database. Create real admins with `npm run admin:create`.
if (isProduction) {
  throw new Error(
    "Refusing to seed: NODE_ENV is production. Seed data is for development only.",
  );
}

const databaseUrl = process.env.DATABASE_URL;

if (!databaseUrl) {
  throw new Error("DATABASE_URL is not set");
}

const pool = mysql.createPool({
  uri: databaseUrl,
  charset: "utf8mb4",
  timezone: "Z",
  connectionLimit: 5,
  allowPublicKeyRetrieval: !isProduction,
});

const db = drizzle(pool, { schema, mode: "default" });

const seedUsers = [
  {
    id: "seed-admin",
    name: "Administrator",
    email: "admin@example.test",
    role: "admin" as const,
  },
  {
    id: "seed-advisor-ola",
    name: "Ola Nordmann",
    email: "advisor1@example.test",
    role: "advisor" as const,
  },
  {
    id: "seed-advisor-kari",
    name: "Kari Nordmann",
    email: "advisor2@example.test",
    role: "advisor" as const,
  },
];

const seedAdvisors = [
  {
    userId: "seed-advisor-ola",
    title: "Rådgiver for studiespørsmål",
    description:
      "Ansvar for studiespesialisering.\nKlasser: 2STA, 2STB og 3STA.",
    phone: "61234567",
    publicEmail: "advisor1@example.test",
  },
  {
    userId: "seed-advisor-kari",
    title: "Rådgiver for karriere og praksis",
    description:
      "Ansvar for yrkesfag og praksis.\nKlasser: 1TIP, 2TIP og 3TIP.",
    phone: "61234568",
    publicEmail: "advisor2@example.test",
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

/**
 * Topics used by the resource page filters. `slug` is what the URL parameter
 * `tema` contains, so it must stay lowercase and URL-safe.
 */
const seedTopics = [
  {
    slug: "studievalg",
    name: "Studievalg",
    description: "Yrker, utdanninger og veien videre etter videregående.",
    sortOrder: 10,
  },
  {
    slug: "opptak",
    name: "Opptak og søknad",
    description: "Frister, poeng og hvordan du søker opptak.",
    sortOrder: 20,
  },
  {
    slug: "okonomi",
    name: "Økonomi og stipend",
    description: "Stipend, lån og hva skolegangen koster.",
    sortOrder: 30,
  },
  {
    slug: "praksis",
    name: "Praksis og lærling",
    description: "Praksisplass, læretid og fagbrev.",
    sortOrder: 40,
  },
  {
    slug: "jobb",
    name: "Jobbsøking",
    description: "CV, søknad og ledige stillinger.",
    sortOrder: 50,
  },
  {
    slug: "utlandet",
    name: "Utdanning i utlandet",
    description: "Studere i utlandet, søknad og finansiering.",
    sortOrder: 60,
  },
  {
    slug: "trivsel",
    name: "Trivsel og skolehverdag",
    description: "Hjelp når skolehverdagen er vanskelig.",
    sortOrder: 70,
  },
];

/** Curated links. Every URL is checked against the official service. */
const seedResources = [
  {
    topicSlug: "studievalg",
    title: "Utforsk yrker og utdanninger",
    description:
      "Utdanning.no samler informasjon om yrker, utdanninger og hva de krever.",
    url: "https://utdanning.no/",
    provider: "Utdanning.no",
    type: "service" as const,
    sortOrder: 10,
  },
  {
    topicSlug: "studievalg",
    title: "Interessevelgeren",
    description:
      "Svar på noen spørsmål og få forslag til yrker og utdanninger som passer.",
    url: "https://utdanning.no/interessevelgeren/yrker",
    provider: "Utdanning.no",
    type: "tool" as const,
    sortOrder: 20,
  },
  {
    topicSlug: "studievalg",
    title: "Studier ved universitet og høgskole",
    description:
      "Oversikt over høyere utdanning, oppbygging og hva du kan studere.",
    url: "https://utdanning.no/tema/utdanning/universitet_og_hogskole",
    provider: "Utdanning.no",
    type: "guide" as const,
    sortOrder: 30,
  },
  {
    topicSlug: "opptak",
    title: "Samordna opptak",
    description:
      "Søknadsportalen for universitet og høgskole, med frister og svar.",
    url: "https://www.samordnaopptak.no/",
    provider: "Samordna opptak",
    type: "service" as const,
    sortOrder: 10,
  },
  {
    topicSlug: "opptak",
    title: "Slik søker du",
    description:
      "Steg for steg fra søknad til svar, med dokumentasjonskrav og frister.",
    url: "https://www.samordnaopptak.no/universitet-og-hogskole/slik-soker-du/",
    provider: "Samordna opptak",
    type: "guide" as const,
    sortOrder: 20,
  },
  {
    topicSlug: "opptak",
    title: "Poenggrenser",
    description:
      "Se hvor høye poeng du trengte for å komme inn på studier tidligere år.",
    url: "https://www.samordnaopptak.no/universitet-og-hogskole/poengberegning/poenggrenser.html",
    provider: "Samordna opptak",
    type: "service" as const,
    sortOrder: 30,
  },
  {
    topicSlug: "okonomi",
    title: "Stipend og lån",
    description:
      "Hva du kan få i stipend og lån, og hvordan du søker om det.",
    url: "https://lanekassen.no/nb-NO/stipend-og-lan/",
    provider: "Lånekassen",
    type: "service" as const,
    sortOrder: 10,
  },
  {
    topicSlug: "okonomi",
    title: "Stipend i videregående skole",
    description:
      "Regler for elever i videregående skole, med krav og søknadsfrister.",
    url: "https://lanekassen.no/nb-NO/stipend-og-lan/norge/videregaende-skole/",
    provider: "Lånekassen",
    type: "guide" as const,
    sortOrder: 20,
  },
  {
    topicSlug: "praksis",
    title: "Vilbli",
    description:
      "Kunnskapsdepartementets informasjon om fag- og yrkesopplæring, læretid og fagbrev.",
    url: "https://www.vilbli.no/nb/no",
    provider: "Vilbli",
    type: "service" as const,
    sortOrder: 10,
  },
  {
    topicSlug: "jobb",
    title: "Arbeidsplassen",
    description:
      "Ledige stillinger, CV-verktøy og råd om jobbsøking fra NAV.",
    url: "https://arbeidsplassen.nav.no/",
    provider: "NAV",
    type: "service" as const,
    sortOrder: 10,
  },
  {
    topicSlug: "jobb",
    title: "Lag CV",
    description: "Enkle maler og råd for å lage din første CV.",
    url: "https://arbeidsplassen.nav.no/cv",
    provider: "NAV",
    type: "tool" as const,
    sortOrder: 20,
  },
  {
    topicSlug: "utlandet",
    title: "Utdanning i utlandet",
    description:
      "Om å studere i utlandet: opptak, godkjenning og praktiske råd.",
    url: "https://utdanning.no/tema/utdanning/utdanning_i_utlandet",
    provider: "Utdanning.no",
    type: "guide" as const,
    sortOrder: 10,
  },
  {
    topicSlug: "utlandet",
    title: "Stipend og lån i utlandet",
    description:
      "Hva du kan få i støtte når du tar høyere utdanning utenfor Norge.",
    url: "https://lanekassen.no/nb-NO/stipend-og-lan/utland/hoyere-utdanning-i-utlandet/",
    provider: "Lånekassen",
    type: "guide" as const,
    sortOrder: 20,
  },
  {
    topicSlug: "trivsel",
    title: "Skole, jobb og framtid",
    description:
      "Ung.no svarer på spørsmål om skole, valg og hvem du kan snakke med.",
    url: "https://www.ung.no/supertema/skole-jobb-og-framtid",
    provider: "Ung.no",
    type: "service" as const,
    sortOrder: 10,
  },
];

/** Formats a Date as a plain UTC calendar date (YYYY-MM-DD). */
function formatIsoDate(date: Date): string {
  return date.toISOString().slice(0, 10);
}

/** Picks the next Wednesday, so the closed day lands inside the rules window. */
function nextWednesday(from: Date): string {
  const day = from.getUTCDay();
  const daysUntil = (3 - day + 7) % 7 || 7;
  const result = new Date(from.getTime() + daysUntil * 24 * 60 * 60 * 1000);

  return formatIsoDate(result);
}

async function seed() {
  const now = new Date();

  // The rules get a validity window so every weekday in the coming weeks has
  // available time, regardless of when the seed is run. Dates are plain Oslo
  // calendar dates (YYYY-MM-DD), which is how the schema stores them.
  const validFrom = formatIsoDate(
    new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000),
  );
  const validTo = formatIsoDate(
    new Date(now.getTime() + 84 * 24 * 60 * 60 * 1000),
  );
  const exceptionDate = nextWednesday(now);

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
          description: seedAdvisor.description,
          phone: seedAdvisor.phone,
          publicEmail: seedAdvisor.publicEmail,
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

  for (const seedTopic of seedTopics) {
    await db
      .insert(schema.resourceTopic)
      .values({ ...seedTopic, active: true, updatedAt: now })
      .onDuplicateKeyUpdate({
        set: {
          name: seedTopic.name,
          description: seedTopic.description,
          sortOrder: seedTopic.sortOrder,
          active: true,
          updatedAt: now,
        },
      });
  }

  const topicRows = await db
    .select({ id: schema.resourceTopic.id, slug: schema.resourceTopic.slug })
    .from(schema.resourceTopic);
  const topicIdBySlug = new Map(
    topicRows.map((topic) => [topic.slug, topic.id]),
  );

  for (const seedResource of seedResources) {
    const topicId = topicIdBySlug.get(seedResource.topicSlug);

    if (!topicId) {
      continue;
    }

    const values = {
      topicId,
      title: seedResource.title,
      description: seedResource.description,
      url: seedResource.url,
      provider: seedResource.provider,
      type: seedResource.type,
      sortOrder: seedResource.sortOrder,
      active: true,
      updatedAt: now,
    };

    // `url` has no unique constraint, so match on the URL to keep the seed
    // idempotent without creating duplicates on every run.
    const existing = await db
      .select({ id: schema.resource.id })
      .from(schema.resource)
      .where(eq(schema.resource.url, seedResource.url))
      .limit(1);

    if (existing[0]) {
      await db
        .update(schema.resource)
        .set(values)
        .where(eq(schema.resource.id, existing[0].id));
    } else {
      await db.insert(schema.resource).values(values);
    }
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
      validFrom,
      validTo,
      updatedAt: now,
    },
    {
      advisorId: olaAdvisorId,
      weekday: 3,
      startMinute: 9 * 60,
      endMinute: 15 * 60,
      locationId: hamarId,
      validFrom,
      validTo,
      updatedAt: now,
    },
    {
      advisorId: olaAdvisorId,
      weekday: 5,
      startMinute: 9 * 60,
      endMinute: 12 * 60,
      locationId: lillehammerId,
      validFrom,
      validTo,
      updatedAt: now,
    },
    {
      advisorId: kariAdvisorId,
      weekday: 2,
      startMinute: 10 * 60,
      endMinute: 16 * 60,
      locationId: lillehammerId,
      validFrom,
      validTo,
      updatedAt: now,
    },
    {
      advisorId: kariAdvisorId,
      weekday: 4,
      startMinute: 10 * 60,
      endMinute: 16 * 60,
      locationId: lillehammerId,
      validFrom,
      validTo,
      updatedAt: now,
    },
  ]);

  // One closed day so the exception handling is visible in development.
  await db
    .delete(schema.availabilityException)
    .where(inArray(schema.availabilityException.advisorId, advisorIds));
  await db.insert(schema.availabilityException).values({
    advisorId: olaAdvisorId,
    date: exceptionDate,
    startMinute: null,
    endMinute: null,
    locationId: null,
    isAvailable: false,
    note: "Planleggingsdag",
    updatedAt: now,
  });

  console.info("Seed completed", {
    users: seedUsers.length,
    advisors: advisorIds.length,
    categories: categoryRows.length,
    locations: locationRows.length,
    topics: seedTopics.length,
    resources: seedResources.length,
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
