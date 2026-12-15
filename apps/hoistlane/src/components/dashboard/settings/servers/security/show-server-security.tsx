import { Tabs, TabsContent, TabsList, TabsTrigger } from "~/components/ui/tabs";
import { api } from "~/utils/api";
import { ActivityTab } from "./activity-tab";
import { ExposedPortsTab } from "./exposed-ports-tab";
import { Fail2banTab } from "./fail2ban-tab";
import { SshTab } from "./ssh-tab";
import { UpdatesTab } from "./updates-tab";

/** The Security tab of a server page. Changes are applied on the server over SSH. */
export const ServerSecurityPanel = ({ serverId }: { serverId: string }) => {
	const { data: permissions } = api.user.getPermissions.useQuery();
	const canEdit = !!permissions?.server.create;

	return (
		<div className="flex flex-col gap-4">
			<p className="text-sm text-muted-foreground">
				Harden this server and review what is exposed and who is connecting to
				it. Changes are applied directly on the server over SSH.
			</p>
			<Tabs defaultValue="fail2ban" className="w-full min-w-0">
				<TabsList className="h-auto w-full justify-start overflow-x-auto">
					<TabsTrigger value="fail2ban">Fail2ban</TabsTrigger>
					<TabsTrigger value="ports">Exposed ports</TabsTrigger>
					<TabsTrigger value="ssh">SSH</TabsTrigger>
					<TabsTrigger value="updates">Updates</TabsTrigger>
					<TabsTrigger value="activity">Activity</TabsTrigger>
				</TabsList>
				<TabsContent value="fail2ban">
					<Fail2banTab serverId={serverId} canEdit={canEdit} />
				</TabsContent>
				<TabsContent value="ports">
					<ExposedPortsTab serverId={serverId} />
				</TabsContent>
				<TabsContent value="ssh">
					<SshTab serverId={serverId} canEdit={canEdit} />
				</TabsContent>
				<TabsContent value="updates">
					<UpdatesTab serverId={serverId} />
				</TabsContent>
				<TabsContent value="activity">
					<ActivityTab serverId={serverId} canEdit={canEdit} />
				</TabsContent>
			</Tabs>
		</div>
	);
};
