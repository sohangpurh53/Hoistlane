import {
	markBuildsCancelled,
	wasBuildCancelled,
} from "@hoistlane/server/utils/builders/build-cancel";
import { describe, expect, it } from "vitest";

describe("wasBuildCancelled", () => {
	const cancelledAt = Date.parse("2026-12-14T16:00:00Z");

	it("matches builds on the same server that started before the cancel", () => {
		markBuildsCancelled("srv-a", cancelledAt);

		expect(
			wasBuildCancelled("srv-a", "2026-12-14T15:58:00Z", cancelledAt + 2_000),
		).toBe(true);
	});

	it("ignores builds started after the cancel", () => {
		markBuildsCancelled("srv-b", cancelledAt);

		expect(
			wasBuildCancelled("srv-b", "2026-12-14T16:00:05Z", cancelledAt + 9_000),
		).toBe(false);
	});

	it("ignores other servers and old cancels", () => {
		markBuildsCancelled("srv-c", cancelledAt);

		expect(
			wasBuildCancelled("srv-d", "2026-12-14T15:58:00Z", cancelledAt + 1_000),
		).toBe(false);
		expect(
			wasBuildCancelled("srv-c", "2026-12-14T15:58:00Z", cancelledAt + 120_000),
		).toBe(false);
	});

	it("treats a missing server id as the Hoistlane server", () => {
		markBuildsCancelled(null, cancelledAt);

		expect(
			wasBuildCancelled(undefined, "2026-12-14T15:59:00Z", cancelledAt + 1_000),
		).toBe(true);
	});
});
