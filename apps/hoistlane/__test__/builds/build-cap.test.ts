import { spawnSync } from "node:child_process";
import {
	chmodSync,
	existsSync,
	mkdtempSync,
	readFileSync,
	writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { beforeEach, describe, expect, it, vi } from "vitest";

const { getWebServerSettings, findFirst } = vi.hoisted(() => ({
	getWebServerSettings: vi.fn(),
	findFirst: vi.fn(),
}));

vi.mock("@hoistlane/server/services/web-server-settings", () => ({
	getWebServerSettings,
}));

vi.mock("@hoistlane/server/db", () => ({
	db: { query: { server: { findFirst } } },
}));

vi.mock("@hoistlane/server/utils/docker/domain", () => ({
	writeDomainsToCompose: vi.fn().mockResolvedValue(""),
}));

vi.mock("@hoistlane/server/utils/vault", () => ({
	withResolvedVaultRefs: vi.fn(async (entity: unknown) => entity),
}));

import type { ApplicationNested } from "@hoistlane/server/utils/builders";
import { getBuildCommand } from "@hoistlane/server/utils/builders";
import {
	getBuildMemoryCapMb,
	getEnsureSharedBuilderCommand,
	SHARED_BUILDER_NAME,
} from "@hoistlane/server/utils/builders/build-cap";
import { getBuildComposeCommand } from "@hoistlane/server/utils/builders/compose";
import { getDockerCommand } from "@hoistlane/server/utils/builders/docker-file";
import { getNixpacksCommand } from "@hoistlane/server/utils/builders/nixpacks";
import { getRailpackCommand } from "@hoistlane/server/utils/builders/railpack";
import { getStaticCommand } from "@hoistlane/server/utils/builders/static";

const capped = { builder: SHARED_BUILDER_NAME };

// Drizzle conditions are cyclic object graphs, so search them instead of serializing.
const containsValue = (root: unknown, value: string) => {
	const seen = new Set<unknown>();
	const stack = [root];
	while (stack.length > 0) {
		const node = stack.pop();
		if (node === value) return true;
		if (typeof node !== "object" || node === null || seen.has(node)) continue;
		seen.add(node);
		stack.push(...Object.values(node));
	}
	return false;
};

const application = (overrides: Record<string, unknown> = {}) =>
	({
		appName: "cap-app",
		buildType: "dockerfile",
		sourceType: "git",
		buildPath: "/",
		dockerfile: "Dockerfile",
		dockerContextPath: "",
		dockerBuildStage: "",
		herokuVersion: "24",
		railpackVersion: "0.15.4",
		env: "",
		buildArgs: "",
		buildSecrets: "",
		publishDirectory: null,
		createEnvFile: false,
		cleanCache: false,
		serverId: null,
		buildServerId: null,
		registry: null,
		buildRegistry: null,
		rollbackRegistry: null,
		environment: { project: { env: "" }, env: "" },
		...overrides,
	}) as unknown as ApplicationNested;

const compose = (overrides: Record<string, unknown> = {}) =>
	({
		appName: "cap-compose",
		sourceType: "raw",
		command: "",
		composePath: "docker-compose.yml",
		composeType: "docker-compose",
		isolatedDeployment: false,
		randomize: false,
		suffix: "",
		serverId: null,
		env: "",
		mounts: [],
		domains: [],
		environment: { project: { env: "" }, env: "" },
		...overrides,
	}) as unknown as Parameters<typeof getBuildComposeCommand>[0];

beforeEach(() => {
	getWebServerSettings.mockReset();
	findFirst.mockReset();
});

describe("builder commands with the shared capped builder", () => {
	it("dockerfile builds with buildx on the shared builder and loads the image", () => {
		const command = getDockerCommand(
			application({ dockerBuildStage: "prod", cleanCache: true }),
			capped,
		);

		expect(command).toContain(
			"docker buildx build --builder hoistlane-builder --load -t cap-app -f",
		);
		expect(command).toContain("--target prod");
		expect(command).toContain("--no-cache");
		expect(command).toContain("exit $code;");
	});

	it("dockerfile keeps plain docker build without a builder", () => {
		const command = getDockerCommand(application());

		expect(command).toContain("docker build -t cap-app -f");
		expect(command).not.toContain("buildx");
	});

	it("dockerfile keeps build args and secrets on the shared builder", () => {
		const command = getDockerCommand(
			application({ buildArgs: "A=1", buildSecrets: "TOKEN=abc" }),
			capped,
		);

		expect(command).toMatch(/--build-arg A\\?=1/);
		expect(command).toContain("--secret type=env,id=TOKEN");
		expect(command).toContain("TOKEN=abc docker buildx build");
	});

	it("static builds its nginx image on the shared builder", () => {
		expect(
			getStaticCommand(application({ buildType: "static" }), capped),
		).toContain("docker buildx build --builder hoistlane-builder --load");
		expect(getStaticCommand(application({ buildType: "static" }))).toContain(
			"docker build -t cap-app",
		);
	});

	it("railpack reuses the shared builder and never creates or removes one", () => {
		const command = getRailpackCommand(
			application({ buildType: "railpack" }),
			capped,
		);

		expect(command).toContain("buildx build --builder hoistlane-builder");
		expect(command).toContain("--output type=docker,name=cap-app");
		expect(command).not.toContain("buildx create");
		expect(command).not.toContain("buildx rm");
		expect(command).toContain("exit $code;");
	});

	it("railpack keeps its per-build builder without the shared one", () => {
		const command = getRailpackCommand(application({ buildType: "railpack" }));

		expect(command).toMatch(
			/docker buildx create --name railpack-cap-app-\S+ --driver docker-container/,
		);
		expect(command).toMatch(/docker buildx rm railpack-cap-app-\S+ \|\| true/);
	});

	it("nixpacks sends its docker build to the shared builder", () => {
		const command = getNixpacksCommand(
			application({ buildType: "nixpacks", env: "NODE_ENV=production" }),
			capped,
		);

		expect(command).toContain(
			"BUILDX_BUILDER=hoistlane-builder nixpacks build",
		);
		expect(command).toMatch(/--env NODE_ENV\\?=production/);
		expect(command).toContain("exit $code;");
	});

	it("nixpacks with a publish directory also builds the static image on the shared builder", () => {
		const command = getNixpacksCommand(
			application({ buildType: "nixpacks", publishDirectory: "dist" }),
			capped,
		);

		expect(command).toContain("--no-error-without-start");
		expect(command).toContain(
			"docker buildx build --builder hoistlane-builder --load",
		);
	});

	it("nixpacks runs unchanged without a builder", () => {
		const command = getNixpacksCommand(application({ buildType: "nixpacks" }));

		expect(command).not.toContain("BUILDX_BUILDER");
		expect(command).toContain("nixpacks build");
	});
});

describe("getBuildCommand picks the cap of the server that builds", () => {
	it("prepares the shared builder with the local cap", async () => {
		getWebServerSettings.mockResolvedValue({ buildMemoryCapMb: 3072 });

		const command = await getBuildCommand(application());

		expect(command).toContain("--driver-opt memory=3072m");
		expect(command).toContain(
			"docker buildx build --builder hoistlane-builder",
		);
	});

	it("reads the cap of the build server, not the app server", async () => {
		findFirst.mockResolvedValue({ buildMemoryCapMb: 1024 });

		await getBuildCommand(
			application({ serverId: "app-server", buildServerId: "build-server" }),
		);

		expect(findFirst).toHaveBeenCalledTimes(1);
		expect(getWebServerSettings).not.toHaveBeenCalled();
		expect(containsValue(findFirst.mock.calls[0]?.[0], "build-server")).toBe(
			true,
		);
		expect(containsValue(findFirst.mock.calls[0]?.[0], "app-server")).toBe(
			false,
		);
	});

	it("builds the old way when the cap is 0", async () => {
		getWebServerSettings.mockResolvedValue({ buildMemoryCapMb: 0 });

		const command = await getBuildCommand(application());

		expect(command).not.toContain("buildx");
		expect(command).toContain("docker build -t cap-app");
	});

	it("leaves pack builds uncapped", async () => {
		getWebServerSettings.mockResolvedValue({ buildMemoryCapMb: 2048 });

		const command = await getBuildCommand(
			application({ buildType: "heroku_buildpacks" }),
		);

		expect(command).not.toContain(SHARED_BUILDER_NAME);
		expect(command).toContain("pack build");
	});

	it("falls back to the default cap when the settings can't be read", async () => {
		getWebServerSettings.mockRejectedValue(new Error("db down"));
		vi.spyOn(console, "error").mockImplementation(() => {});

		expect(await getBuildMemoryCapMb(null)).toBe(2048);
	});
});

describe("compose builds with the shared capped builder", () => {
	it("points compose at the shared builder when the cap is on", async () => {
		getWebServerSettings.mockResolvedValue({ buildMemoryCapMb: 2048 });

		const command = await getBuildComposeCommand(compose());

		expect(command).toContain("--driver-opt memory=2048m");
		expect(command).toContain(
			'env -i PATH="$PATH" HOME="$HOME" BUILDX_BUILDER=hoistlane-builder ',
		);
		expect(command).toContain("exit $code;");
	});

	it("runs compose unchanged when the cap is 0", async () => {
		findFirst.mockResolvedValue({ buildMemoryCapMb: 0 });

		const command = await getBuildComposeCommand(
			compose({ serverId: "remote" }),
		);

		expect(command).not.toContain("BUILDX_BUILDER");
		expect(command).not.toContain("buildx create");
	});

	it("never prepares a builder for stacks", async () => {
		getWebServerSettings.mockResolvedValue({ buildMemoryCapMb: 2048 });

		const command = await getBuildComposeCommand(
			compose({ composeType: "stack" }),
		);

		expect(command).not.toContain("BUILDX_BUILDER");
		expect(getWebServerSettings).not.toHaveBeenCalled();
	});
});

// On Windows `bash` on PATH is usually WSL; Git Bash runs these scripts like Linux does.
const GIT_BASH = "C:/Program Files/Git/bin/bash.exe";
const bash = process.platform === "win32" ? GIT_BASH : "bash";
const hasBash = process.platform !== "win32" || existsSync(GIT_BASH);

// Keeps the builder's memory option in $STATE/builder, like buildx keeps its instances.
const FAKE_DOCKER = `#!/bin/sh
echo "$*" >> "$STATE/calls"
if [ "$1" = "buildx" ] && [ "$2" = "inspect" ]; then
	[ -f "$STATE/builder" ] || exit 1
	echo "Name:          hoistlane-builder"
	echo "Driver:        docker-container"
	echo "Driver Options: default-load=\\"true\\" memory=\\"$(cat "$STATE/builder")\\""
	exit 0
fi
if [ "$1" = "buildx" ] && [ "$2" = "rm" ]; then
	rm -f "$STATE/builder"
	exit 0
fi
if [ "$1" = "buildx" ] && [ "$2" = "create" ]; then
	if [ -f "$STATE/created-elsewhere" ]; then echo "4096m" > "$STATE/builder"; exit 1; fi
	[ -f "$STATE/create-fails" ] && exit 1
	for arg in "$@"; do
		case "$arg" in memory=*) echo "\${arg#memory=}" > "$STATE/builder" ;; esac
	done
	exit 0
fi
exit 0
`;

const runEnsure = (capMb: number, state: Record<string, string> = {}) => {
	const dir = mkdtempSync(path.join(tmpdir(), "hoistlane-builder-cap-"));
	writeFileSync(path.join(dir, "docker"), FAKE_DOCKER);
	chmodSync(path.join(dir, "docker"), 0o755);
	for (const [name, content] of Object.entries(state)) {
		writeFileSync(path.join(dir, name), `${content}\n`);
	}
	const scriptFile = path.join(dir, "ensure.sh");
	writeFileSync(
		scriptFile,
		[
			'export STATE="$(cygpath -u "$FAKE_BIN" 2>/dev/null || echo "$FAKE_BIN")"',
			'export PATH="$STATE:$PATH"',
			"set -e;",
			getEnsureSharedBuilderCommand(capMb),
			'echo "ready"',
		].join("\n"),
	);
	const result = spawnSync(bash, [scriptFile], {
		encoding: "utf8",
		env: { ...process.env, FAKE_BIN: dir },
	});
	const read = (name: string) =>
		existsSync(path.join(dir, name))
			? readFileSync(path.join(dir, name), "utf8")
			: "";
	return {
		...result,
		calls: read("calls").split("\n").filter(Boolean),
		builder: read("builder").trim(),
	};
};

describe.skipIf(!hasBash)("ensure shared builder script", () => {
	it("creates the builder with the memory cap when it is missing", () => {
		const result = runEnsure(2048);

		expect(result.status).toBe(0);
		expect(result.stdout).toContain("ready");
		expect(result.calls).toContain(
			"buildx create --name hoistlane-builder --driver docker-container --driver-opt memory=2048m --driver-opt default-load=true",
		);
		expect(result.builder).toBe("2048m");
	});

	it("leaves a builder with the same cap alone", () => {
		const result = runEnsure(2048, { builder: "2048m" });

		expect(result.status).toBe(0);
		expect(result.calls).toEqual(["buildx inspect hoistlane-builder"]);
	});

	it("recreates the builder, keeping its cache, when the cap changed", () => {
		const result = runEnsure(1024, { builder: "2048m" });

		expect(result.status).toBe(0);
		expect(result.calls).toContain("buildx rm --keep-state hoistlane-builder");
		expect(result.calls.at(-1)).toContain("--driver-opt memory=1024m");
		expect(result.builder).toBe("1024m");
	});

	it("goes on when a concurrent build created the builder first", () => {
		const result = runEnsure(2048, { "created-elsewhere": "1" });

		expect(result.status).toBe(0);
		expect(result.stdout).toContain("ready");
	});

	it("fails with a clear message when buildx can't create the builder", () => {
		const result = runEnsure(2048, { "create-fails": "1" });

		expect(result.status).toBe(1);
		expect(result.stdout).toContain(
			"Could not create the shared build container",
		);
		expect(result.stdout).not.toContain("ready");
	});
});
