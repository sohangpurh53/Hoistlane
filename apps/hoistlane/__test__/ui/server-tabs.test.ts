import { describe, expect, it } from "vitest";
import {
	readMemory,
	resolveServerTab,
	type ServerTabContext,
	serverTabsFor,
} from "~/lib/server-tabs";

const remote: ServerTabContext = {
	isLocal: false,
	isCloud: false,
	isBuildServer: false,
	hasSshKey: true,
	canReadHealth: true,
	canUseTerminal: true,
	canEditServer: true,
};

describe("serverTabsFor", () => {
	it("gives a remote server setup and security but no web server tab", () => {
		expect(serverTabsFor(remote)).toEqual([
			"overview",
			"builds",
			"health",
			"setup",
			"security",
			"terminal",
		]);
	});

	it("gives the Hoistlane server a web server tab instead", () => {
		const tabs = serverTabsFor({ ...remote, isLocal: true, hasSshKey: false });
		expect(tabs).toContain("web-server");
		expect(tabs).toContain("terminal");
		expect(tabs).not.toContain("setup");
		expect(tabs).not.toContain("security");
	});

	it("hides SSH-only tabs until a key is set, and builds on cloud", () => {
		const tabs = serverTabsFor({ ...remote, hasSshKey: false, isCloud: true });
		expect(tabs).toEqual(["overview", "health", "setup"]);
	});
});

describe("resolveServerTab", () => {
	it("falls back to overview for unknown or hidden tabs", () => {
		expect(resolveServerTab("terminal", ["overview", "terminal"])).toBe(
			"terminal",
		);
		expect(resolveServerTab("terminal", ["overview"])).toBe("overview");
		expect(resolveServerTab("nope", ["overview"])).toBe("overview");
	});
});

describe("readMemory", () => {
	it("reads RAM and leaves swap out when the data has none", () => {
		expect(readMemory({ memTotalBytes: 8, memUsedBytes: 3 })).toEqual({
			totalBytes: 8,
			usedBytes: 3,
		});
	});

	it("includes swap when present", () => {
		expect(
			readMemory({
				memTotalBytes: 8,
				memUsedBytes: 3,
				swapTotalBytes: 4,
				swapUsedBytes: 1,
			})?.swap,
		).toEqual({ totalBytes: 4, usedBytes: 1 });
	});

	it("returns null for empty health results", () => {
		expect(readMemory({ memTotalBytes: 0, memUsedBytes: 0 })).toBeNull();
		expect(readMemory(undefined)).toBeNull();
	});
});
