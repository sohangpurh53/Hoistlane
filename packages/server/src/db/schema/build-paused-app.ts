import { integer, pgTable, text } from "drizzle-orm/pg-core";
import { applications } from "./application";

// Kept in the database so apps paused for a build come back even if Hoistlane restarts mid-build.
export const buildPausedApps = pgTable("build_paused_app", {
	applicationId: text("applicationId")
		.notNull()
		.primaryKey()
		.references(() => applications.applicationId, { onDelete: "cascade" }),
	appName: text("appName").notNull(),
	serverId: text("serverId"),
	deploymentId: text("deploymentId").notNull(),
	previousReplicas: integer("previousReplicas").notNull(),
	pausedAt: text("pausedAt")
		.notNull()
		.$defaultFn(() => new Date().toISOString()),
});

export type BuildPausedApp = typeof buildPausedApps.$inferSelect;
