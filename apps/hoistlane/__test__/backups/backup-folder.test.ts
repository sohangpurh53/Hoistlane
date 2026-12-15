import { getBackupFolder } from "@hoistlane/server/utils/backups/utils";
import { describe, expect, it } from "vitest";

const pg = {
	prefix: "/",
	appName: "backup-a",
	postgres: { appName: "pg-app" },
};

describe("getBackupFolder", () => {
	it("keeps a folder per service under the default prefix", () => {
		expect(getBackupFolder(pg as never)).toBe("pg-app/");
	});

	it("puts the service folder inside a custom prefix", () => {
		expect(
			getBackupFolder({ ...pg, prefix: "/hoistlane/server1/" } as never),
		).toBe("hoistlane/server1/pg-app/");
	});

	it("uses the compose service and the web-server backup folders", () => {
		expect(
			getBackupFolder({
				...pg,
				prefix: "hoistlane",
				postgres: null,
				compose: { appName: "cmp" },
				serviceName: "db",
			} as never),
		).toBe("hoistlane/cmp_db/");
		expect(
			getBackupFolder({ prefix: "hoistlane", appName: "backup-web" } as never),
		).toBe("hoistlane/backup-web/");
	});
});
