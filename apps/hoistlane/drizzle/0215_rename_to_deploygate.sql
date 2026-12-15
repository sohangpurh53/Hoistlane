ALTER TABLE "application" RENAME COLUMN "detachDokployNetwork" TO "detachDeployGateNetwork";--> statement-breakpoint
ALTER TABLE "libsql" RENAME COLUMN "detachDokployNetwork" TO "detachDeployGateNetwork";--> statement-breakpoint
ALTER TABLE "mariadb" RENAME COLUMN "detachDokployNetwork" TO "detachDeployGateNetwork";--> statement-breakpoint
ALTER TABLE "mongo" RENAME COLUMN "detachDokployNetwork" TO "detachDeployGateNetwork";--> statement-breakpoint
ALTER TABLE "mysql" RENAME COLUMN "detachDokployNetwork" TO "detachDeployGateNetwork";--> statement-breakpoint
ALTER TABLE "postgres" RENAME COLUMN "detachDokployNetwork" TO "detachDeployGateNetwork";--> statement-breakpoint
ALTER TABLE "redis" RENAME COLUMN "detachDokployNetwork" TO "detachDeployGateNetwork";--> statement-breakpoint
ALTER TABLE "notification" RENAME COLUMN "dokployRestart" TO "deploygateRestart";--> statement-breakpoint
ALTER TABLE "notification" RENAME COLUMN "dokployBackup" TO "deploygateBackup";--> statement-breakpoint
ALTER TYPE "public"."scheduleType" RENAME VALUE 'dokploy-server' TO 'deploygate-server';--> statement-breakpoint
ALTER TABLE "webServerSettings" ALTER COLUMN "metricsConfig" SET DEFAULT '{"server":{"type":"DeployGate","refreshRate":60,"port":4500,"token":"","retentionDays":2,"cronJob":"","urlCallback":"","thresholds":{"cpu":0,"memory":0}},"containers":{"refreshRate":60,"services":{"include":[],"exclude":[]}}}'::jsonb;--> statement-breakpoint
UPDATE "webServerSettings" SET "metricsConfig" = jsonb_set("metricsConfig", '{server,type}', '"DeployGate"') WHERE "metricsConfig"->'server'->>'type' = 'Dokploy';--> statement-breakpoint
UPDATE "server" SET "metricsConfig" = jsonb_set("metricsConfig", '{server,type}', '"DeployGate"') WHERE "metricsConfig"->'server'->>'type' = 'Dokploy';--> statement-breakpoint
UPDATE "compose" SET "serviceNetworks" = (
	SELECT jsonb_agg(
		(elem - 'detachDokployNetwork' - 'attachDokployNetwork')
			|| jsonb_strip_nulls(jsonb_build_object(
				'detachDeployGateNetwork', elem->'detachDokployNetwork',
				'attachDeployGateNetwork', elem->'attachDokployNetwork'
			))
		ORDER BY ord
	)
	FROM jsonb_array_elements("serviceNetworks") WITH ORDINALITY AS t(elem, ord)
) WHERE jsonb_typeof("serviceNetworks") = 'array' AND "serviceNetworks"::text LIKE '%DokployNetwork%';
