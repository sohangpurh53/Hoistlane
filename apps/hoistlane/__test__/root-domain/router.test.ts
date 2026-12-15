import { TRPCError } from "@trpc/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
	findRootDomainsByOrganizationId: vi.fn(async () => []),
	createRootDomain: vi.fn(async (input: { domain: string }) => ({
		rootDomainId: "r1",
		...input,
	})),
	removeRootDomain: vi.fn(async () => ({
		rootDomainId: "r1",
		domain: "x.com",
	})),
	setDefaultRootDomain: vi.fn(async () => ({
		rootDomainId: "r1",
		domain: "x.com",
	})),
	getRootDomainUsage: vi.fn(async () => []),
	findRootDomainById: vi.fn(async () => ({
		rootDomainId: "r1",
		domain: "test.com",
	})),
	getServerIpCandidates: vi.fn(async () => ["1.2.3.4"]),
	checkRootDomainDns: vi.fn(async () => ({ ok: true })),
	resolveDomainHost: vi.fn(),
	createDomain: vi.fn(),
	findDomainCertificateConflicts: vi.fn(async () => [] as string[]),
	assertDomainAllowed: vi.fn(),
	getDefaultRootDomain: vi.fn(),
	generateTraefikMeDomain: vi.fn(async () => "app-abc-1-2-3-4.sslip.io"),
}));

vi.mock("@hoistlane/server", async () => {
	const { toSubdomainLabel } = await import(
		"@hoistlane/server/utils/root-domain"
	);
	return { ...mocks, toSubdomainLabel };
});
vi.mock("@hoistlane/server/services/permission", () => ({
	checkServicePermissionAndAccess: vi.fn(async () => undefined),
	checkPermission: vi.fn(async () => undefined),
	getDomainRestriction: vi.fn(async () => null),
	assertDomainAllowed: mocks.assertDomainAllowed,
}));
vi.mock("@/server/api/utils/audit", () => ({
	audit: vi.fn(async () => undefined),
}));

const { rootDomainRouter } = await import("@/server/api/routers/root-domain");
const { domainRouter } = await import("@/server/api/routers/domain");

const ctxAs = (role: string, org = "org-a") =>
	({
		user: { id: "u1", role, ownerId: "u1" },
		session: { activeOrganizationId: org },
	}) as never;

const codeOf = async (promise: Promise<unknown>) => {
	try {
		await promise;
	} catch (error) {
		return error instanceof TRPCError ? error.code : String(error);
	}
	return "OK";
};

beforeEach(() => {
	vi.clearAllMocks();
});

describe("rootDomain router access", () => {
	it("lets any member read the list and usage for their organization", async () => {
		const caller = rootDomainRouter.createCaller(ctxAs("member", "org-b"));
		await caller.all();
		await caller.usage({ rootDomainId: "r1" });
		expect(mocks.findRootDomainsByOrganizationId).toHaveBeenCalledWith("org-b");
		expect(mocks.getRootDomainUsage).toHaveBeenCalledWith("r1", "org-b");
	});

	it("blocks members from managing root domains", async () => {
		const caller = rootDomainRouter.createCaller(ctxAs("member"));
		expect(await codeOf(caller.create({ domain: "test.com" }))).toBe(
			"UNAUTHORIZED",
		);
		expect(await codeOf(caller.delete({ rootDomainId: "r1" }))).toBe(
			"UNAUTHORIZED",
		);
		expect(await codeOf(caller.setDefault({ rootDomainId: "r1" }))).toBe(
			"UNAUTHORIZED",
		);
		expect(await codeOf(caller.linkExisting({ rootDomainId: "r1" }))).toBe(
			"UNAUTHORIZED",
		);
		expect(mocks.createRootDomain).not.toHaveBeenCalled();
	});

	for (const role of ["owner", "admin"]) {
		it(`${role} creates a normalized root domain in the active organization`, async () => {
			const caller = rootDomainRouter.createCaller(ctxAs(role));
			await caller.create({ domain: " *.Test.COM " });
			expect(mocks.createRootDomain).toHaveBeenCalledWith(
				{ domain: "test.com" },
				"org-a",
			);
		});
	}

	it("rejects invalid root domains", async () => {
		const caller = rootDomainRouter.createCaller(ctxAs("owner"));
		expect(await codeOf(caller.create({ domain: "not a domain" }))).toBe(
			"BAD_REQUEST",
		);
	});

	it("passes the active organization to delete", async () => {
		await rootDomainRouter
			.createCaller(ctxAs("owner"))
			.delete({ rootDomainId: "r1" });
		expect(mocks.removeRootDomain).toHaveBeenCalledWith("r1", "org-a");
	});

	it("checks DNS against the server IPs", async () => {
		await rootDomainRouter
			.createCaller(ctxAs("admin"))
			.checkDns({ rootDomainId: "r1" });
		expect(mocks.findRootDomainById).toHaveBeenCalledWith("r1", "org-a");
		expect(mocks.checkRootDomainDns).toHaveBeenCalledWith(
			{ rootDomainId: "r1", domain: "test.com" },
			["1.2.3.4"],
		);
	});
});

describe("domain.create with a root domain", () => {
	beforeEach(() => {
		mocks.createDomain.mockImplementation(async (values) => ({
			domainId: "d1",
			...values,
		}));
	});

	it("builds the host on the server and checks the final host", async () => {
		mocks.resolveDomainHost.mockResolvedValue({
			host: "api.test.com",
			rootDomainId: "r1",
			subdomain: "api",
		});
		await domainRouter.createCaller(ctxAs("member")).create({
			host: "evil.other.com",
			rootDomainId: "r1",
			subdomain: "api",
			applicationId: "app-1",
			domainType: "application",
			customCertResolver: "",
		} as never);
		expect(mocks.resolveDomainHost).toHaveBeenCalledWith({
			rootDomainId: "r1",
			subdomain: "api",
			organizationId: "org-a",
		});
		expect(mocks.assertDomainAllowed).toHaveBeenCalledWith(
			null,
			expect.objectContaining({ host: "api.test.com" }),
		);
		expect(mocks.createDomain).toHaveBeenCalledWith(
			expect.objectContaining({
				host: "api.test.com",
				rootDomainId: "r1",
				subdomain: "api",
			}),
		);
	});

	it("does not create a domain when the root belongs to another organization", async () => {
		mocks.resolveDomainHost.mockRejectedValue(
			new TRPCError({ code: "NOT_FOUND", message: "Root domain not found" }),
		);
		expect(
			await codeOf(
				domainRouter.createCaller(ctxAs("owner")).create({
					host: "api.test.com",
					rootDomainId: "other-org-root",
					subdomain: "api",
					applicationId: "app-1",
					domainType: "application",
					customCertResolver: "",
				} as never),
			),
		).toBe("NOT_FOUND");
		expect(mocks.createDomain).not.toHaveBeenCalled();
	});

	it("clears the subdomain for custom hosts", async () => {
		await domainRouter.createCaller(ctxAs("owner")).create({
			host: "custom.example.com",
			subdomain: "stale",
			applicationId: "app-1",
			domainType: "application",
			customCertResolver: "",
		} as never);
		expect(mocks.resolveDomainHost).not.toHaveBeenCalled();
		expect(mocks.createDomain).toHaveBeenCalledWith(
			expect.objectContaining({
				host: "custom.example.com",
				subdomain: undefined,
			}),
		);
	});
});

describe("domain.generateDomain", () => {
	it("uses the default root domain when one is set", async () => {
		mocks.getDefaultRootDomain.mockResolvedValue({ domain: "test.org" });
		const host = await domainRouter
			.createCaller(ctxAs("owner"))
			.generateDomain({ appName: "My_Shop" });
		expect(host).toBe("my-shop.test.org");
		expect(mocks.generateTraefikMeDomain).not.toHaveBeenCalled();
	});

	it("falls back to sslip.io without a default", async () => {
		mocks.getDefaultRootDomain.mockResolvedValue(null);
		const host = await domainRouter
			.createCaller(ctxAs("owner"))
			.generateDomain({ appName: "shop" });
		expect(host).toBe("app-abc-1-2-3-4.sslip.io");
	});
});
