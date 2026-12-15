import type { HttpMiddleware } from "./file-types";

type DomainDefaults = {
	uniqueConfigKey: number;
	https: boolean;
	compress: boolean;
	securityHeaders: boolean;
};

export const compressMiddlewareName = (appName: string, key: number) =>
	`compress-${appName}-${key}`;

export const securityHeadersMiddlewareName = (appName: string, key: number) =>
	`secheaders-${appName}-${key}`;

// HSTS over plain HTTP is ignored by browsers and would pin a site that has no certificate yet.
export const securityHeaders = (https: boolean) => ({
	contentTypeNosniff: true,
	referrerPolicy: "strict-origin-when-cross-origin",
	customFrameOptionsValue: "SAMEORIGIN",
	...(https && { stsSeconds: 31536000 }),
});

export const domainDefaultMiddlewares = (
	appName: string,
	domain: DomainDefaults,
): Record<string, HttpMiddleware> => {
	const middlewares: Record<string, HttpMiddleware> = {};
	if (domain.securityHeaders) {
		middlewares[
			securityHeadersMiddlewareName(appName, domain.uniqueConfigKey)
		] = { headers: securityHeaders(domain.https) };
	}
	if (domain.compress) {
		middlewares[compressMiddlewareName(appName, domain.uniqueConfigKey)] = {
			compress: {},
		};
	}
	return middlewares;
};

export const domainDefaultMiddlewareLabels = (
	appName: string,
	domain: DomainDefaults,
) => {
	const labels: string[] = [];
	const key = domain.uniqueConfigKey;
	if (domain.securityHeaders) {
		const prefix = `traefik.http.middlewares.${securityHeadersMiddlewareName(appName, key)}.headers`;
		for (const [name, value] of Object.entries(securityHeaders(domain.https))) {
			labels.push(`${prefix}.${name}=${value}`);
		}
	}
	if (domain.compress) {
		labels.push(
			`traefik.http.middlewares.${compressMiddlewareName(appName, key)}.compress=true`,
		);
	}
	return labels;
};
