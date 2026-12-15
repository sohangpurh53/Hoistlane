import { TRPCError } from "@trpc/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

type RootRow = {
	rootDomainId: string;
	organizationId: string;
	domain: string;
	isDefault: boolean;
};

const state = vi.hoisted(() => ({
	roots: [] as {
		rootDomainId: string;
		organizationId: string;
		domain: string;
		isDefault: boolean;
	}[],
	usage: [] as Record<string, unknown>[],
	updates: [] as { set: Record<string, unknown> }[],
	deleted: 0,
	resolveDns: vi.fn(),
}));

vi.mock("@hoistlane/server/db", async () => {
	const { PgDialect } = await import("drizzle-orm/pg-core");
	const dialect = new PgDialect();
	// Evaluates the drizzle filter just enough to tell which organization and id were asked for.
	const params = (where: unknown) =>
		where ? dialect.sqlToQuery(where as never).params : [];
	const update = () => ({
		set: (set: Record<string, unknown>) => {
			state.updates.push({ set });
			return {
				where: () => ({
					returning: async () =>
						set.isDefault === true
							? [{ ...state.roots[0], isDefault: true }]
							: [],
					// biome-ignore lint/suspicious/noThenProperty: mimics an awaitable drizzle query
					then: (resolve: (value: unknown) => void) => resolve([]),
				}),
			};
		},
	});
	const db = {
		query: {
			rootDomains: {
				findFirst: vi.fn(async ({ where }: { where: unknown }) => {
					const values = params(where);
					return state.roots.find((row) =>
						values.every((value) =>
							Object.values(row).includes(value as never),
						),
					);
				}),
			},
			domains: { findMany: vi.fn(async () => state.usage) },
		},
		update: vi.fn(update),
		delete: vi.fn(() => ({
			where: async () => {
				state.deleted++;
			},
		})),
		transaction: vi.fn(async (fn: (tx: unknown) => unknown) =>
			fn({ update: vi.fn(update) }),
		),
	};
	return { db };
});
vi.mock("@hoistlane/server/services/domain", () => ({
	resolveDns: state.resolveDns,
}));

const service = await import("@hoistlane/server/services/root-domain");

const orgARoot: RootRow = {
	rootDomainId: "root-a",
	organizationId: "org-a",
	domain: "test.com",
	isDefault: false,
};

beforeEach(() => {
	state.roots = [orgARoot];
	state.usage = [];
	state.updates = [];
	state.deleted = 0;
	state.resolveDns.mockReset();
});

const codeOf = async (promise: Promise<unknown>) => {
	try {
		await promise;
	} catch (error) {
		return error instanceof TRPCError ? error.code : String(error);
	}
	return "OK";
};

describe("resolveDomainHost", () => {
	it("builds the host from the subdomain and root", async () => {
		await expect(
			service.resolveDomainHost({
				rootDomainId: "root-a",
				subdomain: " API ",
				organizationId: "org-a",
			}),
		).resolves.toEqual({
			host: "api.test.com",
			rootDomainId: "root-a",
			subdomain: "api",
		});
	});

	it("uses the apex when the subdomain is empty", async () => {
		const result = await service.resolveDomainHost({
			rootDomainId: "root-a",
			subdomain: null,
			organizationId: "org-a",
		});
		expect(result.host).toBe("test.com");
		expect(result.subdomain).toBe("");
	});

	it("refuses a root domain from another organization", async () => {
		expect(
			await codeOf(
				service.resolveDomainHost({
					rootDomainId: "root-a",
					subdomain: "api",
					organizationId: "org-b",
				}),
			),
		).toBe("NOT_FOUND");
	});

	it("rejects invalid subdomains", async () => {
		for (const subdomain of ["-api", "api.", "a_b", "a..b"]) {
			expect(
				await codeOf(
					service.resolveDomainHost({
						rootDomainId: "root-a",
						subdomain,
						organizationId: "org-a",
					}),
				),
			).toBe("BAD_REQUEST");
		}
	});
});

describe("removeRootDomain", () => {
	it("blocks deletion while domains use the root", async () => {
		state.usage = [
			{
				domainId: "d1",
				host: "api.test.com",
				domainType: "application",
				applicationId: "app-1",
				composeId: null,
				previewDeploymentId: null,
				application: { name: "API" },
				compose: null,
				previewDeployment: null,
			},
		];
		expect(await codeOf(service.removeRootDomain("root-a", "org-a"))).toBe(
			"CONFLICT",
		);
		expect(state.deleted).toBe(0);
	});

	it("deletes an unused root", async () => {
		await service.removeRootDomain("root-a", "org-a");
		expect(state.deleted).toBe(1);
	});

	it("does not delete another organization's root", async () => {
		expect(await codeOf(service.removeRootDomain("root-a", "org-b"))).toBe(
			"NOT_FOUND",
		);
		expect(state.deleted).toBe(0);
	});
});

describe("getRootDomainUsage", () => {
	it("maps the owning service name", async () => {
		state.usage = [
			{
				domainId: "d1",
				host: "shop.test.com",
				domainType: "compose",
				applicationId: null,
				composeId: "c1",
				previewDeploymentId: null,
				application: null,
				compose: { name: "Shop" },
				previewDeployment: null,
			},
		];
		expect(await service.getRootDomainUsage("root-a", "org-a")).toEqual([
			{
				domainId: "d1",
				host: "shop.test.com",
				domainType: "compose",
				applicationId: null,
				composeId: "c1",
				previewDeploymentId: null,
				name: "Shop",
			},
		]);
	});
});

describe("setDefaultRootDomain", () => {
	it("unsets the other defaults before setting the new one", async () => {
		const result = await service.setDefaultRootDomain("root-a", "org-a");
		expect(state.updates.map((u) => u.set)).toEqual([
			{ isDefault: false },
			{ isDefault: true },
		]);
		expect(result.isDefault).toBe(true);
	});

	it("refuses another organization's root", async () => {
		expect(await codeOf(service.setDefaultRootDomain("root-a", "org-b"))).toBe(
			"NOT_FOUND",
		);
		expect(state.updates).toEqual([]);
	});
});

describe("checkRootDomainDns", () => {
	it("reports both records and never throws", async () => {
		state.resolveDns.mockImplementation(async (host: string) => {
			if (host === "test.com") return ["1.2.3.4"];
			throw new Error("ENOTFOUND");
		});
		const result = await service.checkRootDomainDns({ domain: "test.com" }, [
			"1.2.3.4",
		]);
		expect(result.root).toEqual({
			host: "test.com",
			ips: ["1.2.3.4"],
			ok: true,
		});
		expect(result.wildcard.host).toMatch(/^dg-check-[0-9a-f]+\.test\.com$/);
		expect(result.wildcard.ok).toBe(false);
		expect(result.wildcard.ips).toEqual([]);
	});

	it("is not ok when DNS points elsewhere", async () => {
		state.resolveDns.mockResolvedValue(["9.9.9.9"]);
		const result = await service.checkRootDomainDns({ domain: "test.com" }, [
			"1.2.3.4",
		]);
		expect(result.root.ok).toBe(false);
		expect(result.wildcard.ok).toBe(false);
	});

	it("shows only public server IPs but still matches private ones", async () => {
		state.resolveDns.mockResolvedValue(["10.0.1.6"]);
		const result = await service.checkRootDomainDns({ domain: "test.com" }, [
			"65.1.65.46",
			"10.0.1.6",
			"172.18.0.4",
		]);
		expect(result.serverIps).toEqual(["65.1.65.46"]);
		expect(result.root.ok).toBe(true);
	});

	it("falls back to all IPs when none is public", async () => {
		state.resolveDns.mockResolvedValue([]);
		const result = await service.checkRootDomainDns({ domain: "test.com" }, [
			"192.168.1.10",
		]);
		expect(result.serverIps).toEqual(["192.168.1.10"]);
	});
});

describe("isPublicIp", () => {
	it.each([
		["65.1.65.46", true],
		["172.15.0.1", true],
		["172.32.0.1", true],
		["2a05:d012::1", true],
		["10.0.1.6", false],
		["172.18.0.4", false],
		["192.168.0.1", false],
		["127.0.0.1", false],
		["169.254.1.1", false],
		["100.64.0.1", false],
		["fd00::1", false],
		["fe80::1", false],
		["::1", false],
	])("%s -> %s", (ip, expected) => {
		expect(service.isPublicIp(ip)).toBe(expected);
	});
});
