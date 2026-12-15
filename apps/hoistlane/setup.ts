import { exit } from "node:process";
import { setupDirectories } from "@hoistlane/server/setup/config-paths";
import { initializePostgres } from "@hoistlane/server/setup/postgres-setup";
import {
	initializeNetwork,
	initializeSwarm,
} from "@hoistlane/server/setup/setup";
import {
	createDefaultMiddlewares,
	createDefaultServerTraefikConfig,
	createDefaultTraefikConfig,
	initializeStandaloneTraefik,
} from "@hoistlane/server/setup/traefik-setup";

(async () => {
	try {
		setupDirectories();
		createDefaultMiddlewares();
		await initializeSwarm();
		await initializeNetwork();
		createDefaultTraefikConfig();
		createDefaultServerTraefikConfig();
		await initializeStandaloneTraefik();
		await initializePostgres();
		console.log("Hoistlane setup completed");
		exit(0);
	} catch (e) {
		console.error("Error in hoistlane setup", e);
	}
})();
