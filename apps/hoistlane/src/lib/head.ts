interface MatchWithData {
	loaderData?: unknown;
}

/** "<title> | Hoistlane". */
export const pageTitle = (_matches: MatchWithData[], title: string) => ({
	meta: [{ title: `${title} | Hoistlane` }],
});
