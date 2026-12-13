import {
  bigint,
  boolean,
  char,
  date,
  datetime,
  index,
  int,
  json,
  mysqlEnum,
  mysqlTable,
  primaryKey,
  smallint,
  text,
  tinyint,
  uniqueIndex,
  varchar,
  type AnyMySqlColumn,
} from "drizzle-orm/mysql-core";

export const userRoleValues = ["advisor", "admin"] as const;
export type UserRole = (typeof userRoleValues)[number];

export const bookingStatusValues = [
  "booked",
  "cancelledByStudent",
  "cancelledByAdvisor",
  "completed",
  "noShow",
] as const;
export type BookingStatus = (typeof bookingStatusValues)[number];

export const availabilityExceptionTypeValues = [
  "blocked",
  "extra",
  "locationOverride",
] as const;
export type AvailabilityExceptionType =
  (typeof availabilityExceptionTypeValues)[number];

export const emailTypeValues = [
  "confirmation",
  "reminder",
  "locationChanged",
  "cancelled",
  "changed",
] as const;
export type EmailType = (typeof emailTypeValues)[number];

export const emailStatusValues = [
  "pending",
  "sending",
  "sent",
  "failed",
  "skipped",
] as const;
export type EmailStatus = (typeof emailStatusValues)[number];

export const resourceTypeValues = ["guide", "service", "video", "tool"] as const;
export type ResourceType = (typeof resourceTypeValues)[number];

/**
 * Better Auth user. The app only allows advisor and admin accounts.
 * Users are created by the seed script or an admin, never by public sign-up.
 */
export const user = mysqlTable("user", {
  id: varchar("id", { length: 64 }).primaryKey(),
  name: varchar("name", { length: 255 }).notNull(),
  email: varchar("email", { length: 320 }).notNull().unique(),
  emailVerified: boolean("emailVerified").notNull().default(false),
  image: text("image"),
  role: mysqlEnum("role", userRoleValues).notNull().default("advisor"),
  createdAt: datetime("createdAt").notNull().$defaultFn(() => new Date()),
  updatedAt: datetime("updatedAt").notNull().$defaultFn(() => new Date()).$onUpdate(() => new Date()),
});

export const session = mysqlTable(
  "session",
  {
    id: varchar("id", { length: 64 }).primaryKey(),
    userId: varchar("userId", { length: 64 })
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    token: varchar("token", { length: 255 }).notNull().unique(),
    expiresAt: datetime("expiresAt").notNull(),
    ipAddress: varchar("ipAddress", { length: 64 }),
    userAgent: text("userAgent"),
    createdAt: datetime("createdAt").notNull().$defaultFn(() => new Date()),
    updatedAt: datetime("updatedAt").notNull().$defaultFn(() => new Date()).$onUpdate(() => new Date()),
  },
  (table) => [index("session_userId_index").on(table.userId)],
);

export const account = mysqlTable(
  "account",
  {
    id: varchar("id", { length: 64 }).primaryKey(),
    userId: varchar("userId", { length: 64 })
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    providerId: varchar("providerId", { length: 64 }).notNull(),
    accountId: varchar("accountId", { length: 255 }).notNull(),
    accessToken: text("accessToken"),
    refreshToken: text("refreshToken"),
    idToken: text("idToken"),
    accessTokenExpiresAt: datetime("accessTokenExpiresAt"),
    refreshTokenExpiresAt: datetime("refreshTokenExpiresAt"),
    scope: text("scope"),
    password: text("password"),
    createdAt: datetime("createdAt").notNull().$defaultFn(() => new Date()),
    updatedAt: datetime("updatedAt").notNull().$defaultFn(() => new Date()).$onUpdate(() => new Date()),
  },
  (table) => [index("account_userId_index").on(table.userId)],
);

export const verification = mysqlTable(
  "verification",
  {
    id: varchar("id", { length: 64 }).primaryKey(),
    identifier: varchar("identifier", { length: 255 }).notNull(),
    value: text("value").notNull(),
    expiresAt: datetime("expiresAt").notNull(),
    createdAt: datetime("createdAt").notNull().$defaultFn(() => new Date()),
    updatedAt: datetime("updatedAt").notNull().$defaultFn(() => new Date()).$onUpdate(() => new Date()),
  },
  (table) => [index("verification_identifier_index").on(table.identifier)],
);

/**
 * Advisor profile connected to a Better Auth user. Advisors are disabled,
 * never deleted, so existing bookings keep their history.
 */
export const advisor = mysqlTable(
  "advisor",
  {
    id: int("id").autoincrement().primaryKey(),
    userId: varchar("userId", { length: 64 })
      .notNull()
      .unique()
      .references(() => user.id, { onDelete: "cascade" }),
    title: varchar("title", { length: 120 }).notNull().default("Rådgiver"),
    /** Public name on the advisor card. Falls back to the user name. */
    displayName: varchar("displayName", { length: 255 }),
    /** Order in public lists. Lower comes first. */
    sortOrder: int("sortOrder").notNull().default(0),
    /**
     * Free text shown on the public advisor card. Line breaks are preserved in
     * the UI. Which programmes and classes the advisor covers lives here as
     * plain text, never in separate columns or a markdown parser.
     */
    description: text("description"),
    phone: varchar("phone", { length: 32 }),
    publicEmail: varchar("publicEmail", { length: 320 }),
    photoUrl: varchar("photoUrl", { length: 500 }),
    /**
     * Public bearer token for the advisor's calendar subscription. Stored in
     * plain text because the advisor needs to be able to copy the link later.
     * Regenerating the token invalidates the previous subscription link.
     */
    feedToken: varchar("feedToken", { length: 64 }).unique(),
    active: boolean("active").notNull().default(true),
    disabledAt: datetime("disabledAt"),
    createdAt: datetime("createdAt").notNull().$defaultFn(() => new Date()),
    updatedAt: datetime("updatedAt").notNull().$defaultFn(() => new Date()).$onUpdate(() => new Date()),
  },
  (table) => [index("advisor_active_index").on(table.active)],
);

export const category = mysqlTable("category", {
  id: int("id").autoincrement().primaryKey(),
  name: varchar("name", { length: 120 }).notNull().unique(),
  description: text("description"),
  sortOrder: int("sortOrder").notNull().default(0),
  active: boolean("active").notNull().default(true),
  createdAt: datetime("createdAt").notNull().$defaultFn(() => new Date()),
  updatedAt: datetime("updatedAt").notNull().$defaultFn(() => new Date()).$onUpdate(() => new Date()),
});

export const advisorCategory = mysqlTable(
  "advisorCategory",
  {
    advisorId: int("advisorId")
      .notNull()
      .references(() => advisor.id, { onDelete: "cascade" }),
    categoryId: int("categoryId")
      .notNull()
      .references(() => category.id, { onDelete: "cascade" }),
  },
  (table) => [
    primaryKey({
      name: "advisorCategory_advisorId_categoryId_pk",
      columns: [table.advisorId, table.categoryId],
    }),
    index("advisorCategory_categoryId_index").on(table.categoryId),
  ],
);

export const location = mysqlTable("location", {
  id: int("id").autoincrement().primaryKey(),
  name: varchar("name", { length: 120 }).notNull().unique(),
  address: varchar("address", { length: 255 }).notNull(),
  /** Optional link to a video meeting for online counselling. */
  onlineUrl: varchar("onlineUrl", { length: 500 }),
  active: boolean("active").notNull().default(true),
  createdAt: datetime("createdAt").notNull().$defaultFn(() => new Date()),
  updatedAt: datetime("updatedAt").notNull().$defaultFn(() => new Date()).$onUpdate(() => new Date()),
});

/**
 * Recurring weekly availability in Europe/Oslo. Weekday uses ISO numbering:
 * 1 = Monday, 7 = Sunday. Times are minutes from local midnight.
 */
export const availabilityRule = mysqlTable(
  "availabilityRule",
  {
    id: int("id").autoincrement().primaryKey(),
    advisorId: int("advisorId")
      .notNull()
      .references(() => advisor.id, { onDelete: "cascade" }),
    weekday: tinyint("weekday").notNull(),
    startMinute: smallint("startMinute").notNull(),
    endMinute: smallint("endMinute").notNull(),
    locationId: int("locationId")
      .notNull()
      .references(() => location.id, { onDelete: "restrict" }),
    validFrom: date("validFrom", { mode: "string" }),
    validTo: date("validTo", { mode: "string" }),
    /** Inactive rules stay in the list but are ignored by availability. */
    active: boolean("active").notNull().default(true),
    createdAt: datetime("createdAt").notNull().$defaultFn(() => new Date()),
    updatedAt: datetime("updatedAt").notNull().$defaultFn(() => new Date()).$onUpdate(() => new Date()),
  },
  (table) => [
    index("availabilityRule_advisor_weekday_index").on(
      table.advisorId,
      table.weekday,
    ),
    index("availabilityRule_locationId_index").on(table.locationId),
  ],
);

/**
 * A single-day override of the weekly rules. `isAvailable = false` closes the
 * day or a time range; `isAvailable = true` adds extra availability.
 */
export const availabilityException = mysqlTable(
  "availabilityException",
  {
    id: int("id").autoincrement().primaryKey(),
    advisorId: int("advisorId")
      .notNull()
      .references(() => advisor.id, { onDelete: "cascade" }),
    date: date("date", { mode: "string" }).notNull(),
    /**
     * `blocked` closes the day or a time range, `extra` opens an extra window
     * with its own location and `locationOverride` moves every window that day
     * to a different location. `isAvailable` mirrors this for the availability
     * calculation: false only for `blocked`.
     */
    type: mysqlEnum("type", availabilityExceptionTypeValues)
      .notNull()
      .default("blocked"),
    startMinute: smallint("startMinute"),
    endMinute: smallint("endMinute"),
    locationId: int("locationId").references(() => location.id, {
      onDelete: "restrict",
    }),
    isAvailable: boolean("isAvailable").notNull().default(true),
    note: varchar("note", { length: 255 }),
    createdAt: datetime("createdAt").notNull().$defaultFn(() => new Date()),
    updatedAt: datetime("updatedAt").notNull().$defaultFn(() => new Date()).$onUpdate(() => new Date()),
  },
  (table) => [
    index("availabilityException_advisor_date_index").on(
      table.advisorId,
      table.date,
    ),
    index("availabilityException_locationId_index").on(table.locationId),
  ],
);

/**
 * A booking stores a snapshot of the location in addition to the location id,
 * so the confirmation remains readable if the location is later renamed.
 */
export const booking = mysqlTable(
  "booking",
  {
    id: varchar("id", { length: 36 }).primaryKey(),
    advisorId: int("advisorId")
      .notNull()
      .references(() => advisor.id, { onDelete: "restrict" }),
    studentName: varchar("studentName", { length: 120 }).notNull(),
    studentEmail: varchar("studentEmail", { length: 320 }).notNull(),
    studentPhone: varchar("studentPhone", { length: 32 }),
    startAt: datetime("startAt").notNull(),
    endAt: datetime("endAt").notNull(),
    durationMinutes: smallint("durationMinutes").notNull(),
    /** The chosen category, plus a snapshot of its name for old bookings. */
    categoryId: int("categoryId").references(() => category.id, {
      onDelete: "restrict",
    }),
    categoryName: varchar("categoryName", { length: 120 }),
    /** Optional note from the student, max 500 characters (validated). */
    reason: text("reason"),
    status: mysqlEnum("status", bookingStatusValues).notNull().default("booked"),
    locationId: int("locationId")
      .notNull()
      .references(() => location.id, { onDelete: "restrict" }),
    locationName: varchar("locationName", { length: 120 }).notNull(),
    locationAddress: varchar("locationAddress", { length: 255 }).notNull(),
    manageTokenHash: char("manageTokenHash", { length: 64 }).notNull().unique(),
    /**
     * The management token encrypted with AES-256-GCM under
     * TOKEN_ENCRYPTION_KEY, stored as `iv.tag.cipher` in base64url. Reminders
     * and location-change emails need the link after the request that created
     * the booking is gone. Lookups still use manageTokenHash only.
     */
    manageTokenEnc: text("manageTokenEnc"),
    /** Set on a new booking that replaces an older one, for traceability. */
    replacesBookingId: varchar("replacesBookingId", { length: 36 }).references(
      (): AnyMySqlColumn => booking.id,
      { onDelete: "set null" },
    ),
    /**
     * Calendar sequence. Starts at 0 and increases on every change that
     * affects the calendar entry (cancel, change, location change).
     */
    sequence: int("sequence").notNull().default(0),
    reminderSentAt: datetime("reminderSentAt"),
    cancelledAt: datetime("cancelledAt"),
    /** Optional reason from the student, max 500 characters (validated). */
    cancelReason: text("cancelReason"),
    createdAt: datetime("createdAt").notNull().$defaultFn(() => new Date()),
    updatedAt: datetime("updatedAt").notNull().$defaultFn(() => new Date()).$onUpdate(() => new Date()),
  },
  (table) => [
    index("booking_advisor_start_index").on(table.advisorId, table.startAt),
    index("booking_studentEmail_index").on(table.studentEmail),
    index("booking_locationId_index").on(table.locationId),
    index("booking_categoryId_index").on(table.categoryId),
    index("booking_replacesBookingId_index").on(table.replacesBookingId),
  ],
);

/**
 * One row per occupied 15-minute slot. The composite primary key is the
 * database-level guarantee against double booking.
 */
export const bookingSlot = mysqlTable(
  "bookingSlot",
  {
    advisorId: int("advisorId")
      .notNull()
      .references(() => advisor.id, { onDelete: "restrict" }),
    slotStart: datetime("slotStart").notNull(),
    bookingId: varchar("bookingId", { length: 36 })
      .notNull()
      .references(() => booking.id, { onDelete: "cascade" }),
  },
  (table) => [
    primaryKey({
      name: "bookingSlot_advisorId_slotStart_pk",
      columns: [table.advisorId, table.slotStart],
    }),
    index("bookingSlot_bookingId_index").on(table.bookingId),
  ],
);

export const emailOutbox = mysqlTable(
  "emailOutbox",
  {
    id: int("id").autoincrement().primaryKey(),
    /**
     * Booking emails only (confirmation, reminder, locationChanged, cancelled,
     * changed). Login codes are sent directly by the auth callback and are
     * never written here, because the queue would otherwise store the code.
     * The message itself is rendered at send time, so no email text is stored.
     */
    bookingId: varchar("bookingId", { length: 36 })
      .notNull()
      .references(() => booking.id, { onDelete: "cascade" }),
    type: mysqlEnum("type", emailTypeValues).notNull(),
    /** Student or advisor address. Each recipient gets its own row. */
    toEmail: varchar("toEmail", { length: 320 }).notNull(),
    status: mysqlEnum("status", emailStatusValues).notNull().default("pending"),
    attempts: int("attempts").notNull().default(0),
    sendAfter: datetime("sendAfter").notNull(),
    /**
     * Set when a worker claims the row. A `sending` row whose claim is older
     * than ten minutes is considered abandoned and can be reclaimed.
     */
    claimedAt: datetime("claimedAt"),
    sentAt: datetime("sentAt"),
    /** Error code only, never the message, recipient or personal data. */
    lastError: text("lastError"),
    createdAt: datetime("createdAt").notNull().$defaultFn(() => new Date()),
  },
  (table) => [
    index("emailOutbox_bookingId_index").on(table.bookingId),
    uniqueIndex("emailOutbox_booking_type_toEmail_sendAfter_unique").on(
      table.bookingId,
      table.type,
      table.toEmail,
      table.sendAfter,
    ),
    index("emailOutbox_status_sendAfter_index").on(
      table.status,
      table.sendAfter,
    ),
    index("emailOutbox_status_claimedAt_index").on(
      table.status,
      table.claimedAt,
    ),
  ],
);

export const auditLog = mysqlTable(
  "auditLog",
  {
    id: bigint("id", { mode: "number", unsigned: true })
      .autoincrement()
      .primaryKey(),
    actorUserId: varchar("actorUserId", { length: 64 }).references(
      () => user.id,
      { onDelete: "set null" },
    ),
    action: varchar("action", { length: 80 }).notNull(),
    entityType: varchar("entityType", { length: 64 }).notNull(),
    entityId: varchar("entityId", { length: 64 }).notNull(),
    metadata: json("metadata").$type<Record<string, unknown>>(),
    createdAt: datetime("createdAt").notNull().$defaultFn(() => new Date()),
  },
  (table) => [
    index("auditLog_actorUserId_index").on(table.actorUserId),
    index("auditLog_entity_index").on(table.entityType, table.entityId),
  ],
);

export const siteContent = mysqlTable("siteContent", {
  id: int("id").autoincrement().primaryKey(),
  contentKey: varchar("contentKey", { length: 120 }).notNull().unique(),
  value: text("value").notNull(),
  updatedByUserId: varchar("updatedByUserId", { length: 64 }).references(
    () => user.id,
    { onDelete: "set null" },
  ),
  updatedAt: datetime("updatedAt").notNull().$defaultFn(() => new Date()).$onUpdate(() => new Date()),
});

/** A subject area used to group the curated resources on /ressurser. */
export const resourceTopic = mysqlTable("resourceTopic", {
  id: int("id").autoincrement().primaryKey(),
  slug: varchar("slug", { length: 80 }).notNull().unique(),
  name: varchar("name", { length: 120 }).notNull(),
  description: text("description"),
  sortOrder: int("sortOrder").notNull().default(0),
  active: boolean("active").notNull().default(true),
  createdAt: datetime("createdAt").notNull().$defaultFn(() => new Date()),
  updatedAt: datetime("updatedAt").notNull().$defaultFn(() => new Date()).$onUpdate(() => new Date()),
});

/**
 * A curated external resource. Links point to official sources such as
 * vilbli.no, udir.no and lanekassen.no.
 */
export const resource = mysqlTable(
  "resource",
  {
    id: int("id").autoincrement().primaryKey(),
    topicId: int("topicId")
      .notNull()
      .references(() => resourceTopic.id, { onDelete: "restrict" }),
    title: varchar("title", { length: 200 }).notNull(),
    description: text("description").notNull(),
    url: varchar("url", { length: 500 }).notNull(),
    provider: varchar("provider", { length: 120 }).notNull(),
    type: mysqlEnum("type", resourceTypeValues).notNull().default("guide"),
    sortOrder: int("sortOrder").notNull().default(0),
    active: boolean("active").notNull().default(true),
    createdAt: datetime("createdAt").notNull().$defaultFn(() => new Date()),
    updatedAt: datetime("updatedAt").notNull().$defaultFn(() => new Date()).$onUpdate(() => new Date()),
  },
  (table) => [
    index("resource_topicId_index").on(table.topicId),
    index("resource_active_index").on(table.active),
  ],
);
