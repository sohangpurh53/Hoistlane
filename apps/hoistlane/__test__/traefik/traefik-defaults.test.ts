import type { ApplicationNested, Domain } from "@hoistlane/server";
import {
	createDomainLabels,
	createRouterConfig,
	domainDefaultMiddlewares,
	getDefaultServerTraefikConfig,
	getDefaultTraefikConfig,
	manageDomain,
	removeDomain,
} from "@hoistlane/server";
import type { FileConfig } from "@hoistlane/server/utils/traefik/file-types";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { parse } from "yaml";

const remoteFiles = vi.hoisted(() => new Map<string, string>());

vi.mock(
	"@hoistlane/server/utils/process/execAsync",
	async (importOriginal) => {
		const actual =
			await importOriginal<
				typeof import("@hoistlane/server/utils/process/execAsync")
			>();
		return {
			...actual,
			execAsyncRemote: vi.fn(async (_serverId: string, command: string) => {
				const file = command.match(/cat '?([^';\s]+)/)?.[1];
				return { stdout: (file && remoteFiles.get(file)) || "", stderr: "" };
			}),
			writeFileRemote: vi.fn(
				async (_serverId: string, filePath: string, content: string) => {
					remoteFiles.set(filePath, content);
				},
			),
		};
	},
);

const app = {
	appName: "shop",
	serverId: "server-1",
	redirects: [],
	security: [],
} as unknown as ApplicationNested;

const domain: Domain = {
	applicationId: "app-1",
	certificateType: "letsencrypt",
	createdAt: "",
	domainId: "d1",
	host: "shop.example.com",
	https: true,
	path: "/",
	port: 3000,
	customEntrypoint: null,
	serviceName: "web",
	composeId: "",
	customCertResolver: null,
	domainType: "application",
	uniqueConfigKey: 4,
	previewDeploymentId: "",
	internalPath: "/",
	stripPath: false,
	middlewares: ["custom@file"],
	forwardAuthEnabled: false,
	enabled: true,
	rootDomainId: null,
	subdomain: null,
	compress: true,
	securityHeaders: true,
};

describe("default middlewares (file provider)", () => {
	it("adds compress and security headers to the websecure router", async () => {
		const router = await createRouterConfig(app, domain, "websecure");
		expect(router.middlewares).toEqual([
			"secheaders-shop-4",
			"compress-shop-4",
			"custom@file",
		]);
	});

	it("keeps the HTTP redirect router redirect-only", async () => {
		const router = await createRouterConfig(app, domain, "web");
		expect(router.middlewares).toEqual(["redirect-to-https"]);
	});

	it("adds nothing when both are off", async () => {
		const router = await createRouterConfig(
			app,
			{ ...domain, compress: false, securityHeaders: false },
			"websecure",
		);
		expect(router.middlewares).toEqual(["custom@file"]);
	});

	it("sends HSTS only over HTTPS", () => {
		const https = domainDefaultMiddlewares("shop", domain);
		expect(https).toEqual({
			"secheaders-shop-4": {
				headers: {
					contentTypeNosniff: true,
					referrerPolicy: "strict-origin-when-cross-origin",
					customFrameOptionsValue: "SAMEORIGIN",
					stsSeconds: 31536000,
				},
			},
			"compress-shop-4": { compress: {} },
		});
		const http = domainDefaultMiddlewares("shop", { ...domain, https: false });
		expect(JSON.stringify(http)).not.toContain("stsSeconds");
	});
});

describe("default middlewares in the app's Traefik file", () => {
	// path.join gives backslashes on Windows.
	const read = () => {
		const file = [...remoteFiles.keys()].find((key) =>
			key.replaceAll("\\", "/").endsWith("/traefik/dynamic/shop.yml"),
		);
		return parse((file && remoteFiles.get(file)) ?? "") as FileConfig;
	};

	beforeEach(() => remoteFiles.clear());

	it("defines the middlewares and removes them with the domain", async () => {
		await manageDomain(app, domain);
		await manageDomain(app, { ...domain, uniqueConfigKey: 5 });
		expect(Object.keys(read().http?.middlewares ?? {})).toEqual([
			"secheaders-shop-4",
			"compress-shop-4",
			"secheaders-shop-5",
			"compress-shop-5",
		]);

		await manageDomain(app, { ...domain, securityHeaders: false });
		expect(read().http?.middlewares).not.toHaveProperty("secheaders-shop-4");

		await removeDomain(app, 4);
		expect(Object.keys(read().http?.middlewares ?? {})).toEqual([
			"secheaders-shop-5",
			"compress-shop-5",
		]);
	});

	it("leaves no empty middlewares map behind", async () => {
		await manageDomain(app, { ...domain, uniqueConfigKey: 5 });
		await manageDomain(app, domain);
		await manageDomain(app, {
			...domain,
			compress: false,
			securityHeaders: false,
		});
		await manageDomain(app, {
			...domain,
			uniqueConfigKey: 5,
			compress: false,
			securityHeaders: false,
		});
		expect(read().http).not.toHaveProperty("middlewares");
	});
});

describe("default middlewares (compose labels)", () => {
	it("defines the middlewares on the web labels and uses them on websecure", () => {
		const web = createDomainLabels("shop", domain, "web");
		expect(web).toEqual(
			expect.arrayContaining([
				"traefik.http.middlewares.secheaders-shop-4.headers.contentTypeNosniff=true",
				"traefik.http.middlewares.secheaders-shop-4.headers.referrerPolicy=strict-origin-when-cross-origin",
				"traefik.http.middlewares.secheaders-shop-4.headers.customFrameOptionsValue=SAMEORIGIN",
				"traefik.http.middlewares.secheaders-shop-4.headers.stsSeconds=31536000",
				"traefik.http.middlewares.compress-shop-4.compress=true",
				"traefik.http.routers.shop-4-web.middlewares=redirect-to-https@file",
			]),
		);

		const websecure = createDomainLabels("shop", domain, "websecure");
		expect(websecure).toContain(
			"traefik.http.routers.shop-4-websecure.middlewares=secheaders-shop-4,compress-shop-4,custom@file",
		);
		expect(
			websecure.some((label) => label.startsWith("traefik.http.middlewares.")),
		).toBe(false);
	});

	it("uses them on a plain HTTP router without HSTS", () => {
		const labels = createDomainLabels(
			"shop",
			{ ...domain, https: false, certificateType: "none" },
			"web",
		);
		expect(labels).toContain(
			"traefik.http.routers.shop-4-web.middlewares=secheaders-shop-4,compress-shop-4,custom@file",
		);
		expect(labels.some((label) => label.includes("stsSeconds"))).toBe(false);
	});
});

describe("HTTP/3", () => {
	it.each([
		["Hoistlane server", getDefaultTraefikConfig()],
		["remote server", getDefaultServerTraefikConfig()],
	])("is on for the websecure entrypoint (%s)", (_label, yaml) => {
		const config = parse(yaml);
		expect(config.entryPoints.websecure.http3).toBeDefined();
	});
});
