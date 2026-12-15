import { createFileRoute, redirect } from "@tanstack/react-router";
import { ShowExternalMongoCredentials } from "~/components/dashboard/mongo/general/show-external-mongo-credentials";
import { ShowInternalMongoCredentials } from "~/components/dashboard/mongo/general/show-internal-mongo-credentials";
import { UpdateMongo } from "~/components/dashboard/mongo/update-mongo";
import { DatabaseServicePage } from "~/components/dashboard/service/database-service-page";
import { MongodbIcon } from "~/components/icons/data-tools-icons";
import { pageTitle } from "~/lib/head";
import { serviceSearch } from "~/lib/service-tabs";
import { api } from "~/utils/api";

export const Route = createFileRoute(
	"/dashboard/project/$projectId/environment/$environmentId/services/mongo/$mongoId",
)({
	validateSearch: serviceSearch("mongo"),
	loader: async ({ context, params }) => {
		const mongo = await context.trpc.mongo.one
			.fetch({ mongoId: params.mongoId })
			.catch(() => null);
		if (!mongo) {
			throw redirect({ to: "/dashboard/home" });
		}
		await context.trpc.settings.isCloud.prefetch();
		return {
			name: mongo.name,
			projectName: mongo.environment?.project?.name,
		};
	},
	head: ({ matches, loaderData }) =>
		pageTitle(
			matches,
			`Database: ${loaderData?.name} - ${loaderData?.projectName}`,
		),
	component: Mongo,
});

function Mongo() {
	const { mongoId } = Route.useParams();
	const search = Route.useSearch();
	const { data } = api.mongo.one.useQuery({ mongoId });

	return (
		<DatabaseServicePage
			kind="mongo"
			id={mongoId}
			data={data}
			search={search}
			icon={<MongodbIcon className="size-6 text-muted-foreground" />}
			editButton={<UpdateMongo mongoId={mongoId} />}
			credentials={
				<>
					<ShowInternalMongoCredentials mongoId={mongoId} />
					<ShowExternalMongoCredentials mongoId={mongoId} />
				</>
			}
		/>
	);
}
