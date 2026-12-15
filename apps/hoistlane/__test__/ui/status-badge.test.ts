import { describe, expect, it } from "vitest";
import { formatBytes } from "~/components/shared/ram-bar";
import { STATUS_STYLES, toStatusKind } from "~/components/shared/status-badge";

describe("toStatusKind", () => {
	it("treats a running service as building and a done service as running", () => {
		expect(toStatusKind("running", "service")).toBe("building");
		expect(toStatusKind("done", "service")).toBe("running");
	});

	it("keeps done for finished deployments", () => {
		expect(toStatusKind("done")).toBe("done");
	});

	it("maps future backend states and falls back to stopped", () => {
		expect(toStatusKind("waiting_for_ram")).toBe("waiting-ram");
		expect(toStatusKind("out_of_memory")).toBe("oom");
		expect(toStatusKind("rolled_back")).toBe("rolled-back");
		expect(toStatusKind("idle")).toBe("stopped");
		expect(toStatusKind(undefined)).toBe("stopped");
	});
});

describe("STATUS_STYLES", () => {
	it("never tells two states apart by colour alone", () => {
		const seen = new Set<string>();
		for (const style of Object.values(STATUS_STYLES)) {
			expect(style.label).not.toBe("");
			seen.add(style.label);
		}
		expect(seen.size).toBe(Object.keys(STATUS_STYLES).length);
		expect(STATUS_STYLES.stopped.icon).not.toBe(STATUS_STYLES.cancelled.icon);
	});
});

describe("formatBytes", () => {
	it("formats with one decimal below 10 units", () => {
		expect(formatBytes(0)).toBe("0 B");
		expect(formatBytes(512)).toBe("512 B");
		expect(formatBytes(1.5 * 1024 ** 3)).toBe("1.5 GB");
		expect(formatBytes(16 * 1024 ** 3)).toBe("16 GB");
	});
});
