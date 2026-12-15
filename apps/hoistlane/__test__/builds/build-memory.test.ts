import { beforeEach, describe, expect, it, vi } from "vitest";

const { execAsync, execAsyncRemote, getWebServerSettings, findFirst } =
	vi.hoisted(() => ({
		execAsync: vi.fn(),
		execAsyncRemote: vi.fn(),
		getWebServerSettings: vi.fn(),
		findFirst: vi.fn(),
	}));

vi.mock("@hoistlane/server/utils/process/execAsync", () => ({
	execAsync,
	execAsyncRemote,
	sleep: vi.fn(),
}));

vi.mock("@hoistlane/server/services/web-server-settings", () => ({
	getWebServerSettings,
}));

vi.mock("@hoistlane/server/db", () => ({
	db: { query: { server: { findFirst } } },
}));

import { BuildCancelledError } from "@hoistlane/server/utils/builders/build-cancel";
import {
	applicationNeedsBuild,
	composeSpecHasBuild,
	getBuildMemorySettings,
	parseMemAvailableMb,
	READ_MEM_AVAILABLE_COMMAND,
	readMemAvailableMb,
	waitForBuildMemory,
	waitForFreeBuildMemory,
} from "@hoistlane/server/utils/builders/build-memory";

const LOG_PATH = "/etc/hoistlane/logs/app/app.log";
const kb = (mb: number) => ({ stdout: `${mb * 1024}\n`, stderr: "" });

const isMemoryRead = (command: string) =>
	command === READ_MEM_AVAILABLE_COMMAND;

/** Answers MemAvailable reads with `readings` in order and records log lines. */
const fakeHost = (readings: number[]) => {
	const logLines: string[] = [];
	const answer = async (command: string) => {
		if (isMemoryRead(command)) {
			const next = readings.shift();
			if (next === undefined) throw new Error("no more readings");
			return kb(next);
		}
		logLines.push(command);
		return { stdout: "", stderr: "" };
	};
	return { logLines, answer };
};

const clock = () => {
	let now = 0;
	return {
		nowFn: () => now,
		sleepFn: vi.fn(async (ms: number) => {
			now += ms;
		}),
	};
};

beforeEach(() => {
	vi.clearAllMocks();
});

describe("parseMemAvailableMb", () => {
	it("converts the kB value from /proc/meminfo to MB", () => {
		expect(parseMemAvailableMb("1572864\n")).toBe(1536);
	});

	it("returns null for empty or garbled output", () => {
		expect(parseMemAvailableMb("")).toBeNull();
		expect(parseMemAvailableMb("MemAvailable: n/a")).toBeNull();
	});
});

describe("readMemAvailableMb", () => {
	it("reads /proc/meminfo on the Hoistlane server", async () => {
		execAsync.mockResolvedValue(kb(2048));

		await expect(readMemAvailableMb(null)).resolves.toBe(2048);
		expect(execAsync).toHaveBeenCalledWith(
			"awk '/MemAvailable/ {print $2}' /proc/meminfo",
		);
		expect(execAsyncRemote).not.toHaveBeenCalled();
	});

	it("reads /proc/meminfo over SSH on a remote build server", async () => {
		execAsyncRemote.mockResolvedValue(kb(900));

		await expect(readMemAvailableMb("server-1")).resolves.toBe(900);
		expect(execAsyncRemote).toHaveBeenCalledWith(
			"server-1",
			READ_MEM_AVAILABLE_COMMAND,
		);
		expect(execAsync).not.toHaveBeenCalled();
	});

	it("returns null when the host cannot report it", async () => {
		execAsyncRemote.mockRejectedValue(new Error("SSH connection error"));

		await expect(readMemAvailableMb("server-1")).resolves.toBeNull();
	});
});

describe("waitForBuildMemory", () => {
	it("starts right away when enough RAM is free", async () => {
		const host = fakeHost([4096]);
		execAsync.mockImplementation(host.answer);
		const { nowFn, sleepFn } = clock();

		await waitForBuildMemory({
			logPath: LOG_PATH,
			buildMemoryRequiredMb: 1536,
			buildWaitTimeoutSec: 900,
			nowFn,
			sleepFn,
		});

		expect(sleepFn).not.toHaveBeenCalled();
		expect(host.logLines).toEqual([]);
	});

	it("waits, logging why, until RAM frees up", async () => {
		const host = fakeHost([900, 1200, 2048]);
		execAsyncRemote.mockImplementation((_serverId, command) =>
			host.answer(command),
		);
		const { nowFn, sleepFn } = clock();

		await waitForBuildMemory({
			serverId: "server-1",
			logPath: LOG_PATH,
			buildMemoryRequiredMb: 1536,
			buildWaitTimeoutSec: 900,
			nowFn,
			sleepFn,
		});

		expect(sleepFn).toHaveBeenCalledTimes(2);
		expect(sleepFn).toHaveBeenCalledWith(15_000);
		expect(host.logLines[0]).toContain(
			"Waiting for free RAM (needs 1.5 GB, available 0.9 GB). Checking again in 15 s…",
		);
		expect(host.logLines[0]).toContain(`>> ${LOG_PATH}`);
		expect(host.logLines[1]).toContain("available 1.2 GB");
		expect(host.logLines.at(-1)).toContain(
			"Enough free RAM (available 2 GB), starting the build.",
		);
	});

	it("flags the deployment only while it waits", async () => {
		const host = fakeHost([900, 2048]);
		execAsyncRemote.mockImplementation((_serverId, command) =>
			host.answer(command),
		);
		const { nowFn, sleepFn } = clock();
		const onWaitingChange = vi.fn().mockResolvedValue(undefined);

		await waitForBuildMemory({
			serverId: "server-1",
			logPath: LOG_PATH,
			buildMemoryRequiredMb: 1536,
			buildWaitTimeoutSec: 900,
			nowFn,
			sleepFn,
			onWaitingChange,
		});

		expect(onWaitingChange.mock.calls).toEqual([[true], [false]]);
	});

	it("clears the waiting flag when it gives up", async () => {
		const host = fakeHost(Array.from({ length: 100 }, () => 900));
		execAsync.mockImplementation(host.answer);
		const { nowFn, sleepFn } = clock();
		const onWaitingChange = vi.fn().mockResolvedValue(undefined);

		await expect(
			waitForBuildMemory({
				logPath: LOG_PATH,
				buildMemoryRequiredMb: 1536,
				buildWaitTimeoutSec: 60,
				nowFn,
				sleepFn,
				onWaitingChange,
			}),
		).rejects.toThrow(/Not enough free RAM/);
		expect(onWaitingChange.mock.calls).toEqual([[true], [false]]);
	});

	it("stops waiting when the build is cancelled", async () => {
		const host = fakeHost(Array.from({ length: 100 }, () => 900));
		execAsync.mockImplementation(host.answer);
		const { nowFn, sleepFn } = clock();
		let cancelled = false;
		sleepFn.mockImplementation(async () => {
			cancelled = true;
		});
		const onWaitingChange = vi.fn().mockResolvedValue(undefined);

		await expect(
			waitForBuildMemory({
				logPath: LOG_PATH,
				buildMemoryRequiredMb: 1536,
				buildWaitTimeoutSec: 900,
				nowFn,
				sleepFn,
				onWaitingChange,
				isCancelled: () => cancelled,
			}),
		).rejects.toThrow(BuildCancelledError);
		expect(sleepFn).toHaveBeenCalledTimes(1);
		expect(onWaitingChange.mock.calls).toEqual([[true], [false]]);
	});

	it("does not flag a build that never waits", async () => {
		const host = fakeHost([4096]);
		execAsync.mockImplementation(host.answer);
		const onWaitingChange = vi.fn();

		await waitForBuildMemory({
			logPath: LOG_PATH,
			buildMemoryRequiredMb: 1536,
			buildWaitTimeoutSec: 900,
			onWaitingChange,
		});

		expect(onWaitingChange).not.toHaveBeenCalled();
	});

	it("fails with a clear message after the timeout", async () => {
		const host = fakeHost(Array.from({ length: 100 }, () => 900));
		execAsync.mockImplementation(host.answer);
		const { nowFn, sleepFn } = clock();

		await expect(
			waitForBuildMemory({
				logPath: LOG_PATH,
				buildMemoryRequiredMb: 1536,
				buildWaitTimeoutSec: 900,
				nowFn,
				sleepFn,
			}),
		).rejects.toThrow(
			new Error(
				"Not enough free RAM to build (needs 1.5 GB, available 0.9 GB after 15 min). Free RAM, add swap, or build the image externally.",
			),
		);
		// 900 s / 15 s = 60 waits before giving up.
		expect(sleepFn).toHaveBeenCalledTimes(60);
	});

	it("is turned off when the required RAM is 0", async () => {
		await waitForBuildMemory({
			logPath: LOG_PATH,
			buildMemoryRequiredMb: 0,
			buildWaitTimeoutSec: 900,
		});

		expect(execAsync).not.toHaveBeenCalled();
	});

	it("does not block the build when RAM cannot be read", async () => {
		execAsync.mockRejectedValue(new Error("No such file"));
		const { nowFn, sleepFn } = clock();

		await waitForBuildMemory({
			logPath: LOG_PATH,
			buildMemoryRequiredMb: 1536,
			buildWaitTimeoutSec: 900,
			nowFn,
			sleepFn,
		});

		expect(sleepFn).not.toHaveBeenCalled();
	});
});

describe("getBuildMemorySettings", () => {
	it("uses the remote server's settings", async () => {
		findFirst.mockResolvedValue({
			buildMemoryRequiredMb: 3072,
			buildWaitTimeoutSec: 60,
		});

		await expect(getBuildMemorySettings("server-1")).resolves.toEqual({
			buildMemoryRequiredMb: 3072,
			buildWaitTimeoutSec: 60,
		});
		expect(getWebServerSettings).not.toHaveBeenCalled();
	});

	it("uses the web server settings for local builds", async () => {
		getWebServerSettings.mockResolvedValue({
			buildMemoryRequiredMb: 512,
			buildWaitTimeoutSec: 30,
		});

		await expect(getBuildMemorySettings(null)).resolves.toEqual({
			buildMemoryRequiredMb: 512,
			buildWaitTimeoutSec: 30,
		});
	});

	it("falls back to the defaults", async () => {
		findFirst.mockRejectedValue(new Error("db down"));

		await expect(getBuildMemorySettings("server-1")).resolves.toEqual({
			buildMemoryRequiredMb: 1536,
			buildWaitTimeoutSec: 900,
		});
	});

	it("checks the build server with its own settings", async () => {
		findFirst.mockResolvedValue({
			buildMemoryRequiredMb: 1024,
			buildWaitTimeoutSec: 900,
		});
		execAsyncRemote.mockResolvedValue(kb(4096));

		await waitForFreeBuildMemory("build-server", LOG_PATH);

		expect(execAsyncRemote).toHaveBeenCalledWith(
			"build-server",
			READ_MEM_AVAILABLE_COMMAND,
		);
	});
});

describe("builds that skip the RAM check", () => {
	it("skips Docker-image applications", () => {
		expect(applicationNeedsBuild({ sourceType: "docker" })).toBe(false);
		expect(applicationNeedsBuild({ sourceType: "github" })).toBe(true);
		expect(applicationNeedsBuild({ sourceType: "drop" })).toBe(true);
	});

	it("skips compose files without a build section", () => {
		expect(
			composeSpecHasBuild({
				services: { web: { image: "nginx" }, db: { image: "postgres" } },
			}),
		).toBe(false);
		expect(
			composeSpecHasBuild({
				services: { web: { build: "." }, db: { image: "postgres" } },
			}),
		).toBe(true);
		expect(
			composeSpecHasBuild({ services: { web: { build: { context: "." } } } }),
		).toBe(true);
	});

	it("still checks when the compose file cannot be read", () => {
		expect(composeSpecHasBuild(null)).toBe(true);
	});
});
