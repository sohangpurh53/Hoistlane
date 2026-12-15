import type { ApplicationNested, Domain } from "@hoistlane/server";
import {
	createRouterConfig,
	getDefaultServerTraefikConfig,
	isIdleSleepActive,
	SABLIER_URL,
	sablierMiddleware,
	withSablierPlugin,
	withSablierServiceLabels,
} from "@hoistlane/server";
import { describe, expect, it } from "vitest";
import { parse } from "yaml";

const app = {
	appName: "preview-shop-abc",
	serverId: null,
	idleSleepMinutes: 15,
	redirects: [],
	security: [],
} as unknown as ApplicationNested;

const domain: Domain = {
	applicationId: "app-1",
	certificateType: "letsencrypt",
	createdAt: "",
	domainId: "d1",
	host: "pr-1.example.com",
	https: true,
	path: "/",
	port: 3000,
	customEntrypoint: null,
	serviceName: "web",
	composeId: "",
	customCertResolver: null,
	domainType: "preview",
	uniqueConfigKey: 3,
	previewDeploymentId: "",
	internalPath: "/",
	stripPath: false,
	middlewares: ["custom@file"],
	forwardAuthEnabled: false,
	compress: false,
	securityHeaders: false,
	enabled: true,
	rootDomainId: null,
	subdomain: null,
};

describe("isIdleSleepActive", () => {
	it("needs the server flag, a local app and minutes", () => {
		expect(
			isIdleSleepActive({ idleSleepMinutes: 15, serverId: null }, true),
		).toBe(true);
		expect(
			isIdleSleepActive({ idleSleepMinutes: 15, serverId: null }, false),
		).toBe(false);
		expect(
			isIdleSleepActive({ idleSleepMinutes: 15, serverId: "remote" }, true),
		).toBe(false);
		expect(
			isIdleSleepActive({ idleSleepMinutes: null, serverId: null }, true),
		).toBe(false);
	});
});

describe("sablier middleware", () => {
	it("targets the app's group with its session duration", () => {
		expect(sablierMiddleware("preview-shop-abc", 15)).toEqual({
			plugin: {
				sablier: expect.objectContaining({
					sablierUrl: SABLIER_URL,
					group: "preview-shop-abc",
					sessionDuration: "15m",
					dynamic: expect.any(Object),
				}),
			},
		});
	});

	it("runs first on the router that serves the app", async () => {
		const router = await createRouterConfig(app, domain, "websecure", {
			idleSleep: true,
		});
		expect(router.middlewares).toEqual([
			"sablier-preview-shop-abc",
			"custom@file",
		]);
	});

	it("is not added to the HTTP redirect router or when off", async () => {
		const redirect = await createRouterConfig(app, domain, "web", {
			idleSleep: true,
		});
		expect(redirect.middlewares).toEqual(["redirect-to-https"]);
		const off = await createRouterConfig(app, domain, "websecure");
		expect(off.middlewares).toEqual(["custom@file"]);
	});
});

describe("swarm service labels", () => {
	it("adds the sablier labels and keeps others", () => {
		expect(
			withSablierServiceLabels({ "traefik.enable": "true" }, "shop", true),
		).toEqual({
			"traefik.enable": "true",
			"sablier.enable": "true",
			"sablier.group": "shop",
		});
	});

	it("removes them when sleep is off", () => {
		expect(
			withSablierServiceLabels(
				{
					"traefik.enable": "true",
					"sablier.enable": "true",
					"sablier.group": "shop",
				},
				"shop",
				false,
			),
		).toEqual({ "traefik.enable": "true" });
	});
});

describe("Traefik static config", () => {
	const base = parse(getDefaultServerTraefikConfig());

	it("has no plugin by default", () => {
		expect(base.experimental).toBeUndefined();
	});

	it("adds and removes the sablier plugin", () => {
		const enabled = withSablierPlugin(base, true);
		expect(enabled.experimental?.plugins?.sablier?.moduleName).toMatch(
			/sablier/,
		);
		expect(withSablierPlugin(enabled, false)).toEqual(base);
	});

	it("keeps other plugins", () => {
		const withOther = {
			...base,
			experimental: { plugins: { other: { moduleName: "x", version: "1" } } },
		};
		expect(
			withSablierPlugin(withSablierPlugin(withOther, true), false),
		).toEqual(withOther);
	});
});
