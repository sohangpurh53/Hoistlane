import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { Container } from "@hoistlane/server";
import { recordAdvancedStats } from "@hoistlane/server/monitoring/utils";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const { monitoringPath, usageByMountPoint } = vi.hoisted(() => ({
	monitoringPath: { value: "" },
	usageByMountPoint: vi.fn(),
}));

vi.mock("@hoistlane/server/constants", async (importOriginal) => {
	const actual =
		await importOriginal<typeof import("@hoistlane/server/constants")>();
	return {
		...actual,
		paths: (...args: Parameters<typeof actual.paths>) => ({
			...actual.paths(...args),
			MONITORING_PATH: monitoringPath.value,
		}),
	};
});

vi.mock("node-os-utils", () => ({
	OSUtils: class {
		disk = { usageByMountPoint };
	},
}));

const sample: Container = {
	BlockIO: "1MB / 2MB",
	CPUPerc: "1.25%",
	Container: "hoistlane",
	ID: "hoistlane",
	MemPerc: "18.75%",
	MemUsage: "12MiB / 64MiB",
	Name: "hoistlane",
	NetIO: "1MB / 2MB",
};

const diskReading = {
	success: true,
	data: {
		used: { toGB: () => 40 },
		total: { toGB: () => 100 },
		available: { toGB: () => 60 },
		usagePercentage: 40,
	},
};

describe("recordAdvancedStats disk readings", () => {
	beforeEach(async () => {
		monitoringPath.value = await mkdtemp(join(tmpdir(), "hoistlane-stats-"));
		usageByMountPoint.mockReset();
	});

	afterEach(async () => {
		await rm(monitoringPath.value, { recursive: true, force: true });
	});

	it("keeps the last disk reading when the disk probe fails", async () => {
		usageByMountPoint.mockResolvedValueOnce(diskReading);
		const first = await recordAdvancedStats(sample, "hoistlane");

		usageByMountPoint.mockResolvedValueOnce({ success: false });
		const second = await recordAdvancedStats(sample, "hoistlane");

		expect(first.disk?.value).toEqual({
			diskTotal: 100,
			diskUsedPercentage: 40,
			diskUsage: 40,
			diskFree: 60,
		});
		expect(JSON.stringify(second.disk)).toBe(JSON.stringify(first.disk));
	});

	it("returns no disk reading when the probe fails before any was saved", async () => {
		usageByMountPoint.mockResolvedValueOnce({ success: false });

		const result = await recordAdvancedStats(sample, "hoistlane");

		expect(result.disk).toBeNull();
	});
});
