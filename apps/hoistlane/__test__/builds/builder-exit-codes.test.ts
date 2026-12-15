import { spawnSync } from "node:child_process";
import { chmodSync, existsSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { describe, expect, it, vi } from "vitest";

vi.mock("@hoistlane/server/utils/docker/domain", () => ({
	writeDomainsToCompose: vi.fn().mockResolvedValue(""),
}));

import type { ApplicationNested } from "@hoistlane/server/utils/builders";
import { getBuildComposeCommand } from "@hoistlane/server/utils/builders/compose";
import { getDockerCommand } from "@hoistlane/server/utils/builders/docker-file";
import { getHerokuCommand } from "@hoistlane/server/utils/builders/heroku";
import { getNixpacksCommand } from "@hoistlane/server/utils/builders/nixpacks";
import { getPaketoCommand } from "@hoistlane/server/utils/builders/paketo";
import { getRailpackCommand } from "@hoistlane/server/utils/builders/railpack";

// On Windows `bash` on PATH is usually WSL; Git Bash runs these scripts like Linux does.
const GIT_BASH = "C:/Program Files/Git/bin/bash.exe";
const bash = process.platform === "win32" ? GIT_BASH : "bash";
const hasBash = process.platform !== "win32" || existsSync(GIT_BASH);

const OOM_EXIT = 137;

const fakeBins: Record<string, string> = {
	docker: [
		"#!/bin/sh",
		'if [ "$1" = "buildx" ] && { [ "$2" = "create" ] || [ "$2" = "rm" ]; }; then exit 0; fi',
		`echo "fake docker $*"; exit ${OOM_EXIT}`,
	].join("\n"),
	nixpacks: `#!/bin/sh\necho "fake nixpacks"; exit ${OOM_EXIT}`,
	pack: `#!/bin/sh\necho "fake pack"; exit ${OOM_EXIT}`,
	railpack: "#!/bin/sh\nexit 0",
	sudo: "#!/bin/sh\nexit 1",
	curl: "#!/bin/sh\necho true",
};

const runBuildScript = (script: string) => {
	const dir = mkdtempSync(path.join(tmpdir(), "hoistlane-builder-exit-"));
	for (const [name, body] of Object.entries(fakeBins)) {
		const file = path.join(dir, name);
		writeFileSync(file, `${body}\n`);
		chmodSync(file, 0o755);
	}
	const scriptFile = path.join(dir, "build.sh");
	// Git Bash puts its own tools (curl) first on PATH, so prepend the fakes inside the script.
	const preamble = [
		'export PATH="$(cygpath -u "$FAKE_BIN" 2>/dev/null || echo "$FAKE_BIN"):$PATH"',
		// The build directories only exist on a real server.
		"cd() { :; }",
		"set -e;",
	].join("\n");
	writeFileSync(scriptFile, `${preamble}\n${script}\n`);
	return spawnSync(bash, [scriptFile], {
		encoding: "utf8",
		env: { ...process.env, FAKE_BIN: dir },
	});
};

const application = (buildType: string) =>
	({
		appName: "oom-app",
		buildType,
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
		environment: { project: { env: "" }, env: "" },
	}) as unknown as ApplicationNested;

describe.skipIf(!hasBash)("builders keep the real exit code", () => {
	it.each([
		["dockerfile", getDockerCommand, "Docker build failed"],
		["nixpacks", getNixpacksCommand, "Nixpacks build failed"],
		["heroku_buildpacks", getHerokuCommand, "Heroku build failed"],
		["paketo_buildpacks", getPaketoCommand, "Paketo build failed"],
		["railpack", getRailpackCommand, "Railpack build failed"],
	] as const)(
		"%s exits with 137 when the build is OOM-killed",
		(buildType, getCommand, failure) => {
			const result = runBuildScript(getCommand(application(buildType)));

			expect(result.status).toBe(OOM_EXIT);
			expect(result.stdout).toContain(`${failure} (exit code ${OOM_EXIT})`);
		},
	);

	it("compose exits with 137 when the build is OOM-killed", async () => {
		const command = await getBuildComposeCommand({
			appName: "oom-compose",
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
		} as unknown as Parameters<typeof getBuildComposeCommand>[0]);

		const result = runBuildScript(command);

		expect(result.status).toBe(OOM_EXIT);
		expect(result.stdout).toContain(
			`Docker command failed (exit code ${OOM_EXIT})`,
		);
	});
});
