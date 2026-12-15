import { beforeEach, describe, expect, it, vi } from "vitest";

const providerFetch = vi.fn();
vi.mock("@hoistlane/server/services/logs-and-metrics/provider-fetch", () => ({
	providerFetch: (...args: unknown[]) => providerFetch(...args),
}));

const {
	cleanTemplateLinks,
	fetchTemplateFiles,
	fetchTemplatesList,
	isSupportedTemplate,
	rebrandTemplateDescription,
} = await import("@hoistlane/server/templates/github");

const textResponse = (body: string) => new Response(body, { status: 200 });

describe("isSupportedTemplate", () => {
	it("rejects a template on the unsupported list", () => {
		expect(isSupportedTemplate("appwrite")).toBe(false);
	});

	it("accepts a template not on the list with clean files", () => {
		expect(isSupportedTemplate("plausible", ["services: {}"])).toBe(true);
	});

	it("rejects files that mention dokploy", () => {
		expect(
			isSupportedTemplate("new-one", ["networks:\n  dokploy-network: {}"]),
		).toBe(false);
	});
});

describe("template text", () => {
	it("names Hoistlane as the platform that deploys the app", () => {
		expect(
			rebrandTemplateDescription(
				"Self-host it on your own server with Dokploy, which deploys Ghost. Deploy it on Dokploy in a few clicks.",
			),
		).toBe(
			"Self-host it on your own server with Hoistlane, which deploys Ghost. Deploy it on Hoistlane in a few clicks.",
		);
	});

	it("drops Dokploy guides and Dokploy tracking from links", () => {
		expect(
			cleanTemplateLinks({
				github: "https://github.com/acme/app",
				docs: "https://example.com/docs/self-hosting/dokploy/",
				website: "https://example.com/?utm_source=dokploy&utm_medium=template",
			}),
		).toEqual({
			github: "https://github.com/acme/app",
			website: "https://example.com/?utm_medium=template",
		});
	});
});

describe("template catalog", () => {
	beforeEach(() => providerFetch.mockReset());

	it("hides unsupported templates from the list", async () => {
		providerFetch.mockResolvedValue(
			new Response(
				JSON.stringify([
					{ id: "appwrite", name: "Appwrite", tags: [] },
					{ id: "plausible", name: "Plausible", tags: [] },
				]),
			),
		);

		const list = await fetchTemplatesList();

		expect(list.map((t) => t.id)).toEqual(["plausible"]);
	});

	it("hides tools built for Dokploy itself and rebrands the rest", async () => {
		providerFetch.mockResolvedValue(
			new Response(
				JSON.stringify([
					{
						id: "agent-gate",
						name: "Agent Gate",
						description: "Give AI agents access to your Dokploy.",
						tags: [],
					},
					{
						id: "ghost",
						name: "Ghost",
						description: "Self-host it on your own server with Dokploy.",
						tags: [],
					},
				]),
			),
		);

		const list = await fetchTemplatesList();

		expect(list).toHaveLength(1);
		expect(list[0]?.description).toBe(
			"Self-host it on your own server with Hoistlane.",
		);
	});

	it("refuses to load a template whose files mention dokploy", async () => {
		providerFetch
			.mockResolvedValueOnce(textResponse("[config]\ndomains = []"))
			.mockResolvedValueOnce(
				textResponse("networks:\n  dokploy-network:\n    external: true"),
			);

		await expect(fetchTemplateFiles("new-one")).rejects.toThrow(
			"isn't supported on Hoistlane",
		);
	});

	it("loads a clean template", async () => {
		providerFetch
			.mockResolvedValueOnce(textResponse("[config]\ndomains = []"))
			.mockResolvedValueOnce(textResponse("services:\n  web:\n    image: x"));

		const { dockerCompose } = await fetchTemplateFiles("plausible");

		expect(dockerCompose).toContain("image: x");
	});
});
