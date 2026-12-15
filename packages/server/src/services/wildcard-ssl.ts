import { chmodSync, mkdirSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { paths } from "@hoistlane/server/constants";
import { db } from "@hoistlane/server/db";
import type { apiSaveCloudflareDnsToken } from "@hoistlane/server/db/schema";
import { domains } from "@hoistlane/server/db/schema";
import { manageDomain } from "@hoistlane/server/utils/traefik/domain";
import type { MainTraefikConfig } from "@hoistlane/server/utils/traefik/types";
import {
	readMainConfig,
	writeMainConfig,
} from "@hoistlane/server/utils/traefik/web-server";
import {
	CLOUDFLARE_TOKEN_FILE_NAME,
	WILDCARD_CERT_RESOLVER,
	withCloudflareDnsResolver,
	withCloudflareTokenEnv,
} from "@hoistlane/server/utils/traefik/wildcard-ssl";
import { TRPCError } from "@trpc/server";
import { and, eq } from "drizzle-orm";
import { parse, stringify } from "yaml";
import type { z } from "zod";
import { findApplicationById } from "./application";
import {
	findDnsProviderInOrganization,
	testDnsProviderConnection,
} from "./dns-provider";
import { findPreviewDeploymentById } from "./preview-deployment";
import {
	readEnvironmentVariableList,
	readPorts,
	writeTraefikSetup,
} from "./settings";
import {
	getWebServerSettings,
	updateWebServerSettings,
} from "./web-server-settings";

export const getWildcardSslStatus = async () => {
	const settings = await getWebServerSettings();
	return {
		tokenSet: !!settings?.cloudflareDnsToken,
		applied: !!settings?.wildcardDnsResolverApplied,
		resolver: WILDCARD_CERT_RESOLVER,
	};
};

export const saveCloudflareDnsToken = async (
	input: z.infer<typeof apiSaveCloudflareDnsToken>,
	organizationId: string,
) => {
	let apiToken: string;
	if ("dnsProviderId" in input) {
		const provider = await findDnsProviderInOrganization(
			input.dnsProviderId,
			organizationId,
		);
		if (provider.config.providerType !== "cloudflare") {
			throw new TRPCError({
				code: "BAD_REQUEST",
				message: "Pick a Cloudflare DNS provider",
			});
		}
		apiToken = provider.config.apiToken;
	} else {
		apiToken = input.apiToken;
	}
	await testDnsProviderConnection({ providerType: "cloudflare", apiToken });
	await updateWebServerSettings({ cloudflareDnsToken: apiToken });
	return getWildcardSslStatus();
};

export const removeCloudflareDnsToken = async () => {
	await updateWebServerSettings({ cloudflareDnsToken: null });
	return getWildcardSslStatus();
};

const writeTokenFile = (token: string | null) => {
	const { DYNAMIC_TRAEFIK_PATH } = paths();
	const tokenPath = join(DYNAMIC_TRAEFIK_PATH, CLOUDFLARE_TOKEN_FILE_NAME);
	if (!token) {
		rmSync(tokenPath, { force: true });
		return;
	}
	mkdirSync(DYNAMIC_TRAEFIK_PATH, { recursive: true });
	writeFileSync(tokenPath, token, { encoding: "utf8", mode: 0o600 });
	chmodSync(tokenPath, 0o600);
};

const writeResolverToMainConfig = (enabled: boolean) => {
	const current = readMainConfig();
	if (!current) {
		throw new Error("Traefik main config (traefik.yml) not found");
	}
	const config = (parse(current) as MainTraefikConfig | null) ?? {};
	writeMainConfig(stringify(withCloudflareDnsResolver(config, enabled)));
};

const recreateTraefik = async (enabled: boolean) => {
	const env = withCloudflareTokenEnv(
		await readEnvironmentVariableList("hoistlane-traefik"),
		enabled,
	);
	const additionalPorts = await readPorts("hoistlane-traefik");
	await writeTraefikSetup({ env, additionalPorts });
};

// Turning on: routers may only name the resolver once Traefik has it.
// Turning off: routers must stop naming it before Traefik loses it.
export const applyWildcardSsl = async () => {
	const settings = await getWebServerSettings();
	const token = settings?.cloudflareDnsToken || null;
	const enabled = !!token;

	if (!enabled) {
		await updateWebServerSettings({ wildcardDnsResolverApplied: false });
		await refreshWildcardRouters();
	}
	writeTokenFile(token);
	writeResolverToMainConfig(enabled);
	await recreateTraefik(enabled);
	if (enabled) {
		await updateWebServerSettings({ wildcardDnsResolverApplied: true });
		await refreshWildcardRouters();
	}
	return getWildcardSslStatus();
};

// Compose routes are labels, so those services pick the change up on their next deploy.
export const refreshWildcardRouters = async () => {
	const candidates = await db.query.domains.findMany({
		where: and(
			eq(domains.https, true),
			eq(domains.certificateType, "letsencrypt"),
			eq(domains.enabled, true),
		),
	});
	let refreshed = 0;
	for (const domain of candidates) {
		try {
			if (domain.applicationId) {
				const application = await findApplicationById(domain.applicationId);
				if (application.serverId) continue;
				await manageDomain(application, domain);
				refreshed++;
			} else if (domain.previewDeploymentId) {
				const preview = await findPreviewDeploymentById(
					domain.previewDeploymentId,
				);
				const application = await findApplicationById(preview.applicationId);
				if (application.serverId) continue;
				application.appName = preview.appName;
				await manageDomain(application, domain);
				refreshed++;
			}
		} catch (error) {
			console.error(
				`Could not refresh the Traefik router for ${domain.host}`,
				error instanceof Error ? error.message : error,
			);
		}
	}
	return refreshed;
};
