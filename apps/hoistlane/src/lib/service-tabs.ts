export type ServiceKind =
	| "application"
	| "compose"
	| "postgres"
	| "mysql"
	| "mariadb"
	| "mongo"
	| "redis"
	| "libsql";

export const SERVICE_TABS = [
	"overview",
	"source",
	"environment",
	"domains",
	"deployments",
	"backups",
	"logs",
	"settings",
] as const;
export type ServiceTab = (typeof SERVICE_TABS)[number];

export const SERVICE_TAB_LABELS: Record<ServiceTab, string> = {
	overview: "Overview",
	source: "Source & build",
	environment: "Environment",
	domains: "Domains",
	deployments: "Deployments",
	backups: "Backups",
	logs: "Logs & metrics",
	settings: "Settings",
};

export const SETTINGS_SECTIONS = [
	"resources",
	"scaling",
	"storage",
	"network",
	"schedules",
	"traefik",
	"advanced",
	"danger",
] as const;
export type SettingsSection = (typeof SETTINGS_SECTIONS)[number];

export function isDatabase(kind: ServiceKind): boolean {
	return kind !== "application" && kind !== "compose";
}

/** Tabs each service type has, in display order. Permissions hide more at render time. */
export function tabsFor(kind: ServiceKind): ServiceTab[] {
	if (isDatabase(kind)) {
		return kind === "redis"
			? ["overview", "environment", "logs", "settings"]
			: ["overview", "environment", "backups", "logs", "settings"];
	}
	return [
		"overview",
		"source",
		"environment",
		"domains",
		"deployments",
		"logs",
		"settings",
	];
}

/** Old ?tab= values from bookmarks and links, mapped to the new tab and settings section. */
const LEGACY_TABS: Record<
	string,
	{ tab: ServiceTab; section?: SettingsSection }
> = {
	general: { tab: "overview" },
	patches: { tab: "source" },
	"preview-deployments": { tab: "deployments" },
	monitoring: { tab: "logs" },
	containers: { tab: "overview" },
	schedules: { tab: "settings", section: "schedules" },
	"volume-backups": { tab: "settings", section: "storage" },
	volumeBackups: { tab: "settings", section: "storage" },
	advanced: { tab: "settings" },
};

export function resolveServiceTab(
	kind: ServiceKind,
	tab: string | undefined,
	section?: string,
): { tab: ServiceTab; section?: SettingsSection } {
	const available = tabsFor(kind);
	const validSection = SETTINGS_SECTIONS.includes(section as SettingsSection)
		? (section as SettingsSection)
		: undefined;

	if (tab && available.includes(tab as ServiceTab)) {
		return { tab: tab as ServiceTab, section: validSection };
	}

	// Apps used to have a "general" tab holding source settings; databases held credentials there.
	if (tab === "general" && !isDatabase(kind)) return { tab: "source" };
	// Compose kept its database backups in their own tab; they now sit with storage.
	if (tab === "backups" && kind === "compose") {
		return { tab: "settings", section: "storage" };
	}

	const legacy = tab ? LEGACY_TABS[tab] : undefined;
	if (legacy && available.includes(legacy.tab)) {
		return { tab: legacy.tab, section: legacy.section ?? validSection };
	}
	return { tab: "overview" };
}

/** `g` + key shortcuts, shown in tab tooltips. */
export const TAB_SHORTCUTS: Record<string, ServiceTab> = {
	o: "overview",
	c: "source",
	e: "environment",
	u: "domains",
	d: "deployments",
	b: "backups",
	l: "logs",
	s: "settings",
};

export interface ServiceSearch {
	tab?: ServiceTab;
	section?: SettingsSection;
}

/** Route `validateSearch` for a service page; old tab names keep working. */
export function serviceSearch(kind: ServiceKind) {
	return (search: Record<string, unknown>): ServiceSearch => {
		const tab = typeof search.tab === "string" ? search.tab : undefined;
		const section =
			typeof search.section === "string" ? search.section : undefined;
		if (!tab && !section) return {};
		return resolveServiceTab(kind, tab ?? "settings", section);
	};
}
