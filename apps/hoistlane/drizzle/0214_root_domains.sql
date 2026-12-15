CREATE TABLE "root_domain" (
	"rootDomainId" text PRIMARY KEY NOT NULL,
	"organizationId" text NOT NULL,
	"domain" text NOT NULL,
	"defaultHttps" boolean DEFAULT true NOT NULL,
	"defaultCertificateType" "certificateType" DEFAULT 'letsencrypt' NOT NULL,
	"isDefault" boolean DEFAULT false NOT NULL,
	"createdAt" text NOT NULL
);
--> statement-breakpoint
ALTER TABLE "domain" ADD COLUMN "rootDomainId" text;--> statement-breakpoint
ALTER TABLE "domain" ADD COLUMN "subdomain" text;--> statement-breakpoint
ALTER TABLE "root_domain" ADD CONSTRAINT "root_domain_organizationId_organization_id_fk" FOREIGN KEY ("organizationId") REFERENCES "public"."organization"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "root_domain_org_domain_idx" ON "root_domain" USING btree ("organizationId","domain");--> statement-breakpoint
ALTER TABLE "domain" ADD CONSTRAINT "domain_rootDomainId_root_domain_rootDomainId_fk" FOREIGN KEY ("rootDomainId") REFERENCES "public"."root_domain"("rootDomainId") ON DELETE restrict ON UPDATE no action;