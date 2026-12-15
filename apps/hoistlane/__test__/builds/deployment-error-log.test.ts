import { beforeEach, describe, expect, it, vi } from "vitest";

const { execAsync, execAsyncRemote, setSpy } = vi.hoisted(() => ({
	execAsync: vi.fn(),
	execAsyncRemote: vi.fn(),
	setSpy: vi.fn(),
}));

vi.mock("@hoistlane/server/utils/process/execAsync", async () => {
	const { ExecError } = await import(
		"@hoistlane/server/utils/process/ExecError"
	);
	return { execAsync, execAsyncRemote, ExecError, sleep: vi.fn() };
});

vi.mock("@hoistlane/server/db", () => ({
	db: {
		update: () => ({
			set: (values: unknown) => {
				setSpy(values);
				return { where: () => ({ returning: () => Promise.resolve([{}]) }) };
			},
		}),
	},
}));

import {
	getFailedDeploymentStatus,
	writeDeploymentErrorLog,
} from "@hoistlane/server/services/deployment";
import {
	BUILD_CANCELLED_MESSAGE,
	BuildCancelledError,
	markBuildsCancelled,
} from "@hoistlane/server/utils/builders/build-cancel";
import { BUILD_OUT_OF_MEMORY_MESSAGE } from "@hoistlane/server/utils/builders/out-of-memory";
import {
	ROLLED_BACK_MESSAGE,
	SwarmRollbackError,
} from "@hoistlane/server/utils/docker/swarm-update";
import { ExecError } from "@hoistlane/server/utils/process/ExecError";

const deployment = {
	deploymentId: "dep-1",
	logPath: "/etc/hoistlane/logs/app/app.log",
};

beforeEach(() => {
	vi.clearAllMocks();
});

describe("writeDeploymentErrorLog", () => {
	it("saves the OOM reason on the deployment and adds it to the log", async () => {
		execAsyncRemote.mockImplementation(async (_serverId, command: string) =>
			command.startsWith("tail")
				? { stdout: "RUN npm run build\nKilled\n", stderr: "" }
				: { stdout: "", stderr: "" },
		);
		const error = new ExecError("Remote command failed with exit code 1", {
			command: "build",
			exitCode: 1,
			serverId: "server-1",
		});

		const summary = await writeDeploymentErrorLog(
			deployment,
			"server-1",
			error,
		);

		expect(summary).toBe(BUILD_OUT_OF_MEMORY_MESSAGE);
		expect(setSpy).toHaveBeenCalledWith({
			errorMessage: BUILD_OUT_OF_MEMORY_MESSAGE,
		});
		const logWrite = execAsyncRemote.mock.calls.find(
			([, command]) => !command.startsWith("tail"),
		)?.[1];
		expect(logWrite).toContain(BUILD_OUT_OF_MEMORY_MESSAGE);
	});

	it("saves the message of errors that are not build commands", async () => {
		execAsync.mockResolvedValue({ stdout: "", stderr: "" });
		const error = new Error(
			"Not enough free RAM to build (needs 1.5 GB, available 0.9 GB after 15 min). Free RAM, add swap, or build the image externally.",
		);

		await writeDeploymentErrorLog(deployment, null, error);

		expect(setSpy).toHaveBeenCalledWith({ errorMessage: error.message });
	});

	it("still saves the message when the log cannot be written", async () => {
		execAsync.mockRejectedValue(new Error("disk full"));

		await writeDeploymentErrorLog(deployment, null, new Error("Clone failed"));

		expect(setSpy).toHaveBeenCalledWith({ errorMessage: "Clone failed" });
	});

	it("marks a swarm rollback as failed and logs why", async () => {
		execAsync.mockResolvedValue({ stdout: "", stderr: "" });
		const error = new SwarmRollbackError(
			"Latest task failure: task: unhealthy container",
		);

		const summary = await writeDeploymentErrorLog(deployment, null, error);

		expect(summary).toBe(ROLLED_BACK_MESSAGE);
		expect(setSpy).toHaveBeenCalledWith({ errorMessage: ROLLED_BACK_MESSAGE });
		const logWrite = execAsync.mock.calls[0]?.[0] as string;
		const encoded = logWrite.match(/echo "([^"]+)" \| base64 -d/)?.[1] ?? "";
		const logged = Buffer.from(encoded, "base64").toString("utf8");
		expect(logged).toContain(ROLLED_BACK_MESSAGE);
		expect(logged).toContain("task: unhealthy container");
	});

	it("marks a build killed by Cancel as cancelled, not failed", async () => {
		execAsyncRemote.mockResolvedValue({ stdout: "", stderr: "" });
		const createdAt = new Date(Date.now() - 30_000).toISOString();
		markBuildsCancelled("server-cancel");
		const error = new ExecError("Remote command failed with exit code null", {
			command: "build",
			exitCode: null as unknown as number,
			serverId: "server-cancel",
		});

		const summary = await writeDeploymentErrorLog(
			{ ...deployment, createdAt },
			"server-cancel",
			error,
		);

		expect(summary).toBe(BUILD_CANCELLED_MESSAGE);
		expect(getFailedDeploymentStatus(summary)).toBe("cancelled");
		expect(setSpy).toHaveBeenCalledWith({
			errorMessage: BUILD_CANCELLED_MESSAGE,
		});
		expect(execAsyncRemote.mock.calls[0]?.[1]).toContain(
			BUILD_CANCELLED_MESSAGE,
		);
	});

	it("marks a build cancelled while waiting for RAM as cancelled", async () => {
		execAsync.mockResolvedValue({ stdout: "", stderr: "" });

		const summary = await writeDeploymentErrorLog(
			deployment,
			null,
			new BuildCancelledError(),
		);

		expect(getFailedDeploymentStatus(summary)).toBe("cancelled");
		expect(setSpy).toHaveBeenCalledWith({
			errorMessage: BUILD_CANCELLED_MESSAGE,
		});
	});

	it("keeps real failures as errors", () => {
		expect(getFailedDeploymentStatus(BUILD_OUT_OF_MEMORY_MESSAGE)).toBe(
			"error",
		);
	});
});
