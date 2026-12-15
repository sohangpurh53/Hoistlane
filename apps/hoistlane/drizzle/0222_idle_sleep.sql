ALTER TABLE "application" ADD COLUMN "idleSleepMinutes" integer;--> statement-breakpoint
ALTER TABLE "webServerSettings" ADD COLUMN "idleSleepEnabled" boolean DEFAULT false NOT NULL;