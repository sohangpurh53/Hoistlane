import { addHoistlaneNetworkToRoot } from "@hoistlane/server";
import { describe, expect, it } from "vitest";

describe("addHoistlaneNetworkToRoot", () => {
	it("should create network object if networks is undefined", () => {
		const result = addHoistlaneNetworkToRoot(undefined);
		expect(result).toEqual({ "hoistlane-network": { external: true } });
	});

	it("should add network to an empty object", () => {
		const result = addHoistlaneNetworkToRoot({});
		expect(result).toEqual({ "hoistlane-network": { external: true } });
	});

	it("should not modify existing network configuration", () => {
		const existing = { "hoistlane-network": { external: false } };
		const result = addHoistlaneNetworkToRoot(existing);
		expect(result).toEqual({ "hoistlane-network": { external: true } });
	});

	it("should add network alongside existing networks", () => {
		const existing = { "other-network": { external: true } };
		const result = addHoistlaneNetworkToRoot(existing);
		expect(result).toEqual({
			"other-network": { external: true },
			"hoistlane-network": { external: true },
		});
	});
});
