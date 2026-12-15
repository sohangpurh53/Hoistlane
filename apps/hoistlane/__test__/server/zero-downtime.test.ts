import type { ApplicationNested } from "@hoistlane/server/utils/builders";
import {
	generateConfigContainer,
	ZERO_DOWNTIME_MONITOR_NS,
} from "@hoistlane/server/utils/docker/utils";
import { describe, expect, it } from "vitest";

const app = (overrides: Partial<ApplicationNested> = {}) =>
	({
		replicas: 1,
		mounts: [],
		updateConfigSwarm: null,
		rollbackConfigSwarm: null,
		...overrides,
	}) as Partial<ApplicationNested>;

describe("zero-downtime swarm defaults", () => {
	it("starts the new version first and rolls back on failure by default", () => {
		const config = generateConfigContainer(app({ zeroDowntime: true }));

		expect(config.UpdateConfig).toEqual({
			Parallelism: 1,
			Order: "start-first",
			FailureAction: "rollback",
			Monitor: ZERO_DOWNTIME_MONITOR_NS,
		});
		expect(config.RollbackConfig).toEqual({
			Parallelism: 1,
			Order: "start-first",
		});
	});

	it("treats a missing value as on", () => {
		const config = generateConfigContainer(app());

		expect(config.UpdateConfig.Order).toBe("start-first");
		expect(config.UpdateConfig.FailureAction).toBe("rollback");
	});

	it("stops the old version first and does not roll back when off", () => {
		const config = generateConfigContainer(app({ zeroDowntime: false }));

		expect(config.UpdateConfig).toEqual({
			Parallelism: 1,
			Order: "stop-first",
			FailureAction: "pause",
		});
		expect(config.RollbackConfig).toEqual({
			Parallelism: 1,
			Order: "stop-first",
		});
	});

	it("keeps the user's own update and rollback config", () => {
		const updateConfigSwarm = {
			Parallelism: 2,
			Order: "stop-first",
			FailureAction: "continue",
		};
		const rollbackConfigSwarm = { Parallelism: 3, Order: "stop-first" };

		for (const zeroDowntime of [true, false]) {
			const config = generateConfigContainer(
				app({ zeroDowntime, updateConfigSwarm, rollbackConfigSwarm }),
			);
			expect(config.UpdateConfig).toBe(updateConfigSwarm);
			expect(config.RollbackConfig).toBe(rollbackConfigSwarm);
		}
	});

	it("still defaults on for apps with a volume", () => {
		const config = generateConfigContainer(
			app({
				mounts: [
					{ type: "volume", volumeName: "data", mountPath: "/data" },
				] as ApplicationNested["mounts"],
			}),
		);

		expect(config.UpdateConfig.Order).toBe("start-first");
	});
});
