import { beforeEach, describe, expect, it, vi } from "vitest";

const { execAsync, execAsyncRemote, getWebServerSettings, findFirst, db } =
	vi.hoisted(() => {
		const findFirst = vi.fn();
		return {
			execAsync: vi.fn(),
			execAsyncRemote: vi.fn(),
			getWebServerSettings: vi.fn(),
			findFirst,
			db: {
				query: { server: { findFirst } },
				select: vi.fn(),
				insert: vi.fn(),
			},
		};
	});

vi.mock("@hoistlane/server/utils/process/execAsync", () => ({
	execAsync,
	execAsyncRemote,
	sleep: vi.fn(),
}));

vi.mock("@hoistlane/server/services/web-server-settings", () => ({
	getWebServerSettings,
}));

vi.mock("@hoistlane/server/db", () => ({ db }));

vi.mock("@hoistlane/server/services/project", () => ({
	validUniqueServerAppName: vi.fn().mockResolvedValue(true),
}));

import {
	calculateMemoryLimitTotals,
	getMemoryLimitTotals,
	parseMemTotalBytes,
	READ_MEM_TOTAL_COMMAND,
	withDefaultMemoryLimit,
} from "@hoistlane/server/services/memory-limits";
import { createMysql } from "@hoistlane/server/services/mysql";

const MB = 1024 * 1024;
const GB = 1024 * MB;

beforeEach(() => {
	execAsync.mockReset();
	execAsyncRemote.mockReset();
	getWebServerSettings.mockReset();
	findFirst.mockReset();
	db.select.mockReset();
	db.insert.mockReset();
});

describe("withDefaultMemoryLimit", () => {
	it("gives a new service on a remote server that server's default, in bytes", async () => {
		findFirst.mockResolvedValue({ defaultAppMemoryLimitMb: 512 });

		const values = await withDefaultMemoryLimit({ serverId: "remote" });

		expect(values.memoryLimit).toBe(String(512 * MB));
		expect(getWebServerSettings).not.toHaveBeenCalled();
	});

	it("uses the local Hoistlane server's default without a server", async () => {
		getWebServerSettings.mockResolvedValue({ defaultAppMemoryLimitMb: 1024 });

		const values = await withDefaultMemoryLimit({ serverId: null });

		expect(values.memoryLimit).toBe(String(GB));
	});

	it("leaves the limit empty when the default is 0", async () => {
		findFirst.mockResolvedValue({ defaultAppMemoryLimitMb: 0 });

		const values = await withDefaultMemoryLimit({ serverId: "remote" });

		expect(values.memoryLimit).toBeUndefined();
	});

	it("keeps a limit that was given", async () => {
		const values = await withDefaultMemoryLimit({
			serverId: "remote",
			memoryLimit: String(2 * GB),
		});

		expect(values.memoryLimit).toBe(String(2 * GB));
		expect(findFirst).not.toHaveBeenCalled();
	});

	it("keeps a copied 'no limit' (null) from a duplicated service", async () => {
		const values = await withDefaultMemoryLimit({
			serverId: "remote",
			memoryLimit: null,
		});

		expect(values.memoryLimit).toBeNull();
	});

	it("creates the service without a limit when the setting can't be read", async () => {
		findFirst.mockRejectedValue(new Error("db down"));
		vi.spyOn(console, "error").mockImplementation(() => {});

		const values = await withDefaultMemoryLimit({ serverId: "remote" });

		expect(values.memoryLimit).toBeUndefined();
	});
});

describe("creating a database applies the default limit", () => {
	const captureInsert = () => {
		const inserted: Record<string, unknown>[] = [];
		db.insert.mockImplementation(() => ({
			values: (values: Record<string, unknown>) => {
				inserted.push(values);
				return {
					returning: () => Promise.resolve([{ mysqlId: "m1", ...values }]),
				};
			},
		}));
		return inserted;
	};

	const input = {
		name: "db",
		appName: "db",
		databaseName: "db",
		databaseUser: "user",
		databasePassword: "pw",
		databaseRootPassword: "root",
		dockerImage: "mysql:8",
		environmentId: "env",
		serverId: "remote",
	};

	it("sets memoryLimit when the server has a default", async () => {
		findFirst.mockResolvedValue({ defaultAppMemoryLimitMb: 512 });
		const inserted = captureInsert();

		await createMysql(input);

		expect(inserted[0]?.memoryLimit).toBe(String(512 * MB));
	});

	it("leaves memoryLimit unset when the default is off", async () => {
		findFirst.mockResolvedValue({ defaultAppMemoryLimitMb: 0 });
		const inserted = captureInsert();

		await createMysql(input);

		expect(inserted[0]?.memoryLimit).toBeUndefined();
	});
});

describe("calculateMemoryLimitTotals", () => {
	it("is not over when the limits fit in RAM minus the reserve", () => {
		const totals = calculateMemoryLimitTotals({
			totalMemoryBytes: 8 * GB,
			memoryLimits: [String(GB), String(2 * GB)],
			composeCount: 0,
			memoryReserveMb: 1536,
		});

		expect(totals.sumLimitsBytes).toBe(3 * GB);
		expect(totals.reserveBytes).toBe(1536 * MB);
		expect(totals.allowedBytes).toBe(8 * GB - 1536 * MB);
		expect(totals.overBy).toBe(0);
		expect(totals.unlimitedCount).toBe(0);
		expect(totals.limitedCount).toBe(2);
	});

	it("reports how far the limits go over", () => {
		const totals = calculateMemoryLimitTotals({
			totalMemoryBytes: 4 * GB,
			memoryLimits: [String(2 * GB), String(2 * GB)],
			composeCount: 0,
			memoryReserveMb: 1024,
		});

		expect(totals.overBy).toBe(GB);
	});

	it("counts services without a limit and every compose app as unlimited", () => {
		const totals = calculateMemoryLimitTotals({
			totalMemoryBytes: 8 * GB,
			memoryLimits: [String(GB), null, "", undefined, "0", "junk"],
			composeCount: 2,
			memoryReserveMb: 1536,
		});

		expect(totals.sumLimitsBytes).toBe(GB);
		expect(totals.limitedCount).toBe(1);
		expect(totals.unlimitedCount).toBe(7);
	});

	it("never reports over when the RAM is unknown", () => {
		const totals = calculateMemoryLimitTotals({
			totalMemoryBytes: null,
			memoryLimits: [String(64 * GB)],
			composeCount: 0,
			memoryReserveMb: 1536,
		});

		expect(totals.allowedBytes).toBeNull();
		expect(totals.overBy).toBe(0);
	});

	it("treats a reserve larger than the RAM as nothing left", () => {
		const totals = calculateMemoryLimitTotals({
			totalMemoryBytes: GB,
			memoryLimits: [String(256 * MB)],
			composeCount: 0,
			memoryReserveMb: 2048,
		});

		expect(totals.allowedBytes).toBe(0);
		expect(totals.overBy).toBe(256 * MB);
	});
});

describe("getMemoryLimitTotals", () => {
	it("parses MemTotal from /proc/meminfo (kB)", () => {
		expect(parseMemTotalBytes("8000000\n")).toBe(8000000 * 1024);
		expect(parseMemTotalBytes("")).toBeNull();
	});

	it("adds up the services on a remote server", async () => {
		execAsyncRemote.mockImplementation(async (_id: string, command: string) => {
			expect(command).toBe(READ_MEM_TOTAL_COMMAND);
			return { stdout: `${4 * 1024 * 1024}\n`, stderr: "" };
		});
		findFirst.mockResolvedValue({ memoryReserveMb: 1024 });
		// Seven service tables (apps + six databases), then compose.
		const tableRows = [
			[{ memoryLimit: String(2 * GB) }, { memoryLimit: null }],
			[{ memoryLimit: String(2 * GB) }],
			[],
			[],
			[],
			[],
			[],
		];
		let call = 0;
		db.select.mockImplementation(() => {
			const rows = call < tableRows.length ? tableRows[call] : [{}, {}];
			call++;
			return { from: () => ({ where: () => Promise.resolve(rows) }) };
		});

		const totals = await getMemoryLimitTotals("remote");

		expect(execAsyncRemote).toHaveBeenCalledWith(
			"remote",
			READ_MEM_TOTAL_COMMAND,
		);
		expect(totals.totalMemoryBytes).toBe(4 * GB);
		expect(totals.sumLimitsBytes).toBe(4 * GB);
		expect(totals.overBy).toBe(GB);
		expect(totals.unlimitedCount).toBe(3);
	});
});
