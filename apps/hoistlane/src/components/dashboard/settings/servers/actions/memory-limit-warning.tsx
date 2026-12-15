import { AlertBlock } from "~/components/shared/alert-block";
import { api } from "~/utils/api";

interface Props {
	/** Remote server to check; omitted (or null) for the local Hoistlane server. */
	serverId?: string | null;
	/** Also show the "no limit" count when the limits fit. */
	showUnlimited?: boolean;
}

export const formatBytes = (bytes: number) => {
	const mb = bytes / (1024 * 1024);
	if (mb >= 1024) return `${Number((mb / 1024).toFixed(1))} GB`;
	return `${Math.round(mb)} MB`;
};

const servicesText = (count: number) =>
	count === 1 ? "1 service has" : `${count} services have`;

/**
 * Warns when the memory limits of the apps and databases on a server add up
 * to more than its RAM minus the reserve.
 */
export const MemoryLimitWarning = ({ serverId, showUnlimited }: Props) => {
	const { data } = api.server.memoryLimitTotals.useQuery(
		{ serverId: serverId ?? undefined },
		{ retry: false, refetchOnWindowFocus: false },
	);

	if (!data) return null;

	const unlimited =
		data.unlimitedCount > 0
			? `${servicesText(data.unlimitedCount)} no memory limit and can't be counted.`
			: null;

	if (data.overBy > 0 && data.allowedBytes !== null) {
		return (
			<AlertBlock type="warning">
				<span>
					Memory limits on this server add up to{" "}
					{formatBytes(data.sumLimitsBytes)}, more than RAM minus reserve (
					{formatBytes(data.allowedBytes)}).
				</span>
				{unlimited && <span className="block">{unlimited}</span>}
			</AlertBlock>
		);
	}

	if (showUnlimited && unlimited) {
		return <p className="text-xs text-muted-foreground">{unlimited}</p>;
	}

	return null;
};
