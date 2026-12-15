import { providerFetch } from "@hoistlane/server/services/logs-and-metrics/provider-fetch";
import { parse } from "toml";
import { UNSUPPORTED_TEMPLATE_IDS } from "./unsupported";

// Catches Dokploy-specific templates added upstream after the list was made.
const DOKPLOY_REFERENCE = /dokploy/i;

export const isSupportedTemplate = (
	id: string,
	files: string[] = [],
): boolean =>
	!UNSUPPORTED_TEMPLATE_IDS.has(id) &&
	!files.some((file) => DOKPLOY_REFERENCE.test(file));

// The upstream catalog names the platform that deploys each app; here that is Hoistlane.
const DEPLOYED_WITH_DOKPLOY = /\b(with|on) Dokploy\b/g;

export const rebrandTemplateDescription = (description = "") =>
	description.replace(DEPLOYED_WITH_DOKPLOY, "$1 Hoistlane");

// Links to Dokploy install guides would send users to the wrong instructions.
export const cleanTemplateLinks = (
	links: Partial<TemplateMetadata["links"]> = {},
): TemplateMetadata["links"] => {
	const cleaned: Partial<TemplateMetadata["links"]> = {};
	for (const [key, value] of Object.entries(links) as [
		keyof TemplateMetadata["links"],
		string | undefined,
	][]) {
		if (!value) continue;
		let url: URL;
		try {
			url = new URL(value);
		} catch {
			continue;
		}
		if (DOKPLOY_REFERENCE.test(url.host + url.pathname)) continue;
		for (const [param, paramValue] of [...url.searchParams]) {
			if (DOKPLOY_REFERENCE.test(paramValue)) url.searchParams.delete(param);
		}
		cleaned[key] = url.toString();
	}
	return { ...cleaned, github: cleaned.github ?? "" };
};

/**
 * Complete template interface that includes both metadata and configuration
 */
export interface CompleteTemplate {
	metadata: {
		id: string;
		name: string;
		description: string;
		tags: string[];
		version: string;
		logo: string;
		links: {
			github: string;
			website?: string;
			docs?: string;
		};
	};
	variables: {
		[key: string]: string;
	};
	config: {
		isolated?: boolean;
		domains: Array<{
			serviceName: string;
			port: number;
			path?: string;
			host?: string;
		}>;
		env: Record<string, string>;
		mounts?: Array<{
			filePath: string;
			content: string;
		}>;
	};
}

interface TemplateMetadata {
	id: string;
	name: string;
	description: string;
	version: string;
	logo: string;
	links: {
		github: string;
		website?: string;
		docs?: string;
	};
	tags: string[];
}

/**
 * Fetches the list of available templates from meta.json
 */
export async function fetchTemplatesList(
	baseUrl = "https://templates.dokploy.com",
): Promise<TemplateMetadata[]> {
	const response = await providerFetch(`${baseUrl}/meta.json`, {
		signal: AbortSignal.timeout(10000),
	});
	if (!response.ok) {
		throw new Error(`Failed to fetch templates: ${response.statusText}`);
	}
	const templates = (await response.json()) as TemplateMetadata[];
	return templates
		.map((template) => ({
			id: template.id,
			name: template.name,
			description: rebrandTemplateDescription(template.description),
			version: template.version,
			logo: template.logo,
			links: cleanTemplateLinks(template.links),
			tags: template.tags,
		}))
		.filter(
			(template) =>
				isSupportedTemplate(template.id) &&
				// Anything still naming Dokploy is a tool for Dokploy itself.
				!DOKPLOY_REFERENCE.test(`${template.name} ${template.description}`),
		);
}

const LOGO_MIME_TYPES: Record<string, string> = {
	png: "image/png",
	jpg: "image/jpeg",
	jpeg: "image/jpeg",
	svg: "image/svg+xml",
	webp: "image/webp",
	gif: "image/gif",
};

export async function fetchTemplateLogo(
	templateId: string,
	baseUrl = "https://templates.dokploy.com",
): Promise<string | null> {
	try {
		const templates = await fetchTemplatesList(baseUrl);
		const template = templates.find((t) => t.id === templateId);
		if (!template?.logo) return null;

		const response = await providerFetch(
			`${baseUrl}/blueprints/${templateId}/${template.logo}`,
			{ signal: AbortSignal.timeout(10000) },
		);
		if (!response.ok) return null;

		const buffer = Buffer.from(await response.arrayBuffer());
		if (buffer.length === 0) return null;

		const contentType = response.headers.get("content-type")?.split(";")[0];
		const extension = template.logo.split(".").pop()?.toLowerCase() ?? "";
		const mimeType = contentType?.startsWith("image/")
			? contentType
			: LOGO_MIME_TYPES[extension];
		if (!mimeType) return null;

		const dataUrl = `data:${mimeType};base64,${buffer.toString("base64")}`;
		if (dataUrl.length > 2 * 1024 * 1024) return null;

		return dataUrl;
	} catch {
		return null;
	}
}

/**
 * Fetches a specific template's files
 */
export async function fetchTemplateFiles(
	templateId: string,
	baseUrl = "https://templates.dokploy.com",
): Promise<{ config: CompleteTemplate; dockerCompose: string }> {
	const timeout = AbortSignal.timeout(10000);
	const [templateYmlResponse, dockerComposeResponse] = await Promise.all([
		providerFetch(`${baseUrl}/blueprints/${templateId}/template.toml`, {
			signal: timeout,
		}),
		providerFetch(`${baseUrl}/blueprints/${templateId}/docker-compose.yml`, {
			signal: timeout,
		}),
	]);

	if (!templateYmlResponse.ok || !dockerComposeResponse.ok) {
		throw new Error("Template files not found");
	}

	const [templateYml, dockerCompose] = await Promise.all([
		templateYmlResponse.text(),
		dockerComposeResponse.text(),
	]);

	if (!isSupportedTemplate(templateId, [templateYml, dockerCompose])) {
		throw new Error("This template isn't supported on Hoistlane");
	}

	const config = parse(templateYml) as CompleteTemplate;

	return { config, dockerCompose };
}
