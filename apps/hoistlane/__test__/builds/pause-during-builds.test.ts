import { beforeEach, describe, expect, it, vi } from "vitest";

type Row = Record<string, unknown>;
type Condition =
	| { op: "eq"; name: string; value: unknown }
	| { op: "isNull"; name: string }
	| { op: "and"; conditions: Condition[] }
	| undefined;

const state = vi.hoisted(() => ({
	apps: [] as Record<string, unknown>[],
	paused: new Map<string, Record<string, unknown>>(),
	replicas: new Map<string, string>(),
	commands: [] as { serverId: string | null; command: string }[],
	failScale: false,
}));

const matches = (condition: Condition, row: Row): boolean => {
	if (!condition) return true;
	if (condition.op === "and") {
		return condition.conditions.every((part) => matches(part, row));
	}
	if (condition.op === "isNull") return row[condition.name] == null;
	return row[condition.name] === condition.value;
};

vi.mock("drizzle-orm", async (importOriginal) => ({
	...(await importOriginal<typeof import("drizzle-orm")>()),
	eq: (column: { name: string }, value: unknown) => ({
		op: "eq",
		name: column.name,
		value,
	}),
	isNull: (column: { name: string }) => ({ op: "isNull", name: column.name }),
	and: (...conditions: Condition[]) => ({ op: "and", conditions }),
}));

vi.mock("@hoistlane/server/db", () => ({
	db: {
		query: {
			applications: {
				findMany: async ({ where }: { where: Condition }) =>
					state.apps.filter((app) => matches(where, app)),
			},
			buildPausedApps: {
				findFirst: async ({ where }: { where: Condition }) =>
					[...state.paused.values()].find((row) => matches(where, row)),
				findMany: async (options?: { where: Condition }) =>
					[...state.paused.values()].filter((row) =>
						matches(options?.where, row),
					),
			},
		},
		insert: () => ({
			values: async (row: Row) => {
				state.paused.set(row.applicationId as string, { ...row });
			},
		}),
		delete: () => ({
			where: async (where: Condition) => {
				for (const [id, row] of state.paused) {
					if (matches(where, row)) state.paused.delete(id);
				}
			},
		}),
		update: () => ({
			set: () => ({
				where: () => ({
					returning: async () => [
						{ deploymentId: "dep-1", logPath: "/logs/dep-1.log" },
					],
				}),
			}),
		}),
	},
}));

vi.mock("@hoistlane/server/utils/process/execAsync", () => {
	const run = async (serverId: string | null, command: string) => {
		state.commands.push({ serverId, command });
		if (command.startsWith("docker service inspect")) {
			const appName = command.split(" ")[3]?.replaceAll("'", "") ?? "";
			return { stdout: state.replicas.get(appName) ?? "", stderr: "" };
		}
		if (command.startsWith("docker service scale") && state.failScale) {
			throw new Error("docker unreachable");
		}
		if (command.startsWith("awk")) {
			return { stdout: `${2048 * 1024}\n`, stderr: "" };
		}
		return { stdout: "", stderr: "" };
	};
	return {
		execAsync: vi.fn((command: string) => run(null, command)),
		execAsyncRemote: vi.fn((serverId: string, command: string) =>
			run(serverId, command),
		),
		sleep: vi.fn(),
	};
});

const { pauseAppsForBuild, restoreAllPausedApps, restoreAppsPausedForBuild } =
	await import("@hoistlane/server/utils/builders/pause-for-build");
const { waitForBuildMemory } = await import(
	"@hoistlane/server/utils/builders/build-memory"
);
const { updateDeploymentStatus } = await import(
	"@hoistlane/server/services/deployment"
);

const app = (
	applicationId: string,
	serverId: string | null,
	pauseDuringBuilds: boolean,
) => ({
	applicationId,
	appName: `${applicationId}-svc`,
	serverId,
	pauseDuringBuilds,
});

const scaleCommands = () =>
	state.commands
		.filter(({ command }) => command.startsWith("docker service scale"))
		.map(({ serverId, command }) => `${serverId ?? "local"}: ${command}`);

const logLines = () =>
	state.commands
		.filter(({ command }) => command.startsWith("echo "))
		.map(({ command }) => command);

beforeEach(() => {
	state.apps = [
		app("preview", "server-1", true),
		app("api", "server-1", false),
		app("other-server", "server-2", true),
		app("local", null, true),
		app("deploying", "server-1", true),
		app("stopped", "server-1", true),
	];
	state.paused.clear();
	state.replicas = new Map([
		["preview-svc", "2"],
		["api-svc", "1"],
		["other-server-svc", "1"],
		["local-svc", "1"],
		["deploying-svc", "1"],
		["stopped-svc", "0"],
	]);
	state.commands = [];
	state.failScale = false;
});

const pauseOnServer1 = () =>
	pauseAppsForBuild({
		serverId: "server-1",
		deploymentId: "dep-1",
		logPath: "/logs/dep-1.log",
		excludeApplicationId: "deploying",
	});

describe("pauseAppsForBuild", () => {
	it("pauses only marked, running apps on the build server", async () => {
		await expect(pauseOnServer1()).resolves.toBe(1);

		expect(scaleCommands()).toEqual([
			"server-1: docker service scale --detach preview-svc=0",
		]);
		expect([...state.paused.values()]).toEqual([
			expect.objectContaining({
				applicationId: "preview",
				deploymentId: "dep-1",
				previousReplicas: 2,
			}),
		]);
		expect(logLines()).toEqual([
			"echo 'Paused preview-svc to free RAM' >> /logs/dep-1.log",
		]);
	});

	it("does not pause an app twice", async () => {
		await pauseOnServer1();
		await expect(pauseOnServer1()).resolves.toBe(0);
		expect(scaleCommands()).toHaveLength(1);
	});

	it("uses the Hoistlane server's apps for local builds", async () => {
		await pauseAppsForBuild({
			serverId: null,
			deploymentId: "dep-2",
			logPath: "/logs/dep-2.log",
		});
		expect(scaleCommands()).toEqual([
			"local: docker service scale --detach local-svc=0",
		]);
	});

	it("forgets the app when scaling fails", async () => {
		state.failScale = true;
		await expect(pauseOnServer1()).resolves.toBe(0);
		expect(state.paused.size).toBe(0);
	});
});

describe("restoring paused apps", () => {
	it.each(["done", "error", "cancelled"] as const)(
		"restores previous replicas when the deployment ends as %s",
		async (status) => {
			await pauseOnServer1();
			state.commands = [];

			await updateDeploymentStatus("dep-1", status);

			expect(scaleCommands()).toEqual([
				"server-1: docker service scale --detach preview-svc=2",
			]);
			expect(logLines()).toEqual([
				"echo 'Restarted preview-svc' >> /logs/dep-1.log",
			]);
			expect(state.paused.size).toBe(0);
		},
	);

	it("leaves apps of other deployments paused", async () => {
		await pauseOnServer1();
		state.commands = [];
		await restoreAppsPausedForBuild("dep-other");
		expect(scaleCommands()).toEqual([]);
		expect(state.paused.size).toBe(1);
	});

	it("keeps the record when restarting fails, so startup retries", async () => {
		await pauseOnServer1();
		state.failScale = true;
		await expect(restoreAppsPausedForBuild("dep-1")).resolves.toBe(0);
		expect(state.paused.size).toBe(1);
	});

	it("restores everything left paused on startup", async () => {
		await pauseOnServer1();
		await pauseAppsForBuild({
			serverId: null,
			deploymentId: "dep-2",
			logPath: "/logs/dep-2.log",
		});
		state.commands = [];

		await expect(restoreAllPausedApps()).resolves.toBe(2);

		expect(scaleCommands().sort()).toEqual([
			"local: docker service scale --detach local-svc=1",
			"server-1: docker service scale --detach preview-svc=2",
		]);
		expect(state.paused.size).toBe(0);
	});
});

describe("waitForBuildMemory with pausing", () => {
	it("pauses apps once when RAM is short, then re-checks", async () => {
		const readings = [900, 2048];
		const execAsync = vi.mocked(
			(await import("@hoistlane/server/utils/process/execAsync")).execAsync,
		);
		execAsync.mockImplementation(async (command: string) => {
			if (command.startsWith("awk")) {
				return { stdout: `${(readings.shift() ?? 0) * 1024}\n`, stderr: "" };
			}
			return { stdout: "", stderr: "" };
		});
		const onShortMemory = vi.fn(async () => 1);
		const sleepFn = vi.fn(async () => {});

		await waitForBuildMemory({
			logPath: "/logs/dep-1.log",
			buildMemoryRequiredMb: 1536,
			buildWaitTimeoutSec: 900,
			onShortMemory,
			sleepFn,
		});

		expect(onShortMemory).toHaveBeenCalledTimes(1);
		expect(sleepFn).toHaveBeenCalledTimes(1);
		expect(readings).toEqual([]);
	});

	it("does not pause anything when RAM is enough", async () => {
		vi.mocked(
			(await import("@hoistlane/server/utils/process/execAsync")).execAsync,
		).mockResolvedValue({ stdout: `${2048 * 1024}\n`, stderr: "" });
		const onShortMemory = vi.fn(async () => 1);
		await waitForBuildMemory({
			logPath: "/logs/dep-1.log",
			buildMemoryRequiredMb: 1536,
			buildWaitTimeoutSec: 900,
			onShortMemory,
			sleepFn: vi.fn(),
		});
		expect(onShortMemory).not.toHaveBeenCalled();
	});
});
