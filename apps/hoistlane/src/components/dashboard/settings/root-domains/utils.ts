export const SUBDOMAIN_REGEX =
	/^[a-z0-9](?:[a-z0-9-]*[a-z0-9])?(?:\.[a-z0-9](?:[a-z0-9-]*[a-z0-9])?)*$/;

export const normalizeRootDomain = (value: string) =>
	value
		.trim()
		.toLowerCase()
		.replace(/^https?:\/\//, "")
		.replace(/\/.*$/, "")
		.replace(/^\*\./, "")
		.replace(/\.+$/, "");

export const composeHost = (subdomain: string, rootDomain: string) => {
	const sub = subdomain.trim().toLowerCase();
	return sub ? `${sub}.${rootDomain}` : rootDomain;
};

/**
 * A root is offered under a role restriction when some pattern could match a
 * host on it, e.g. `*.test.com` or `test.com` for root `test.com`.
 */
export const rootMatchesPatterns = (root: string, patterns: string[]) =>
	patterns.some((rawPattern) => {
		const pattern = rawPattern.trim().toLowerCase();
		if (pattern === root) return true;
		if (pattern.startsWith("*.")) {
			const base = pattern.slice(2);
			return (
				root === base || root.endsWith(`.${base}`) || base.endsWith(`.${root}`)
			);
		}
		return pattern.endsWith(`.${root}`);
	});

export const certificateTypeLabel = {
	letsencrypt: "Let's Encrypt",
	none: "None",
	custom: "Custom",
} as const;
