ALTER TYPE "public"."projector_action" ADD VALUE 'announce';--> statement-breakpoint
ALTER TABLE "projector_command" ADD COLUMN "payload" jsonb;