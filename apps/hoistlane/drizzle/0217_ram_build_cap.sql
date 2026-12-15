ALTER TABLE "server" ADD COLUMN "buildMemoryCapMb" integer DEFAULT 2048 NOT NULL;--> statement-breakpoint
ALTER TABLE "server" ADD COLUMN "defaultAppMemoryLimitMb" integer DEFAULT 512 NOT NULL;--> statement-breakpoint
ALTER TABLE "server" ADD COLUMN "memoryReserveMb" integer DEFAULT 1536 NOT NULL;--> statement-breakpoint
ALTER TABLE "webServerSettings" ADD COLUMN "buildMemoryCapMb" integer DEFAULT 2048 NOT NULL;--> statement-breakpoint
ALTER TABLE "webServerSettings" ADD COLUMN "defaultAppMemoryLimitMb" integer DEFAULT 512 NOT NULL;--> statement-breakpoint
ALTER TABLE "webServerSettings" ADD COLUMN "memoryReserveMb" integer DEFAULT 1536 NOT NULL;