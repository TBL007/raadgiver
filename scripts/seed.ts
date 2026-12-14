import { existsSync } from "node:fs";
import { loadEnvFile } from "node:process";
import { eq, inArray } from "drizzle-orm";
import { drizzle } from "drizzle-orm/mysql2";
import mysql from "mysql2/promise";
import * as schema from "@/db/schema";
import { seedBookings } from "./seedBookings";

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

/**
 * Login accounts. These use placeholder addresses on purpose: login codes are
 * sent to `user.email`, so real staff addresses must never be used here. The
 * real addresses from the school's page are only stored as `publicEmail`,
 * which is display only.
 */
const seedUsers = [
  {
    id: "seed-admin",
    name: "Administrator",
    email: "admin@example.test",
    role: "admin" as const,
  },
  {
    id: "seed-advisor-thomas",
    name: "Thomas Borthne-Skattum",
    email: "thomas@example.test",
    role: "advisor" as const,
  },
  {
    id: "seed-advisor-liv",
    name: "Liv Brox Nyvold",
    email: "liv@example.test",
    role: "advisor" as const,
  },
  {
    id: "seed-advisor-marit",
    name: "Marit Engdal",
    email: "marit@example.test",
    role: "advisor" as const,
  },
  {
    id: "seed-advisor-margrethe",
    name: "Margrethe Nilsen",
    email: "margrethe@example.test",
    role: "advisor" as const,
  },
  {
    id: "seed-advisor-guro",
    name: "Guro Leifson",
    email: "guro@example.test",
    role: "advisor" as const,
  },
];

/**
 * Advisors as listed on the school's current page. The description holds the
 * programs and classes as plain text with line breaks.
 */
const seedAdvisors = [
  {
    userId: "seed-advisor-thomas",
    title: "Utdannings- og yrkesrådgiver",
    description: [
      "Rådgiver for elever på:",
      "Elektro",
      "Informasjonsteknologi vg2",
      "Teknologi- og industrifag",
      "Salg, service og reiseliv vg2",
      "",
      "Klassene er: 1ELA-C, 2DELA+B, 3DATA+B, 2INF, 1TIA-C, 2KJTA+B, 2PINA+B, 2SALA+B",
    ].join("\n"),
    phone: "90119941",
    publicEmail: "thmbor@innlandetfylke.no",
  },
  {
    userId: "seed-advisor-liv",
    title: "Utdannings- og yrkesrådgiver",
    description: [
      "Rådgiver for elever på:",
      "Kunst, design og arkitektur",
      "Medier og kommunikasjon",
      "Medieproduksjon vg2",
      "STS",
      "",
      "Klassene er: 1ME, 3MOK, 1KDA+B, 2KDA, 2MED, 1STS",
    ].join("\n"),
    phone: "99024880",
    publicEmail: "livnyv@innlandetfylke.no",
  },
  {
    userId: "seed-advisor-marit",
    title: "Utdannings- og yrkesrådgiver",
    description: [
      "Rådgiver for elever på:",
      "Studiespesialisering",
      "Medier og kommunikasjon",
      "Informasjonsteknologi og medieproduksjon",
      "",
      "Klassene er: 1STD-F, 2STE-H, 3STD-F, 2MOK, 1IMC (med støtte fra koordinator)",
    ].join("\n"),
    phone: "90798281",
    publicEmail: "mateng@innlandetfylke.no",
  },
  {
    userId: "seed-advisor-margrethe",
    title: "Utdannings- og yrkesrådgiver",
    description: [
      "Rådgiver for elever på:",
      "Studiespesialiserende",
      "Salg, service og reiseliv",
      "",
      "Klassene er: 1STA-C, 2STA-D, 3STA-C, 1SRA+B",
    ].join("\n"),
    phone: "48480901",
    publicEmail: "magnil@innlandetfylke.no",
  },
  {
    userId: "seed-advisor-guro",
    title: "Utdannings- og yrkesrådgiver",
    description: [
      "Rådgiver for elever på:",
      "Frisør, blomster, interiør og eksponeringsdesign",
      "Søm og tekstilhåndverk med studiekompetanse",
      "Informasjonsteknologi og medieproduksjon",
      "Kunst, design og arkitektur",
      "",
      "Klassene er: 1FDA-C, 2FRI, 2IED, 3INT, 1DTA, 2SØT, 3SØT, 3KDA, 1IMA+B",
    ].join("\n"),
    phone: "48864063",
    publicEmail: "gurlei@innlandetfylke.no",
  },
];

/** Categories follow what the counselling offer on the current page lists. */
const seedCategories = [
  {
    name: "Valg av yrke og utdanning",
    description: "Veiledning i valg av yrke og utdanning, også i utlandet.",
    sortOrder: 10,
  },
  {
    name: "Frister, krav og finansiering",
    description: "Informasjon om frister, opptakskrav og finansiering.",
    sortOrder: 20,
  },
  {
    name: "Yrker og arbeidsmarked",
    description: "Informasjon om yrker og arbeidsmarkedet.",
    sortOrder: 30,
  },
  {
    name: "Jobbsøking",
    description: "Veiledning i å søke jobb.",
    sortOrder: 40,
  },
  {
    name: "Informasjon og veiledningsverktøy",
    description: "Hjelp til å finne informasjon og bruke veiledningsverktøy.",
    sortOrder: 50,
  },
];

const schoolLocationName = "Hamar katedralskole – Ringgata 235";
const onlineLocationName = "Digitalt møte (Teams)";

const seedLocations = [
  {
    name: schoolLocationName,
    address: "Ringgata 235, 2315 Hamar",
  },
  {
    name: onlineLocationName,
    address: "Digitalt, lenke sendes på e-post",
  },
];

/**
 * Weekly rules. The school's page does not publish counselling hours, so these
 * windows are placeholders that make the booking flow testable. Each advisor
 * has two or three windows on different weekdays, at both locations, and at
 * least one advisor has two windows on the same day (morning and afternoon).
 */
const seedRules = [
  {
    userId: "seed-advisor-thomas",
    weekday: 1,
    startMinute: 9 * 60,
    endMinute: 12 * 60,
    locationName: schoolLocationName,
  },
  {
    userId: "seed-advisor-thomas",
    weekday: 1,
    startMinute: 13 * 60,
    endMinute: 15 * 60,
    locationName: onlineLocationName,
  },
  {
    userId: "seed-advisor-thomas",
    weekday: 3,
    startMinute: 9 * 60,
    endMinute: 15 * 60,
    locationName: schoolLocationName,
  },
  {
    userId: "seed-advisor-liv",
    weekday: 2,
    startMinute: 10 * 60,
    endMinute: 16 * 60,
    locationName: schoolLocationName,
  },
  {
    userId: "seed-advisor-liv",
    weekday: 4,
    startMinute: 10 * 60,
    endMinute: 14 * 60,
    locationName: schoolLocationName,
  },
  {
    userId: "seed-advisor-liv",
    weekday: 4,
    startMinute: 14 * 60 + 30,
    endMinute: 16 * 60,
    locationName: onlineLocationName,
  },
  {
    userId: "seed-advisor-marit",
    weekday: 1,
    startMinute: 12 * 60,
    endMinute: 16 * 60,
    locationName: schoolLocationName,
  },
  {
    userId: "seed-advisor-marit",
    weekday: 3,
    startMinute: 9 * 60,
    endMinute: 12 * 60,
    locationName: onlineLocationName,
  },
  {
    userId: "seed-advisor-margrethe",
    weekday: 2,
    startMinute: 9 * 60,
    endMinute: 13 * 60,
    locationName: schoolLocationName,
  },
  {
    userId: "seed-advisor-margrethe",
    weekday: 5,
    startMinute: 10 * 60,
    endMinute: 14 * 60,
    locationName: onlineLocationName,
  },
  {
    userId: "seed-advisor-guro",
    weekday: 3,
    startMinute: 10 * 60,
    endMinute: 15 * 60,
    locationName: schoolLocationName,
  },
  {
    userId: "seed-advisor-guro",
    weekday: 5,
    startMinute: 9 * 60,
    endMinute: 12 * 60,
    locationName: schoolLocationName,
  },
  {
    userId: "seed-advisor-guro",
    weekday: 5,
    startMinute: 13 * 60,
    endMinute: 15 * 60,
    locationName: onlineLocationName,
  },
];

/**
 * Data from earlier versions of this seed. It is deactivated, not deleted, so
 * bookings that point at it stay intact.
 */
const legacyAdvisorUserIds = ["seed-advisor-ola", "seed-advisor-kari"];
const legacyCategoryNames = [
  "Studieveiledning",
  "Karriereveiledning",
  "Praksis og utplassering",
];
const legacyLocationNames = [
  "Hamar – Storgata 10",
  "Lillehammer – Kirkegata 5",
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
    description: "Hva du kan få i stipend og lån, og hvordan du søker om det.",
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
    description: "Ledige stillinger, CV-verktøy og råd om jobbsøking fra NAV.",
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
    new Date(now.getTime() - 63 * 24 * 60 * 60 * 1000),
  );
  const validTo = formatIsoDate(
    new Date(now.getTime() + 84 * 24 * 60 * 60 * 1000),
  );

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

  // Retire data from earlier versions of the seed without deleting it.
  await db
    .update(schema.advisor)
    .set({ active: false, disabledAt: now, updatedAt: now })
    .where(inArray(schema.advisor.userId, legacyAdvisorUserIds));
  await db
    .update(schema.category)
    .set({ active: false, updatedAt: now })
    .where(inArray(schema.category.name, legacyCategoryNames));
  await db
    .update(schema.location)
    .set({ active: false, updatedAt: now })
    .where(inArray(schema.location.name, legacyLocationNames));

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
  const advisorIdByUserId = new Map(
    advisorRows.map((advisor) => [advisor.userId, advisor.id]),
  );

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

  if (advisorIds.length !== seedAdvisors.length) {
    throw new Error("Seed data is incomplete: advisors are missing");
  }

  // Rules and category links have no natural unique key, so rebuild them for
  // the seeded advisors only. Existing bookings are left untouched.
  await db
    .delete(schema.advisorCategory)
    .where(inArray(schema.advisorCategory.advisorId, advisorIds));
  await db
    .delete(schema.availabilityRule)
    .where(inArray(schema.availabilityRule.advisorId, advisorIds));

  // Advisors offer different combinations, so the public lists and the
  // booking form show a realistic spread. Every category is offered by at
  // least two advisors.
  const seedAdvisorCategoryNames: Record<string, string[]> = {
    "seed-advisor-thomas": [
      "Valg av yrke og utdanning",
      "Frister, krav og finansiering",
      "Yrker og arbeidsmarked",
      "Informasjon og veiledningsverktøy",
    ],
    "seed-advisor-liv": [
      "Valg av yrke og utdanning",
      "Frister, krav og finansiering",
      "Jobbsøking",
    ],
    "seed-advisor-marit": [
      "Valg av yrke og utdanning",
      "Yrker og arbeidsmarked",
      "Jobbsøking",
      "Informasjon og veiledningsverktøy",
    ],
    "seed-advisor-margrethe": [
      "Frister, krav og finansiering",
      "Yrker og arbeidsmarked",
      "Jobbsøking",
    ],
    "seed-advisor-guro": [
      "Valg av yrke og utdanning",
      "Jobbsøking",
      "Informasjon og veiledningsverktøy",
    ],
  };

  const advisorCategoryLinks = advisorRows.flatMap((advisorRow) =>
    (seedAdvisorCategoryNames[advisorRow.userId] ?? []).map((name) => {
      const categoryId = categoryIdByName.get(name);

      if (!categoryId) {
        throw new Error(`Seed category is missing: ${name}`);
      }

      return { advisorId: advisorRow.id, categoryId };
    }),
  );

  await db.insert(schema.advisorCategory).values(advisorCategoryLinks);

  const ruleRows = seedRules.map((rule) => {
    const advisorId = advisorIdByUserId.get(rule.userId);
    const locationId = locationIdByName.get(rule.locationName);

    if (!advisorId || !locationId) {
      throw new Error(`Seed rule is incomplete for ${rule.userId}`);
    }

    return {
      advisorId,
      weekday: rule.weekday,
      startMinute: rule.startMinute,
      endMinute: rule.endMinute,
      locationId,
      validFrom,
      validTo,
      updatedAt: now,
    };
  });

  await db.insert(schema.availabilityRule).values(ruleRows);

  // Exceptions across advisors, both past and future, so every kind is
  // visible in development. The dates move with "now" on each run.
  const dateOffset = (days: number) =>
    formatIsoDate(new Date(now.getTime() + days * 24 * 60 * 60 * 1000));

  const seedExceptions = [
    {
      userId: "seed-advisor-thomas",
      date: nextWednesday(now),
      type: "blocked" as const,
      startMinute: null,
      endMinute: null,
      locationName: null,
      note: "Planleggingsdag",
    },
    {
      userId: "seed-advisor-liv",
      date: dateOffset(3),
      type: "blocked" as const,
      startMinute: 11 * 60,
      endMinute: 13 * 60,
      locationName: null,
      note: "Møte",
    },
    {
      userId: "seed-advisor-marit",
      date: dateOffset(4),
      type: "extra" as const,
      startMinute: 16 * 60,
      endMinute: 18 * 60,
      locationName: onlineLocationName,
      note: "Kveldsveiledning",
    },
    {
      userId: "seed-advisor-margrethe",
      date: dateOffset(5),
      type: "locationOverride" as const,
      startMinute: null,
      endMinute: null,
      locationName: onlineLocationName,
      note: "Hjemmekontor",
    },
    {
      userId: "seed-advisor-guro",
      date: dateOffset(-10),
      type: "blocked" as const,
      startMinute: null,
      endMinute: null,
      locationName: null,
      note: "Syk",
    },
    {
      userId: "seed-advisor-liv",
      date: dateOffset(-5),
      type: "blocked" as const,
      startMinute: 12 * 60,
      endMinute: 14 * 60,
      locationName: null,
      note: "Annet oppdrag",
    },
  ];

  await db
    .delete(schema.availabilityException)
    .where(inArray(schema.availabilityException.advisorId, advisorIds));

  const exceptionRows = seedExceptions.map((exception) => {
    const advisorId = advisorIdByUserId.get(exception.userId);

    if (!advisorId) {
      throw new Error(`Seed exception is incomplete for ${exception.userId}`);
    }

    return {
      advisorId,
      date: exception.date,
      type: exception.type,
      startMinute: exception.startMinute,
      endMinute: exception.endMinute,
      locationId: exception.locationName
        ? (locationIdByName.get(exception.locationName) ?? null)
        : null,
      isAvailable: exception.type !== "blocked",
      note: exception.note,
      updatedAt: now,
    };
  });

  await db.insert(schema.availabilityException).values(exceptionRows);

  const categoryIdsByAdvisorId = new Map<number, number[]>();

  for (const link of advisorCategoryLinks) {
    const list = categoryIdsByAdvisorId.get(link.advisorId) ?? [];
    list.push(link.categoryId);
    categoryIdsByAdvisorId.set(link.advisorId, list);
  }

  const bookingAdvisors = advisorRows.map((advisorRow) => {
    const account = seedUsers.find((seedUser) => seedUser.id === advisorRow.userId);

    if (!account) {
      throw new Error(`Seed account is missing for ${advisorRow.userId}`);
    }

    return {
      id: advisorRow.id,
      userId: advisorRow.userId,
      name: account.name,
      email: account.email,
    };
  });

  const bookingSeed = await seedBookings({
    db,
    now,
    adminUserId: "seed-admin",
    advisors: bookingAdvisors,
    categoryIdsByAdvisorId,
    locations: locationRows.map((location) => ({
      id: location.id,
      name: location.name,
    })),
    rules: ruleRows.map((rule) => ({
      advisorId: rule.advisorId,
      weekday: rule.weekday,
      startMinute: rule.startMinute,
      endMinute: rule.endMinute,
      locationId: rule.locationId,
      validFrom: rule.validFrom,
      validTo: rule.validTo,
      active: true,
    })),
    exceptions: exceptionRows.map((exception) => ({
      advisorId: exception.advisorId,
      date: exception.date,
      type: exception.type,
      startMinute: exception.startMinute,
      endMinute: exception.endMinute,
      locationId: exception.locationId,
      note: exception.note,
    })),
  });

  if (bookingSeed.extraExceptions.length > 0) {
    await db.insert(schema.availabilityException).values(
      bookingSeed.extraExceptions.map((exception) => ({
        ...exception,
        isAvailable: true,
        updatedAt: now,
      })),
    );
  }

  console.info("Seed completed", {
    users: seedUsers.length,
    advisors: advisorIds.length,
    categories: seedCategories.length,
    locations: seedLocations.length,
    rules: ruleRows.length,
    exceptions: exceptionRows.length + bookingSeed.extraExceptions.length,
    topics: seedTopics.length,
    resources: seedResources.length,
  });

  console.info("Bookings by status", bookingSeed.counts);

  console.info("Management links (development):");

  for (const link of bookingSeed.links) {
    console.info(`  ${link.label}: ${link.url}`);
  }
}

seed()
  .catch((error: unknown) => {
    console.error("Seed failed", error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await pool.end();
  });
