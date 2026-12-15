import { createFileRoute, redirect } from "@tanstack/react-router";
import { ShowExternalMariadbCredentials } from "~/components/dashboard/mariadb/general/show-external-mariadb-credentials";
import { ShowInternalMariadbCredentials } from "~/components/dashboard/mariadb/general/show-internal-mariadb-credentials";
import { UpdateMariadb } from "~/components/dashboard/mariadb/update-mariadb";
import { DatabaseServicePage } from "~/components/dashboard/service/database-service-page";
import { MariadbIcon } from "~/components/icons/data-tools-icons";
import { pageTitle } from "~/lib/head";
import { serviceSearch } from "~/lib/service-tabs";
import { api } from "~/utils/api";

export const Route = createFileRoute(
	"/dashboard/project/$projectId/environment/$environmentId/services/mariadb/$mariadbId",
)({
	validateSearch: serviceSearch("mariadb"),
	loader: async ({ context, params }) => {
		const mariadb = await context.trpc.mariadb.one
			.fetch({ mariadbId: params.mariadbId })
			.catch(() => null);
		if (!mariadb) {
			throw redirect({ to: "/dashboard/home" });
		}
		await context.trpc.settings.isCloud.prefetch();
		return {
			name: mariadb.name,
			projectName: mariadb.environment?.project?.name,
		};
	},
	head: ({ matches, loaderData }) =>
		pageTitle(
			matches,
			`Database: ${loaderData?.name} - ${loaderData?.projectName}`,
		),
	component: Mariadb,
});

function Mariadb() {
	const { mariadbId } = Route.useParams();
	const search = Route.useSearch();
	const { data } = api.mariadb.one.useQuery({ mariadbId });

	return (
		<DatabaseServicePage
			kind="mariadb"
			id={mariadbId}
			data={data}
			search={search}
			icon={<MariadbIcon className="size-6 text-muted-foreground" />}
			editButton={<UpdateMariadb mariadbId={mariadbId} />}
			credentials={
				<>
					<ShowInternalMariadbCredentials mariadbId={mariadbId} />
					<ShowExternalMariadbCredentials mariadbId={mariadbId} />
				</>
			}
		/>
	);
}
