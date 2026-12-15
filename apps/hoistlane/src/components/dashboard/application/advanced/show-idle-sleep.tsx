import { Moon } from "lucide-react";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { DialogAction } from "~/components/shared/dialog-action";
import { Badge } from "~/components/ui/badge";
import { Button } from "~/components/ui/button";
import {
	Card,
	CardContent,
	CardDescription,
	CardHeader,
	CardTitle,
} from "~/components/ui/card";
import { Input } from "~/components/ui/input";
import { Label } from "~/components/ui/label";
import { api } from "~/utils/api";

interface Props {
	applicationId: string;
}

export const ShowIdleSleep = ({ applicationId }: Props) => {
	const { data, refetch } = api.application.one.useQuery(
		{ applicationId },
		{ enabled: !!applicationId },
	);
	const { data: auth } = api.user.get.useQuery();
	const isAdmin = auth?.role === "owner" || auth?.role === "admin";
	const [applying, setApplying] = useState(false);
	const { data: status, refetch: refetchStatus } =
		api.settings.idleSleepStatus.useQuery(undefined, {
			enabled: isAdmin,
			refetchInterval: applying ? 3000 : false,
		});
	const [minutes, setMinutes] = useState("");

	const { mutateAsync: save, isPending } =
		api.application.updateIdleSleep.useMutation();
	const { mutateAsync: apply } = api.settings.applyIdleSleep.useMutation();

	useEffect(() => {
		setMinutes(data?.idleSleepMinutes ? String(data.idleSleepMinutes) : "");
	}, [data?.idleSleepMinutes]);

	if (!data) {
		return null;
	}

	const onSave = async () => {
		const value = minutes.trim() ? Number.parseInt(minutes, 10) : null;
		await save({ applicationId, idleSleepMinutes: value })
			.then(async () => {
				toast.success(value ? `Sleeps after ${value} min idle` : "Sleep off");
				await refetch();
			})
			.catch((err) => toast.error(err.message));
	};

	const onApply = async (enabled: boolean) => {
		await apply({ enabled })
			.then(() => {
				setApplying(true);
				toast.success("Restarting Traefik. HTTPS pauses for a few seconds.");
				setTimeout(() => {
					setApplying(false);
					void refetchStatus();
				}, 60_000);
			})
			.catch((err) => toast.error(err.message));
	};

	return (
		<Card className="bg-background">
			<CardHeader>
				<div className="flex flex-row items-center gap-2">
					<Moon className="size-6 text-muted-foreground" />
					<div>
						<CardTitle className="text-xl flex items-center gap-2">
							Sleep When Idle
							<Badge variant="outline">Experimental</Badge>
						</CardTitle>
						<CardDescription>
							Stops the app after a period without visits and starts it on the
							next visit, which then takes a few seconds. Good for preview and
							test apps.
						</CardDescription>
					</div>
				</div>
			</CardHeader>
			<CardContent className="flex flex-col gap-4">
				<div className="flex flex-col gap-2">
					<Label htmlFor="idle-sleep-minutes">
						Minutes without visits before sleeping
					</Label>
					<div className="flex gap-2">
						<Input
							id="idle-sleep-minutes"
							type="number"
							min={1}
							max={1440}
							className="max-w-40"
							placeholder="Off"
							value={minutes}
							onChange={(e) => setMinutes(e.target.value)}
						/>
						<Button isLoading={isPending} onClick={onSave}>
							Save
						</Button>
					</div>
					<p className="text-sm text-muted-foreground">
						Leave empty to keep the app always on. Only apps on the Hoistlane
						server, reached through their domains, can sleep. Preview
						deployments of this app sleep too.
					</p>
				</div>
				{isAdmin && status && (
					<div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border p-3">
						<div className="text-sm">
							Server:{" "}
							{status.enabled ? (
								<Badge>
									{status.sablierRunning ? "On" : "On, helper stopped"}
								</Badge>
							) : (
								<Badge variant="secondary">Off</Badge>
							)}
							<p className="text-muted-foreground mt-1">
								Needs the Sablier helper and its Traefik plugin, which Traefik
								downloads from the internet on start.
							</p>
						</div>
						<DialogAction
							title={
								status.enabled ? "Turn off idle sleep" : "Turn on idle sleep"
							}
							description="Traefik is recreated, so HTTPS is unavailable for a few seconds."
							type="default"
							onClick={() => onApply(!status.enabled)}
						>
							<Button variant="secondary" isLoading={applying}>
								{status.enabled ? "Turn off" : "Turn on and restart Traefik"}
							</Button>
						</DialogAction>
					</div>
				)}
			</CardContent>
		</Card>
	);
};
