CREATE TABLE "build_paused_app" (
	"applicationId" text PRIMARY KEY NOT NULL,
	"appName" text NOT NULL,
	"serverId" text,
	"deploymentId" text NOT NULL,
	"previousReplicas" integer NOT NULL,
	"pausedAt" text NOT NULL
);
--> statement-breakpoint
ALTER TABLE "application" ADD COLUMN "pauseDuringBuilds" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "build_paused_app" ADD CONSTRAINT "build_paused_app_applicationId_application_applicationId_fk" FOREIGN KEY ("applicationId") REFERENCES "public"."application"("applicationId") ON DELETE cascade ON UPDATE no action;