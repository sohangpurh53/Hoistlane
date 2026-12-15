import { ChevronLeft, ChevronRight, Search } from "lucide-react";
import { useState } from "react";
import { SimpleResponsiveTable } from "~/components/shared/responsive-table";
import { Badge } from "~/components/ui/badge";
import { Button } from "~/components/ui/button";
import { Input } from "~/components/ui/input";
import { api } from "~/utils/api";
import { ErrorState, LoadingState, SectionHeader } from "./section-header";
import { SessionActions } from "./session-actions";

interface Props {
	serverId: string;
	canEdit: boolean;
}

const Stat = ({ label, value }: { label: string; value: number }) => (
	<div className="rounded-lg border p-4">
		<p className="text-xs uppercase text-muted-foreground">{label}</p>
		<p className="text-2xl font-semibold">{value.toLocaleString()}</p>
	</div>
);

const FAILED_LOGINS_PAGE_SIZE = 10;

export const ActivityTab = ({ serverId, canEdit }: Props) => {
	const { data, isPending, isError, error, refetch, isRefetching } =
		api.serverSecurity.activity.useQuery({ serverId }, { retry: false });
	const [failedSearch, setFailedSearch] = useState("");
	const [failedPage, setFailedPage] = useState(0);

	if (isPending) return <LoadingState label="Reading login activity..." />;
	if (isError)
		return (
			<ErrorState
				message={error.message}
				onRetry={() => refetch()}
				isRetrying={isRefetching}
			/>
		);

	const failedLogins = data.failedLogins ?? [];
	const failedWindow =
		data.failedLoginsWindow === "logFile" ? "recent log" : "24h";
	const filteredFailedLogins = failedSearch.trim()
		? failedLogins.filter((source) => source.ip.includes(failedSearch.trim()))
		: failedLogins;
	const failedPageCount = Math.max(
		1,
		Math.ceil(filteredFailedLogins.length / FAILED_LOGINS_PAGE_SIZE),
	);
	const currentFailedPage = Math.min(failedPage, failedPageCount - 1);
	const pagedFailedLogins = filteredFailedLogins.slice(
		currentFailedPage * FAILED_LOGINS_PAGE_SIZE,
		(currentFailedPage + 1) * FAILED_LOGINS_PAGE_SIZE,
	);

	return (
		<div className="flex flex-col gap-4">
			<SectionHeader
				title="Activity"
				description="Who is connected and recent SSH login attempts."
				onRefresh={() => refetch()}
				isRefreshing={isRefetching}
			/>

			<div className="grid gap-4 md:grid-cols-3">
				<Stat
					label="Active sessions"
					value={(data.activeSessions ?? []).length}
				/>
				<Stat
					label={`Failed logins (${failedWindow})`}
					value={data.failedLoginsTotal ?? 0}
				/>
				<Stat
					label={`Attacking IPs (${failedWindow})`}
					value={data.failedLoginsUniqueIps ?? 0}
				/>
			</div>

			<div className="space-y-2">
				<h4 className="text-sm font-semibold">Active sessions</h4>
				<div className="rounded-lg border">
					<SimpleResponsiveTable
						rows={data.activeSessions ?? []}
						getRowId={(session) => `${session.user}-${session.terminal}`}
						emptyMessage="No active sessions"
						columns={[
							{ id: "user", header: "User", cell: (session) => session.user },
							{
								id: "terminal",
								header: "Terminal",
								meta: { priority: 3 },
								cell: (session) => session.terminal,
							},
							{
								id: "from",
								header: "From",
								meta: { className: "font-mono text-xs", priority: 1 },
								cell: (session) => {
									const isPanelSession =
										!!session.from &&
										(data.panelIps ?? []).includes(session.from);
									return (
										<div className="flex items-center gap-2">
											{session.from ?? "local"}
											{isPanelSession && (
												<Badge variant="blue">Hoistlane</Badge>
											)}
										</div>
									);
								},
							},
							{
								id: "since",
								header: "Since",
								meta: { priority: 2 },
								cell: (session) => session.since,
							},
							{
								id: "actions",
								header: "Actions",
								meta: { className: "text-right" },
								cell: (session) => {
									const isPanelSession =
										!!session.from &&
										(data.panelIps ?? []).includes(session.from);
									return (
										<SessionActions
											serverId={serverId}
											terminal={session.terminal}
											user={session.user}
											from={session.from}
											isPanelSession={isPanelSession}
											canEdit={canEdit}
											onDisconnected={refetch}
										/>
									);
								},
							},
						]}
					/>
				</div>
			</div>

			<div className="grid gap-4 lg:grid-cols-2">
				<div className="space-y-2">
					<h4 className="text-sm font-semibold">Recent logins</h4>
					<div className="rounded-lg border">
						<SimpleResponsiveTable
							rows={data.recentLogins ?? []}
							getRowId={(login, index) =>
								`${login.user}-${login.when}-${index}`
							}
							emptyMessage="No login history available"
							columns={[
								{ id: "user", header: "User", cell: (login) => login.user },
								{
									id: "from",
									header: "From",
									meta: { className: "font-mono text-xs", priority: 1 },
									cell: (login) => login.from,
								},
								{
									id: "when",
									header: "When",
									meta: { className: "text-xs", priority: 2 },
									cell: (login) => login.when,
								},
							]}
						/>
					</div>
				</div>

				<div className="space-y-2">
					<div className="flex items-center justify-between gap-2">
						<h4 className="text-sm font-semibold">
							Top failed login sources ({failedWindow})
						</h4>
						{failedLogins.length > 0 && (
							<div className="relative w-48">
								<Search className="absolute left-2.5 top-1/2 size-3.5 -translate-y-1/2 text-muted-foreground" />
								<Input
									placeholder="Search IP"
									className="h-8 pl-8 text-xs"
									value={failedSearch}
									onChange={(e) => {
										setFailedSearch(e.target.value);
										setFailedPage(0);
									}}
								/>
							</div>
						)}
					</div>
					<div className="rounded-lg border">
						<SimpleResponsiveTable
							rows={pagedFailedLogins}
							getRowId={(source) => source.ip}
							emptyMessage={
								failedLogins.length === 0 ? "No failed logins" : "No matches"
							}
							columns={[
								{
									id: "ip",
									header: "IP address",
									meta: { className: "font-mono text-xs" },
									cell: (source) => source.ip,
								},
								{
									id: "attempts",
									header: "Attempts",
									meta: { className: "text-right", priority: 1 },
									cell: (source) => source.attempts.toLocaleString(),
								},
							]}
						/>
					</div>
					{filteredFailedLogins.length > FAILED_LOGINS_PAGE_SIZE && (
						<div className="flex items-center justify-between text-xs text-muted-foreground">
							<span>
								{filteredFailedLogins.length.toLocaleString()} IPs · Page{" "}
								{currentFailedPage + 1} of {failedPageCount}
							</span>
							<div className="flex gap-1">
								<Button
									variant="outline"
									size="icon"
									className="size-7"
									disabled={currentFailedPage === 0}
									onClick={() => setFailedPage(currentFailedPage - 1)}
								>
									<ChevronLeft className="size-4" />
								</Button>
								<Button
									variant="outline"
									size="icon"
									className="size-7"
									disabled={currentFailedPage >= failedPageCount - 1}
									onClick={() => setFailedPage(currentFailedPage + 1)}
								>
									<ChevronRight className="size-4" />
								</Button>
							</div>
						</div>
					)}
				</div>
			</div>
		</div>
	);
};
