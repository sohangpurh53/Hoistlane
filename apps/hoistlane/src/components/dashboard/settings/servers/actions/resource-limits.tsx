import { useEffect, useId, useState } from "react";
import { toast } from "sonner";
import { Button } from "~/components/ui/button";
import { Input } from "~/components/ui/input";
import { api } from "~/utils/api";
import { MemoryLimitWarning } from "./memory-limit-warning";

const MAX_GB = 1024;
const MAX_MB = MAX_GB * 1024;
const MIN_BUILD_CAP_MB = 256;

interface Props {
	/** Remote server to configure; omitted for the local Hoistlane server. */
	serverId?: string;
	label?: string;
}

const toGbText = (mb: number) => String(Number((mb / 1024).toFixed(2)));

const parseNumber = (text: string, max: number) => {
	const value = Number.parseFloat(text);
	if (!Number.isFinite(value) || value < 0) return 0;
	return Math.min(max, value);
};

/**
 * Build memory cap, default memory limit for new apps and databases, and RAM
 * kept free for Hoistlane, for a remote server (`serverId`) or the local one.
 */
export const ResourceLimits = ({ serverId, label }: Props) => {
	const { data: isCloud } = api.settings.isCloud.useQuery();
	const utils = api.useUtils();
	const capId = useId();
	const defaultLimitId = useId();
	const reserveId = useId();

	const serverQuery = api.server.one.useQuery(
		{ serverId: serverId ?? "" },
		{ enabled: !!serverId },
	);
	const webServerQuery = api.settings.getWebServerSettings.useQuery(undefined, {
		enabled: !serverId,
	});

	const current = serverId ? serverQuery.data : webServerQuery.data;
	const refetch = serverId ? serverQuery.refetch : webServerQuery.refetch;

	const updateServer = api.server.updateResourceLimits.useMutation();
	const updateWebServer = api.settings.updateResourceLimits.useMutation();
	const isPending = serverId
		? updateServer.isPending
		: updateWebServer.isPending;

	const [capGb, setCapGb] = useState("2");
	const [defaultLimitMb, setDefaultLimitMb] = useState("512");
	const [reserveGb, setReserveGb] = useState("1.5");

	const currentCapMb = current?.buildMemoryCapMb;
	const currentDefaultLimitMb = current?.defaultAppMemoryLimitMb;
	const currentReserveMb = current?.memoryReserveMb;

	useEffect(() => {
		if (currentCapMb !== undefined) setCapGb(toGbText(currentCapMb));
		if (currentDefaultLimitMb !== undefined) {
			setDefaultLimitMb(String(currentDefaultLimitMb));
		}
		if (currentReserveMb !== undefined)
			setReserveGb(toGbText(currentReserveMb));
	}, [currentCapMb, currentDefaultLimitMb, currentReserveMb]);

	if (isCloud) return null;

	const nextCapMb = Math.round(parseNumber(capGb, MAX_GB) * 1024);
	const nextDefaultLimitMb = Math.round(parseNumber(defaultLimitMb, MAX_MB));
	const nextReserveMb = Math.round(parseNumber(reserveGb, MAX_GB) * 1024);

	const capTooSmall = nextCapMb > 0 && nextCapMb < MIN_BUILD_CAP_MB;
	const hasChanges =
		nextCapMb !== currentCapMb ||
		nextDefaultLimitMb !== currentDefaultLimitMb ||
		nextReserveMb !== currentReserveMb;

	const handleSave = async () => {
		const input = {
			buildMemoryCapMb: nextCapMb,
			defaultAppMemoryLimitMb: nextDefaultLimitMb,
			memoryReserveMb: nextReserveMb,
		};
		try {
			if (serverId) {
				await updateServer.mutateAsync({ serverId, ...input });
			} else {
				await updateWebServer.mutateAsync(input);
			}
			await refetch();
			await utils.server.memoryLimitTotals.invalidate();
			setCapGb(toGbText(nextCapMb));
			setDefaultLimitMb(String(nextDefaultLimitMb));
			setReserveGb(toGbText(nextReserveMb));
			toast.success("Memory settings updated");
		} catch {
			toast.error("Error updating the memory settings");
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
					<label htmlFor={capId} className="text-xs text-muted-foreground">
						Build cap (GB)
					</label>
					<Input
						id={capId}
						type="number"
						min={0}
						max={MAX_GB}
						step={0.5}
						value={capGb}
						onChange={(e) => setCapGb(e.target.value)}
						className="w-20"
					/>
					<label
						htmlFor={defaultLimitId}
						className="text-xs text-muted-foreground"
					>
						New app limit (MB)
					</label>
					<Input
						id={defaultLimitId}
						type="number"
						min={0}
						max={MAX_MB}
						step={128}
						value={defaultLimitMb}
						onChange={(e) => setDefaultLimitMb(e.target.value)}
						className="w-24"
					/>
					<label htmlFor={reserveId} className="text-xs text-muted-foreground">
						Reserve (GB)
					</label>
					<Input
						id={reserveId}
						type="number"
						min={0}
						max={MAX_GB}
						step={0.5}
						value={reserveGb}
						onChange={(e) => setReserveGb(e.target.value)}
						className="w-20"
					/>
					<Button
						type="button"
						size="sm"
						onClick={handleSave}
						isLoading={isPending}
						disabled={!hasChanges || capTooSmall}
					>
						Save
					</Button>
				</div>
			</div>
			{capTooSmall && (
				<p className="text-xs text-destructive">
					The build cap must be 0 (no cap) or at least 0.25 GB.
				</p>
			)}
			<MemoryLimitWarning serverId={serverId} showUnlimited />
		</div>
	);
};
