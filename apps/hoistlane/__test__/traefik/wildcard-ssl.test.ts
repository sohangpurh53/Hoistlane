import type { ApplicationNested, Domain } from "@hoistlane/server";
import {
	CLOUDFLARE_TOKEN_ENV,
	createDomainLabels,
	createRouterConfig,
	getDefaultServerTraefikConfig,
	getDefaultTraefikConfig,
	toPublicWebServerSettings,
	WILDCARD_CERT_RESOLVER,
	wildcardTlsFor,
	withCloudflareDnsResolver,
	withCloudflareTokenEnv,
} from "@hoistlane/server";
import type { webServerSettings } from "@hoistlane/server/db/schema";
import { describe, expect, it } from "vitest";
import { parse } from "yaml";

const app = {
	appName: "shop",
	redirects: [],
	security: [],
} as unknown as ApplicationNested;

const domain: Domain = {
	applicationId: "",
	certificateType: "letsencrypt",
	createdAt: "",
	domainId: "",
	host: "app.example.com",
	https: true,
	path: "/",
	port: 3000,
	customEntrypoint: null,
	serviceName: "web",
	composeId: "",
	customCertResolver: null,
	domainType: "application",
	uniqueConfigKey: 7,
	previewDeploymentId: "",
	internalPath: "/",
	stripPath: false,
	middlewares: null,
	forwardAuthEnabled: false,
	compress: false,
	securityHeaders: false,
	enabled: true,
	rootDomainId: "root-1",
	subdomain: "app",
};

const wildcard = wildcardTlsFor("app.example.com", "example.com");

describe("wildcardTlsFor", () => {
	it("covers the root and one subdomain level", () => {
		expect(wildcardTlsFor("example.com", "example.com")).toEqual({
			certResolver: WILDCARD_CERT_RESOLVER,
			domains: [{ main: "example.com", sans: ["*.example.com"] }],
		});
		expect(wildcard?.domains[0]?.main).toBe("example.com");
	});

	it("skips hosts a *.root certificate cannot cover", () => {
		expect(wildcardTlsFor("a.b.example.com", "example.com")).toBeNull();
		expect(wildcardTlsFor("example.org", "example.com")).toBeNull();
		expect(wildcardTlsFor("badexample.com", "example.com")).toBeNull();
	});
});

describe("router TLS (file provider)", () => {
	it("uses the HTTP resolver per host by default", async () => {
		const router = await createRouterConfig(app, domain, "websecure");
		expect(router.tls).toEqual({ certResolver: "letsencrypt" });
	});

	it("uses one wildcard certificate in DNS mode", async () => {
		const router = await createRouterConfig(app, domain, "websecure", {
			wildcardTls: wildcard,
		});
		expect(router.tls).toEqual({
			certResolver: WILDCARD_CERT_RESOLVER,
			domains: [{ main: "example.com", sans: ["*.example.com"] }],
		});
	});

	it("keeps the HTTP redirect router without TLS", async () => {
		const router = await createRouterConfig(app, domain, "web", {
			wildcardTls: wildcard,
		});
		expect(router.tls).toBeUndefined();
	});

	it("ignores the wildcard for custom resolvers", async () => {
		const router = await createRouterConfig(
			app,
			{ ...domain, certificateType: "custom", customCertResolver: "mine" },
			"websecure",
			{ wildcardTls: wildcard },
		);
		expect(router.tls).toEqual({ certResolver: "mine" });
	});
});

describe("router TLS (compose labels)", () => {
	it("uses the HTTP resolver per host by default", () => {
		const labels = createDomainLabels("shop", domain, "websecure");
		expect(labels).toContain(
			"traefik.http.routers.shop-7-websecure.tls.certresolver=letsencrypt",
		);
		expect(labels.some((label) => label.includes("tls.domains"))).toBe(false);
	});

	it("adds the wildcard domains in DNS mode", () => {
		const labels = createDomainLabels("shop", domain, "websecure", wildcard);
		expect(labels).toEqual(
			expect.arrayContaining([
				`traefik.http.routers.shop-7-websecure.tls.certresolver=${WILDCARD_CERT_RESOLVER}`,
				"traefik.http.routers.shop-7-websecure.tls.domains[0].main=example.com",
				"traefik.http.routers.shop-7-websecure.tls.domains[0].sans=*.example.com",
			]),
		);
		expect(labels).not.toContain(
			"traefik.http.routers.shop-7-websecure.tls.certresolver=letsencrypt",
		);
	});
});

describe("Traefik static config", () => {
	const base = parse(getDefaultServerTraefikConfig());

	it("has no DNS resolver unless configured", () => {
		expect(getDefaultTraefikConfig()).not.toContain(WILDCARD_CERT_RESOLVER);
		expect(base.certificatesResolvers[WILDCARD_CERT_RESOLVER]).toBeUndefined();
	});

	it("adds the Cloudflare DNS resolver when enabled", () => {
		const config = withCloudflareDnsResolver(base, true);
		const resolver = config.certificatesResolvers?.[WILDCARD_CERT_RESOLVER];
		expect(resolver?.acme?.dnsChallenge?.provider).toBe("cloudflare");
		expect(resolver?.acme?.email).toBe(
			base.certificatesResolvers.letsencrypt.acme.email,
		);
		expect(resolver?.acme?.storage).not.toBe(
			base.certificatesResolvers.letsencrypt.acme.storage,
		);
		expect(config.certificatesResolvers?.letsencrypt).toEqual(
			base.certificatesResolvers.letsencrypt,
		);
	});

	it("removes the resolver when disabled", () => {
		const enabled = withCloudflareDnsResolver(base, true);
		const disabled = withCloudflareDnsResolver(enabled, false);
		expect(disabled).toEqual(base);
	});
});

describe("Cloudflare token secrecy", () => {
	it("passes Traefik a file path, never the token", () => {
		const env = withCloudflareTokenEnv(
			["FOO=bar", "CF_DNS_API_TOKEN=old-secret"],
			true,
		);
		expect(env).toEqual(["FOO=bar", CLOUDFLARE_TOKEN_ENV]);
		expect(CLOUDFLARE_TOKEN_ENV).toMatch(/^CF_DNS_API_TOKEN_FILE=\//);
		expect(withCloudflareTokenEnv(env, false)).toEqual(["FOO=bar"]);
	});

	it("never returns the token from the settings API", () => {
		const settings = {
			id: "1",
			sshPrivateKey: "ssh-secret",
			cloudflareDnsToken: "cf-secret-token",
			metricsConfig: {
				server: { token: "metrics-token" },
				containers: {},
			},
		} as unknown as typeof webServerSettings.$inferSelect;
		for (const isAdmin of [true, false]) {
			const visible = toPublicWebServerSettings(settings, isAdmin);
			const json = JSON.stringify(visible);
			expect(json).not.toContain("cf-secret-token");
			expect(json).not.toContain("ssh-secret");
			expect(visible.cloudflareDnsTokenSet).toBe(true);
		}
	});
});
