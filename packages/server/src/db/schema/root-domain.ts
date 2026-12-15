import { relations } from "drizzle-orm";
import {
	boolean,
	pgEnum,
	pgTable,
	text,
	uniqueIndex,
} from "drizzle-orm/pg-core";
import { nanoid } from "nanoid";
import { z } from "zod";
import {
	isValidRootDomain,
	normalizeRootDomain,
} from "../../utils/root-domain";
import { organization } from "./account";
import { domains } from "./domain";
import { certificateType } from "./shared";

export const rootDomainCertificateModes = ["http", "dns-cloudflare"] as const;

export const rootDomainCertificateMode = pgEnum(
	"rootDomainCertificateMode",
	rootDomainCertificateModes,
);

export const rootDomains = pgTable(
	"root_domain",
	{
		rootDomainId: text("rootDomainId")
			.notNull()
			.primaryKey()
			.$defaultFn(() => nanoid()),
		organizationId: text("organizationId")
			.notNull()
			.references(() => organization.id, { onDelete: "cascade" }),
		domain: text("domain").notNull(),
		defaultHttps: boolean("defaultHttps").notNull().default(true),
		defaultCertificateType: certificateType("defaultCertificateType")
			.notNull()
			.default("letsencrypt"),
		isDefault: boolean("isDefault").notNull().default(false),
		certificateMode: rootDomainCertificateMode("certificateMode")
			.notNull()
			.default("http"),
		createdAt: text("createdAt")
			.notNull()
			.$defaultFn(() => new Date().toISOString()),
	},
	(table) => [
		uniqueIndex("root_domain_org_domain_idx").on(
			table.organizationId,
			table.domain,
		),
	],
);

export const rootDomainsRelations = relations(rootDomains, ({ one, many }) => ({
	organization: one(organization, {
		fields: [rootDomains.organizationId],
		references: [organization.id],
	}),
	domains: many(domains),
}));

const rootDomainName = z
	.string()
	.transform(normalizeRootDomain)
	.refine(isValidRootDomain, {
		message: "Enter a valid domain such as example.com",
	});

const certificateTypeSchema = z.enum(["letsencrypt", "none", "custom"]);
const certificateModeSchema = z.enum(rootDomainCertificateModes);

export const apiCreateRootDomain = z.object({
	domain: rootDomainName,
	defaultHttps: z.boolean().optional(),
	defaultCertificateType: certificateTypeSchema.optional(),
	isDefault: z.boolean().optional(),
	certificateMode: certificateModeSchema.optional(),
});

export const apiUpdateRootDomain = z.object({
	rootDomainId: z.string().min(1),
	domain: rootDomainName.optional(),
	defaultHttps: z.boolean().optional(),
	defaultCertificateType: certificateTypeSchema.optional(),
	isDefault: z.boolean().optional(),
	certificateMode: certificateModeSchema.optional(),
});

export const apiFindRootDomain = z.object({
	rootDomainId: z.string().min(1),
});

export const apiCheckRootDomainDns = z.object({
	rootDomainId: z.string().min(1),
	serverId: z.string().optional(),
});

export type RootDomain = typeof rootDomains.$inferSelect;
