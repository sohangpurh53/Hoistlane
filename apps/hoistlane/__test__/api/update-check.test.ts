import { getUpdateData } from "@hoistlane/server/services/settings";
import { afterEach, describe, expect, it, vi } from "vitest";

afterEach(() => {
	vi.unstubAllGlobals();
	vi.restoreAllMocks();
});

describe("getUpdateData", () => {
	it.each([401, 403, 404])(
		"reports no update without logging when GHCR answers %i",
		async (status) => {
			vi.stubGlobal(
				"fetch",
				vi.fn().mockResolvedValue(new Response(null, { status })),
			);
			const consoleError = vi.spyOn(console, "error");

			const data = await getUpdateData("v0.31.12");

			expect(data).toEqual({ latestVersion: null, updateAvailable: false });
			expect(consoleError).not.toHaveBeenCalled();
		},
	);

	it("still logs unexpected registry failures", async () => {
		vi.stubGlobal(
			"fetch",
			vi.fn().mockResolvedValue(new Response(null, { status: 500 })),
		);
		const consoleError = vi
			.spyOn(console, "error")
			.mockImplementation(() => {});

		await getUpdateData("v0.31.12");

		expect(consoleError).toHaveBeenCalled();
	});
});
