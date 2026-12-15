import { addHoistlaneNetworkToService } from "@hoistlane/server";
import { describe, expect, it } from "vitest";

describe("addHoistlaneNetworkToService", () => {
	it("should add network to an empty array", () => {
		const result = addHoistlaneNetworkToService([]);
		expect(result).toEqual(["hoistlane-network", "default"]);
	});

	it("should not add duplicate network to an array", () => {
		const result = addHoistlaneNetworkToService(["hoistlane-network"]);
		expect(result).toEqual(["hoistlane-network", "default"]);
	});

	it("should add network to an existing array with other networks", () => {
		const result = addHoistlaneNetworkToService(["other-network"]);
		expect(result).toEqual(["other-network", "hoistlane-network", "default"]);
	});

	it("should add network to an object if networks is an object", () => {
		const result = addHoistlaneNetworkToService({ "other-network": {} });
		expect(result).toEqual({
			"other-network": {},
			"hoistlane-network": {},
			default: {},
		});
	});

	it("should not duplicate default network when already present", () => {
		const result = addHoistlaneNetworkToService(["default", "hoistlane-network"]);
		expect(result).toEqual(["default", "hoistlane-network"]);
	});
});
