import { createFileRoute, redirect } from "@tanstack/react-router";
import { ShowExternalPostgresCredentials } from "~/components/dashboard/postgres/general/show-external-postgres-credentials";
import { ShowInternalPostgresCredentials } from "~/components/dashboard/postgres/general/show-internal-postgres-credentials";
import { UpdatePostgres } from "~/components/dashboard/postgres/update-postgres";
import { DatabaseServicePage } from "~/components/dashboard/service/database-service-page";
import { PostgresqlIcon } from "~/components/icons/data-tools-icons";
import { pageTitle } from "~/lib/head";
import { serviceSearch } from "~/lib/service-tabs";
import { api } from "~/utils/api";

export const Route = createFileRoute(
	"/dashboard/project/$projectId/environment/$environmentId/services/postgres/$postgresId",
)({
	validateSearch: serviceSearch("postgres"),
	loader: async ({ context, params }) => {
		const postgres = await context.trpc.postgres.one
			.fetch({ postgresId: params.postgresId })
			.catch(() => null);
		if (!postgres) {
			throw redirect({ to: "/dashboard/home" });
		}
		await context.trpc.settings.isCloud.prefetch();
		return {
			name: postgres.name,
			projectName: postgres.environment?.project?.name,
		};
	},
	head: ({ matches, loaderData }) =>
		pageTitle(
			matches,
			`Database: ${loaderData?.name} - ${loaderData?.projectName}`,
		),
	component: Postgresql,
});

function Postgresql() {
	const { postgresId } = Route.useParams();
	const search = Route.useSearch();
	const { data } = api.postgres.one.useQuery({ postgresId });

	return (
		<DatabaseServicePage
			kind="postgres"
			id={postgresId}
			data={data}
			search={search}
			icon={<PostgresqlIcon className="size-6 text-muted-foreground" />}
			editButton={<UpdatePostgres postgresId={postgresId} />}
			credentials={
				<>
					<ShowInternalPostgresCredentials postgresId={postgresId} />
					<ShowExternalPostgresCredentials postgresId={postgresId} />
				</>
			}
		/>
	);
}
