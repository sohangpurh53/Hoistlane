import { RefreshCw } from "lucide-react";
import { RamBar } from "~/components/shared/ram-bar";
import { Button } from "~/components/ui/button";
import { readMemory } from "~/lib/server-tabs";
import { api } from "~/utils/api";

/**
 * Host RAM (and swap when reported) from the health check. The check runs a script
 * on the server, so it is cached for a minute and never retried automatically.
 */
export function ServerMemory({
	serverId,
	enabled,
}: {
	serverId?: string;
	enabled: boolean;
}) {
	const { data, isLoading, isFetching, refetch } =
		api.docker.getServerHealth.useQuery(
			{ serverId, sinceHours: 1 },
			{
				enabled,
				staleTime: 60_000,
				retry: false,
				refetchOnWindowFocus: false,
			},
		);

	if (!enabled) return null;
	if (isLoading) {
		return (
			<div className="flex flex-col gap-2" aria-busy="true">
				<span className="text-sm text-muted-foreground">Reading RAM…</span>
				<div className="h-2.5 w-full animate-pulse rounded-full bg-muted" />
			</div>
		);
	}

	const memory = readMemory(data?.resources);
	if (!memory) {
		return (
			<div className="flex items-center justify-between gap-2 text-sm text-muted-foreground">
				<span>{data?.error ? "Couldn't read RAM." : "No RAM data yet."}</span>
				<Button
					variant="ghost"
					size="sm"
					isLoading={isFetching}
					onClick={() => refetch()}
				>
					<RefreshCw aria-hidden />
					Retry
				</Button>
			</div>
		);
	}

	return (
		<RamBar
			totalBytes={memory.totalBytes}
			appsBytes={memory.usedBytes}
			appsLabel="In use"
			swap={memory.swap}
		/>
	);
}
