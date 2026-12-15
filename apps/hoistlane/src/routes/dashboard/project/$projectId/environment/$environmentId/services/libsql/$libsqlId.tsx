import { createFileRoute, redirect } from "@tanstack/react-router";
import { ShowExternalLibsqlCredentials } from "~/components/dashboard/libsql/general/show-external-libsql-credentials";
import { ShowInternalLibsqlCredentials } from "~/components/dashboard/libsql/general/show-internal-libsql-credentials";
import { UpdateLibsql } from "~/components/dashboard/libsql/update-libsql";
import { DatabaseServicePage } from "~/components/dashboard/service/database-service-page";
import { LibsqlIcon } from "~/components/icons/data-tools-icons";
import { pageTitle } from "~/lib/head";
import { serviceSearch } from "~/lib/service-tabs";
import { api } from "~/utils/api";

export const Route = createFileRoute(
	"/dashboard/project/$projectId/environment/$environmentId/services/libsql/$libsqlId",
)({
	validateSearch: serviceSearch("libsql"),
	loader: async ({ context, params }) => {
		const libsql = await context.trpc.libsql.one
			.fetch({ libsqlId: params.libsqlId })
			.catch(() => null);
		if (!libsql) {
			throw redirect({ to: "/dashboard/home" });
		}
		await context.trpc.settings.isCloud.prefetch();
		return {
			name: libsql.name,
			projectName: libsql.environment?.project?.name,
		};
	},
	head: ({ matches, loaderData }) =>
		pageTitle(
			matches,
			`Database: ${loaderData?.name} - ${loaderData?.projectName}`,
		),
	component: Libsql,
});

function Libsql() {
	const { libsqlId } = Route.useParams();
	const search = Route.useSearch();
	const { data } = api.libsql.one.useQuery({ libsqlId });

	return (
		<DatabaseServicePage
			kind="libsql"
			id={libsqlId}
			data={data}
			search={search}
			icon={<LibsqlIcon className="size-6 text-muted-foreground" />}
			editButton={<UpdateLibsql libsqlId={libsqlId} />}
			credentials={
				<>
					<ShowInternalLibsqlCredentials libsqlId={libsqlId} />
					<ShowExternalLibsqlCredentials libsqlId={libsqlId} />
				</>
			}
		/>
	);
}
