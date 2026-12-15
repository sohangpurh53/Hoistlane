import { existsSync, mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { parse, stringify } from "yaml";

const TOKEN = "cf-super-secret-token";

const mocks = vi.hoisted(() => ({
	dir: "",
	mainConfig: "",
	settings: {
		cloudflareDnsToken: null as string | null,
		wildcardDnsResolverApplied: false,
	},
	traefikEnv: [] as string[][],
	order: [] as string[],
}));

vi.mock("@hoistlane/server/constants", async (importOriginal) => ({
	...(await importOriginal<typeof import("@hoistlane/server/constants")>()),
	paths: () => ({
		MAIN_TRAEFIK_PATH: mocks.dir,
		DYNAMIC_TRAEFIK_PATH: join(mocks.dir, "dynamic"),
	}),
}));

vi.mock("@hoistlane/server/utils/traefik/web-server", () => ({
	readMainConfig: () => mocks.mainConfig,
	writeMainConfig: (config: string) => {
		mocks.mainConfig = config;
	},
}));

vi.mock("@hoistlane/server/services/web-server-settings", () => ({
	getWebServerSettings: async () => ({ ...mocks.settings }),
	updateWebServerSettings: async (updates: Partial<typeof mocks.settings>) => {
		Object.assign(mocks.settings, updates);
		if ("wildcardDnsResolverApplied" in updates) {
			mocks.order.push(`applied=${updates.wildcardDnsResolverApplied}`);
		}
	},
}));

vi.mock("@hoistlane/server/services/settings", () => ({
	readEnvironmentVariableList: async () => ["TZ=UTC"],
	readPorts: async () => [],
	writeTraefikSetup: async ({ env }: { env: string[] }) => {
		mocks.traefikEnv.push(env);
		mocks.order.push("traefik");
	},
}));

vi.mock("@hoistlane/server/services/dns-provider", () => ({
	findDnsProviderInOrganization: vi.fn(),
	testDnsProviderConnection: vi.fn(async () => {}),
}));

const { applyWildcardSsl, saveCloudflareDnsToken } = await import(
	"@hoistlane/server/services/wildcard-ssl"
);

const baseConfig = stringify({
	certificatesResolvers: {
		letsencrypt: {
			acme: { email: "ops@example.com", httpChallenge: { entryPoint: "web" } },
		},
	},
});

describe("applyWildcardSsl", () => {
	const logged: string[] = [];

	beforeEach(() => {
		mocks.dir = mkdtempSync(join(tmpdir(), "wildcard-ssl-"));
		mocks.mainConfig = baseConfig;
		mocks.settings = {
			cloudflareDnsToken: null,
			wildcardDnsResolverApplied: false,
		};
		mocks.traefikEnv = [];
		mocks.order = [];
		logged.length = 0;
		for (const method of ["log", "error", "warn", "info"] as const) {
			vi.spyOn(console, method).mockImplementation((...args) => {
				logged.push(args.map(String).join(" "));
			});
		}
	});

	afterEach(() => {
		vi.restoreAllMocks();
		rmSync(mocks.dir, { recursive: true, force: true });
	});

	it("saves the token and adds the resolver without leaking it", async () => {
		const status = await saveCloudflareDnsToken({ apiToken: TOKEN }, "org");
		expect(JSON.stringify(status)).not.toContain(TOKEN);

		const applied = await applyWildcardSsl();

		expect(applied).toEqual(
			expect.objectContaining({ tokenSet: true, applied: true }),
		);
		expect(JSON.stringify(applied)).not.toContain(TOKEN);
		expect(
			parse(mocks.mainConfig).certificatesResolvers["letsencrypt-dns"].acme
				.dnsChallenge.provider,
		).toBe("cloudflare");
		expect(mocks.mainConfig).not.toContain(TOKEN);
		expect(mocks.traefikEnv[0]).toContain(
			"CF_DNS_API_TOKEN_FILE=/etc/hoistlane/traefik/dynamic/cloudflare-dns-token",
		);
		expect(mocks.traefikEnv.flat().join("\n")).not.toContain(TOKEN);
		expect(
			readFileSync(join(mocks.dir, "dynamic", "cloudflare-dns-token"), "utf8"),
		).toBe(TOKEN);
		expect(mocks.order).toEqual(["traefik", "applied=true"]);
		expect(logged.join("\n")).not.toContain(TOKEN);
	});

	it("turns routers off before Traefik loses the resolver", async () => {
		mocks.settings.cloudflareDnsToken = TOKEN;
		await applyWildcardSsl();
		mocks.order = [];
		mocks.settings.cloudflareDnsToken = null;

		const status = await applyWildcardSsl();

		expect(status).toEqual(
			expect.objectContaining({ tokenSet: false, applied: false }),
		);
		expect(mocks.order).toEqual(["applied=false", "traefik"]);
		expect(parse(mocks.mainConfig).certificatesResolvers).toEqual(
			parse(baseConfig).certificatesResolvers,
		);
		expect(mocks.traefikEnv.at(-1)).toEqual(["TZ=UTC"]);
		expect(existsSync(join(mocks.dir, "dynamic", "cloudflare-dns-token"))).toBe(
			false,
		);
	});
});
