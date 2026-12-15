import { createFileRoute, redirect } from "@tanstack/react-router";
import { ShowExternalRedisCredentials } from "~/components/dashboard/redis/general/show-external-redis-credentials";
import { ShowInternalRedisCredentials } from "~/components/dashboard/redis/general/show-internal-redis-credentials";
import { UpdateRedis } from "~/components/dashboard/redis/update-redis";
import { DatabaseServicePage } from "~/components/dashboard/service/database-service-page";
import { RedisIcon } from "~/components/icons/data-tools-icons";
import { pageTitle } from "~/lib/head";
import { serviceSearch } from "~/lib/service-tabs";
import { api } from "~/utils/api";

export const Route = createFileRoute(
	"/dashboard/project/$projectId/environment/$environmentId/services/redis/$redisId",
)({
	validateSearch: serviceSearch("redis"),
	loader: async ({ context, params }) => {
		const redis = await context.trpc.redis.one
			.fetch({ redisId: params.redisId })
			.catch(() => null);
		if (!redis) {
			throw redirect({ to: "/dashboard/home" });
		}
		await context.trpc.settings.isCloud.prefetch();
		return {
			name: redis.name,
			projectName: redis.environment?.project?.name,
		};
	},
	head: ({ matches, loaderData }) =>
		pageTitle(
			matches,
			`Database: ${loaderData?.name} - ${loaderData?.projectName}`,
		),
	component: Redis,
});

function Redis() {
	const { redisId } = Route.useParams();
	const search = Route.useSearch();
	const { data } = api.redis.one.useQuery({ redisId });

	return (
		<DatabaseServicePage
			kind="redis"
			id={redisId}
			data={data}
			search={search}
			icon={<RedisIcon className="size-6 text-muted-foreground" />}
			editButton={<UpdateRedis redisId={redisId} />}
			credentials={
				<>
					<ShowInternalRedisCredentials redisId={redisId} />
					<ShowExternalRedisCredentials redisId={redisId} />
				</>
			}
		/>
	);
}
