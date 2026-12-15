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
import { defaultCommand, setupSwap } from "@hoistlane/server";
import { describe, expect, it } from "vitest";

// On Windows `bash` on PATH is usually WSL; Git Bash runs these scripts like Linux does.
const GIT_BASH = "C:/Program Files/Git/bin/bash.exe";
const bash = process.platform === "win32" ? GIT_BASH : "bash";
const hasBash = process.platform !== "win32" || existsSync(GIT_BASH);

const fakeBins: Record<string, string> = {
	swapon: [
		"#!/bin/sh",
		'if [ "$1" = "--show=NAME" ]; then printf "%s" "$FAKE_ACTIVE_SWAP"; exit 0; fi',
		'echo "swapon $*" >> "$FAKE_LOG"',
		'exit "${FAKE_SWAPON_EXIT:-0}"',
	].join("\n"),
	fallocate: [
		"#!/bin/sh",
		'echo "fallocate $*" >> "$FAKE_LOG"',
		'[ "${FAKE_FALLOCATE_EXIT:-0}" = 0 ] || exit "$FAKE_FALLOCATE_EXIT"',
		': > "$3"',
	].join("\n"),
	mkswap: '#!/bin/sh\necho "mkswap $*" >> "$FAKE_LOG"',
	chmod: '#!/bin/sh\necho "chmod $*" >> "$FAKE_LOG"',
	sysctl: '#!/bin/sh\necho "sysctl $*" >> "$FAKE_LOG"',
	tee: '#!/bin/sh\necho "tee $* <- $(cat)" >> "$FAKE_LOG"',
	df: [
		"#!/bin/sh",
		'echo "Filesystem 1048576-blocks Used Available Capacity Mounted on"',
		'echo "/dev/sda1 100000 1000 ${FAKE_FREE_MB:-100000} 1% /"',
	].join("\n"),
};

const runSwapScript = (
	script: string,
	env: Record<string, string> = {},
	omit: string[] = [],
) => {
	const dir = mkdtempSync(path.join(tmpdir(), "hoistlane-swap-"));
	const log = path.join(dir, "calls.log");
	writeFileSync(log, "");
	const binDir = mkdtempSync(path.join(dir, "bin-"));
	for (const [name, body] of Object.entries(fakeBins)) {
		if (omit.includes(name)) continue;
		const file = path.join(binDir, name);
		writeFileSync(file, `${body}\n`);
		chmodSync(file, 0o755);
	}
	const scriptFile = path.join(dir, "swap.sh");
	// Git Bash puts its own tools first on PATH, so prepend the fakes inside the script.
	writeFileSync(
		scriptFile,
		[
			'to_unix() { cygpath -u "$1" 2>/dev/null || echo "$1"; }',
			'export FAKE_LOG="$(to_unix "$FAKE_LOG")"',
			'export SWAP_FILE="$(to_unix "$SWAP_FILE")"',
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
			SWAP_FILE: path.join(dir, "swapfile"),
			SUDO_CMD: "",
			...env,
		},
	});
	return { ...result, calls: readFileSync(log, "utf8") };
};

// A Windows checkout may turn install.sh into CRLF.
const installScript = readFileSync(
	path.resolve(__dirname, "../../../../scripts/install.sh"),
	"utf8",
).replace(/\r\n/g, "\n");

const extractInstallSwapFunction = () => {
	const match = installScript.match(
		/\nhoistlane_setup_swap\(\) \{\n[\s\S]*?\n\}\n/,
	);
	if (!match) throw new Error("hoistlane_setup_swap not found in install.sh");
	return match[0].trim();
};

describe.skipIf(!hasBash)("setupSwap", () => {
	it("creates a 4 GB swap file with low swappiness when there is none", () => {
		const result = runSwapScript(setupSwap("4G"));

		expect(result.status).toBe(0);
		expect(result.stdout).toContain("Swap: created 4G");
		expect(result.calls).toMatch(/fallocate -l 4096M .*swapfile/);
		expect(result.calls).toMatch(/chmod 600 .*swapfile/);
		expect(result.calls).toMatch(/mkswap .*swapfile/);
		expect(result.calls).toMatch(/swapon .*swapfile/);
		expect(result.calls).toMatch(
			/tee -a \/etc\/fstab <- .*swapfile none swap sw 0 0/,
		);
		expect(result.calls).toContain(
			"tee /etc/sysctl.d/99-hoistlane.conf <- vm.swappiness=10",
		);
		expect(result.calls).toContain("sysctl -q -w vm.swappiness=10");
	});

	it("skips when the server already has swap", () => {
		const result = runSwapScript(setupSwap("4G"), {
			FAKE_ACTIVE_SWAP: "/swap.img",
		});

		expect(result.status).toBe(0);
		expect(result.stdout).toContain("Swap: already enabled, skipping.");
		expect(result.calls).toBe("");
	});

	it("skips when free disk is below the size plus 2 GB", () => {
		const result = runSwapScript(setupSwap("4G"), { FAKE_FREE_MB: "6000" });

		expect(result.status).toBe(0);
		expect(result.stdout).toContain(
			"Swap: not enough free disk (needs 6144 MB, has 6000 MB), skipping.",
		);
		expect(result.calls).not.toContain("fallocate");
	});

	it("skips without failing setup when the system refuses swap", () => {
		const result = runSwapScript(setupSwap("4G"), { FAKE_SWAPON_EXIT: "255" });

		expect(result.status).toBe(0);
		expect(result.stdout).toContain(
			"Swap: this system does not allow swap, skipping.",
		);
		expect(result.calls).not.toContain("tee");
	});

	it("skips without failing setup when the file cannot be allocated", () => {
		const result = runSwapScript(setupSwap("4G"), { FAKE_FALLOCATE_EXIT: "1" });

		expect(result.status).toBe(0);
		expect(result.stdout).toContain("could not create");
		expect(result.calls).not.toContain("mkswap");
	});

	it("skips when swapon is not installed", () => {
		const result = runSwapScript(setupSwap("4G"), {}, ["swapon"]);

		expect(result.status).toBe(0);
		expect(result.stdout).toContain("is missing, skipping.");
	});

	it("is turned off with a size of 0", () => {
		const result = runSwapScript(setupSwap("0"));

		expect(result.stdout).toContain("Swap: turned off, skipping.");
		expect(result.calls).toBe("");
	});

	it("rejects a size it cannot read", () => {
		const result = runSwapScript(setupSwap("lots"));

		expect(result.status).toBe(0);
		expect(result.stdout).toContain("invalid size 'lots'");
		expect(result.calls).toBe("");
	});

	it("honours SWAP_SIZE in install.sh", () => {
		const script = `${extractInstallSwapFunction()}\nhoistlane_setup_swap "\${SWAP_SIZE:-4G}"`;

		const result = runSwapScript(script, { SWAP_SIZE: "2G" });

		expect(result.status).toBe(0);
		expect(result.calls).toMatch(/fallocate -l 2048M /);
	});
});

describe("swap in the setup scripts", () => {
	it("uses the same swap function in install.sh and the remote setup", () => {
		expect(setupSwap("4G")).toContain(extractInstallSwapFunction());
	});

	it("install.sh defaults to 4G and calls the swap step", () => {
		expect(installScript).toContain('SWAP_SIZE="${SWAP_SIZE:-4G}"');
		expect(installScript).toContain('hoistlane_setup_swap "$SWAP_SIZE"');
	});

	it.each([false, true])(
		"adds swap to the remote setup only when the server asks for it (isBuildServer=%s)",
		(isBuildServer) => {
			expect(defaultCommand(isBuildServer)).toContain(
				"hoistlane_setup_swap 4G",
			);
			expect(
				defaultCommand(isBuildServer, { createSwap: false }),
			).not.toContain("hoistlane_setup_swap");
		},
	);
});
