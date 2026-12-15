import { useEffect, useId, useState } from "react";
import { toast } from "sonner";
import { Button } from "~/components/ui/button";
import { Input } from "~/components/ui/input";
import { api } from "~/utils/api";

const MAX_REQUIRED_GB = 1024;
const MAX_WAIT_MINUTES = 24 * 60;

interface Props {
	/** Remote server to configure; omitted for the local Hoistlane server. */
	serverId?: string;
	label?: string;
}

const toGbText = (mb: number) => String(Number((mb / 1024).toFixed(2)));
const toMinutesText = (seconds: number) =>
	String(Number((seconds / 60).toFixed(2)));

/**
 * Free RAM a build waits for before it starts, and how long it may wait,
 * for a remote server (`serverId`) or the local Hoistlane server.
 */
export const BuildMemory = ({ serverId, label }: Props) => {
	const { data: isCloud } = api.settings.isCloud.useQuery();
	const requiredId = useId();
	const waitId = useId();

	const serverQuery = api.server.one.useQuery(
		{ serverId: serverId ?? "" },
		{ enabled: !!serverId },
	);
	const webServerQuery = api.settings.getWebServerSettings.useQuery(undefined, {
		enabled: !serverId,
	});

	const current = serverId ? serverQuery.data : webServerQuery.data;
	const refetch = serverId ? serverQuery.refetch : webServerQuery.refetch;

	const updateServer = api.server.updateBuildMemory.useMutation();
	const updateWebServer = api.settings.updateBuildMemory.useMutation();
	const isPending = serverId
		? updateServer.isPending
		: updateWebServer.isPending;

	const [requiredGb, setRequiredGb] = useState("1.5");
	const [waitMinutes, setWaitMinutes] = useState("15");

	const currentRequiredMb = current?.buildMemoryRequiredMb;
	const currentWaitSec = current?.buildWaitTimeoutSec;

	useEffect(() => {
		if (currentRequiredMb !== undefined) {
			setRequiredGb(toGbText(currentRequiredMb));
		}
		if (currentWaitSec !== undefined) {
			setWaitMinutes(toMinutesText(currentWaitSec));
		}
	}, [currentRequiredMb, currentWaitSec]);

	if (isCloud) return null;

	const parseNumber = (text: string, max: number) => {
		const value = Number.parseFloat(text);
		if (!Number.isFinite(value) || value < 0) return 0;
		return Math.min(max, value);
	};

	const nextRequiredMb = Math.round(
		parseNumber(requiredGb, MAX_REQUIRED_GB) * 1024,
	);
	const nextWaitSec = Math.round(
		parseNumber(waitMinutes, MAX_WAIT_MINUTES) * 60,
	);

	const hasChanges =
		nextRequiredMb !== currentRequiredMb || nextWaitSec !== currentWaitSec;

	const handleSave = async () => {
		const input = {
			buildMemoryRequiredMb: nextRequiredMb,
			buildWaitTimeoutSec: nextWaitSec,
		};
		try {
			if (serverId) {
				await updateServer.mutateAsync({ serverId, ...input });
			} else {
				await updateWebServer.mutateAsync(input);
			}
			await refetch();
			setRequiredGb(toGbText(nextRequiredMb));
			setWaitMinutes(toMinutesText(nextWaitSec));
			toast.success("Build RAM settings updated");
		} catch {
			toast.error("Error updating build RAM settings");
		}
	};

	return (
		<div className="flex flex-col gap-3 rounded-lg border p-3">
			<div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
				<div className="flex items-center gap-2">
					<p className="text-sm font-medium">
						{label ?? serverQuery.data?.name ?? "Hoistlane Server"}
					</p>
					<span className="text-xs text-muted-foreground rounded border px-1.5 py-0.5">
						{serverId
							? (serverQuery.data?.ipAddress ?? "remote server")
							: "local host"}
					</span>
				</div>
				<div className="flex flex-wrap items-center gap-2">
					<label htmlFor={requiredId} className="text-xs text-muted-foreground">
						RAM needed (GB)
					</label>
					<Input
						id={requiredId}
						type="number"
						min={0}
						max={MAX_REQUIRED_GB}
						step={0.5}
						value={requiredGb}
						onChange={(e) => setRequiredGb(e.target.value)}
						className="w-20"
					/>
					<label htmlFor={waitId} className="text-xs text-muted-foreground">
						Wait up to (min)
					</label>
					<Input
						id={waitId}
						type="number"
						min={0}
						max={MAX_WAIT_MINUTES}
						step={1}
						value={waitMinutes}
						onChange={(e) => setWaitMinutes(e.target.value)}
						className="w-20"
					/>
					<Button
						type="button"
						size="sm"
						onClick={handleSave}
						isLoading={isPending}
						disabled={!hasChanges}
					>
						Save
					</Button>
				</div>
			</div>
		</div>
	);
};
