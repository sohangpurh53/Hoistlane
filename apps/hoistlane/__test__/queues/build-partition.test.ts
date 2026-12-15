import { beforeEach, describe, expect, it, vi } from "vitest";

const findFirstApplication = vi.fn();

vi.mock("@hoistlane/server/db", () => ({
	db: {
		query: {
			applications: {
				findFirst: (...args: unknown[]) => findFirstApplication(...args),
			},
		},
	},
}));

vi.mock("@hoistlane/server/db/schema", () => ({
	applications: {},
	server: {},
}));

vi.mock("@hoistlane/server/services/web-server-settings", () => ({
	getWebServerSettings: vi.fn(),
}));

vi.mock("drizzle-orm", () => ({ eq: vi.fn() }));

import { resolveBuildPartition } from "../../server/queues/concurrency";
import {
	InMemoryQueue,
	LOCAL_PARTITION,
} from "../../server/queues/in-memory-queue";
import type { DeploymentJob } from "../../server/queues/queue-types";

const appJob = (applicationId: string, serverId?: string): DeploymentJob => ({
	applicationId,
	titleLog: "deploy",
	descriptionLog: "",
	type: "deploy",
	applicationType: "application",
	serverId,
});

const flush = () => new Promise((r) => setTimeout(r, 0));

beforeEach(() => {
	vi.clearAllMocks();
});

describe("resolveBuildPartition", () => {
	it("counts an application against its build server", async () => {
		findFirstApplication.mockResolvedValue({
			buildServerId: "build-1",
			serverId: "deploy-1",
		});

		await expect(resolveBuildPartition(appJob("a", "deploy-1"))).resolves.toBe(
			"build-1",
		);
	});

	it("uses the deploy server when there is no build server", async () => {
		findFirstApplication.mockResolvedValue({
			buildServerId: null,
			serverId: "deploy-1",
		});

		await expect(resolveBuildPartition(appJob("a", "deploy-1"))).resolves.toBe(
			"deploy-1",
		);
	});

	it("uses the local partition for apps on the Hoistlane server", async () => {
		findFirstApplication.mockResolvedValue({
			buildServerId: null,
			serverId: null,
		});

		await expect(resolveBuildPartition(appJob("a"))).resolves.toBe(
			LOCAL_PARTITION,
		);
	});

	it("counts preview deployments against the build server", async () => {
		findFirstApplication.mockResolvedValue({
			buildServerId: "build-1",
			serverId: "deploy-1",
		});

		await expect(
			resolveBuildPartition({
				...appJob("a", "deploy-1"),
				applicationType: "application-preview",
				previewDeploymentId: "p1",
			} as DeploymentJob),
		).resolves.toBe("build-1");
	});

	it("keeps compose jobs on their server without a lookup", async () => {
		await expect(
			resolveBuildPartition({
				composeId: "c",
				titleLog: "deploy",
				descriptionLog: "",
				type: "deploy",
				applicationType: "compose",
				serverId: "deploy-1",
			}),
		).resolves.toBe("deploy-1");
		expect(findFirstApplication).not.toHaveBeenCalled();
	});

	it("falls back to the job's server when the lookup fails", async () => {
		findFirstApplication.mockRejectedValue(new Error("db down"));

		await expect(resolveBuildPartition(appJob("a", "deploy-1"))).resolves.toBe(
			"deploy-1",
		);
	});
});

describe("InMemoryQueue with a build-server partition", () => {
	it("shares one build slot between apps deployed to different servers that build on the same server", async () => {
		const buildServerOf: Record<string, string> = {
			a: "build-1",
			b: "build-1",
		};
		const started: string[] = [];
		const releases: Array<() => void> = [];
		const concurrencyAsked: string[] = [];

		const queue = new InMemoryQueue({
			resolveConcurrency: (partition) => {
				concurrencyAsked.push(partition);
				return 1;
			},
			resolvePartition: (data) =>
				buildServerOf[(data as { applicationId: string }).applicationId] ??
				LOCAL_PARTITION,
		});
		queue.process(async (job) => {
			started.push((job.data as { applicationId: string }).applicationId);
			await new Promise<void>((resolve) => releases.push(resolve));
		});

		await queue.add(appJob("a", "deploy-1"));
		await queue.add(appJob("b", "deploy-2"));
		await flush();

		expect(started).toEqual(["a"]);
		expect(concurrencyAsked).toContain("build-1");
		expect(concurrencyAsked).not.toContain("deploy-1");

		releases[0]?.();
		await flush();
		await flush();

		expect(started).toEqual(["a", "b"]);
	});
});
