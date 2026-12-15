import { beforeEach, describe, expect, it, vi } from "vitest";

const mockFindServerById = vi.hoisted(() => vi.fn());
const mockUpdateServerById = vi.hoisted(() => vi.fn());
const mockUpdateWebServerSettings = vi.hoisted(() => vi.fn());

const noop = vi.fn();

vi.mock("@hoistlane/server", () => ({
	CLEANUP_CRON_JOB: "0 0 * * *",
	checkGPUStatus: noop,
	checkPortInUse: noop,
	checkPostgresHealth: noop,
	checkTraefikHealth: noop,
	cleanupAll: noop,
	cleanupAllBackground: noop,
	cleanupBuilders: noop,
	cleanupContainers: noop,
	cleanupImages: noop,
	cleanupSystem: noop,
	cleanupVolumes: noop,
	DEFAULT_UPDATE_DATA: { latestVersion: null, updateAvailable: false },
	HOISTLANE_IMAGE: "ghcr.io/sohangpurh53/hoistlane",
	findServerById: mockFindServerById,
	getDockerDiskUsage: noop,
	getDockerResourceType: noop,
	getHoistlaneImageTag: () => "canary",
	getLogCleanupStatus: noop,
	getUpdateData: noop,
	getWebServerSettings: noop,
	IS_CLOUD: false,
	parseRawConfig: noop,
	paths: () => ({
		MAIN_TRAEFIK_PATH: "/tmp",
		LOGS_PATH: "/tmp",
		MONITORING_PATH: "/tmp",
		DYNAMIC_TRAEFIK_PATH: "/tmp",
	}),
	prepareEnvironmentVariables: noop,
	processLogs: noop,
	readConfig: noop,
	readConfigInPath: noop,
	readDirectory: noop,
	readEnvironmentVariables: noop,
	readMainConfig: noop,
	readMonitoringConfig: noop,
	readPorts: noop,
	recreateDirectory: noop,
	reloadDockerResource: noop,
	sendDockerCleanupNotifications: noop,
	setupGPUSupport: noop,
	spawnAsync: noop,
	startLogCleanup: noop,
	stopLogCleanup: noop,
	updateLetsEncryptEmail: noop,
	updateServerById: mockUpdateServerById,
	updateServerTraefik: noop,
	updateWebServerSettings: mockUpdateWebServerSettings,
	writeConfig: noop,
	writeMainConfig: noop,
	writeTraefikConfigInPath: noop,
	writeTraefikSetup: noop,
}));

vi.mock("@hoistlane/server/lib/auth", () => ({
	validateRequest: vi.fn(),
}));

vi.mock("@/server/api/root", () => ({
	appRouter: {},
}));

vi.mock("@/server/api/utils/audit", () => ({
	audit: vi.fn(async () => undefined),
}));

vi.mock("@/server/queues/queueSetup", () => ({
	cleanAllDeploymentQueue: vi.fn(),
}));

vi.mock("@/server/utils/backup", () => ({
	removeJob: vi.fn(),
	schedule: vi.fn(),
}));

const { settingsRouter } = await import("@/server/api/routers/settings");

const caller = settingsRouter.createCaller({
	session: { activeOrganizationId: "org-1" },
	user: { id: "user-1", email: "user@example.com", role: "owner" },
} as Parameters<typeof settingsRouter.createCaller>[0]);

beforeEach(() => {
	vi.clearAllMocks();
});

describe("settings.updateDockerCleanup", () => {
	it("does not change a server that belongs to another organization", async () => {
		mockFindServerById.mockResolvedValue({
			serverId: "server-x",
			organizationId: "org-2",
			enableDockerCleanup: false,
		});

		await expect(
			caller.updateDockerCleanup({
				serverId: "server-x",
				enableDockerCleanup: true,
			}),
		).rejects.toMatchObject({ code: "UNAUTHORIZED" });
		expect(mockUpdateServerById).not.toHaveBeenCalled();
	});

	it("updates a server of the active organization", async () => {
		mockFindServerById.mockResolvedValue({
			serverId: "server-1",
			organizationId: "org-1",
			enableDockerCleanup: false,
		});

		await expect(
			caller.updateDockerCleanup({
				serverId: "server-1",
				enableDockerCleanup: false,
			}),
		).resolves.toBe(true);
		expect(mockUpdateServerById).toHaveBeenCalledWith("server-1", {
			enableDockerCleanup: false,
		});
	});
});

describe("settings.updateBuildMemory", () => {
	it("saves the build RAM settings of the Hoistlane server", async () => {
		await expect(
			caller.updateBuildMemory({
				buildMemoryRequiredMb: 2048,
				buildWaitTimeoutSec: 600,
			}),
		).resolves.toBe(true);
		expect(mockUpdateWebServerSettings).toHaveBeenCalledWith({
			buildMemoryRequiredMb: 2048,
			buildWaitTimeoutSec: 600,
		});
	});

	it("rejects negative values", async () => {
		await expect(
			caller.updateBuildMemory({
				buildMemoryRequiredMb: -1,
				buildWaitTimeoutSec: 600,
			}),
		).rejects.toBeDefined();
		expect(mockUpdateWebServerSettings).not.toHaveBeenCalled();
	});
});

describe("settings.updateResourceLimits", () => {
	const limits = {
		buildMemoryCapMb: 3072,
		defaultAppMemoryLimitMb: 768,
		memoryReserveMb: 2048,
	};

	it("saves the memory caps and limits of the Hoistlane server", async () => {
		await expect(caller.updateResourceLimits(limits)).resolves.toBe(true);
		expect(mockUpdateWebServerSettings).toHaveBeenCalledWith(limits);
	});

	it("rejects a build cap below 256 MB unless it is 0", async () => {
		await expect(
			caller.updateResourceLimits({ ...limits, buildMemoryCapMb: 100 }),
		).rejects.toBeDefined();
		await expect(
			caller.updateResourceLimits({ ...limits, buildMemoryCapMb: 0 }),
		).resolves.toBe(true);
	});

	it("rejects negative values", async () => {
		await expect(
			caller.updateResourceLimits({ ...limits, memoryReserveMb: -1 }),
		).rejects.toBeDefined();
		expect(mockUpdateWebServerSettings).not.toHaveBeenCalled();
	});
});
