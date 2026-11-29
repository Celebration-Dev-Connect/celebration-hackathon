CREATE TYPE "public"."award_kind" AS ENUM('milestone', 'challenge', 'bonus');--> statement-breakpoint
CREATE TYPE "public"."github_status" AS ENUM('none', 'entered', 'invited', 'in-org', 'not-found');--> statement-breakpoint
CREATE TYPE "public"."milestone_level" AS ENUM('normal', 'big');--> statement-breakpoint
CREATE TYPE "public"."panel_action_kind" AS ENUM('restart', 'take-offline', 'bring-back', 'reset-database');--> statement-breakpoint
CREATE TYPE "public"."projector_action" AS ENUM('skip', 'replay');--> statement-breakpoint
CREATE TABLE "award" (
	"id" bigserial PRIMARY KEY NOT NULL,
	"team_id" uuid NOT NULL,
	"kind" "award_kind" NOT NULL,
	"milestone_id" text,
	"challenge_id" uuid,
	"bonus_type_id" text,
	"bonus_points" integer,
	"reason" text DEFAULT '' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"undone_at" timestamp with time zone,
	CONSTRAINT "award_kind_fields" CHECK (("award"."kind" = 'milestone' and "award"."milestone_id" is not null)
       or ("award"."kind" = 'challenge' and "award"."challenge_id" is not null)
       or ("award"."kind" = 'bonus' and "award"."bonus_type_id" is not null and "award"."bonus_points" is not null and "award"."bonus_points" <> 0))
);
--> statement-breakpoint
CREATE TABLE "award_winner" (
	"award_category_id" text PRIMARY KEY NOT NULL,
	"team_id" uuid,
	"person_id" uuid,
	"note" text,
	"revealed_at" timestamp with time zone
);
--> statement-breakpoint
CREATE TABLE "challenge" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"preset_id" text,
	"title" text NOT NULL,
	"description" text DEFAULT '' NOT NULL,
	"base_points" integer NOT NULL,
	"started_at" timestamp with time zone DEFAULT now() NOT NULL,
	"duration_min" integer NOT NULL,
	"active" boolean DEFAULT true NOT NULL
);
--> statement-breakpoint
CREATE TABLE "event" (
	"id" bigserial PRIMARY KEY NOT NULL,
	"award_id" bigint NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "milestone" (
	"id" text PRIMARY KEY NOT NULL,
	"name" text NOT NULL,
	"category_id" text NOT NULL,
	"base_points" integer NOT NULL,
	"hint" text DEFAULT '' NOT NULL,
	"level" "milestone_level" DEFAULT 'normal' NOT NULL,
	"visible" boolean DEFAULT true NOT NULL,
	"sort" integer DEFAULT 0 NOT NULL,
	"edited" boolean DEFAULT false NOT NULL
);
--> statement-breakpoint
CREATE TABLE "panel_action" (
	"id" bigserial PRIMARY KEY NOT NULL,
	"team_id" uuid NOT NULL,
	"action" "panel_action_kind" NOT NULL,
	"result" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "person" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"display_name" text NOT NULL,
	"github_username" text,
	"github_status" "github_status" DEFAULT 'none' NOT NULL,
	"checked_in" boolean DEFAULT false NOT NULL,
	"team_id" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "projector_command" (
	"id" bigserial PRIMARY KEY NOT NULL,
	"action" "projector_action" NOT NULL,
	"event_id" bigint,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "settings" (
	"id" integer PRIMARY KEY DEFAULT 1 NOT NULL,
	"theme_id" text DEFAULT 'default' NOT NULL,
	"multiplier_first" numeric DEFAULT 1.5 NOT NULL,
	"multiplier_second" numeric DEFAULT 1.25 NOT NULL,
	"multiplier_rest" numeric DEFAULT 1 NOT NULL,
	"scoring_closes_at" timestamp with time zone,
	"scoring_open" boolean DEFAULT true NOT NULL,
	"muted" boolean DEFAULT false NOT NULL,
	"reduced_motion" boolean DEFAULT false NOT NULL,
	"ceremony_step" integer,
	"last_export_at" timestamp with time zone,
	"revision" bigint DEFAULT 0 NOT NULL,
	CONSTRAINT "settings_single_row" CHECK ("settings"."id" = 1)
);
--> statement-breakpoint
CREATE TABLE "team" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"name" text NOT NULL,
	"slug" text NOT NULL,
	"color" text NOT NULL,
	"emoji" text NOT NULL,
	"repo_url" text,
	"app_url" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "team_name_unique" UNIQUE("name"),
	CONSTRAINT "team_slug_unique" UNIQUE("slug")
);
--> statement-breakpoint
ALTER TABLE "award" ADD CONSTRAINT "award_team_id_team_id_fk" FOREIGN KEY ("team_id") REFERENCES "public"."team"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "award" ADD CONSTRAINT "award_milestone_id_milestone_id_fk" FOREIGN KEY ("milestone_id") REFERENCES "public"."milestone"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "award" ADD CONSTRAINT "award_challenge_id_challenge_id_fk" FOREIGN KEY ("challenge_id") REFERENCES "public"."challenge"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "award_winner" ADD CONSTRAINT "award_winner_team_id_team_id_fk" FOREIGN KEY ("team_id") REFERENCES "public"."team"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "award_winner" ADD CONSTRAINT "award_winner_person_id_person_id_fk" FOREIGN KEY ("person_id") REFERENCES "public"."person"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "event" ADD CONSTRAINT "event_award_id_award_id_fk" FOREIGN KEY ("award_id") REFERENCES "public"."award"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "panel_action" ADD CONSTRAINT "panel_action_team_id_team_id_fk" FOREIGN KEY ("team_id") REFERENCES "public"."team"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "person" ADD CONSTRAINT "person_team_id_team_id_fk" FOREIGN KEY ("team_id") REFERENCES "public"."team"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "award_team_milestone_once" ON "award" USING btree ("team_id","milestone_id") WHERE "award"."undone_at" is null and "award"."milestone_id" is not null;--> statement-breakpoint
CREATE UNIQUE INDEX "award_team_challenge_once" ON "award" USING btree ("team_id","challenge_id") WHERE "award"."undone_at" is null and "award"."challenge_id" is not null;--> statement-breakpoint
CREATE UNIQUE INDEX "challenge_one_active" ON "challenge" USING btree ("active") WHERE "challenge"."active";--> statement-breakpoint
CREATE UNIQUE INDEX "person_github_username_unique" ON "person" USING btree (lower("github_username")) WHERE "person"."github_username" is not null;--> statement-breakpoint
CREATE INDEX "person_team_idx" ON "person" USING btree ("team_id");