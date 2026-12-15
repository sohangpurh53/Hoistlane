import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

const installScript = readFileSync(
	path.resolve(__dirname, "../../../../scripts/install.sh"),
	"utf8",
).replace(/\r\n/g, "\n");

const postgresServiceCreate = () => {
	const match = installScript.match(
		/docker service create --name hoistlane-postgres[\s\S]*?\n\n/,
	);
	if (!match) throw new Error("hoistlane-postgres service not found");
	return match[0].replace(/\\\n\s*/g, "");
};

describe("install.sh PostgreSQL tuning", () => {
	it("starts hoistlane-postgres with small-server settings", () => {
		const command = postgresServiceCreate();

		expect(command).toContain(
			"postgres:16 postgres -c shared_buffers=64MB -c max_connections=60 -c work_mem=4MB -c maintenance_work_mem=32MB -c effective_cache_size=256MB",
		);
	});

	it("keeps the postgres:16 image", () => {
		expect(postgresServiceCreate()).not.toMatch(/postgres:16-alpine/);
	});

	it("leaves room for Hoistlane's two connection pools", () => {
		const maxConnections = Number(
			postgresServiceCreate().match(/max_connections=(\d+)/)?.[1],
		);
		// postgres.js opens up to 10 connections per pool; plus the migration client.
		expect(maxConnections).toBeGreaterThanOrEqual(2 * 10 + 1 + 3);
	});

	it("only applies to new installs", () => {
		expect(installScript).toMatch(
			/docker service inspect hoistlane-postgres >\/dev\/null 2>&1 \|\|\n\tdocker service create --name hoistlane-postgres/,
		);
	});
});
