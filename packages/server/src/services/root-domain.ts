import { randomBytes } from "node:crypto";
import { db } from "@hoistlane/server/db";
import {
	type apiCreateRootDomain,
	type apiUpdateRootDomain,
	domains,
	type RootDomain,
	rootDomains,
} from "@hoistlane/server/db/schema";
import {
	composeHost,
	isValidComposedHost,
	isValidSubdomain,
	normalizeSubdomain,
	splitHostOnRoot,
} from "@hoistlane/server/utils/root-domain";
import { TRPCError } from "@trpc/server";
import {
	and,
	count,
	eq,
	getTableColumns,
	isNull,
	like,
	ne,
	or,
} from "drizzle-orm";
import type { z } from "zod";
import { resolveDns } from "./domain";

export type RootDomainUsage = {
	domainId: string;
	host: string;
	domainType: "compose" | "application" | "preview" | null;
	applicationId: string | null;
	composeId: string | null;
	previewDeploymentId: string | null;
	name: string | null;
};

export const findRootDomainsByOrganizationId = async (organizationId: string) =>
	db
		.select({
			...getTableColumns(rootDomains),
			usageCount: count(domains.domainId),
		})
		.from(rootDomains)
		.leftJoin(domains, eq(domains.rootDomainId, rootDomains.rootDomainId))
		.where(eq(rootDomains.organizationId, organizationId))
		.groupBy(rootDomains.rootDomainId)
		.orderBy(rootDomains.domain);

export const findRootDomainById = async (
	rootDomainId: string,
	organizationId: string,
): Promise<RootDomain> => {
	const rootDomain = await db.query.rootDomains.findFirst({
		where: and(
			eq(rootDomains.rootDomainId, rootDomainId),
			eq(rootDomains.organizationId, organizationId),
		),
	});
	if (!rootDomain) {
		throw new TRPCError({
			code: "NOT_FOUND",
			message: "Root domain not found",
		});
	}
	return rootDomain;
};

export const getDefaultRootDomain = async (organizationId: string) =>
	(await db.query.rootDomains.findFirst({
		where: and(
			eq(rootDomains.organizationId, organizationId),
			eq(rootDomains.isDefault, true),
		),
	})) ?? null;

const assertDomainNameFree = async (
	organizationId: string,
	domain: string,
	exceptRootDomainId?: string,
) => {
	const existing = await db.query.rootDomains.findFirst({
		where: and(
			eq(rootDomains.organizationId, organizationId),
			eq(rootDomains.domain, domain),
			exceptRootDomainId
				? ne(rootDomains.rootDomainId, exceptRootDomainId)
				: undefined,
		),
	});
	if (existing) {
		throw new TRPCError({
			code: "CONFLICT",
			message: `${domain} is already registered`,
		});
	}
};

export const createRootDomain = async (
	input: z.infer<typeof apiCreateRootDomain>,
	organizationId: string,
): Promise<RootDomain> => {
	await assertDomainNameFree(organizationId, input.domain);
	return db.transaction(async (tx) => {
		if (input.isDefault) {
			await tx
				.update(rootDomains)
				.set({ isDefault: false })
				.where(eq(rootDomains.organizationId, organizationId));
		}
		const [created] = await tx
			.insert(rootDomains)
			.values({ ...input, organizationId })
			.returning();
		if (!created) {
			throw new TRPCError({
				code: "BAD_REQUEST",
				message: "Error creating the root domain",
			});
		}
		return created;
	});
};

export const updateRootDomain = async (
	input: z.infer<typeof apiUpdateRootDomain>,
	organizationId: string,
): Promise<RootDomain> => {
	const { rootDomainId, ...data } = input;
	const current = await findRootDomainById(rootDomainId, organizationId);
	if (data.domain && data.domain !== current.domain) {
		await assertDomainNameFree(organizationId, data.domain, rootDomainId);
		// Stored hosts and their Traefik routes are built from the old name.
		const usage = await getRootDomainUsage(rootDomainId, organizationId);
		if (usage.length > 0) {
			throw new TRPCError({
				code: "CONFLICT",
				message: `${current.domain} is used by ${usage.length} domain(s); it cannot be renamed`,
			});
		}
	}
	return db.transaction(async (tx) => {
		if (data.isDefault) {
			await tx
				.update(rootDomains)
				.set({ isDefault: false })
				.where(eq(rootDomains.organizationId, organizationId));
		}
		const [updated] = await tx
			.update(rootDomains)
			.set(data)
			.where(eq(rootDomains.rootDomainId, rootDomainId))
			.returning();
		return updated ?? current;
	});
};

export const setDefaultRootDomain = async (
	rootDomainId: string,
	organizationId: string,
): Promise<RootDomain> => {
	await findRootDomainById(rootDomainId, organizationId);
	return db.transaction(async (tx) => {
		await tx
			.update(rootDomains)
			.set({ isDefault: false })
			.where(eq(rootDomains.organizationId, organizationId));
		const [updated] = await tx
			.update(rootDomains)
			.set({ isDefault: true })
			.where(eq(rootDomains.rootDomainId, rootDomainId))
			.returning();
		if (!updated) {
			throw new TRPCError({
				code: "NOT_FOUND",
				message: "Root domain not found",
			});
		}
		return updated;
	});
};

export const getRootDomainUsage = async (
	rootDomainId: string,
	organizationId: string,
): Promise<RootDomainUsage[]> => {
	await findRootDomainById(rootDomainId, organizationId);
	const rows = await db.query.domains.findMany({
		where: eq(domains.rootDomainId, rootDomainId),
		columns: {
			domainId: true,
			host: true,
			domainType: true,
			applicationId: true,
			composeId: true,
			previewDeploymentId: true,
		},
		with: {
			application: { columns: { name: true } },
			compose: { columns: { name: true } },
			previewDeployment: { columns: { appName: true } },
		},
	});
	return rows.map(({ application, compose, previewDeployment, ...row }) => ({
		...row,
		name:
			application?.name ?? compose?.name ?? previewDeployment?.appName ?? null,
	}));
};

export const removeRootDomain = async (
	rootDomainId: string,
	organizationId: string,
): Promise<RootDomain> => {
	const rootDomain = await findRootDomainById(rootDomainId, organizationId);
	const usage = await getRootDomainUsage(rootDomainId, organizationId);
	if (usage.length > 0) {
		throw new TRPCError({
			code: "CONFLICT",
			message: `${rootDomain.domain} is still used by: ${usage.map((u) => u.host).join(", ")}`,
		});
	}
	await db
		.delete(rootDomains)
		.where(eq(rootDomains.rootDomainId, rootDomainId));
	return rootDomain;
};

export const resolveDomainHost = async ({
	rootDomainId,
	subdomain,
	organizationId,
}: {
	rootDomainId: string;
	subdomain: string | null | undefined;
	organizationId: string;
}): Promise<{ host: string; rootDomainId: string; subdomain: string }> => {
	const rootDomain = await findRootDomainById(rootDomainId, organizationId);
	const sub = normalizeSubdomain(subdomain);
	if (!isValidSubdomain(sub)) {
		throw new TRPCError({
			code: "BAD_REQUEST",
			message:
				"Invalid subdomain. Use letters, numbers and hyphens, with dots between labels.",
		});
	}
	const host = composeHost(sub, rootDomain.domain);
	if (!isValidComposedHost(host)) {
		throw new TRPCError({
			code: "BAD_REQUEST",
			message: `${host} is not a valid hostname`,
		});
	}
	return { host, rootDomainId: rootDomain.rootDomainId, subdomain: sub };
};

export const linkExistingDomains = async (
	rootDomainId: string,
	organizationId: string,
): Promise<number> => {
	const rootDomain = await findRootDomainById(rootDomainId, organizationId);
	const candidates = await db.query.domains.findMany({
		where: and(
			isNull(domains.rootDomainId),
			or(
				eq(domains.host, rootDomain.domain),
				like(domains.host, `%.${rootDomain.domain}`),
			),
		),
		columns: { domainId: true, host: true },
		with: {
			application: {
				columns: {},
				with: {
					environment: {
						columns: {},
						with: { project: { columns: { organizationId: true } } },
					},
				},
			},
			compose: {
				columns: {},
				with: {
					environment: {
						columns: {},
						with: { project: { columns: { organizationId: true } } },
					},
				},
			},
			previewDeployment: {
				columns: {},
				with: {
					application: {
						columns: {},
						with: {
							environment: {
								columns: {},
								with: { project: { columns: { organizationId: true } } },
							},
						},
					},
				},
			},
		},
	});

	let linked = 0;
	for (const candidate of candidates) {
		const owner =
			candidate.application?.environment.project.organizationId ??
			candidate.compose?.environment.project.organizationId ??
			candidate.previewDeployment?.application.environment.project
				.organizationId;
		if (owner !== organizationId) continue;
		const subdomain = splitHostOnRoot(candidate.host, rootDomain.domain);
		if (subdomain === null || !isValidSubdomain(subdomain)) continue;
		await db
			.update(domains)
			.set({ rootDomainId, subdomain })
			.where(eq(domains.domainId, candidate.domainId));
		linked++;
	}
	return linked;
};

const checkHost = async (host: string, serverIps: string[]) => {
	try {
		const ips = await resolveDns(host);
		return {
			host,
			ips,
			ok: ips.length > 0 && ips.some((ip) => serverIps.includes(ip)),
		};
	} catch {
		return { host, ips: [] as string[], ok: false };
	}
};

const PRIVATE_IPV4 = [
	/^10\./,
	/^127\./,
	/^169\.254\./,
	/^192\.168\./,
	/^172\.(1[6-9]|2\d|3[01])\./,
	/^100\.(6[4-9]|[7-9]\d|1[01]\d|12[0-7])\./,
];

export const isPublicIp = (ip: string) => {
	const lower = ip.toLowerCase();
	if (lower.includes(":")) {
		return !(
			lower === "::1" ||
			lower.startsWith("fe80:") ||
			lower.startsWith("fc") ||
			lower.startsWith("fd")
		);
	}
	return !PRIVATE_IPV4.some((range) => range.test(ip));
};

export const checkRootDomainDns = async (
	rootDomain: Pick<RootDomain, "domain">,
	serverIps: string[],
) => {
	const wildcardHost = `dg-check-${randomBytes(4).toString("hex")}.${rootDomain.domain}`;
	const [root, wildcard] = await Promise.all([
		checkHost(rootDomain.domain, serverIps),
		checkHost(wildcardHost, serverIps),
	]);
	// Matching still uses every candidate (split-horizon DNS can answer with a private IP),
	// but only public addresses are worth showing as A-record targets.
	const publicIps = serverIps.filter(isPublicIp);
	return {
		serverIps: publicIps.length > 0 ? publicIps : serverIps,
		root,
		wildcard,
	};
};
