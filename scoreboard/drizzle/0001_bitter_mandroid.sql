CREATE TABLE "rsvp" (
	"person_id" uuid PRIMARY KEY NOT NULL,
	"dietary" text
);
--> statement-breakpoint
ALTER TABLE "rsvp" ADD CONSTRAINT "rsvp_person_id_person_id_fk" FOREIGN KEY ("person_id") REFERENCES "public"."person"("id") ON DELETE cascade ON UPDATE no action;