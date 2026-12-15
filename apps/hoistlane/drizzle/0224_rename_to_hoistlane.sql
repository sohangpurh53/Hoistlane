ALTER TABLE "application" RENAME COLUMN "detachDeployGateNetwork" TO "detachHoistlaneNetwork";--> statement-breakpoint
ALTER TABLE "libsql" RENAME COLUMN "detachDeployGateNetwork" TO "detachHoistlaneNetwork";--> statement-breakpoint
ALTER TABLE "mariadb" RENAME COLUMN "detachDeployGateNetwork" TO "detachHoistlaneNetwork";--> statement-breakpoint
ALTER TABLE "mongo" RENAME COLUMN "detachDeployGateNetwork" TO "detachHoistlaneNetwork";--> statement-breakpoint
ALTER TABLE "mysql" RENAME COLUMN "detachDeployGateNetwork" TO "detachHoistlaneNetwork";--> statement-breakpoint
ALTER TABLE "postgres" RENAME COLUMN "detachDeployGateNetwork" TO "detachHoistlaneNetwork";--> statement-breakpoint
ALTER TABLE "redis" RENAME COLUMN "detachDeployGateNetwork" TO "detachHoistlaneNetwork";--> statement-breakpoint
ALTER TABLE "notification" RENAME COLUMN "deploygateRestart" TO "hoistlaneRestart";--> statement-breakpoint
ALTER TABLE "notification" RENAME COLUMN "deploygateBackup" TO "hoistlaneBackup";--> statement-breakpoint
ALTER TYPE "public"."scheduleType" RENAME VALUE 'deploygate-server' TO 'hoistlane-server';--> statement-breakpoint
ALTER TABLE "webServerSettings" ALTER COLUMN "metricsConfig" SET DEFAULT '{"server":{"type":"Hoistlane","refreshRate":60,"port":4500,"token":"","retentionDays":2,"cronJob":"","urlCallback":"","thresholds":{"cpu":0,"memory":0}},"containers":{"refreshRate":60,"services":{"include":[],"exclude":[]}}}'::jsonb;--> statement-breakpoint
UPDATE "webServerSettings" SET "metricsConfig" = jsonb_set("metricsConfig", '{server,type}', '"Hoistlane"') WHERE "metricsConfig"->'server'->>'type' = 'DeployGate';--> statement-breakpoint
UPDATE "server" SET "metricsConfig" = jsonb_set("metricsConfig", '{server,type}', '"Hoistlane"') WHERE "metricsConfig"->'server'->>'type' = 'DeployGate';--> statement-breakpoint
UPDATE "compose" SET "serviceNetworks" = (
	SELECT jsonb_agg(
		(elem - 'detachDeployGateNetwork' - 'attachDeployGateNetwork')
			|| jsonb_strip_nulls(jsonb_build_object(
				'detachHoistlaneNetwork', elem->'detachDeployGateNetwork',
				'attachHoistlaneNetwork', elem->'attachDeployGateNetwork'
			))
		ORDER BY ord
	)
	FROM jsonb_array_elements("serviceNetworks") WITH ORDINALITY AS t(elem, ord)
) WHERE jsonb_typeof("serviceNetworks") = 'array' AND "serviceNetworks"::text LIKE '%DeployGateNetwork%';
