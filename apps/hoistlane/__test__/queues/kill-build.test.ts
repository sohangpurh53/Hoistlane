import { describe, expect, it } from "vitest";
import { getKillBuildCommand } from "../../server/queues/kill-build";

describe("getKillBuildCommand", () => {
	it("stops every application builder", () => {
		const command = getKillBuildCommand("application");

		for (const pattern of [
			"[d]ocker build",
			"[d]ocker buildx build",
			"[n]ixpacks build",
			"[r]ailpack prepare",
			"[p]ack build",
		]) {
			expect(command).toContain(`pkill -2 -f '${pattern}' || true`);
		}
	});

	it("stops compose builds", () => {
		expect(getKillBuildCommand("compose")).toBe(
			"pkill -2 -f '[d]ocker compose' || true",
		);
	});

	it("never matches its own shell", () => {
		const command = getKillBuildCommand("application");
		for (const pattern of command.matchAll(/'([^']+)'/g)) {
			expect(new RegExp(pattern[1] ?? "").test(command)).toBe(false);
		}
	});
});
