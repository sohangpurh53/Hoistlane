import { VALID_HOSTNAME_REGEX } from "./hostname-validation";

const LABEL_REGEX = /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/;
const MAX_HOSTNAME_LENGTH = 253;

export const normalizeRootDomain = (input: string): string =>
	input
		.trim()
		.toLowerCase()
		.replace(/^https?:\/\//, "")
		.replace(/\/.*$/, "")
		.replace(/^\*\./, "")
		.replace(/^\.+/, "")
		.replace(/\.+$/, "");

export const isValidRootDomain = (domain: string): boolean =>
	domain.length > 0 &&
	domain.length <= MAX_HOSTNAME_LENGTH &&
	domain.includes(".") &&
	domain.split(".").every((label) => LABEL_REGEX.test(label));

export const normalizeSubdomain = (
	subdomain: string | null | undefined,
): string => (subdomain ?? "").trim().toLowerCase();

export const isValidSubdomain = (subdomain: string): boolean =>
	subdomain === "" ||
	subdomain.split(".").every((label) => LABEL_REGEX.test(label));

export const composeHost = (
	subdomain: string | null | undefined,
	root: string,
): string => {
	const sub = normalizeSubdomain(subdomain);
	return sub ? `${sub}.${root}` : root;
};

export const isValidComposedHost = (host: string): boolean =>
	host.length <= MAX_HOSTNAME_LENGTH && VALID_HOSTNAME_REGEX.test(host);

export const splitHostOnRoot = (host: string, root: string): string | null => {
	const normalized = host.trim().toLowerCase();
	if (normalized === root) return "";
	if (normalized.endsWith(`.${root}`)) {
		return normalized.slice(0, -(root.length + 1));
	}
	return null;
};

export const toSubdomainLabel = (value: string): string => {
	const label = value
		.toLowerCase()
		.replace(/[^a-z0-9-]+/g, "-")
		.replace(/^-+/, "")
		.slice(0, 63)
		.replace(/-+$/, "");
	return label || "app";
};

export const findMatchingRootDomain = <T extends { domain: string }>(
	host: string,
	roots: T[],
): T | undefined =>
	roots
		.filter((root) => splitHostOnRoot(host, root.domain) !== null)
		.sort((a, b) => b.domain.length - a.domain.length)[0];

export const linkToRootDomain = (
	host: string,
	root: { rootDomainId: string; domain: string } | null | undefined,
): { rootDomainId?: string; subdomain?: string } => {
	if (!root) return {};
	const subdomain = splitHostOnRoot(host, root.domain);
	if (subdomain === null || !isValidSubdomain(subdomain)) return {};
	return { rootDomainId: root.rootDomainId, subdomain };
};
