import { createFileRoute, redirect } from "@tanstack/react-router";
import { ShowExternalMysqlCredentials } from "~/components/dashboard/mysql/general/show-external-mysql-credentials";
import { ShowInternalMysqlCredentials } from "~/components/dashboard/mysql/general/show-internal-mysql-credentials";
import { UpdateMysql } from "~/components/dashboard/mysql/update-mysql";
import { DatabaseServicePage } from "~/components/dashboard/service/database-service-page";
import { MysqlIcon } from "~/components/icons/data-tools-icons";
import { pageTitle } from "~/lib/head";
import { serviceSearch } from "~/lib/service-tabs";
import { api } from "~/utils/api";

export const Route = createFileRoute(
	"/dashboard/project/$projectId/environment/$environmentId/services/mysql/$mysqlId",
)({
	validateSearch: serviceSearch("mysql"),
	loader: async ({ context, params }) => {
		const mysql = await context.trpc.mysql.one
			.fetch({ mysqlId: params.mysqlId })
			.catch(() => null);
		if (!mysql) {
			throw redirect({ to: "/dashboard/home" });
		}
		await context.trpc.settings.isCloud.prefetch();
		return {
			name: mysql.name,
			projectName: mysql.environment?.project?.name,
		};
	},
	head: ({ matches, loaderData }) =>
		pageTitle(
			matches,
			`Database: ${loaderData?.name} - ${loaderData?.projectName}`,
		),
	component: MySql,
});

function MySql() {
	const { mysqlId } = Route.useParams();
	const search = Route.useSearch();
	const { data } = api.mysql.one.useQuery({ mysqlId });

	return (
		<DatabaseServicePage
			kind="mysql"
			id={mysqlId}
			data={data}
			search={search}
			icon={<MysqlIcon className="size-6 text-muted-foreground" />}
			editButton={<UpdateMysql mysqlId={mysqlId} />}
			credentials={
				<>
					<ShowInternalMysqlCredentials mysqlId={mysqlId} />
					<ShowExternalMysqlCredentials mysqlId={mysqlId} />
				</>
			}
		/>
	);
}
