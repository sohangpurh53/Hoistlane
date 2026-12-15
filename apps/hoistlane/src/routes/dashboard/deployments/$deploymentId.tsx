import { createFileRoute, Link } from "@tanstack/react-router";
import { ChevronLeft, Loader2, SquareStack } from "lucide-react";
import { getLogContext } from "~/components/dashboard/deployments/deployment-info";
import { DeploymentLogView } from "~/components/dashboard/deployments/deployment-log-view";
import { EmptyState } from "~/components/shared/empty-state";
import { Button } from "~/components/ui/button";
import { pageTitle } from "~/lib/head";
import { api } from "~/utils/api";

export const Route = createFileRoute("/dashboard/deployments/$deploymentId")({
	head: ({ matches }) => pageTitle(matches, "Deployment log"),
	component: Page,
});

function Page() {
	const { deploymentId } = Route.useParams();
	// There is no single-deployment query yet, so the org-wide list (already cached by the list page) is used.
	const { data, isLoading } = api.deployment.allCentralized.useQuery(
		undefined,
		{ refetchInterval: 5000 },
	);
	const deployment = data?.find((d) => d.deploymentId === deploymentId);

	return (
		<div className="flex min-h-[calc(100dvh-6rem)] min-w-0 flex-col gap-4">
			<Link
				to="/dashboard/deployments"
				className="-ml-1 flex min-h-10 w-fit items-center gap-1 rounded-md px-1 text-sm text-muted-foreground outline-none hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring"
			>
				<ChevronLeft aria-hidden className="size-4" />
				Deployments
			</Link>
			{isLoading ? (
				<div className="flex flex-1 items-center justify-center gap-2 text-muted-foreground">
					<Loader2 className="size-4 animate-spin" aria-hidden />
					Loading deployment…
				</div>
			) : deployment ? (
				<DeploymentLogView
					deployment={deployment}
					context={getLogContext(deployment)}
					className="flex-1"
				/>
			) : (
				<EmptyState
					icon={SquareStack}
					title="Deployment not found"
					description="It may have been deleted, or it belongs to a schedule or backup. Open it from its service instead."
					action={
						<Button variant="outline" asChild>
							<Link to="/dashboard/deployments">All deployments</Link>
						</Button>
					}
				/>
			)}
		</div>
	);
}
