import { useNavigate } from "@tanstack/react-router";
import { ShowOverviewDomains } from "~/components/dashboard/overview/show-overview-domains";
import { ShowCertificates } from "~/components/dashboard/settings/certificates/show-certificates";
import { ShowDnsProviders } from "~/components/dashboard/settings/dns/show-dns-providers";
import { ShowRootDomains } from "~/components/dashboard/settings/root-domains/show-root-domains";
import {
	Select,
	SelectContent,
	SelectItem,
	SelectTrigger,
	SelectValue,
} from "~/components/ui/select";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "~/components/ui/tabs";
import { DOMAINS_TABS, type DomainsTab } from "~/lib/domains-tabs";
import { api } from "~/utils/api";

const LABELS: Record<DomainsTab, string> = {
	root: "Root domains",
	all: "All domains",
	dns: "DNS providers",
	certificates: "Certificates",
};

export function DomainsPage({ tab }: { tab?: DomainsTab }) {
	const navigate = useNavigate();
	const { data: permissions } = api.user.getPermissions.useQuery();
	const { data: auth } = api.user.get.useQuery();
	// Members never had DNS providers or certificates, whatever their permissions say.
	const isMember = (auth?.role ?? "member") === "member";

	const allowed: Record<DomainsTab, boolean> = {
		root: true,
		all: !!permissions?.service.read && !!permissions?.domain.read,
		dns: !isMember && !!permissions?.dnsProvider.read,
		certificates: !isMember && !!permissions?.certificate.read,
	};
	const visible = DOMAINS_TABS.filter((value) => allowed[value]);
	const active: DomainsTab = tab && allowed[tab] ? tab : "root";

	const setTab = (value: string) => {
		navigate({
			to: "/dashboard/domains",
			search: value === "root" ? {} : { tab: value as DomainsTab },
			replace: true,
		});
	};

	return (
		<div className="flex min-w-0 flex-col gap-4">
			<div className="flex flex-col gap-1">
				<h1 className="text-2xl font-semibold tracking-tight">Domains</h1>
				<p className="text-sm text-muted-foreground">
					Root domains you own, every domain in use, DNS providers and TLS
					certificates.
				</p>
			</div>
			<Tabs value={active} onValueChange={setTab} className="min-w-0">
				<div className="sm:hidden">
					<Select value={active} onValueChange={setTab}>
						<SelectTrigger aria-label="Section" className="w-full">
							<span className="text-muted-foreground">Section:</span>
							<SelectValue />
						</SelectTrigger>
						<SelectContent>
							{visible.map((value) => (
								<SelectItem key={value} value={value}>
									{LABELS[value]}
								</SelectItem>
							))}
						</SelectContent>
					</Select>
				</div>
				<TabsList className="hidden self-start sm:inline-flex">
					{visible.map((value) => (
						<TabsTrigger key={value} value={value}>
							{LABELS[value]}
						</TabsTrigger>
					))}
				</TabsList>
				<TabsContent value="root" className="mt-2 min-w-0">
					<ShowRootDomains />
				</TabsContent>
				{allowed.all && (
					<TabsContent value="all" className="mt-2 min-w-0">
						<ShowOverviewDomains />
					</TabsContent>
				)}
				{allowed.dns && (
					<TabsContent value="dns" className="mt-2 min-w-0">
						<ShowDnsProviders />
					</TabsContent>
				)}
				{allowed.certificates && (
					<TabsContent value="certificates" className="mt-2 min-w-0">
						<ShowCertificates />
					</TabsContent>
				)}
			</Tabs>
		</div>
	);
}
