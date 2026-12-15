ALTER TABLE "server" ADD COLUMN "buildMemoryRequiredMb" integer DEFAULT 1536 NOT NULL;--> statement-breakpoint
ALTER TABLE "server" ADD COLUMN "buildWaitTimeoutSec" integer DEFAULT 900 NOT NULL;--> statement-breakpoint
ALTER TABLE "server" ADD COLUMN "createSwap" boolean DEFAULT true NOT NULL;--> statement-breakpoint
ALTER TABLE "webServerSettings" ADD COLUMN "buildMemoryRequiredMb" integer DEFAULT 1536 NOT NULL;--> statement-breakpoint
ALTER TABLE "webServerSettings" ADD COLUMN "buildWaitTimeoutSec" integer DEFAULT 900 NOT NULL;