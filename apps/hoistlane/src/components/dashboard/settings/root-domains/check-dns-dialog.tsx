import { CheckCircle2, Copy, Loader2, RefreshCw, XCircle } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import { AlertBlock } from "~/components/shared/alert-block";
import { Button } from "~/components/ui/button";
import {
	Dialog,
	DialogContent,
	DialogDescription,
	DialogHeader,
	DialogTitle,
	DialogTrigger,
} from "~/components/ui/dialog";
import {
	Select,
	SelectContent,
	SelectItem,
	SelectTrigger,
	SelectValue,
} from "~/components/ui/select";
import { api } from "~/utils/api";

const LOCAL_SERVER = "local";

interface Props {
	rootDomainId: string;
	domain: string;
}

export const CheckDnsDialog = ({ rootDomainId, domain }: Props) => {
	const [open, setOpen] = useState(false);
	const [serverId, setServerId] = useState(LOCAL_SERVER);
	const { data: servers } = api.server.withSSHKey.useQuery(undefined, {
		enabled: open,
	});

	const { data, isFetching, error, refetch } = api.rootDomain.checkDns.useQuery(
		{
			rootDomainId,
			serverId: serverId === LOCAL_SERVER ? undefined : serverId,
		},
		{ enabled: open, retry: false, refetchOnWindowFocus: false },
	);

	const serverIp = data?.serverIps[0] ?? "<server-ip>";
	const records = [
		{ type: "A", name: "@", value: serverIp, host: domain },
		{ type: "A", name: "*", value: serverIp, host: `*.${domain}` },
	];

	const copy = (text: string) => {
		navigator.clipboard.writeText(text);
		toast.success("Copied to clipboard");
	};

	return (
		<Dialog open={open} onOpenChange={setOpen}>
			<DialogTrigger asChild>
				<Button variant="outline" size="sm">
					Check DNS
				</Button>
			</DialogTrigger>
			<DialogContent className="sm:max-w-2xl">
				<DialogHeader>
					<DialogTitle>DNS check for {domain}</DialogTitle>
					<DialogDescription>
						Both the root and a wildcard record must point to your server.
					</DialogDescription>
				</DialogHeader>

				<div className="flex flex-col gap-4">
					<div className="flex items-center gap-2">
						{servers && servers.length > 0 && (
							<Select value={serverId} onValueChange={setServerId}>
								<SelectTrigger className="w-64">
									<SelectValue placeholder="Server" />
								</SelectTrigger>
								<SelectContent>
									<SelectItem value={LOCAL_SERVER}>
										Hoistlane (Local)
									</SelectItem>
									{servers.map((server) => (
										<SelectItem key={server.serverId} value={server.serverId}>
											{server.name} ({server.ipAddress})
										</SelectItem>
									))}
								</SelectContent>
							</Select>
						)}
						<Button
							variant="secondary"
							size="sm"
							onClick={() => refetch()}
							isLoading={isFetching}
						>
							<RefreshCw className="size-4" />
							Recheck
						</Button>
					</div>

					{error && <AlertBlock type="error">{error.message}</AlertBlock>}

					{isFetching && !data ? (
						<div className="flex items-center gap-2 text-sm text-muted-foreground">
							<Loader2 className="size-4 animate-spin" />
							Resolving DNS...
						</div>
					) : (
						data && (
							<div className="flex flex-col gap-2">
								<div className="text-sm text-muted-foreground">
									Server IP:{" "}
									<span className="font-mono text-foreground">
										{data.serverIps.length > 0
											? data.serverIps.join(", ")
											: "unknown"}
									</span>
								</div>
								{[
									{ label: "Root", result: data.root },
									{ label: "Wildcard", result: data.wildcard },
								].map(({ label, result }) => (
									<div
										key={label}
										className="flex items-start gap-3 rounded-lg border p-3"
									>
										{result.ok ? (
											<CheckCircle2 className="size-5 text-success shrink-0" />
										) : (
											<XCircle className="size-5 text-destructive shrink-0" />
										)}
										<div className="flex flex-col gap-1 text-sm">
											<span className="font-medium">
												{label}:{" "}
												<span className="font-mono">{result.host}</span>
											</span>
											<span className="text-muted-foreground">
												Resolves to:{" "}
												<span className="font-mono">
													{result.ips.length > 0
														? result.ips.join(", ")
														: "nothing"}
												</span>
											</span>
										</div>
									</div>
								))}
								{data.serverIps.length === 0 && (
									<AlertBlock type="warning">
										The server IP is not set. Set it in the server settings to
										compare the results.
									</AlertBlock>
								)}
							</div>
						)
					)}

					<div className="flex flex-col gap-2">
						<span className="text-sm font-medium">
							Records to add at your DNS provider
						</span>
						<div className="rounded-lg border divide-y">
							{records.map((record) => {
								const line = `${record.type} ${record.name} ${record.value}`;
								return (
									<div
										key={record.name}
										className="flex items-center justify-between gap-2 px-3 py-2"
									>
										<div className="flex flex-col">
											<span className="font-mono text-sm">{line}</span>
											<span className="text-xs text-muted-foreground">
												{record.host}
											</span>
										</div>
										<Button
											variant="ghost"
											size="icon"
											type="button"
											onClick={() => copy(line)}
										>
											<Copy className="size-4" />
										</Button>
									</div>
								);
							})}
						</div>
						<p className="text-xs text-muted-foreground">
							If you use Cloudflare, set these records to "DNS only" so Let's
							Encrypt can issue certificates.
						</p>
					</div>
				</div>
			</DialogContent>
		</Dialog>
	);
};
