import { beforeEach, describe, expect, it, vi } from "vitest";

const { loadDockerCompose, loadDockerComposeRemote } = vi.hoisted(() => ({
	loadDockerCompose: vi.fn(),
	loadDockerComposeRemote: vi.fn(),
}));

vi.mock("@hoistlane/server/utils/docker/domain", async (importOriginal) => ({
	...(await importOriginal<object>()),
	loadDockerCompose,
	loadDockerComposeRemote,
}));

import {
	type Compose,
	composeNeedsBuild,
} from "@hoistlane/server/services/compose";

const compose = (overrides: Partial<Compose>) =>
	({
		composeType: "docker-compose",
		serverId: null,
		...overrides,
	}) as Compose;

beforeEach(() => {
	vi.clearAllMocks();
});

describe("composeNeedsBuild", () => {
	it("never builds for stack deploys", async () => {
		await expect(
			composeNeedsBuild(compose({ composeType: "stack" })),
		).resolves.toBe(false);
		expect(loadDockerCompose).not.toHaveBeenCalled();
	});

	it("skips compose files that only use images", async () => {
		loadDockerCompose.mockResolvedValue({
			services: { web: { image: "nginx" } },
		});

		await expect(composeNeedsBuild(compose({}))).resolves.toBe(false);
	});

	it("checks compose files with a build section on the remote server", async () => {
		loadDockerComposeRemote.mockResolvedValue({
			services: { web: { build: "." } },
		});

		await expect(
			composeNeedsBuild(compose({ serverId: "server-1" })),
		).resolves.toBe(true);
		expect(loadDockerComposeRemote).toHaveBeenCalled();
	});
});
