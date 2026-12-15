import { describe, expect, it } from "vitest";
import { DOMAIN_STEPS, firstStepWithError } from "~/lib/domain-steps";

describe("DOMAIN_STEPS", () => {
	it("puts every field in exactly one step", () => {
		const fields = DOMAIN_STEPS.flatMap((step) => [...step.fields]);
		expect(new Set(fields).size).toBe(fields.length);
	});
});

describe("firstStepWithError", () => {
	it("returns the earliest step with an error", () => {
		expect(firstStepWithError(["customCertResolver", "port"])).toBe(1);
		expect(firstStepWithError(["subdomain"])).toBe(0);
		expect(firstStepWithError(["certificateType"])).toBe(2);
		expect(firstStepWithError(["securityHeaders"])).toBe(2);
	});

	it("falls back to the first step for unknown fields", () => {
		expect(firstStepWithError(["root"])).toBe(0);
	});
});
