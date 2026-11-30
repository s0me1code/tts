import {
  type AnyPgColumn,
  bigint,
  integer,
  pgEnum,
  pgTable,
  primaryKey,
  text,
  timestamp,
  unique,
  uuid,
} from "drizzle-orm/pg-core"

export const communitySharingEnum = pgEnum("community_sharing", [
  "pending",
  "declined",
  "approved",
])

export const visibilityEnum = pgEnum("visibility", ["private", "public"])

export const tierEnum = pgEnum("tier", [
  "S",
  "A",
  "B",
  "C",
  "D",
  "F",
  "unranked",
])

export const accounts = pgTable("accounts", {
  id: uuid("id").defaultRandom().primaryKey(),
  workosUserId: text("workos_user_id").notNull().unique(),
  email: text("email").notNull(),
  communitySharing: communitySharingEnum("community_sharing")
    .notNull()
    .default("pending"),
  favoritesCollectionId: uuid("favorites_collection_id").references(
    (): AnyPgColumn => collections.id,
    { onDelete: "set null" }
  ),
  createdAt: timestamp("created_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
})

export const models = pgTable("models", {
  id: text("id").primaryKey(),
  name: text("name").notNull(),
  engine: text("engine").notNull(),
  sizeBytes: bigint("size_bytes", { mode: "number" }).notNull(),
  hardwareRequirements: text("hardware_requirements").notNull(),
  downloadSource: text("download_source").notNull(),
  createdAt: timestamp("created_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
})

export const tagGroups = pgTable("tag_groups", {
  id: text("id").primaryKey(),
  name: text("name").notNull().unique(),
})

export const tags = pgTable(
  "tags",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    groupId: text("group_id")
      .notNull()
      .references(() => tagGroups.id, { onDelete: "cascade" }),
    name: text("name").notNull(),
  },
  (table) => [unique().on(table.groupId, table.name)]
)

export const voices = pgTable("voices", {
  id: uuid("id").defaultRandom().primaryKey(),
  name: text("name").notNull(),
  modelId: text("model_id")
    .notNull()
    .references(() => models.id, { onDelete: "restrict" }),
  engineVoiceId: text("engine_voice_id").notNull().unique(),
  /** Null for curated catalog voices; set for user-cloned voices. */
  accountId: uuid("account_id").references(() => accounts.id, {
    onDelete: "cascade",
  }),
  visibility: visibilityEnum("visibility").notNull().default("public"),
  /** R2 object key; null when this voice has no original clip (e.g. Kokoro). */
  originalSampleKey: text("original_sample_key"),
  /** R2 object key for the curated processed preview clip. */
  processedSampleKey: text("processed_sample_key"),
  createdAt: timestamp("created_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
})

export const voiceTags = pgTable(
  "voice_tags",
  {
    voiceId: uuid("voice_id")
      .notNull()
      .references(() => voices.id, { onDelete: "cascade" }),
    tagId: uuid("tag_id")
      .notNull()
      .references(() => tags.id, { onDelete: "cascade" }),
  },
  (table) => [primaryKey({ columns: [table.voiceId, table.tagId] })]
)

export const collections = pgTable("collections", {
  id: uuid("id").defaultRandom().primaryKey(),
  accountId: uuid("account_id")
    .notNull()
    .references(() => accounts.id, { onDelete: "cascade" }),
  name: text("name").notNull(),
  visibility: visibilityEnum("visibility").notNull().default("private"),
  createdAt: timestamp("created_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
})

export const collectionVoices = pgTable(
  "collection_voices",
  {
    collectionId: uuid("collection_id")
      .notNull()
      .references(() => collections.id, { onDelete: "cascade" }),
    voiceId: uuid("voice_id")
      .notNull()
      .references(() => voices.id, { onDelete: "cascade" }),
    position: integer("position").notNull().default(0),
  },
  (table) => [primaryKey({ columns: [table.collectionId, table.voiceId] })]
)

export const tierLists = pgTable("tier_lists", {
  id: uuid("id").defaultRandom().primaryKey(),
  accountId: uuid("account_id")
    .notNull()
    .references(() => accounts.id, { onDelete: "cascade" }),
  name: text("name").notNull(),
  visibility: visibilityEnum("visibility").notNull().default("private"),
  createdAt: timestamp("created_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
})

export const tierEntries = pgTable(
  "tier_entries",
  {
    tierListId: uuid("tier_list_id")
      .notNull()
      .references(() => tierLists.id, { onDelete: "cascade" }),
    voiceId: uuid("voice_id")
      .notNull()
      .references(() => voices.id, { onDelete: "cascade" }),
    tier: tierEnum("tier").notNull(),
    position: integer("position").notNull().default(0),
  },
  (table) => [primaryKey({ columns: [table.tierListId, table.voiceId] })]
)

export const voiceVotes = pgTable(
  "voice_votes",
  {
    voiceId: uuid("voice_id")
      .notNull()
      .references(() => voices.id, { onDelete: "cascade" }),
    accountId: uuid("account_id")
      .notNull()
      .references(() => accounts.id, { onDelete: "cascade" }),
    value: integer("value").notNull().default(1),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [primaryKey({ columns: [table.voiceId, table.accountId] })]
)

export const tierListVotes = pgTable(
  "tier_list_votes",
  {
    tierListId: uuid("tier_list_id")
      .notNull()
      .references(() => tierLists.id, { onDelete: "cascade" }),
    accountId: uuid("account_id")
      .notNull()
      .references(() => accounts.id, { onDelete: "cascade" }),
    value: integer("value").notNull().default(1),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [primaryKey({ columns: [table.tierListId, table.accountId] })]
)

export type Account = typeof accounts.$inferSelect
export type CommunitySharing = Account["communitySharing"]
export type Visibility = (typeof visibilityEnum.enumValues)[number]
export type Tier = (typeof tierEnum.enumValues)[number]
export type Model = typeof models.$inferSelect
export type Voice = typeof voices.$inferSelect
export type Tag = typeof tags.$inferSelect
export type TagGroup = typeof tagGroups.$inferSelect
export type Collection = typeof collections.$inferSelect
export type CollectionVoice = typeof collectionVoices.$inferSelect
export type TierList = typeof tierLists.$inferSelect
export type TierEntry = typeof tierEntries.$inferSelect
