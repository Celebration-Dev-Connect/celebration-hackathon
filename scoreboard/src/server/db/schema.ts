// Database schema (data-model.md). Every identifier is theme-neutral (FR-012): display wording comes
// from the theme pack, keyed by these ids. Points are never stored; they're derived (research R3).

import { sql } from "drizzle-orm";
import {
  bigint,
  bigserial,
  boolean,
  check,
  index,
  integer,
  jsonb,
  numeric,
  pgEnum,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";

import type { Announcement } from "@/lib/types";

export const githubStatus = pgEnum("github_status", [
  "none",
  "entered",
  "invited",
  "in-org",
  "not-found",
]);
export const milestoneLevel = pgEnum("milestone_level", ["normal", "big"]);
export const awardKind = pgEnum("award_kind", ["milestone", "challenge", "bonus"]);
export const projectorAction = pgEnum("projector_action", ["skip", "replay", "announce"]);
export const panelActionKind = pgEnum("panel_action_kind", [
  "restart",
  "take-offline",
  "bring-back",
  "reset-database",
]);

/** Exactly one row (id = 1). `revision` is bumped by every write; clients poll on it. */
export const settings = pgTable(
  "settings",
  {
    id: integer("id").primaryKey().default(1),
    themeId: text("theme_id").notNull().default("default"),
    multiplierFirst: numeric("multiplier_first", { mode: "number" }).notNull().default(1.5),
    multiplierSecond: numeric("multiplier_second", { mode: "number" }).notNull().default(1.25),
    multiplierRest: numeric("multiplier_rest", { mode: "number" }).notNull().default(1),
    scoringClosesAt: timestamp("scoring_closes_at", { withTimezone: true }),
    scoringOpen: boolean("scoring_open").notNull().default(true),
    muted: boolean("muted").notNull().default(false),
    villageLights: boolean("village_lights").notNull().default(true),
    reducedMotion: boolean("reduced_motion").notNull().default(false),
    ceremonyStep: integer("ceremony_step"),
    lastExportAt: timestamp("last_export_at", { withTimezone: true }),
    revision: bigint("revision", { mode: "number" }).notNull().default(0),
  },
  (t) => [check("settings_single_row", sql`${t.id} = 1`)],
);

export const team = pgTable("team", {
  id: uuid("id").primaryKey().defaultRandom(),
  name: text("name").notNull().unique(),
  slug: text("slug").notNull().unique(),
  color: text("color").notNull(),
  emoji: text("emoji").notNull(),
  repoUrl: text("repo_url"),
  appUrl: text("app_url"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export const person = pgTable(
  "person",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    displayName: text("display_name").notNull(),
    githubUsername: text("github_username"),
    githubStatus: githubStatus("github_status").notNull().default("none"),
    checkedIn: boolean("checked_in").notNull().default(false),
    teamId: uuid("team_id").references(() => team.id, { onDelete: "set null" }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex("person_github_username_unique")
      .on(sql`lower(${t.githubUsername})`)
      .where(sql`${t.githubUsername} is not null`),
    index("person_team_idx").on(t.teamId),
  ],
);

export const rsvp = pgTable("rsvp", {
  personId: uuid("person_id")
    .primaryKey()
    .references(() => person.id, { onDelete: "cascade" }),
  dietary: text("dietary"),
});

export const milestone = pgTable("milestone", {
  id: text("id").primaryKey(),
  name: text("name").notNull(),
  categoryId: text("category_id").notNull(),
  basePoints: integer("base_points").notNull(),
  hint: text("hint").notNull().default(""),
  level: milestoneLevel("level").notNull().default("normal"),
  visible: boolean("visible").notNull().default(true),
  sort: integer("sort").notNull().default(0),
  edited: boolean("edited").notNull().default(false),
});

export const challenge = pgTable(
  "challenge",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    presetId: text("preset_id"),
    title: text("title").notNull(),
    description: text("description").notNull().default(""),
    basePoints: integer("base_points").notNull(),
    startedAt: timestamp("started_at", { withTimezone: true }).notNull().defaultNow(),
    durationMin: integer("duration_min").notNull(),
    active: boolean("active").notNull().default(true),
  },
  (t) => [
    uniqueIndex("challenge_one_active")
      .on(t.active)
      .where(sql`${t.active}`),
  ],
);

export const award = pgTable(
  "award",
  {
    id: bigserial("id", { mode: "number" }).primaryKey(),
    teamId: uuid("team_id")
      .notNull()
      .references(() => team.id, { onDelete: "cascade" }),
    kind: awardKind("kind").notNull(),
    milestoneId: text("milestone_id").references(() => milestone.id),
    challengeId: uuid("challenge_id").references(() => challenge.id, { onDelete: "cascade" }),
    bonusTypeId: text("bonus_type_id"),
    bonusPoints: integer("bonus_points"),
    reason: text("reason").notNull().default(""),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    undoneAt: timestamp("undone_at", { withTimezone: true }),
  },
  (t) => [
    // FR-005: a team earns each milestone (and each challenge) once, among non-undone awards.
    uniqueIndex("award_team_milestone_once")
      .on(t.teamId, t.milestoneId)
      .where(sql`${t.undoneAt} is null and ${t.milestoneId} is not null`),
    uniqueIndex("award_team_challenge_once")
      .on(t.teamId, t.challengeId)
      .where(sql`${t.undoneAt} is null and ${t.challengeId} is not null`),
    check(
      "award_kind_fields",
      sql`(${t.kind} = 'milestone' and ${t.milestoneId} is not null)
       or (${t.kind} = 'challenge' and ${t.challengeId} is not null)
       or (${t.kind} = 'bonus' and ${t.bonusTypeId} is not null and ${t.bonusPoints} is not null and ${t.bonusPoints} <> 0)`,
    ),
  ],
);

/** Celebration feed: the projector plays events in id order after its lastEventId (research R4). */
export const event = pgTable("event", {
  id: bigserial("id", { mode: "number" }).primaryKey(),
  awardId: bigint("award_id", { mode: "number" })
    .notNull()
    .references(() => award.id, { onDelete: "cascade" }),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export const projectorCommand = pgTable("projector_command", {
  id: bigserial("id", { mode: "number" }).primaryKey(),
  action: projectorAction("action").notNull(),
  eventId: bigint("event_id", { mode: "number" }),
  payload: jsonb("payload").$type<Announcement>(),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export const awardWinner = pgTable("award_winner", {
  awardCategoryId: text("award_category_id").primaryKey(),
  teamId: uuid("team_id").references(() => team.id, { onDelete: "set null" }),
  personId: uuid("person_id").references(() => person.id, { onDelete: "set null" }),
  note: text("note"),
  revealedAt: timestamp("revealed_at", { withTimezone: true }),
});

export const panelAction = pgTable("panel_action", {
  id: bigserial("id", { mode: "number" }).primaryKey(),
  teamId: uuid("team_id")
    .notNull()
    .references(() => team.id, { onDelete: "cascade" }),
  action: panelActionKind("action").notNull(),
  result: text("result").notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});
