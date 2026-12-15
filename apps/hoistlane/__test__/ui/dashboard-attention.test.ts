import { describe, expect, it } from "vitest";
import { summarizeAttention } from "~/lib/dashboard-attention";

const now = Date.parse("2026-12-14T12:00:00Z");
const hoursAgo = (h: number) => new Date(now - h * 3_600_000).toISOString();

describe("summarizeAttention", () => {
	it("counts recent failures, out-of-memory builds and running builds", () => {
		expect(
			summarizeAttention(
				[
					{ status: "error", createdAt: hoursAgo(1) },
					{
						status: "error",
						errorMessage: "Build ran out of memory. Free RAM…",
						createdAt: hoursAgo(2),
					},
					{ status: "running", createdAt: hoursAgo(30) },
					{ status: "done", createdAt: hoursAgo(1) },
				],
				now,
			),
		).toEqual({ failed: 2, outOfMemory: 1, building: 1 });
	});

	it("ignores failures older than a day", () => {
		expect(
			summarizeAttention([{ status: "error", createdAt: hoursAgo(25) }], now),
		).toEqual({ failed: 0, outOfMemory: 0, building: 0 });
	});
});
