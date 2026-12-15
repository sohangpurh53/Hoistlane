ALTER TABLE "domain" ADD COLUMN "compress" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "domain" ALTER COLUMN "compress" SET DEFAULT true;--> statement-breakpoint
ALTER TABLE "domain" ADD COLUMN "securityHeaders" boolean DEFAULT false NOT NULL;