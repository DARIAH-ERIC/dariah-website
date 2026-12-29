import { log } from "@acdh-oeaw/lib";

import { resetCollection, resources, website } from "#/scripts/search/collections.ts";

async function main() {
	await Promise.all(
		[resources, website].map(async (collection) => {
			await resetCollection(collection);
			log.success(`Successfully reset collection "${collection.name}".`);
		}),
	);
}

main().catch((error: unknown) => {
	log.error("Failed to reset collections.\n", error);
	process.exitCode = 1;
});
