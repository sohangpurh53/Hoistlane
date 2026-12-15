import { ShieldCheck } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import { DialogAction } from "~/components/shared/dialog-action";
import { Badge } from "~/components/ui/badge";
import { Button } from "~/components/ui/button";
import { Input } from "~/components/ui/input";
import {
	Select,
	SelectContent,
	SelectItem,
	SelectTrigger,
	SelectValue,
} from "~/components/ui/select";
import { api } from "~/utils/api";

export const WildcardSslSettings = () => {
	const utils = api.useUtils();
	const [token, setToken] = useState("");
	const [applying, setApplying] = useState(false);
	const { data: status } = api.settings.wildcardSslStatus.useQuery(undefined, {
		refetchInterval: applying ? 3000 : false,
	});
	const { data: providers } = api.dnsProvider.all.useQuery();
	const cloudflareProviders =
		providers?.filter((provider) => provider.providerType === "cloudflare") ??
		[];

	const { mutateAsync: saveToken, isPending: isSaving } =
		api.settings.saveCloudflareDnsToken.useMutation();
	const { mutateAsync: removeToken, isPending: isRemoving } =
		api.settings.removeCloudflareDnsToken.useMutation();
	const { mutateAsync: apply } = api.settings.applyWildcardSsl.useMutation();

	if (!status) {
		return null;
	}

	const onSave = async (
		input: { apiToken: string } | { dnsProviderId: string },
	) => {
		await saveToken(input)
			.then(async () => {
				setToken("");
				toast.success("Token saved. Apply it to restart Traefik.");
				await utils.settings.wildcardSslStatus.invalidate();
			})
			.catch((err) => toast.error(err.message));
	};

	const onApply = async () => {
		await apply()
			.then(() => {
				setApplying(true);
				toast.success("Restarting Traefik. HTTPS pauses for a few seconds.");
				setTimeout(() => setApplying(false), 60_000);
			})
			.catch((err) => toast.error(err.message));
	};

	const needsApply = status.tokenSet !== status.applied;

	return (
		<div className="mt-6 rounded-lg border p-4 space-y-3">
			<div className="flex items-center gap-2 flex-wrap">
				<ShieldCheck className="size-4 text-muted-foreground" />
				<span className="font-medium text-sm">
					Wildcard SSL (Cloudflare DNS)
				</span>
				<Badge variant={status.applied ? "default" : "secondary"}>
					{status.applied ? "Active" : "Off"}
				</Badge>
				{needsApply && <Badge variant="outline">Needs apply</Badge>}
			</div>
			<p className="text-sm text-muted-foreground">
				Domains set to "DNS: Cloudflare" get one <code>*.domain</code>{" "}
				certificate. Use a Cloudflare API token with Zone:DNS:Edit on those
				zones. One token per Hoistlane server; it can cover many zones in the
				same Cloudflare account. Only the Hoistlane server's Traefik uses it,
				not remote servers. The token is stored encrypted and never shown again.
			</p>
			<div className="flex gap-2 flex-wrap">
				<Input
					type="password"
					autoComplete="off"
					className="max-w-sm"
					placeholder={
						status.tokenSet ? "Token saved. Paste to replace" : "API token"
					}
					value={token}
					onChange={(e) => setToken(e.target.value)}
				/>
				<Button
					variant="secondary"
					disabled={!token.trim()}
					isLoading={isSaving}
					onClick={() => onSave({ apiToken: token })}
				>
					Save token
				</Button>
				{cloudflareProviders.length > 0 && (
					<Select onValueChange={(dnsProviderId) => onSave({ dnsProviderId })}>
						<SelectTrigger className="w-56">
							<SelectValue placeholder="Use a DNS provider's token" />
						</SelectTrigger>
						<SelectContent>
							{cloudflareProviders.map((provider) => (
								<SelectItem
									key={provider.dnsProviderId}
									value={provider.dnsProviderId}
								>
									{provider.name}
								</SelectItem>
							))}
						</SelectContent>
					</Select>
				)}
			</div>
			<div className="flex gap-2 flex-wrap">
				<DialogAction
					title="Apply and restart Traefik"
					description={
						status.tokenSet
							? "Traefik is recreated with the Cloudflare DNS resolver. HTTPS is unavailable for a few seconds."
							: "Traefik is recreated without the Cloudflare DNS resolver. Domains go back to per-subdomain certificates."
					}
					type="default"
					onClick={onApply}
				>
					<Button isLoading={applying}>Apply / restart Traefik</Button>
				</DialogAction>
				{status.tokenSet && (
					<Button
						variant="ghost"
						isLoading={isRemoving}
						onClick={() =>
							removeToken()
								.then(async () => {
									toast.success("Token removed. Apply to turn it off.");
									await utils.settings.wildcardSslStatus.invalidate();
								})
								.catch((err) => toast.error(err.message))
						}
					>
						Remove token
					</Button>
				)}
			</div>
		</div>
	);
};
