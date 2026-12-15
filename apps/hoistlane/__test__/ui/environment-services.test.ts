import { describe, expect, it } from "vitest";
import {
	type EnvironmentService,
	filterServices,
	LOCAL_SERVER_FILTER,
	sortServices,
} from "~/components/dashboard/environment/environment-services";

const service = (
	name: string,
	extra: Partial<EnvironmentService> = {},
): EnvironmentService => ({
	id: name,
	name,
	type: "application",
	createdAt: "2026-01-01T00:00:00Z",
	...extra,
});

describe("sortServices", () => {
	const list = [
		service("b", { lastDeployDate: new Date("2026-03-01") }),
		service("never"),
		service("a", { lastDeployDate: new Date("2026-05-01") }),
	];

	it("puts never-deployed services last both ways", () => {
		expect(sortServices(list, "lastDeploy-desc").map((s) => s.name)).toEqual([
			"a",
			"b",
			"never",
		]);
		expect(sortServices(list, "lastDeploy-asc").map((s) => s.name)).toEqual([
			"b",
			"a",
			"never",
		]);
	});

	it("sorts by name in either direction", () => {
		expect(sortServices(list, "name-asc").map((s) => s.name)).toEqual([
			"a",
			"b",
			"never",
		]);
		expect(sortServices(list, "name-desc")[0]?.name).toBe("never");
	});
});

describe("filterServices", () => {
	const list = [
		service("api", { serverId: "s1", description: "Public API" }),
		service("db", { type: "postgres" }),
	];

	it("matches name or description, type and server", () => {
		const base = { query: "", types: [], serverId: "all" };
		expect(filterServices(list, { ...base, query: "public" })).toHaveLength(1);
		expect(
			filterServices(list, { ...base, types: ["postgres"] })[0]?.name,
		).toBe("db");
		expect(
			filterServices(list, { ...base, serverId: LOCAL_SERVER_FILTER })[0]?.name,
		).toBe("db");
		expect(filterServices(list, { ...base, serverId: "s1" })[0]?.name).toBe(
			"api",
		);
	});
});
