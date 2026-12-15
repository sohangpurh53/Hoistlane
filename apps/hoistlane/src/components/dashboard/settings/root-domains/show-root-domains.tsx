import { Globe, Link2, Loader2, Star } from "lucide-react";
import { toast } from "sonner";
import { DialogAction } from "~/components/shared/dialog-action";
import { SimpleResponsiveTable } from "~/components/shared/responsive-table";
import { Badge } from "~/components/ui/badge";
import { Button } from "~/components/ui/button";
import {
	Card,
	CardContent,
	CardDescription,
	CardHeader,
	CardTitle,
} from "~/components/ui/card";
import { api } from "~/utils/api";
import { CheckDnsDialog } from "./check-dns-dialog";
import { DeleteRootDomain } from "./delete-root-domain";
import { HandleRootDomain } from "./handle-root-domain";
import { certificateTypeLabel } from "./utils";
import { WildcardSslSettings } from "./wildcard-ssl-settings";

export const ShowRootDomains = () => {
	const utils = api.useUtils();
	const { data, isPending } = api.rootDomain.all.useQuery();
	const { data: auth } = api.user.get.useQuery();
	const canManage = auth?.role === "owner" || auth?.role === "admin";

	const { mutateAsync: setDefault, isPending: isSettingDefault } =
		api.rootDomain.setDefault.useMutation();
	const { mutateAsync: linkExisting, isPending: isLinking } =
		api.rootDomain.linkExisting.useMutation();

	const onSetDefault = async (rootDomainId: string) => {
		await setDefault({ rootDomainId })
			.then(async () => {
				toast.success("Default domain updated");
				await utils.rootDomain.all.invalidate();
			})
			.catch((err) => toast.error(err.message));
	};

	const onLinkExisting = async (rootDomainId: string) => {
		await linkExisting({ rootDomainId })
			.then(async (count) => {
				toast.success(`Linked ${count} existing domain(s)`);
				await utils.rootDomain.all.invalidate();
			})
			.catch((err) => toast.error(err.message));
	};

	return (
		<div className="w-full">
			<Card className="h-full bg-sidebar p-1.5 sm:p-2.5 rounded-xl max-w-5xl mx-auto">
				<div className="rounded-xl bg-background shadow-md">
					<CardHeader className="flex flex-row items-start justify-between gap-4 flex-wrap">
						<div className="flex flex-col gap-1.5">
							<CardTitle className="text-xl flex flex-row gap-2">
								<Globe className="size-6 text-muted-foreground self-center" />
								Domains
							</CardTitle>
							<CardDescription>
								Root domains your services can use. Pick one when adding a
								domain to a service and type only the subdomain.
							</CardDescription>
						</div>
						{canManage && data && data.length > 0 && <HandleRootDomain />}
					</CardHeader>
					<CardContent className="px-3 sm:px-6 py-8 border-t">
						{isPending ? (
							<div className="flex flex-row gap-2 items-center justify-center text-sm text-muted-foreground min-h-[25vh]">
								<span>Loading...</span>
								<Loader2 className="animate-spin size-4" />
							</div>
						) : !data || data.length === 0 ? (
							<div className="flex flex-col items-center gap-3 min-h-[25vh] justify-center text-center">
								<Globe className="size-8 text-muted-foreground" />
								<span className="text-base text-muted-foreground max-w-md">
									Add a domain, then point <code>test.com</code> and{" "}
									<code>*.test.com</code> to your server IP (A record).
								</span>
								{canManage && <HandleRootDomain />}
							</div>
						) : (
							<SimpleResponsiveTable
								rows={data}
								getRowId={(rootDomain) => rootDomain.rootDomainId}
								columns={[
									{
										id: "domain",
										header: "Domain",
										cell: (rootDomain) => (
											<div className="flex items-center gap-2 font-medium">
												{rootDomain.domain}
												{rootDomain.isDefault && (
													<Badge variant="green">Default</Badge>
												)}
											</div>
										),
									},
									{
										id: "defaults",
										header: "Defaults",
										meta: { priority: 1 },
										cell: (rootDomain) => (
											<Badge
												variant={
													rootDomain.defaultHttps ? "outline" : "secondary"
												}
											>
												{rootDomain.defaultHttps
													? `HTTPS · ${certificateTypeLabel[rootDomain.defaultCertificateType]}`
													: "HTTP"}
											</Badge>
										),
									},
									{
										id: "services",
										header: "Services",
										meta: { priority: 2 },
										cell: (rootDomain) => rootDomain.usageCount,
									},
									{
										id: "actions",
										header: "Actions",
										meta: { className: "text-right" },
										cell: (rootDomain) => (
											<div className="flex items-center justify-end gap-1">
												{canManage && (
													<>
														<CheckDnsDialog
															rootDomainId={rootDomain.rootDomainId}
															domain={rootDomain.domain}
														/>
														{!rootDomain.isDefault && (
															<Button
																variant="ghost"
																size="icon"
																title="Set as default"
																isLoading={isSettingDefault}
																onClick={() =>
																	onSetDefault(rootDomain.rootDomainId)
																}
															>
																<Star className="size-4" />
															</Button>
														)}
														<HandleRootDomain rootDomain={rootDomain} />
														<DialogAction
															title="Link existing domains"
															description={`Link service domains that already end with ${rootDomain.domain} to this root domain. Their hosts do not change.`}
															type="default"
															onClick={() =>
																onLinkExisting(rootDomain.rootDomainId)
															}
														>
															<Button
																variant="ghost"
																size="icon"
																title="Link existing domains"
																isLoading={isLinking}
															>
																<Link2 className="size-4" />
															</Button>
														</DialogAction>
														<DeleteRootDomain
															rootDomainId={rootDomain.rootDomainId}
															domain={rootDomain.domain}
														/>
													</>
												)}
											</div>
										),
									},
								]}
							/>
						)}
						{canManage && <WildcardSslSettings />}
					</CardContent>
				</div>
			</Card>
		</div>
	);
};
