import { parseFreeOutput } from "@hoistlane/server/services/server-health";
import { describe, expect, test } from "vitest";

describe("parseFreeOutput", () => {
	test("reads RAM and swap from free -b", () => {
		const output = [
			"               total        used        free      shared  buff/cache   available",
			"Mem:      8338591744  2213244928  4114075648    12345678  2011271168  5843349504",
			"Swap:     4294963200   104857600  4190105600",
		].join("\n");
		expect(parseFreeOutput(output)).toEqual({
			mem: { totalBytes: 8338591744, usedBytes: 2213244928 },
			swap: { totalBytes: 4294963200, usedBytes: 104857600 },
		});
	});

	test("reports zero swap when the server has none", () => {
		const output = [
			"               total        used        free      shared  buff/cache   available",
			"Mem:      2067394560   912363520   154714112     3301376  1000316928   990154752",
			"Swap:              0           0           0",
		].join("\n");
		expect(parseFreeOutput(output).swap).toEqual({
			totalBytes: 0,
			usedBytes: 0,
		});
	});

	test("falls back to zero when free is missing", () => {
		expect(parseFreeOutput("")).toEqual({
			mem: { totalBytes: 0, usedBytes: 0 },
			swap: { totalBytes: 0, usedBytes: 0 },
		});
	});
});
