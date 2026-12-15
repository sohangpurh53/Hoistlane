import { toast } from "sonner";
import { Badge } from "~/components/ui/badge";
import {
	Card,
	CardContent,
	CardDescription,
	CardHeader,
	CardTitle,
} from "~/components/ui/card";
import { Switch } from "~/components/ui/switch";
import { api } from "~/utils/api";
import { ShowProviderFormCompose } from "./generic/show";

interface Props {
	composeId: string;
}

export const ShowGeneralCompose = ({ composeId }: Props) => {
	const { data: permissions } = api.user.getPermissions.useQuery();
	const { data, refetch } = api.compose.one.useQuery(
		{ composeId },
		{ enabled: !!composeId },
	);
	const { mutateAsync: update } = api.compose.update.useMutation();

	return (
		<>
			{permissions?.service.create && (
				<Card className="bg-background">
					<CardHeader>
						<div className="flex flex-row flex-wrap justify-between gap-2">
							<CardTitle className="text-xl">Build options</CardTitle>
							<Badge variant="secondary">
								{data?.composeType === "docker-compose" ? "Compose" : "Stack"}
							</Badge>
						</div>
						<CardDescription>
							Deploy, rebuild, start and stop are at the top of the page.
						</CardDescription>
					</CardHeader>
					<CardContent>
						<div className="flex flex-row items-center justify-between gap-4 rounded-md border px-4 py-3 md:max-w-md">
							<span className="flex flex-col gap-0.5">
								<span className="text-sm font-medium">Autodeploy</span>
								<span className="text-xs text-muted-foreground">
									Deploy automatically when the source changes.
								</span>
							</span>
							<Switch
								aria-label="Autodeploy"
								checked={data?.autoDeploy || false}
								onCheckedChange={async (enabled) => {
									await update({ composeId, autoDeploy: enabled })
										.then(async () => {
											toast.success("Autodeploy updated");
											await refetch();
										})
										.catch(() => {
											toast.error("Error updating autodeploy");
										});
								}}
							/>
						</div>
					</CardContent>
				</Card>
			)}
			<ShowProviderFormCompose composeId={composeId} />
		</>
	);
};
