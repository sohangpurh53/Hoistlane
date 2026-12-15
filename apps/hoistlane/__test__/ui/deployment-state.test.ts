import { describe, expect, it } from "vitest";
import {
	formatDuration,
	getDeploymentState,
	getQueueJobState,
	summarizeDeployment,
} from "~/lib/deployment-state";

describe("getDeploymentState", () => {
	it("maps the stored statuses", () => {
		expect(getDeploymentState({ status: "running" })).toBe("building");
		expect(getDeploymentState({ status: "done" })).toBe("done");
		expect(getDeploymentState({ status: "error" })).toBe("error");
		expect(getDeploymentState({ status: "cancelled" })).toBe("cancelled");
		expect(getDeploymentState({ status: null })).toBe("stopped");
	});

	it("shows Waiting for RAM from the stored flag without the log", () => {
		expect(
			getDeploymentState({ status: "running", waitingForMemory: true }),
		).toBe("waiting-ram");
		expect(
			getDeploymentState({ status: "error", waitingForMemory: true }),
		).toBe("error");
	});

	it("shows Waiting for RAM only while it is the latest log line", () => {
		const waiting =
			"Cloning repo\nWaiting for free RAM (needs 1.5 GB, 0.9 GB free)\n";
		expect(getDeploymentState({ status: "running" }, waiting)).toBe(
			"waiting-ram",
		);
		expect(
			getDeploymentState(
				{ status: "running" },
				`${waiting}Enough RAM is free, starting build\n`,
			),
		).toBe("building");
		expect(getDeploymentState({ status: "done" }, waiting)).toBe("done");
	});

	it("detects out of memory from the error message or the log", () => {
		expect(
			getDeploymentState({
				status: "error",
				errorMessage: "Build ran out of memory (limit 2 GB)",
			}),
		).toBe("oom");
		expect(
			getDeploymentState(
				{ status: "error" },
				"process exited with exit code 137",
			),
		).toBe("oom");
		expect(
			getDeploymentState({ status: "error", errorMessage: "npm ERR! missing" }),
		).toBe("error");
	});

	it("does not mark a successful build as out of memory", () => {
		expect(
			getDeploymentState({ status: "done" }, "warning: out of memory once"),
		).toBe("done");
	});

	it("detects rollbacks", () => {
		expect(
			getDeploymentState({
				status: "error",
				errorMessage:
					"Health check failed. Rolled back to the previous version.",
			}),
		).toBe("rolled-back");
	});
});

describe("summarizeDeployment", () => {
	it("explains waiting with the latest log line", () => {
		const summary = summarizeDeployment(
			{ status: "running" },
			"Waiting for free RAM: needs 1.5 GB, 0.9 GB free\n",
		);
		expect(summary?.kind).toBe("waiting-ram");
		expect(summary?.detail).toContain("needs 1.5 GB");
	});

	it("returns nothing for healthy states", () => {
		expect(summarizeDeployment({ status: "done" })).toBeUndefined();
		expect(summarizeDeployment({ status: "running" })).toBeUndefined();
	});
});

describe("getQueueJobState", () => {
	it("maps queue job states", () => {
		expect(getQueueJobState("waiting")).toBe("queued");
		expect(getQueueJobState("delayed")).toBe("queued");
		expect(getQueueJobState("active")).toBe("building");
		expect(getQueueJobState("failed")).toBe("error");
	});
});

describe("formatDuration", () => {
	it("formats seconds, minutes and hours", () => {
		const start = "2026-01-01T00:00:00.000Z";
		expect(formatDuration(start, "2026-01-01T00:00:42.000Z")).toBe("42s");
		expect(formatDuration(start, "2026-01-01T00:03:10.000Z")).toBe("3m 10s");
		expect(formatDuration(start, "2026-01-01T01:05:00.000Z")).toBe("1h 5m");
		expect(formatDuration(null, null)).toBeUndefined();
	});
});
