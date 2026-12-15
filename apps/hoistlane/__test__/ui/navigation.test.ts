import { describe, expect, it } from "vitest";
import {
	allSettingsLinks,
	DOMAINS_AREA,
	type EnabledOpts,
	filterEnabled,
	filterGroups,
	findActiveLink,
	getSettingsArea,
	MAIN_NAV,
	SERVERS_AREA,
	SETTINGS_GROUPS,
	SETTINGS_NAV,
	TOOLS_NAV,
} from "~/components/layouts/navigation";

const allow = new Proxy(
	{},
	{
		get: () => new Proxy({}, { get: () => true }) as Record<string, boolean>,
	},
) as NonNullable<EnabledOpts["permissions"]>;

const deny = new Proxy(
	{},
	{
		get: () => new Proxy({}, { get: () => false }) as Record<string, boolean>,
	},
) as NonNullable<EnabledOpts["permissions"]>;

const admin: EnabledOpts = {
	auth: { role: "owner" } as EnabledOpts["auth"],
	permissions: allow,
	isCloud: false,
};

const member: EnabledOpts = {
	auth: { role: "member" } as EnabledOpts["auth"],
	permissions: deny,
	isCloud: false,
};

const everything = [...MAIN_NAV, ...TOOLS_NAV, SETTINGS_NAV];
const titleAt = (pathname: string, tab?: string) =>
	findActiveLink(everything, { pathname, tab })?.title;

describe("sidebar items", () => {
	it("keeps the main list short and moves admin tools into their own group", () => {
		expect(filterEnabled(MAIN_NAV, admin).map((l) => l.title)).toEqual([
			"Dashboard",
			"Projects",
			"Deployments",
			"Servers",
			"Domains",
			"Monitoring",
		]);
		expect(filterEnabled(TOOLS_NAV, admin).map((l) => l.title)).toEqual([
			"Docker",
			"Traefik files",
			"Requests",
			"Schedules",
			"Sandboxes",
		]);
	});

	it("hides items a member has no permission for", () => {
		expect(filterEnabled(MAIN_NAV, member).map((l) => l.title)).toEqual([
			"Dashboard",
			"Projects",
			"Domains",
		]);
		expect(filterEnabled(TOOLS_NAV, member)).toEqual([]);
	});

	it("hides monitoring and requests on cloud", () => {
		const cloud = { ...admin, isCloud: true };
		const titles = [
			...filterEnabled(MAIN_NAV, cloud),
			...filterEnabled(TOOLS_NAV, cloud),
		].map((l) => l.title);
		expect(titles).not.toContain("Monitoring");
		expect(titles).not.toContain("Requests");
	});
});

describe("active item", () => {
	it("marks the dashboard for its old overview URL and deployments for log pages", () => {
		expect(titleAt("/dashboard/home", "services")).toBe("Dashboard");
		expect(titleAt("/dashboard/overview")).toBe("Dashboard");
		expect(titleAt("/dashboard/deployments/abc123")).toBe("Deployments");
	});

	it("marks Servers and Domains for their legacy settings pages, not Settings", () => {
		expect(titleAt("/dashboard/settings/servers")).toBe("Servers");
		expect(titleAt("/dashboard/settings/server")).toBe("Servers");
		expect(titleAt("/dashboard/settings/deployments")).toBe("Servers");
		expect(titleAt("/dashboard/settings/dns/abc")).toBe("Domains");
		expect(titleAt("/dashboard/settings/certificates")).toBe("Domains");
		expect(titleAt("/dashboard/domains", "dns")).toBe("Domains");
		expect(titleAt("/dashboard/settings/profile")).toBe("Settings");
	});

	it("does not treat a shared prefix as a match", () => {
		expect(titleAt("/dashboard/settings/server")).not.toBe("Settings");
		expect(titleAt("/dashboard/servers/local")).toBe("Servers");
		expect(titleAt("/dashboard/project/p1/environment/e1")).toBe("Projects");
	});
});

describe("settings groups", () => {
	it("marks the DNS tab on DNS zone pages", () => {
		expect(
			findActiveLink(DOMAINS_AREA, { pathname: "/dashboard/settings/dns/abc" })
				?.title,
		).toBe("DNS providers");
	});

	it("leaves server and domain pages out of settings", () => {
		const urls = allSettingsLinks().map((l) => l.url);
		for (const link of [...SERVERS_AREA, ...DOMAINS_AREA]) {
			expect(urls).not.toContain(link.url);
		}
	});

	it("drops empty groups for members", () => {
		expect(filterGroups(SETTINGS_GROUPS, member).map((g) => g.title)).toEqual([
			"Account",
		]);
	});

	it("finds the area for moved pages", () => {
		expect(getSettingsArea("/dashboard/settings/dns")?.parent.title).toBe(
			"Domains",
		);
		expect(getSettingsArea("/dashboard/settings/server")).toBeUndefined();
		expect(getSettingsArea("/dashboard/settings/profile")).toBeUndefined();
	});
});
