export const SERVER_TABS = [
	"overview",
	"builds",
	"health",
	"setup",
	"security",
	"web-server",
	"terminal",
] as const;
export type ServerTab = (typeof SERVER_TABS)[number];

export const SERVER_TAB_LABELS: Record<ServerTab, string> = {
	overview: "Overview",
	builds: "Builds & resources",
	health: "Health",
	setup: "Setup",
	security: "Security",
	"web-server": "Web server",
	terminal: "Terminal",
};

/** The id used in URLs for the machine Hoistlane itself runs on. */
export const LOCAL_SERVER_ID = "local";

export interface ServerTabContext {
	isLocal: boolean;
	isCloud: boolean;
	isBuildServer: boolean;
	hasSshKey: boolean;
	canReadHealth: boolean;
	canUseTerminal: boolean;
	canEditServer: boolean;
}

export function serverTabsFor(ctx: ServerTabContext): ServerTab[] {
	const tabs: ServerTab[] = ["overview"];
	// Build settings and limits are self-hosted features; cloud manages them.
	if (!ctx.isCloud && ctx.canEditServer) tabs.push("builds");
	if (ctx.canReadHealth) tabs.push("health");
	if (!ctx.isLocal && ctx.canEditServer) tabs.push("setup");
	if (!ctx.isLocal && ctx.hasSshKey) tabs.push("security");
	if (ctx.isLocal) tabs.push("web-server");
	if (ctx.canUseTerminal && (ctx.isLocal || ctx.hasSshKey)) {
		tabs.push("terminal");
	}
	return tabs;
}

export function isServerTab(value: unknown): value is ServerTab {
	return SERVER_TABS.includes(value as ServerTab);
}

/** Pick the tab to show; anything unknown or not allowed falls back to Overview. */
export function resolveServerTab(
	tab: string | undefined,
	available: readonly ServerTab[],
): ServerTab {
	return isServerTab(tab) && available.includes(tab) ? tab : "overview";
}

export interface MemoryReading {
	usedBytes: number;
	totalBytes: number;
	swap?: { usedBytes: number; totalBytes: number };
}

/**
 * Reads RAM (and swap, when the health data includes it) from a server health
 * result. Swap is left out when the server has none, or runs an older version.
 */
export function readMemory(resources: unknown): MemoryReading | null {
	if (!resources || typeof resources !== "object") return null;
	const r = resources as Record<string, unknown>;
	const total = Number(r.memTotalBytes);
	const used = Number(r.memUsedBytes);
	if (!Number.isFinite(total) || total <= 0) return null;
	const reading: MemoryReading = {
		totalBytes: total,
		usedBytes: Number.isFinite(used) ? Math.max(0, used) : 0,
	};
	const swapTotal = Number(r.swapTotalBytes);
	const swapUsed = Number(r.swapUsedBytes);
	if (Number.isFinite(swapTotal) && swapTotal > 0) {
		reading.swap = {
			totalBytes: swapTotal,
			usedBytes: Number.isFinite(swapUsed) ? Math.max(0, swapUsed) : 0,
		};
	}
	return reading;
}
