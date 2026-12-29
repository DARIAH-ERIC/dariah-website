import { log } from "@acdh-oeaw/lib";

import { createCollection, resources, website } from "#/scripts/search/collections.ts";

async function main() {
	await Promise.all(
		[resources, website].map(async (collection) => {
			await createCollection(collection);
			log.success(`Successfully created collection "${collection.name}".`);
		}),
	);
}

main().catch((error: unknown) => {
	log.error("Failed to create collections.\n", error);
	process.exitCode = 1;
});
