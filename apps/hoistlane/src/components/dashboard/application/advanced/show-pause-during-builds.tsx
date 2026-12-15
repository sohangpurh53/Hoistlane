import { PauseCircle } from "lucide-react";
import { toast } from "sonner";
import {
	Card,
	CardContent,
	CardDescription,
	CardHeader,
	CardTitle,
} from "~/components/ui/card";
import { Label } from "~/components/ui/label";
import { Switch } from "~/components/ui/switch";
import { api } from "~/utils/api";

interface Props {
	applicationId: string;
}

export const ShowPauseDuringBuilds = ({ applicationId }: Props) => {
	const { data, refetch } = api.application.one.useQuery(
		{ applicationId },
		{ enabled: !!applicationId },
	);
	const { mutateAsync, isPending } = api.application.update.useMutation();

	if (!data) {
		return null;
	}

	const onChange = async (pauseDuringBuilds: boolean) => {
		await mutateAsync({ applicationId, pauseDuringBuilds })
			.then(async () => {
				toast.success(
					pauseDuringBuilds
						? "This app can be paused during builds"
						: "This app keeps running during builds",
				);
				await refetch();
			})
			.catch(() => toast.error("Error updating the setting"));
	};

	return (
		<Card className="bg-background">
			<CardHeader>
				<div className="flex flex-row items-center gap-2">
					<PauseCircle className="size-6 text-muted-foreground" />
					<div>
						<CardTitle className="text-xl">Pause During Builds</CardTitle>
						<CardDescription>
							For preview or test apps that can be offline for a few minutes.
						</CardDescription>
					</div>
				</div>
			</CardHeader>
			<CardContent>
				<div className="flex flex-row items-center justify-between gap-4 rounded-lg border p-3">
					<div className="space-y-1">
						<Label htmlFor="pause-during-builds">Can pause during builds</Label>
						<p className="text-sm text-muted-foreground">
							When a build on this app's server is waiting for free RAM,
							Hoistlane scales this app to 0 and starts it again when the build
							ends (success, failure or cancel), or when Hoistlane restarts.
							Databases and compose services are never paused.
						</p>
					</div>
					<Switch
						id="pause-during-builds"
						checked={data.pauseDuringBuilds}
						disabled={isPending}
						onCheckedChange={onChange}
					/>
				</div>
			</CardContent>
		</Card>
	);
};
