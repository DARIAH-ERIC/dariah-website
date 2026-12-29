import { log } from "@acdh-oeaw/lib";
import { createTypesenseAdminClient } from "@acdh-oeaw/typesense-lib";

import { clientOptions, resources, website } from "#/scripts/search/collections.ts";

async function main() {
	const { value: key } = await createTypesenseAdminClient(clientOptions).keys.create({
		description: "Search API key",
		actions: ["documents:export", "documents:get", "documents:search"],
		collections: [resources.name, website.name],
	});

	if (process.argv.includes("--raw")) {
		// eslint-disable-next-line no-console
		console.log(key);
		return;
	}

	log.success(`Successfully generated search API key: ${key}`);
}

main().catch((error: unknown) => {
	log.error("Failed to generate search API key.\n", error);
	process.exitCode = 1;
});
