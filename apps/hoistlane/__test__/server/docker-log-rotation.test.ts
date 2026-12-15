import { spawnSync } from "node:child_process";
import {
	chmodSync,
	existsSync,
	mkdirSync,
	mkdtempSync,
	readFileSync,
	writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { defaultCommand, setupDockerLogRotation } from "@hoistlane/server";
import { describe, expect, it } from "vitest";

// On Windows `bash` on PATH is usually WSL; Git Bash runs these scripts like Linux does.
const GIT_BASH = "C:/Program Files/Git/bin/bash.exe";
const bash = process.platform === "win32" ? GIT_BASH : "bash";
const hasBash = process.platform !== "win32" || existsSync(GIT_BASH);
const hasJq = hasBash && spawnSync(bash, ["-c", "command -v jq"]).status === 0;

const fakeBins: Record<string, string> = {
	docker: [
		"#!/bin/sh",
		'echo "docker $*" >> "$FAKE_LOG"',
		'if [ "$1" = info ]; then',
		'	[ -f "$FAKE_DOCKER_DOWN" ] && exit 1',
		"	exit 0",
		"fi",
		'if [ "$1" = ps ]; then printf "%s" "$FAKE_RUNNING"; fi',
	].join("\n"),
	systemctl: [
		"#!/bin/sh",
		'echo "systemctl $*" >> "$FAKE_LOG"',
		// A restart with a broken daemon.json leaves Docker down until the file is restored.
		'if [ -n "$FAKE_BREAKS_DOCKER" ] && [ -f "$DOCKER_DAEMON_JSON" ] && grep -q log-driver "$DOCKER_DAEMON_JSON"; then : > "$FAKE_DOCKER_DOWN"; else rm -f "$FAKE_DOCKER_DOWN"; fi',
	].join("\n"),
	sleep: "#!/bin/sh\n",
};

const runLogScript = (
	script: string,
	{
		daemonJson,
		env = {},
	}: { daemonJson?: string; env?: Record<string, string> } = {},
) => {
	const dir = mkdtempSync(path.join(tmpdir(), "hoistlane-logs-"));
	const log = path.join(dir, "calls.log");
	writeFileSync(log, "");
	const daemonFile = path.join(dir, "docker", "daemon.json");
	if (daemonJson !== undefined) {
		mkdirSync(path.dirname(daemonFile));
		writeFileSync(daemonFile, daemonJson);
	}
	const binDir = mkdtempSync(path.join(dir, "bin-"));
	for (const [name, body] of Object.entries(fakeBins)) {
		const file = path.join(binDir, name);
		writeFileSync(file, `${body}\n`);
		chmodSync(file, 0o755);
	}
	const scriptFile = path.join(dir, "logs.sh");
	// Git Bash puts its own tools first on PATH, so prepend the fakes inside the script.
	writeFileSync(
		scriptFile,
		[
			'to_unix() { cygpath -u "$1" 2>/dev/null || echo "$1"; }',
			'export FAKE_LOG="$(to_unix "$FAKE_LOG")"',
			'export FAKE_DOCKER_DOWN="$(to_unix "$FAKE_DOCKER_DOWN")"',
			'export DOCKER_DAEMON_JSON="$(to_unix "$DOCKER_DAEMON_JSON")"',
			'export PATH="$(to_unix "$FAKE_BIN"):$PATH"',
			"set -euo pipefail",
			script,
		].join("\n"),
	);
	const result = spawnSync(bash, [scriptFile], {
		encoding: "utf8",
		env: {
			...process.env,
			FAKE_BIN: binDir,
			FAKE_LOG: log,
			FAKE_DOCKER_DOWN: path.join(dir, "docker-down"),
			DOCKER_DAEMON_JSON: daemonFile,
			SUDO_CMD: "",
			...env,
		},
	});
	return {
		...result,
		calls: readFileSync(log, "utf8"),
		daemonJson: existsSync(daemonFile)
			? readFileSync(daemonFile, "utf8")
			: null,
		backup: existsSync(`${daemonFile}.hoistlane.bak`)
			? readFileSync(`${daemonFile}.hoistlane.bak`, "utf8")
			: null,
	};
};

// A Windows checkout may turn install.sh into CRLF.
const installScript = readFileSync(
	path.resolve(__dirname, "../../../../scripts/install.sh"),
	"utf8",
).replace(/\r\n/g, "\n");

const extractInstallLogFunction = () => {
	const match = installScript.match(
		/\nhoistlane_setup_docker_logs\(\) \{\n[\s\S]*?\n\}\n/,
	);
	if (!match) {
		throw new Error("hoistlane_setup_docker_logs not found in install.sh");
	}
	return match[0].trim();
};

const LIMITS = {
	"log-driver": "json-file",
	"log-opts": { "max-size": "10m", "max-file": "3" },
};

describe.skipIf(!hasBash)("setupDockerLogRotation", () => {
	it("writes the log limits and restarts the idle Docker", () => {
		const result = runLogScript(setupDockerLogRotation());

		expect(result.status).toBe(0);
		expect(JSON.parse(result.daemonJson ?? "")).toEqual(LIMITS);
		expect(result.calls).toContain("systemctl restart docker");
		expect(result.stdout).toContain(
			"Docker logs: limited to 3 files of 10 MB per container.",
		);
	});

	it("treats an empty daemon.json like a missing one", () => {
		const result = runLogScript(setupDockerLogRotation(), {
			daemonJson: "  \n",
		});

		expect(JSON.parse(result.daemonJson ?? "")).toEqual(LIMITS);
	});

	it("does not restart Docker while containers are running", () => {
		const result = runLogScript(setupDockerLogRotation(), {
			env: { FAKE_RUNNING: "abc123" },
		});

		expect(result.status).toBe(0);
		expect(JSON.parse(result.daemonJson ?? "")).toEqual(LIMITS);
		expect(result.calls).not.toContain("systemctl");
		expect(result.stdout).toContain("after the next Docker restart");
	});

	it("restores the old file when Docker does not start with it", () => {
		const result = runLogScript(setupDockerLogRotation(), {
			env: { FAKE_BREAKS_DOCKER: "1" },
		});

		expect(result.status).toBe(0);
		expect(result.daemonJson).toBeNull();
		expect(result.stdout).toContain("so it was restored");
	});

	it.skipIf(hasJq)(
		"leaves an existing daemon.json alone when jq is missing",
		() => {
			const existing = '{"registry-mirrors":["https://mirror.example"]}';
			const result = runLogScript(setupDockerLogRotation(), {
				daemonJson: existing,
			});

			expect(result.status).toBe(0);
			expect(result.daemonJson).toBe(existing);
			expect(result.stdout).toContain("jq is needed");
			expect(result.calls).toBe("");
		},
	);

	describe.skipIf(!hasJq)("with jq", () => {
		it("merges into an existing daemon.json and keeps a backup", () => {
			const existing =
				'{"registry-mirrors":["https://mirror.example"],"log-opts":{"max-size":"50m"}}';
			const result = runLogScript(setupDockerLogRotation(), {
				daemonJson: existing,
			});

			expect(result.status).toBe(0);
			expect(JSON.parse(result.daemonJson ?? "")).toEqual({
				"registry-mirrors": ["https://mirror.example"],
				"log-driver": "json-file",
				"log-opts": { "max-size": "50m", "max-file": "3" },
			});
			expect(result.backup).toBe(existing);
		});

		it("keeps a different log driver untouched", () => {
			const existing = '{"log-driver":"journald"}';
			const result = runLogScript(setupDockerLogRotation(), {
				daemonJson: existing,
			});

			expect(result.daemonJson).toBe(existing);
			expect(result.calls).toBe("");
		});

		it("does nothing when the limits are already set", () => {
			const existing = JSON.stringify(LIMITS);
			const result = runLogScript(setupDockerLogRotation(), {
				daemonJson: existing,
			});

			expect(result.stdout).toContain("already configured");
			expect(result.calls).toBe("");
		});

		it("skips a daemon.json that is not valid JSON", () => {
			const result = runLogScript(setupDockerLogRotation(), {
				daemonJson: "{ not json",
			});

			expect(result.status).toBe(0);
			expect(result.daemonJson).toBe("{ not json");
			expect(result.stdout).toContain("is not a JSON object, skipping.");
		});
	});
});

describe("docker log rotation in the setup scripts", () => {
	it("uses the same function in install.sh and the remote setup", () => {
		expect(setupDockerLogRotation()).toContain(extractInstallLogFunction());
	});

	it("install.sh sets the log limits after installing Docker, before swarm init", () => {
		const call = installScript.indexOf("\nhoistlane_setup_docker_logs\n");
		expect(call).toBeGreaterThan(installScript.indexOf("get.docker.com"));
		expect(call).toBeLessThan(installScript.indexOf("docker swarm init"));
	});

	it.each([false, true])(
		"the remote setup sets the log limits right after installing Docker (isBuildServer=%s)",
		(isBuildServer) => {
			const command = defaultCommand(isBuildServer);
			const call = command.indexOf("\nhoistlane_setup_docker_logs\n");
			expect(call).toBeGreaterThan(command.indexOf("Installing Docker"));
			if (!isBuildServer) {
				expect(call).toBeLessThan(command.indexOf("Setting up Docker Swarm"));
			}
		},
	);
});
