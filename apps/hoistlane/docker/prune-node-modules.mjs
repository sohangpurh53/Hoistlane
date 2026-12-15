// Deletes packages in a `pnpm deploy --legacy` node_modules that the server can
// never load. pnpm auto-installs every peer of better-auth and drizzle-orm (Vite,
// Vitest, TanStack Start, Prisma, MySQL...), but Hoistlane only uses their
// Postgres/React integrations, so those peer edges are not followed.
import fs from "node:fs";
import path from "node:path";

const nodeModules = path.resolve(process.argv[2] ?? "node_modules");
const store = path.join(nodeModules, ".pnpm");

const adapterHosts = /^(better-auth|@better-auth\/.+|drizzle-orm)$/;
const usedPeers = new Set([
	"@better-auth/core",
	"@better-auth/utils",
	"@better-fetch/fetch",
	"better-call",
	"drizzle-orm",
	"postgres",
	"react",
	"react-dom",
	"zod",
]);

const listPackages = (dir) =>
	fs.readdirSync(dir).flatMap((name) => {
		if (name.startsWith(".")) return [];
		const full = path.join(dir, name);
		if (!name.startsWith("@")) return [[name, full]];
		return fs
			.readdirSync(full)
			.map((n) => [`${name}/${n}`, path.join(full, n)]);
	});

const storeEntry = (link) => {
	let real;
	try {
		real = fs.realpathSync(link);
	} catch {
		return null;
	}
	const relative = path.relative(store, real);
	if (relative.startsWith("..")) return null;
	return { id: relative.split(path.sep)[0], real };
};

const reachable = new Set();
const queue = listPackages(nodeModules).map(([, link]) => link);
while (queue.length > 0) {
	const entry = storeEntry(queue.pop());
	if (!entry || reachable.has(entry.id)) continue;
	reachable.add(entry.id);
	const pkg = JSON.parse(
		fs.readFileSync(path.join(entry.real, "package.json"), "utf8"),
	);
	const skipped = adapterHosts.test(pkg.name)
		? new Set(Object.keys(pkg.peerDependencies ?? {}))
		: new Set();
	for (const [name, link] of listPackages(
		path.join(store, entry.id, "node_modules"),
	)) {
		if (name !== pkg.name && (!skipped.has(name) || usedPeers.has(name))) {
			queue.push(link);
		}
	}
}

let removed = 0;
for (const id of fs.readdirSync(store)) {
	if (id === "node_modules" || id === "lock.yaml" || reachable.has(id))
		continue;
	fs.rmSync(path.join(store, id), { recursive: true, force: true });
	removed++;
}
console.log(`Pruned ${removed} unreachable packages, kept ${reachable.size}`);
