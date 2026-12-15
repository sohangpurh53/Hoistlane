import type { inferRouterOutputs } from "@trpc/server";
import {
	Activity,
	BarChartHorizontalBigIcon,
	Bell,
	BlocksIcon,
	BotIcon,
	Box,
	Boxes,
	Clock,
	CreditCard,
	Earth,
	Folder,
	Forward,
	GalleryVerticalEnd,
	GitBranch,
	Globe,
	HardDrive,
	House,
	KeyRound,
	Link2,
	type LucideIcon,
	Package,
	ScrollText,
	Server,
	Settings,
	ShieldCheck,
	Smartphone,
	SquareStack,
	Tags,
	User,
	Users,
	Vault,
} from "lucide-react";
import type { AppRouter } from "@/server/api/root";

type RouterOutputs = inferRouterOutputs<AppRouter>;

export type EnabledOpts = {
	auth?: RouterOutputs["user"]["get"];
	permissions?: RouterOutputs["user"]["getPermissions"];
	isCloud: boolean;
};

export type NavLocation = { pathname: string; tab?: string };

export type NavLink = {
	title: string;
	url: string;
	search?: Record<string, string>;
	icon: LucideIcon;
	description?: string;
	/** Old names and synonyms so the command palette still finds moved pages. */
	keywords?: string[];
	/** Other path prefixes that belong to this item, e.g. legacy settings URLs. */
	activePaths?: string[];
	/** Overrides prefix matching, for items that share a path and differ by ?tab=. */
	matches?: (location: NavLocation) => boolean;
	isEnabled?: (opts: EnabledOpts) => boolean;
};

export type NavGroup = {
	title: string;
	items: NavLink[];
};

const canSeeServers = ({ permissions, isCloud }: EnabledOpts) =>
	!!permissions?.server.read ||
	!!(permissions?.organization.update && !isCloud);

export const MAIN_NAV: NavLink[] = [
	{
		title: "Dashboard",
		url: "/dashboard/home",
		icon: House,
		keywords: ["home", "overview"],
		activePaths: ["/dashboard/overview"],
	},
	{
		title: "Projects",
		url: "/dashboard/projects",
		icon: Folder,
		activePaths: ["/dashboard/project"],
	},
	{
		title: "Deployments",
		url: "/dashboard/deployments",
		icon: SquareStack,
		keywords: ["queue", "builds", "logs"],
		isEnabled: ({ permissions }) =>
			!!permissions?.service.read && !!permissions?.deployment.read,
	},
	{
		title: "Servers",
		url: "/dashboard/servers",
		icon: Server,
		keywords: ["remote servers", "web server", "concurrent builds"],
		activePaths: [
			"/dashboard/settings/servers",
			"/dashboard/settings/server",
			"/dashboard/settings/deployments",
		],
		isEnabled: canSeeServers,
	},
	{
		title: "Domains",
		url: "/dashboard/domains",
		icon: Earth,
		keywords: ["root domains", "dns", "certificates", "ssl"],
		activePaths: [
			"/dashboard/settings/domains",
			"/dashboard/settings/dns",
			"/dashboard/settings/certificates",
		],
		isEnabled: ({ auth }) => !!auth,
	},
	{
		title: "Monitoring",
		url: "/dashboard/monitoring",
		icon: BarChartHorizontalBigIcon,
		// Not offered on cloud (product decision).
		isEnabled: ({ isCloud, permissions }) =>
			!isCloud && !!permissions?.monitoring.read && !!permissions?.docker.read,
	},
];

export const TOOLS_NAV: NavLink[] = [
	{
		title: "Docker",
		url: "/dashboard/docker",
		icon: BlocksIcon,
		keywords: ["containers", "images", "volumes", "networks", "swarm"],
		isEnabled: ({ permissions }) => !!permissions?.docker.read,
	},
	{
		title: "Traefik files",
		url: "/dashboard/traefik",
		icon: GalleryVerticalEnd,
		keywords: ["traefik file system"],
		isEnabled: ({ permissions }) => !!permissions?.traefikFiles.read,
	},
	{
		title: "Requests",
		url: "/dashboard/requests",
		icon: Forward,
		isEnabled: ({ permissions, isCloud }) =>
			!!(permissions?.docker.read && !isCloud),
	},
	{
		title: "Schedules",
		url: "/dashboard/schedules",
		icon: Clock,
		keywords: ["cron"],
		isEnabled: ({ permissions }) => !!permissions?.organization.update,
	},
	{
		title: "Sandboxes",
		url: "/dashboard/sandboxes",
		icon: Box,
		isEnabled: ({ permissions }) => !!permissions?.sandbox.read,
	},
];

export const SETTINGS_NAV: NavLink = {
	title: "Settings",
	url: "/dashboard/settings",
	icon: Settings,
};

export const SETTINGS_GROUPS: NavGroup[] = [
	{
		title: "Account",
		items: [
			{
				title: "Profile",
				url: "/dashboard/settings/profile",
				icon: User,
				description: "Your name, password, API keys and account.",
				keywords: ["api keys", "password", "two-factor"],
			},
			{
				title: "Sessions",
				url: "/dashboard/settings/sessions",
				icon: Smartphone,
				description: "Devices that are signed in.",
			},
		],
	},
	{
		title: "Organization",
		items: [
			{
				title: "Members",
				url: "/dashboard/settings/users",
				icon: Users,
				description: "Members, invitations and permissions.",
				keywords: ["users", "invitations", "roles"],
				isEnabled: ({ permissions }) => !!permissions?.member.read,
			},
			{
				title: "Tags",
				url: "/dashboard/settings/tags",
				icon: Tags,
				description: "Labels for grouping projects.",
				isEnabled: ({ permissions }) => !!permissions?.tag.read,
			},
			{
				title: "Notifications",
				url: "/dashboard/settings/notifications",
				icon: Bell,
				description: "Slack, Discord, email and other alerts.",
				isEnabled: ({ permissions }) => !!permissions?.notification.read,
			},
			{
				title: "Billing",
				url: "/dashboard/settings/billing",
				icon: CreditCard,
				description: "Plan, payment and invoices.",
				activePaths: ["/dashboard/settings/invoices"],
				isEnabled: ({ auth, isCloud }) => !!(auth?.role === "owner" && isCloud),
			},
		],
	},
	{
		title: "Deploy sources",
		items: [
			{
				title: "Git providers",
				url: "/dashboard/settings/git-providers",
				icon: GitBranch,
				description: "GitHub, GitLab, Bitbucket and Gitea connections.",
				keywords: ["git", "github", "gitlab"],
				isEnabled: ({ permissions }) => !!permissions?.gitProviders.read,
			},
			{
				title: "Container registries",
				url: "/dashboard/settings/registry",
				icon: Package,
				description: "Registries to pull and push images.",
				keywords: ["registry", "docker hub"],
				isEnabled: ({ permissions }) => !!permissions?.registry.read,
			},
			{
				title: "SSH keys",
				url: "/dashboard/settings/ssh-keys",
				icon: KeyRound,
				description: "Keys for servers and private repositories.",
				isEnabled: ({ permissions }) => !!permissions?.sshKeys.read,
			},
		],
	},
	{
		title: "Storage & secrets",
		items: [
			{
				title: "Backup destinations",
				url: "/dashboard/settings/destinations",
				icon: HardDrive,
				description: "S3-compatible storage for backups.",
				keywords: ["s3", "destinations"],
				isEnabled: ({ permissions }) => !!permissions?.destination.read,
			},
			{
				title: "Secrets",
				url: "/dashboard/settings/secrets",
				icon: Vault,
				description: "External secret stores.",
				keywords: ["vault"],
				isEnabled: ({ permissions }) => !!permissions?.vaultProvider.create,
			},
		],
	},
	{
		title: "Integrations",
		items: [
			{
				title: "AI providers",
				url: "/dashboard/settings/ai",
				icon: BotIcon,
				description: "Models used for log analysis and help.",
				keywords: ["ai"],
				isEnabled: ({ permissions }) =>
					!!(
						permissions?.ai.read ||
						permissions?.ai.create ||
						permissions?.ai.update ||
						permissions?.ai.delete
					),
			},
			{
				title: "Logs & metrics",
				url: "/dashboard/settings/logs-and-metrics",
				icon: ScrollText,
				description: "Send logs and metrics to other tools.",
				keywords: ["telemetry"],
				isEnabled: ({ permissions }) => !!permissions?.telemetryProvider.read,
			},
		],
	},
];

/** Shortcuts into the Hoistlane server's page, for the command palette. */
export const SERVERS_AREA: NavLink[] = [
	{
		title: "Hoistlane server",
		url: "/dashboard/servers/local",
		icon: Activity,
		keywords: ["web server", "traefik", "panel domain"],
		isEnabled: ({ permissions, isCloud }) =>
			!!(permissions?.organization.update && !isCloud),
	},
	{
		title: "Builds & resources",
		url: "/dashboard/servers/local",
		search: { tab: "builds" },
		icon: Boxes,
		keywords: [
			"concurrent builds",
			"deployments settings",
			"build memory",
			"ram",
			"memory limits",
		],
		isEnabled: ({ permissions, isCloud }) =>
			!!(permissions?.organization.update && !isCloud),
	},
];

const isOwnerOrAdmin = ({ auth }: EnabledOpts) =>
	!!auth && (auth.role ?? "member") !== "member";

/**
 * Tabs of the Domains page. The DNS zone and record pages still live under
 * /dashboard/settings/dns, so the DNS tab also claims that path.
 */
export const DOMAINS_AREA: NavLink[] = [
	{
		title: "Root domains",
		url: "/dashboard/domains",
		icon: Earth,
		isEnabled: ({ auth }) => !!auth,
	},
	{
		title: "All domains",
		url: "/dashboard/domains",
		search: { tab: "all" },
		icon: Link2,
		keywords: ["domains in use"],
		isEnabled: ({ permissions }) =>
			!!permissions?.service.read && !!permissions?.domain.read,
	},
	{
		title: "DNS providers",
		url: "/dashboard/domains",
		search: { tab: "dns" },
		icon: Globe,
		activePaths: ["/dashboard/settings/dns"],
		isEnabled: (opts) =>
			isOwnerOrAdmin(opts) && !!opts.permissions?.dnsProvider.read,
	},
	{
		title: "Certificates",
		url: "/dashboard/domains",
		search: { tab: "certificates" },
		icon: ShieldCheck,
		keywords: ["ssl", "tls"],
		isEnabled: (opts) =>
			isOwnerOrAdmin(opts) && !!opts.permissions?.certificate.read,
	},
];

export function filterEnabled<
	T extends { isEnabled?: (o: EnabledOpts) => boolean },
>(items: readonly T[], opts: EnabledOpts): T[] {
	return items.filter((item) => !item.isEnabled || item.isEnabled(opts));
}

export function filterGroups(
	groups: readonly NavGroup[],
	opts: EnabledOpts,
): NavGroup[] {
	return groups
		.map((group) => ({ ...group, items: filterEnabled(group.items, opts) }))
		.filter((group) => group.items.length > 0);
}

function prefixLength(prefix: string, pathname: string): number {
	if (pathname === prefix) return prefix.length;
	if (pathname.startsWith(prefix) && pathname.charAt(prefix.length) === "/") {
		return prefix.length;
	}
	return -1;
}

/** How well a link matches the location; -1 means not at all. Longer prefixes win. */
export function matchScore(link: NavLink, location: NavLocation): number {
	if (link.matches) {
		return link.matches(location) ? Number.MAX_SAFE_INTEGER : -1;
	}
	return Math.max(
		...[link.url, ...(link.activePaths ?? [])].map((path) =>
			prefixLength(path, location.pathname),
		),
	);
}

/** Picks the single best matching link so a parent and a moved child are never both active. */
export function findActiveLink(
	links: readonly NavLink[],
	location: NavLocation,
): NavLink | undefined {
	let best: NavLink | undefined;
	let bestScore = -1;
	for (const link of links) {
		const score = matchScore(link, location);
		if (score > bestScore) {
			best = link;
			bestScore = score;
		}
	}
	return best;
}

export function getSettingsArea(
	pathname: string,
): { parent: NavLink; links: NavLink[] } | undefined {
	const domains = MAIN_NAV.find((link) => link.url === "/dashboard/domains");
	const location = { pathname };
	if (domains && DOMAINS_AREA.some((link) => matchScore(link, location) >= 0)) {
		return { parent: domains, links: DOMAINS_AREA };
	}
	return undefined;
}

export function allSettingsLinks(): NavLink[] {
	return SETTINGS_GROUPS.flatMap((group) => group.items);
}
