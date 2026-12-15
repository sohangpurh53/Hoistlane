import { ShowStorageActions } from "./show-storage-actions";
import { ShowTraefikActions } from "./show-traefik-actions";
import { ToggleDockerCleanup } from "./toggle-docker-cleanup";

/** Traefik and storage maintenance for a remote server. */
export const ServerMaintenanceActions = ({
	serverId,
}: {
	serverId: string;
}) => (
	<div className="grid w-full gap-4 sm:grid-cols-2">
		<ShowTraefikActions serverId={serverId} />
		<ShowStorageActions serverId={serverId} />
		<ToggleDockerCleanup serverId={serverId} />
	</div>
);
