import type { LinkProps } from "@tanstack/react-router";
import {
	Sheet,
	SheetContent,
	SheetDescription,
	SheetHeader,
	SheetTitle,
} from "~/components/ui/sheet";
import {
	type DeploymentLogContext,
	type DeploymentLogData,
	DeploymentLogView,
} from "./deployment-log-view";

interface Props {
	deployment: DeploymentLogData | null;
	context: DeploymentLogContext;
	onClose: () => void;
	fullPageLink?: LinkProps;
}

/** Side panel version of the deployment log; full screen on phones. */
export function DeploymentLogSheet({
	deployment,
	context,
	onClose,
	fullPageLink,
}: Props) {
	return (
		<Sheet open={!!deployment} onOpenChange={(open) => !open && onClose()}>
			<SheetContent className="w-full gap-0 p-0 sm:max-w-3xl! lg:max-w-4xl!">
				<SheetHeader className="border-b pr-12">
					<SheetTitle>Deployment log</SheetTitle>
					<SheetDescription className="sr-only">
						Build output and status of this deployment.
					</SheetDescription>
				</SheetHeader>
				{deployment && (
					<DeploymentLogView
						key={deployment.deploymentId}
						deployment={deployment}
						context={context}
						fullPageLink={fullPageLink}
						className="flex-1 p-4"
					/>
				)}
			</SheetContent>
		</Sheet>
	);
}
