import { beforeEach, describe, expect, it, vi } from "vitest";
import { parse, stringify } from "yaml";

const mocks = vi.hoisted(() => ({
	mainConfig: "",
	settings: { idleSleepEnabled: false },
	order: [] as string[],
	created: [] as Record<string, unknown>[],
	commands: [] as string[],
}));

vi.mock("@hoistlane/server/constants", async (importOriginal) => ({
	...(await importOriginal<typeof import("@hoistlane/server/constants")>()),
	docker: {
		getContainer: () => ({
			inspect: async () => ({ State: { Running: true } }),
			remove: async () => {
				mocks.order.push("remove-sablier");
			},
		}),
		pull: async () => ({}),
		modem: {
			followProgress: (_stream: unknown, done: (error: null) => void) =>
				done(null),
		},
		createContainer: async (options: Record<string, unknown>) => {
			mocks.created.push(options);
			mocks.order.push("start-sablier");
			return { start: async () => {} };
		},
	},
}));

vi.mock("@hoistlane/server/utils/traefik/web-server", () => ({
	readMainConfig: () => mocks.mainConfig,
	writeMainConfig: (config: string) => {
		mocks.mainConfig = config;
	},
}));

vi.mock("@hoistlane/server/services/web-server-settings", () => ({
	getWebServerSettings: async () => ({ ...mocks.settings }),
	updateWebServerSettings: async (updates: { idleSleepEnabled: boolean }) => {
		Object.assign(mocks.settings, updates);
		mocks.order.push(`enabled=${updates.idleSleepEnabled}`);
	},
}));

vi.mock("@hoistlane/server/services/settings", () => ({
	readEnvironmentVariableList: async () => ["TZ=UTC"],
	readPorts: async () => [],
	writeTraefikSetup: async () => {
		mocks.order.push("traefik");
	},
}));

vi.mock("@hoistlane/server/services/application", () => ({
	findApplicationById: async (applicationId: string) => ({
		applicationId,
		appName: `${applicationId}-svc`,
		serverId: null,
		idleSleepMinutes: 10,
		domains: [],
	}),
}));

vi.mock("@hoistlane/server/services/preview-deployment", () => ({
	findPreviewDeploymentsByApplicationId: async () => [],
}));

vi.mock("@hoistlane/server/utils/process/execAsync", () => ({
	execAsync: vi.fn(async (command: string) => {
		mocks.commands.push(command);
		mocks.order.push("labels");
		return { stdout: "", stderr: "" };
	}),
}));

vi.mock("@hoistlane/server/db", () => ({
	db: {
		query: {
			applications: {
				findMany: async () => [{ applicationId: "shop" }],
			},
		},
	},
}));

const { applyIdleSleep } = await import(
	"@hoistlane/server/services/idle-sleep"
);

beforeEach(() => {
	mocks.mainConfig = stringify({ entryPoints: { web: { address: ":80" } } });
	mocks.settings = { idleSleepEnabled: false };
	mocks.order = [];
	mocks.created = [];
	mocks.commands = [];
});

describe("applyIdleSleep (experimental)", () => {
	it("starts Sablier, adds the plugin, then labels sleeping apps", async () => {
		await applyIdleSleep(true);

		expect(mocks.order).toEqual([
			"remove-sablier",
			"start-sablier",
			"traefik",
			"enabled=true",
			"labels",
		]);
		expect(mocks.created[0]).toEqual(
			expect.objectContaining({
				name: "hoistlane-sablier",
				Cmd: ["start", "--provider.name=docker_swarm"],
			}),
		);
		expect(parse(mocks.mainConfig).experimental.plugins.sablier).toBeDefined();
		expect(mocks.commands).toEqual([
			"docker service update --detach --label-add sablier.enable=true --label-add sablier.group=shop-svc shop-svc",
		]);
	});

	it("unlabels apps before removing Sablier and the plugin", async () => {
		mocks.settings.idleSleepEnabled = true;
		await applyIdleSleep(true);
		mocks.order = [];
		mocks.commands = [];

		await applyIdleSleep(false);

		expect(mocks.order).toEqual([
			"enabled=false",
			"labels",
			"remove-sablier",
			"traefik",
		]);
		expect(mocks.commands).toEqual([
			"docker service update --detach --label-rm sablier.enable --label-rm sablier.group shop-svc",
		]);
		expect(parse(mocks.mainConfig).experimental).toBeUndefined();
	});
});
