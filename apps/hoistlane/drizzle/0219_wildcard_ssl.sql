CREATE TYPE "public"."rootDomainCertificateMode" AS ENUM('http', 'dns-cloudflare');--> statement-breakpoint
ALTER TABLE "root_domain" ADD COLUMN "certificateMode" "rootDomainCertificateMode" DEFAULT 'http' NOT NULL;--> statement-breakpoint
ALTER TABLE "webServerSettings" ADD COLUMN "cloudflareDnsToken" text;--> statement-breakpoint
ALTER TABLE "webServerSettings" ADD COLUMN "wildcardDnsResolverApplied" boolean DEFAULT false NOT NULL;