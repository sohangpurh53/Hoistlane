export const DOMAINS_TABS = ["root", "all", "dns", "certificates"] as const;
export type DomainsTab = (typeof DOMAINS_TABS)[number];

export function isDomainsTab(value: unknown): value is DomainsTab {
	return DOMAINS_TABS.includes(value as DomainsTab);
}
