import { AlertBlock } from "~/components/shared/alert-block";
import { SimpleResponsiveTable } from "~/components/shared/responsive-table";
import { Badge } from "~/components/ui/badge";
import { api } from "~/utils/api";
import { ErrorState, LoadingState, SectionHeader } from "./section-header";

const RISK_BADGES = {
	critical: { variant: "red", label: "Critical" },
	high: { variant: "orange", label: "High" },
	medium: { variant: "yellow", label: "Review" },
	info: { variant: "blank", label: "Expected" },
} as const;

interface Props {
	serverId: string;
}

export const ExposedPortsTab = ({ serverId }: Props) => {
	const { data, isPending, isError, error, refetch, isRefetching } =
		api.serverSecurity.exposedPorts.useQuery({ serverId }, { retry: false });

	if (isPending) return <LoadingState label="Scanning listening ports..." />;
	if (isError)
		return (
			<ErrorState
				message={error.message}
				onRetry={() => refetch()}
				isRetrying={isRefetching}
			/>
		);

	const ports = data?.ports ?? [];
	const ufw = data?.ufw;
	const risky = ports.filter(
		(port) => port.risk === "critical" || port.risk === "high",
	);
	const hasDockerPorts = ports.some((port) => port.dockerName);

	return (
		<div className="flex flex-col gap-4">
			<SectionHeader
				title="Exposed Ports"
				description="Ports listening on a public interface of this server."
				onRefresh={() => refetch()}
				isRefreshing={isRefetching}
			/>

			<div className="flex flex-wrap items-center gap-3 rounded-lg border p-4 text-sm">
				<span className="font-medium">Firewall (UFW)</span>
				{!ufw?.installed ? (
					<Badge variant="blank">Not installed</Badge>
				) : (
					<>
						<Badge variant={ufw.active ? "green" : "red"}>
							{ufw.active ? "Active" : "Inactive"}
						</Badge>
						{ufw.active && ufw.defaultIncoming && (
							<span className="text-muted-foreground">
								Default incoming:{" "}
								<span className="font-medium text-foreground">
									{ufw.defaultIncoming}
								</span>
							</span>
						)}
					</>
				)}
			</div>

			{risky.length > 0 && (
				<AlertBlock type="error">
					{risky.length} sensitive{" "}
					{risky.length === 1 ? "port is" : "ports are"} reachable from outside.
					Unless they are meant to be public, stop publishing them or restrict
					access with a firewall at your cloud provider.
				</AlertBlock>
			)}
			{hasDockerPorts && (
				<AlertBlock type="warning">
					Ports published by Docker bypass UFW rules: blocking them in UFW does
					not make them private.
				</AlertBlock>
			)}

			<div className="rounded-lg border">
				<SimpleResponsiveTable
					rows={ports}
					getRowId={(port) => `${port.protocol}/${port.port}`}
					emptyMessage="No public ports found"
					columns={[
						{
							id: "port",
							header: "Port",
							meta: { className: "font-mono" },
							cell: (port) => `${port.port}/${port.protocol}`,
						},
						{
							id: "service",
							header: "Service",
							meta: { priority: 1 },
							cell: (port) => port.label ?? "Unknown",
						},
						{
							id: "process",
							header: "Process",
							meta: { priority: 2 },
							cell: (port) => (
								<div className="flex flex-col">
									<span>{port.dockerName ?? port.process ?? "-"}</span>
									{port.dockerName && (
										<span className="text-xs text-muted-foreground">
											Docker
										</span>
									)}
								</div>
							),
						},
						{
							id: "address",
							header: "Listening on",
							meta: { className: "font-mono text-xs" },
							cell: (port) => port.addresses.join(", "),
						},
						{
							id: "risk",
							header: "Risk",
							meta: { priority: 3 },
							cell: (port) => {
								const badge = RISK_BADGES[port.risk];
								return <Badge variant={badge.variant}>{badge.label}</Badge>;
							},
						},
					]}
				/>
			</div>
		</div>
	);
};
