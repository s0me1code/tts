import {
  bigint,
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

export const accounts = pgTable("accounts", {
  id: uuid("id").defaultRandom().primaryKey(),
  workosUserId: text("workos_user_id").notNull().unique(),
  email: text("email").notNull(),
  communitySharing: communitySharingEnum("community_sharing")
    .notNull()
    .default("pending"),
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

export type Account = typeof accounts.$inferSelect
export type CommunitySharing = Account["communitySharing"]
export type Model = typeof models.$inferSelect
export type Voice = typeof voices.$inferSelect
export type Tag = typeof tags.$inferSelect
export type TagGroup = typeof tagGroups.$inferSelect
