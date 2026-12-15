import { db } from "@hoistlane/server/db";
import { rootDomains } from "@hoistlane/server/db/schema";
import { getWebServerSettings } from "@hoistlane/server/services/web-server-settings";
import { eq } from "drizzle-orm";
import type { MainTraefikConfig } from "./types";

export const WILDCARD_CERT_RESOLVER = "letsencrypt-dns";
export const CLOUDFLARE_TOKEN_FILE_NAME = "cloudflare-dns-token";
const TRAEFIK_DYNAMIC_PATH = "/etc/hoistlane/traefik/dynamic";
const CLOUDFLARE_TOKEN_ENV_PREFIX = "CF_DNS_API_TOKEN";
// lego reads <VAR>_FILE, so the token never shows up in `docker inspect`.
export const CLOUDFLARE_TOKEN_ENV = `${CLOUDFLARE_TOKEN_ENV_PREFIX}_FILE=${TRAEFIK_DYNAMIC_PATH}/${CLOUDFLARE_TOKEN_FILE_NAME}`;

export type WildcardTls = {
	certResolver: string;
	domains: { main: string; sans: string[] }[];
};

const toAsciiHost = (host: string) => {
	try {
		return new URL(`http://${host}`).hostname;
	} catch {
		return host.toLowerCase();
	}
};

// A *.root certificate covers the root and exactly one label below it.
export const wildcardTlsFor = (
	host: string,
	rootDomain: string,
): WildcardTls | null => {
	const asciiHost = toAsciiHost(host);
	const root = toAsciiHost(rootDomain);
	const label = asciiHost.endsWith(`.${root}`)
		? asciiHost.slice(0, -(root.length + 1))
		: null;
	if (asciiHost !== root && (!label || label.includes("."))) {
		return null;
	}
	return {
		certResolver: WILDCARD_CERT_RESOLVER,
		domains: [{ main: root, sans: [`*.${root}`] }],
	};
};

export const withCloudflareDnsResolver = (
	config: MainTraefikConfig,
	enabled: boolean,
): MainTraefikConfig => {
	const resolvers = { ...config.certificatesResolvers };
	delete resolvers[WILDCARD_CERT_RESOLVER];
	if (enabled) {
		resolvers[WILDCARD_CERT_RESOLVER] = {
			acme: {
				email: resolvers.letsencrypt?.acme?.email,
				storage: `${TRAEFIK_DYNAMIC_PATH}/acme-dns.json`,
				dnsChallenge: {
					provider: "cloudflare",
					resolvers: ["1.1.1.1:53", "1.0.0.1:53"],
				},
			},
		};
	}
	const next: MainTraefikConfig = { ...config };
	if (Object.keys(resolvers).length > 0) {
		next.certificatesResolvers = resolvers;
	} else {
		delete next.certificatesResolvers;
	}
	return next;
};

export const withCloudflareTokenEnv = (env: string[], enabled: boolean) => {
	const kept = env.filter(
		(entry) => !entry.startsWith(CLOUDFLARE_TOKEN_ENV_PREFIX),
	);
	return enabled ? [...kept, CLOUDFLARE_TOKEN_ENV] : kept;
};

// Only the Hoistlane server's Traefik gets the DNS resolver in this version.
export const findWildcardTls = async (
	domain: {
		host: string;
		https: boolean;
		certificateType: string;
		rootDomainId: string | null;
	},
	serverId: string | null | undefined,
): Promise<WildcardTls | null> => {
	if (serverId || !domain.https || domain.certificateType !== "letsencrypt") {
		return null;
	}
	const settings = await getWebServerSettings();
	if (!settings?.wildcardDnsResolverApplied) {
		return null;
	}
	if (domain.rootDomainId) {
		const root = await db.query.rootDomains.findFirst({
			where: eq(rootDomains.rootDomainId, domain.rootDomainId),
		});
		return root?.certificateMode === "dns-cloudflare"
			? wildcardTlsFor(domain.host, root.domain)
			: null;
	}
	const roots = await db.query.rootDomains.findMany({
		where: eq(rootDomains.certificateMode, "dns-cloudflare"),
	});
	for (const root of roots) {
		const tls = wildcardTlsFor(domain.host, root.domain);
		if (tls) {
			return tls;
		}
	}
	return null;
};
