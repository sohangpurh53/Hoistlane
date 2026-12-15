import { join } from "node:path";
import { fs, vol } from "memfs";

vi.mock("node:fs", () => ({
	...fs,
	default: fs,
}));

import type { FileConfig } from "@hoistlane/server";
import {
	createDefaultServerTraefikConfig,
	loadOrCreateConfig,
	updateServerTraefik,
} from "@hoistlane/server";
import { paths } from "@hoistlane/server/constants";
import type { webServerSettings } from "@hoistlane/server/db/schema";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { stringify } from "yaml";

type WebServerSettings = typeof webServerSettings.$inferSelect;

const baseSettings: WebServerSettings = {
	id: "",
	https: false,
	certificateType: "none",
	host: null,
	serverIp: null,
	letsEncryptEmail: null,
	sshPrivateKey: null,
	enableDockerCleanup: false,
	telemetryProviderIds: [],
	vectorAgentOrganizationId: null,
	instanceOwnerId: null,
	pendingOwnerId: null,
	pendingOwnerExpiresAt: null,
	buildsConcurrency: 1,
	buildMemoryRequiredMb: 1536,
	buildWaitTimeoutSec: 900,
	buildMemoryCapMb: 2048,
	defaultAppMemoryLimitMb: 512,
	memoryReserveMb: 1536,
	cloudflareDnsToken: null,
	wildcardDnsResolverApplied: false,
	idleSleepEnabled: false,
	logCleanupCron: null,
	metricsConfig: {
		containers: {
			refreshRate: 20,
			services: {
				include: [],
				exclude: [],
			},
		},
		server: {
			type: "Hoistlane",
			cronJob: "",
			port: 4500,
			refreshRate: 20,
			retentionDays: 2,
			token: "",
			thresholds: {
				cpu: 0,
				memory: 0,
			},
			urlCallback: "",
		},
	},
	whitelabelingConfig: {
		appName: null,
		appDescription: null,
		logoUrl: null,
		faviconUrl: null,
		customCss: null,
		loginLogoUrl: null,
		supportUrl: null,
		docsUrl: null,
		errorPageTitle: null,
		errorPageDescription: null,
		ogImageUrl: null,
		footerText: null,
		passwordResetGuide: null,
		supportEmail: null,
		logoLightUrl: null,
		loginLogoLightUrl: null,
		faviconLightUrl: null,
		dualModeBranding: false,
	},
	cleanupCacheApplications: false,
	cleanupCacheOnCompose: false,
	cleanupCacheOnPreviews: false,
	remoteServersOnly: false,
	enforceSSO: false,
	createdAt: null,
	updatedAt: new Date(),
};

beforeEach(() => {
	vol.reset();
	createDefaultServerTraefikConfig();
});

test("Should read the configuration file", () => {
	const config: FileConfig = loadOrCreateConfig("hoistlane");
	expect(config.http?.routers?.["hoistlane-router-app"]?.service).toBe(
		"hoistlane-service-app",
	);
});

test("Should apply redirect-to-https", () => {
	updateServerTraefik(
		{
			...baseSettings,
			https: true,
			certificateType: "letsencrypt",
		},
		"example.com",
	);

	const config: FileConfig = loadOrCreateConfig("hoistlane");

	expect(
		config.http?.routers?.["hoistlane-router-app"]?.middlewares,
	).toContain("redirect-to-https");
});

test("Should change only host when no certificate", () => {
	updateServerTraefik(baseSettings, "example.com");

	const config: FileConfig = loadOrCreateConfig("hoistlane");

	expect(
		config.http?.routers?.["hoistlane-router-app-secure"],
	).toBeUndefined();
});

test("Should not touch config without host", () => {
	const originalConfig: FileConfig = loadOrCreateConfig("hoistlane");

	updateServerTraefik(baseSettings, null);

	const config: FileConfig = loadOrCreateConfig("hoistlane");

	expect(originalConfig).toEqual(config);
});

test("Should remove websecure if https rollback to http", () => {
	updateServerTraefik(
		{ ...baseSettings, certificateType: "letsencrypt" },
		"example.com",
	);

	updateServerTraefik(
		{ ...baseSettings, certificateType: "none" },
		"example.com",
	);

	const config: FileConfig = loadOrCreateConfig("hoistlane");

	expect(
		config.http?.routers?.["hoistlane-router-app-secure"],
	).toBeUndefined();
	expect(
		config.http?.routers?.["hoistlane-router-app"]?.middlewares,
	).not.toContain("redirect-to-https");
});

describe("default hoistlane.docker.localhost router (#5036)", () => {
	// paths() depends on NODE_ENV.
	const dynamicPath = () => paths().DYNAMIC_TRAEFIK_PATH;
	const configPath = () => join(dynamicPath(), "hoistlane.yml");
	const defaultRouter = {
		rule: "Host(`hoistlane.docker.localhost`) && PathPrefix(`/`)",
		service: "hoistlane-service-app",
		entryPoints: ["web"],
	};
	const service = {
		loadBalancer: {
			servers: [{ url: "http://hoistlane:3000" }],
			passHostHeader: true,
		},
	};
	const writeExisting = (routers: Record<string, unknown>) => {
		vol.reset();
		vol.mkdirSync(dynamicPath(), { recursive: true });
		vol.writeFileSync(
			configPath(),
			stringify({
				http: { routers, services: { "hoistlane-service-app": service } },
			}),
		);
	};

	beforeEach(() => {
		vi.stubEnv("NODE_ENV", "production");
	});
	afterEach(() => {
		vi.unstubAllEnvs();
	});

	test("New install has no router but keeps the service", () => {
		vol.reset();
		createDefaultServerTraefikConfig();

		const config: FileConfig = loadOrCreateConfig("hoistlane");
		expect(config.http?.routers).toBeUndefined();
		expect(vol.readFileSync(configPath(), "utf8")).not.toContain("routers");
		expect(config.http?.services?.["hoistlane-service-app"]).toEqual(service);
	});

	test("Setting a panel domain on a new install creates the router", () => {
		vol.reset();
		createDefaultServerTraefikConfig();
		updateServerTraefik(baseSettings, "example.com");

		const config: FileConfig = loadOrCreateConfig("hoistlane");
		expect(config.http?.routers?.["hoistlane-router-app"]).toMatchObject({
			rule: "Host(`example.com`)",
			service: "hoistlane-service-app",
			entryPoints: ["web"],
		});
	});

	test("Removes the untouched default router from an existing install", () => {
		writeExisting({ "hoistlane-router-app": defaultRouter });
		createDefaultServerTraefikConfig();

		const config: FileConfig = loadOrCreateConfig("hoistlane");
		expect(config.http?.routers).toBeUndefined();
		expect(vol.readFileSync(configPath(), "utf8")).not.toContain("routers");
		expect(config.http?.services?.["hoistlane-service-app"]).toEqual(service);
	});

	test("Repairs an existing empty routers map", () => {
		writeExisting({});
		createDefaultServerTraefikConfig();

		const config: FileConfig = loadOrCreateConfig("hoistlane");
		expect(config.http?.routers).toBeUndefined();
		expect(vol.readFileSync(configPath(), "utf8")).not.toContain("routers");
		expect(config.http?.services?.["hoistlane-service-app"]).toEqual(service);
	});

	test("Keeps other routers when removing the default one", () => {
		const other = { ...defaultRouter, rule: "Host(`other.example.com`)" };
		writeExisting({ "hoistlane-router-app": defaultRouter, other });
		createDefaultServerTraefikConfig();

		const config: FileConfig = loadOrCreateConfig("hoistlane");
		expect(config.http?.routers).toEqual({ other });
	});

	test.each([
		{ removed: "an empty routers map", routers: {} },
		{
			removed: "the default router",
			routers: { "hoistlane-router-app": defaultRouter },
		},
	])(
		"Drops an http section left empty after removing $removed",
		({ routers }) => {
			vol.reset();
			vol.mkdirSync(dynamicPath(), { recursive: true });
			vol.writeFileSync(configPath(), stringify({ http: { routers } }));

			createDefaultServerTraefikConfig();

			expect(vol.readFileSync(configPath(), "utf8")).not.toContain("http");
			expect(loadOrCreateConfig("hoistlane")).toEqual({});
		},
	);

	test("Keeps a router with a panel domain", () => {
		const domainRouter = { ...defaultRouter, rule: "Host(`example.com`)" };
		writeExisting({ "hoistlane-router-app": domainRouter });
		createDefaultServerTraefikConfig();

		const config: FileConfig = loadOrCreateConfig("hoistlane");
		expect(config.http?.routers?.["hoistlane-router-app"]).toEqual(
			domainRouter,
		);
	});

	test("Keeps a default router the user edited", () => {
		const edited = { ...defaultRouter, middlewares: ["basic-auth"] };
		writeExisting({ "hoistlane-router-app": edited });
		createDefaultServerTraefikConfig();

		const config: FileConfig = loadOrCreateConfig("hoistlane");
		expect(config.http?.routers?.["hoistlane-router-app"]).toEqual(edited);
	});

	test("Leaves malformed YAML untouched without throwing", () => {
		vol.reset();
		vol.mkdirSync(dynamicPath(), { recursive: true });
		vol.writeFileSync(configPath(), "http: [unclosed");

		expect(() => createDefaultServerTraefikConfig()).not.toThrow();
		expect(vol.readFileSync(configPath(), "utf8")).toBe("http: [unclosed");
	});

	test("Leaves the default router alone outside production", () => {
		vi.stubEnv("NODE_ENV", "development");
		writeExisting({ "hoistlane-router-app": defaultRouter });
		createDefaultServerTraefikConfig();

		const config: FileConfig = loadOrCreateConfig("hoistlane");
		expect(config.http?.routers?.["hoistlane-router-app"]).toEqual(
			defaultRouter,
		);
	});
});
