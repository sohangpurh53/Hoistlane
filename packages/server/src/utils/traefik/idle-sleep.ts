import type { HttpMiddleware } from "./file-types";
import type { MainTraefikConfig } from "./types";

// Experimental: these versions need checking against the real server before relying on them.
export const SABLIER_IMAGE = "sablierapp/sablier:1.8.1";
export const SABLIER_PLUGIN_MODULE = "github.com/sablierapp/sablier";
export const SABLIER_PLUGIN_VERSION = "v1.8.1";
export const SABLIER_CONTAINER = "hoistlane-sablier";
export const SABLIER_URL = `http://${SABLIER_CONTAINER}:10000`;
const SABLIER_PLUGIN_NAME = "sablier";

export const MIN_IDLE_SLEEP_MINUTES = 1;
export const MAX_IDLE_SLEEP_MINUTES = 24 * 60;

export const sablierMiddlewareName = (appName: string) => `sablier-${appName}`;

export const isIdleSleepActive = (
	app: { idleSleepMinutes: number | null; serverId: string | null },
	serverEnabled: boolean,
) => serverEnabled && !app.serverId && !!app.idleSleepMinutes;

export const sablierMiddleware = (
	appName: string,
	idleSleepMinutes: number,
): HttpMiddleware => ({
	plugin: {
		[SABLIER_PLUGIN_NAME]: {
			sablierUrl: SABLIER_URL,
			group: appName,
			sessionDuration: `${idleSleepMinutes}m`,
			dynamic: {
				displayName: appName,
				showDetails: false,
				theme: "ghost",
				refreshFrequency: "5s",
			},
		},
	},
});

export const sablierServiceLabels = (appName: string) => ({
	"sablier.enable": "true",
	"sablier.group": appName,
});

export const withSablierServiceLabels = (
	current: Record<string, string> | undefined,
	appName: string,
	enabled: boolean,
) => {
	const kept = Object.fromEntries(
		Object.entries(current ?? {}).filter(
			([key]) => !key.startsWith("sablier."),
		),
	);
	return enabled ? { ...kept, ...sablierServiceLabels(appName) } : kept;
};

export const withSablierPlugin = (
	config: MainTraefikConfig,
	enabled: boolean,
): MainTraefikConfig => {
	const next: MainTraefikConfig = { ...config };
	const experimental = { ...next.experimental };
	const plugins = { ...experimental.plugins };
	delete plugins[SABLIER_PLUGIN_NAME];
	if (enabled) {
		plugins[SABLIER_PLUGIN_NAME] = {
			moduleName: SABLIER_PLUGIN_MODULE,
			version: SABLIER_PLUGIN_VERSION,
		};
	}
	if (Object.keys(plugins).length > 0) {
		experimental.plugins = plugins;
	} else {
		delete experimental.plugins;
	}
	if (Object.keys(experimental).length > 0) {
		next.experimental = experimental;
	} else {
		delete next.experimental;
	}
	return next;
};
