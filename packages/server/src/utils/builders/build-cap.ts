import { db } from "@hoistlane/server/db";
import { server } from "@hoistlane/server/db/schema";
import { getWebServerSettings } from "@hoistlane/server/services/web-server-settings";
import { eq } from "drizzle-orm";
import { SHARED_BUILDER_NAME } from "./shared-builder";

export { SHARED_BUILDER_NAME };
export const DEFAULT_BUILD_MEMORY_CAP_MB = 2048;

export type BuildOptions = {
	/** buildx builder to build with; null/undefined builds with the plain Docker builder. */
	builder?: string | null;
};

export const getBuildMemoryCapMb = async (
	serverId?: string | null,
): Promise<number> => {
	try {
		const settings = serverId
			? await db.query.server.findFirst({
					where: eq(server.serverId, serverId),
					columns: { buildMemoryCapMb: true },
				})
			: await getWebServerSettings();
		return settings?.buildMemoryCapMb ?? DEFAULT_BUILD_MEMORY_CAP_MB;
	} catch (error) {
		console.error("Failed to read the build memory cap", error);
		return DEFAULT_BUILD_MEMORY_CAP_MB;
	}
};

/**
 * Shell snippet that makes sure the shared, memory-capped buildx builder exists
 * with the current cap. It is recreated only when missing or when its cap
 * changed; `--keep-state` keeps the build cache across a recreate.
 */
export const getEnsureSharedBuilderCommand = (capMb: number) => {
	const memoryOpt = `memory=${capMb}m`;
	// `docker buildx inspect` prints the driver options as key="value" pairs.
	const expected = `memory="${capMb}m"`;
	return `
if ! docker buildx inspect ${SHARED_BUILDER_NAME} 2>/dev/null | grep -qF '${expected}' ; then
	echo "Preparing the shared build container (memory cap ${capMb} MB)..." ;
	docker buildx rm --keep-state ${SHARED_BUILDER_NAME} >/dev/null 2>&1 || true
	docker buildx create --name ${SHARED_BUILDER_NAME} --driver docker-container --driver-opt ${memoryOpt} --driver-opt default-load=true >/dev/null 2>&1 || docker buildx inspect ${SHARED_BUILDER_NAME} >/dev/null 2>&1 || {
		echo "❌ Could not create the shared build container. Check that docker buildx is installed, or set the build memory cap to 0 to build without it." ;
		exit 1;
	}
fi
`;
};

export const getSharedBuilderForCap = (capMb: number) =>
	capMb > 0 ? SHARED_BUILDER_NAME : null;
