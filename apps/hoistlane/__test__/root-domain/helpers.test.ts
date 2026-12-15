import {
	composeHost,
	findMatchingRootDomain,
	isValidComposedHost,
	isValidRootDomain,
	isValidSubdomain,
	linkToRootDomain,
	normalizeRootDomain,
	splitHostOnRoot,
	toSubdomainLabel,
} from "@hoistlane/server/utils/root-domain";
import { describe, expect, it } from "vitest";

describe("normalizeRootDomain", () => {
	it.each([
		["Test.COM", "test.com"],
		["  test.org  ", "test.org"],
		["*.test.eu", "test.eu"],
		[".test.com.", "test.com"],
		["https://test.com/path", "test.com"],
	])("%s -> %s", (input, expected) => {
		expect(normalizeRootDomain(input)).toBe(expected);
	});
});

describe("isValidRootDomain", () => {
	it("accepts registrable names", () => {
		expect(isValidRootDomain("test.com")).toBe(true);
		expect(isValidRootDomain("eu.test.co.uk")).toBe(true);
	});
	it("rejects bad names", () => {
		expect(isValidRootDomain("")).toBe(false);
		expect(isValidRootDomain("localhost")).toBe(false);
		expect(isValidRootDomain("te_st.com")).toBe(false);
		expect(isValidRootDomain("-test.com")).toBe(false);
		expect(isValidRootDomain("test..com")).toBe(false);
	});
});

describe("isValidSubdomain", () => {
	it.each(["", "api", "api.eu", "a-b", "a1.b2.c3", "x".repeat(63)])(
		"accepts %s",
		(sub) => {
			expect(isValidSubdomain(sub)).toBe(true);
		},
	);
	it.each([
		".api",
		"api.",
		"-api",
		"api-",
		"api..eu",
		"a_b",
		"API",
		"api eu",
		"x".repeat(64),
		"a.-b",
	])("rejects %s", (sub) => {
		expect(isValidSubdomain(sub)).toBe(false);
	});
});

describe("composeHost", () => {
	it("joins subdomain and root", () => {
		expect(composeHost("api", "test.com")).toBe("api.test.com");
		expect(composeHost("api.eu", "test.org")).toBe("api.eu.test.org");
	});
	it("returns the apex when the subdomain is empty", () => {
		expect(composeHost("", "test.eu")).toBe("test.eu");
		expect(composeHost(null, "test.eu")).toBe("test.eu");
		expect(composeHost(undefined, "test.eu")).toBe("test.eu");
		expect(composeHost("  ", "test.eu")).toBe("test.eu");
	});
	it("produces hosts that pass the hostname check", () => {
		expect(isValidComposedHost(composeHost("shop", "test.org"))).toBe(true);
		expect(isValidComposedHost(`${"a".repeat(250)}.com`)).toBe(false);
	});
});

describe("splitHostOnRoot / linking", () => {
	it("splits hosts on a root", () => {
		expect(splitHostOnRoot("api.test.com", "test.com")).toBe("api");
		expect(splitHostOnRoot("test.com", "test.com")).toBe("");
		expect(splitHostOnRoot("mytest.com", "test.com")).toBeNull();
		expect(splitHostOnRoot("api.test.org", "test.com")).toBeNull();
	});
	it("picks the longest matching root", () => {
		const roots = [
			{ rootDomainId: "a", domain: "test.com" },
			{ rootDomainId: "b", domain: "eu.test.com" },
		];
		expect(findMatchingRootDomain("api.eu.test.com", roots)?.rootDomainId).toBe(
			"b",
		);
		expect(findMatchingRootDomain("api.test.com", roots)?.rootDomainId).toBe(
			"a",
		);
		expect(findMatchingRootDomain("api.other.com", roots)).toBeUndefined();
	});
	it("links a host to a root", () => {
		const root = { rootDomainId: "r1", domain: "test.com" };
		expect(linkToRootDomain("api.test.com", root)).toEqual({
			rootDomainId: "r1",
			subdomain: "api",
		});
		expect(linkToRootDomain("api.test.org", root)).toEqual({});
		expect(linkToRootDomain("api.test.com", null)).toEqual({});
	});
});

describe("toSubdomainLabel", () => {
	it("turns app names into valid labels", () => {
		expect(toSubdomainLabel("My_App")).toBe("my-app");
		expect(toSubdomainLabel("--x--")).toBe("x");
		expect(toSubdomainLabel("___")).toBe("app");
		const long = toSubdomainLabel("a".repeat(100));
		expect(long.length).toBe(63);
		expect(isValidSubdomain(long)).toBe(true);
	});
});

describe("generateRandomDomain with a default root domain", () => {
	it("uses the root domain instead of sslip.io", async () => {
		const { generateRandomDomain } = await import("@hoistlane/server/templates");
		const host = generateRandomDomain({
			serverIp: "1.2.3.4",
			projectName: "My Shop",
			rootDomain: "test.org",
		});
		expect(host).toMatch(/^my-shop-[0-9a-f]{6}\.test\.org$/);
		expect(isValidComposedHost(host)).toBe(true);
		expect(
			generateRandomDomain({ serverIp: "1.2.3.4", projectName: "shop" }),
		).toMatch(/\.sslip\.io$/);
	});
});
