import { beforeEach, describe, expect, it, vi } from "vitest";

const { execAsync, execAsyncRemote } = vi.hoisted(() => ({
	execAsync: vi.fn(),
	execAsyncRemote: vi.fn(),
}));

vi.mock("@hoistlane/server/utils/process/execAsync", () => ({
	execAsync,
	execAsyncRemote,
	sleep: vi.fn(),
}));

import {
	BUILD_OUT_OF_MEMORY_MESSAGE,
	getAppOutOfMemoryMessage,
	isBuildOutOfMemory,
	logShowsOutOfMemory,
} from "@hoistlane/server/utils/builders/out-of-memory";
import { waitForSwarmServiceUpdate } from "@hoistlane/server/utils/docker/swarm-update";
import {
	getBuildErrorMessage,
	getDeploymentErrorSummary,
} from "@hoistlane/server/utils/notifications/build-error-message";
import { ExecError } from "@hoistlane/server/utils/process/ExecError";

const LOG_PATH = "/etc/hoistlane/logs/app/app.log";

const buildFailure = (exitCode: number, serverId?: string) =>
	new ExecError(`Remote command failed with exit code ${exitCode}`, {
		command: "set -e; nixpacks build /code",
		exitCode,
		serverId,
	});

beforeEach(() => {
	vi.clearAllMocks();
});

describe("isBuildOutOfMemory", () => {
	it("flags exit code 137", () => {
		expect(isBuildOutOfMemory(buildFailure(137))).toBe(true);
	});

	it.each([
		'#12 ERROR: process "/bin/sh -c npm run build" did not complete successfully: exit code: 137',
		"error: failed to solve: signal: killed",
		"/bin/sh: line 1:    42 Killed                  node build.js",
		"fork/exec /usr/bin/node: cannot allocate memory",
	])("flags the log line %j", (line) => {
		expect(logShowsOutOfMemory(line)).toBe(true);
		expect(isBuildOutOfMemory(buildFailure(1), `step 1\n${line}`)).toBe(true);
	});

	it("does not flag an ordinary failed build", () => {
		const log =
			"src/index.ts:3:7 - error TS2322: Type 'number' is not assignable to type 'string'.\n❌ Nixpacks build failed (exit code 1)";
		expect(isBuildOutOfMemory(buildFailure(1), log)).toBe(false);
		expect(isBuildOutOfMemory(new Error("Repository not found"))).toBe(false);
	});

	it("does not treat words containing 'killed' as an OOM kill", () => {
		expect(logShowsOutOfMemory("skilled workers wanted")).toBe(false);
	});
});

describe("deployment error messages", () => {
	it("explains an out-of-memory build in the summary", () => {
		expect(getDeploymentErrorSummary(buildFailure(137), "")).toBe(
			"Build ran out of memory. Free RAM, add swap, or build the image externally (GitHub Actions + Docker image source).",
		);
	});

	it("keeps the real exit code of other failures", () => {
		expect(getDeploymentErrorSummary(buildFailure(2), "npm ERR!")).toBe(
			"Build failed with exit code 2. Check the logs for details.",
		);
	});

	it("keeps the message of errors that are not build commands", () => {
		const timeout = new Error(
			"Not enough free RAM to build (needs 1.5 GB, available 0.9 GB after 15 min). Free RAM, add swap, or build the image externally.",
		);
		expect(getDeploymentErrorSummary(timeout, null)).toBe(timeout.message);
	});

	it("puts the OOM explanation above the log tail in notifications", async () => {
		execAsyncRemote.mockResolvedValue({
			stdout: "Step 5/9 : RUN npm run build\nKilled\n",
			stderr: "",
		});

		const message = await getBuildErrorMessage(
			buildFailure(1, "server-1"),
			LOG_PATH,
			"server-1",
		);

		expect(message.startsWith(BUILD_OUT_OF_MEMORY_MESSAGE)).toBe(true);
		expect(message).toContain("Killed");
	});
});

describe("running apps killed for memory", () => {
	it("formats the memory limit", () => {
		expect(getAppOutOfMemoryMessage(512 * 1024 * 1024)).toBe(
			"App ran out of memory (limit 512 MB). Raise its memory limit or reduce its usage.",
		);
		expect(getAppOutOfMemoryMessage(null)).toContain("(limit none)");
	});

	it("explains a swarm task that exited with 137", async () => {
		const service = {
			id: "web",
			inspect: vi.fn().mockResolvedValue({
				Version: { Index: 12 },
				Spec: { TaskTemplate: { ForceUpdate: 3 } },
				UpdateStatus: { State: "paused", StartedAt: "op-1" },
			}),
		};
		const docker = {
			listTasks: vi.fn(async () => [
				{
					Version: { Index: 20 },
					Spec: {
						ForceUpdate: 3,
						Resources: { Limits: { MemoryBytes: 256 * 1024 * 1024 } },
					},
					Status: {
						State: "failed",
						Err: "task: non-zero exit (137)",
						ContainerStatus: { ExitCode: 137 },
					},
				},
			]),
		};

		await expect(
			waitForSwarmServiceUpdate(docker as never, service as never, {
				expectedForceUpdate: 3,
				previousVersion: 10,
				timeoutMs: 1_000,
			}),
		).rejects.toThrow(
			"App ran out of memory (limit 256 MB). Raise its memory limit or reduce its usage.",
		);
	});
});
