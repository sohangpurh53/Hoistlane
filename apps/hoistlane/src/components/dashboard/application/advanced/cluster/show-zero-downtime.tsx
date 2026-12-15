import { toast } from "sonner";
import { AlertBlock } from "~/components/shared/alert-block";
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

export const ZERO_DOWNTIME_HELP =
	"Turn off for apps that can't run two copies at once (e.g. SQLite on a volume).";

export const ShowZeroDowntime = ({ applicationId }: Props) => {
	const { data, refetch } = api.application.one.useQuery(
		{ applicationId },
		{ enabled: !!applicationId },
	);
	const { mutateAsync, isPending } = api.application.update.useMutation();

	const enabled = data?.zeroDowntime ?? true;
	const hasStorageMount = !!data?.mounts.some(
		(mount) => mount.type === "volume" || mount.type === "bind",
	);
	const customConfig = !!(data?.updateConfigSwarm || data?.rollbackConfigSwarm);

	const onChange = async (checked: boolean) => {
		await mutateAsync({ applicationId, zeroDowntime: checked })
			.then(async () => {
				toast.success(
					checked
						? "Zero-downtime deploys on. Applies from the next deploy."
						: "Zero-downtime deploys off. Applies from the next deploy.",
				);
				await refetch();
			})
			.catch((error) => {
				toast.error(error.message);
			});
	};

	return (
		<Card className="bg-background">
			<CardHeader>
				<CardTitle className="text-xl">Zero-downtime deploys</CardTitle>
				<CardDescription>
					Start the new version first and stop the old one only when the new one
					is running. If the new version fails its health check, Docker Swarm
					rolls back to the previous version.
				</CardDescription>
			</CardHeader>
			<CardContent className="flex flex-col gap-4">
				<div className="flex items-start justify-between gap-4 rounded-lg border p-3">
					<div className="flex flex-col gap-1">
						<Label htmlFor="zero-downtime">Zero-downtime deploys</Label>
						<span className="text-sm text-muted-foreground">
							{ZERO_DOWNTIME_HELP} When off, the old version stops before the
							new one starts and there is no automatic rollback.
						</span>
					</div>
					<Switch
						id="zero-downtime"
						checked={enabled}
						disabled={!data || isPending}
						onCheckedChange={onChange}
					/>
				</div>
				{enabled && hasStorageMount && (
					<AlertBlock type="warning">
						This app uses a volume or bind mount. During a deploy both versions
						use it at the same time. {ZERO_DOWNTIME_HELP}
					</AlertBlock>
				)}
				{customConfig && (
					<AlertBlock type="info">
						Your own Update Config or Rollback Config in Swarm Settings is used
						instead of this switch for the settings it defines.
					</AlertBlock>
				)}
			</CardContent>
		</Card>
	);
};
