import { describe, expect, it } from "vitest";
import { resolveServiceTab, serviceSearch, tabsFor } from "~/lib/service-tabs";

describe("tabsFor", () => {
	it("gives apps and compose the same seven tabs", () => {
		expect(tabsFor("application")).toHaveLength(7);
		expect(tabsFor("compose")).toEqual(tabsFor("application"));
	});

	it("gives databases a shorter list, without backups for redis", () => {
		expect(tabsFor("postgres")).toEqual([
			"overview",
			"environment",
			"backups",
			"logs",
			"settings",
		]);
		expect(tabsFor("redis")).not.toContain("backups");
	});
});

describe("resolveServiceTab", () => {
	it("keeps new tab values", () => {
		expect(resolveServiceTab("application", "domains")).toEqual({
			tab: "domains",
			section: undefined,
		});
		expect(resolveServiceTab("application", "settings", "network")).toEqual({
			tab: "settings",
			section: "network",
		});
	});

	it("maps old app and compose tabs", () => {
		expect(resolveServiceTab("application", "general").tab).toBe("source");
		expect(resolveServiceTab("application", "patches").tab).toBe("source");
		expect(resolveServiceTab("application", "preview-deployments").tab).toBe(
			"deployments",
		);
		expect(resolveServiceTab("application", "monitoring").tab).toBe("logs");
		expect(resolveServiceTab("application", "advanced").tab).toBe("settings");
		expect(resolveServiceTab("application", "schedules")).toEqual({
			tab: "settings",
			section: "schedules",
		});
		expect(resolveServiceTab("application", "volume-backups")).toEqual({
			tab: "settings",
			section: "storage",
		});
		expect(resolveServiceTab("compose", "volumeBackups").section).toBe(
			"storage",
		);
		expect(resolveServiceTab("compose", "backups")).toEqual({
			tab: "settings",
			section: "storage",
		});
		expect(resolveServiceTab("compose", "containers").tab).toBe("overview");
	});

	it("maps old database tabs", () => {
		expect(resolveServiceTab("postgres", "general").tab).toBe("overview");
		expect(resolveServiceTab("postgres", "backups").tab).toBe("backups");
		expect(resolveServiceTab("postgres", "advanced").tab).toBe("settings");
		expect(resolveServiceTab("redis", "backups").tab).toBe("overview");
	});

	it("falls back to overview", () => {
		expect(resolveServiceTab("application", undefined).tab).toBe("overview");
		expect(resolveServiceTab("mysql", "domains").tab).toBe("overview");
		expect(resolveServiceTab("application", "settings", "nope").section).toBe(
			undefined,
		);
	});
});

describe("serviceSearch", () => {
	const validate = serviceSearch("application");

	it("keeps clean URLs clean", () => {
		expect(validate({})).toEqual({});
	});

	it("maps old links and ignores junk", () => {
		expect(validate({ tab: "schedules" })).toEqual({
			tab: "settings",
			section: "schedules",
		});
		expect(validate({ tab: 42 })).toEqual({});
	});

	it("treats a bare section as a settings link", () => {
		expect(validate({ section: "danger" })).toEqual({
			tab: "settings",
			section: "danger",
		});
	});
});
