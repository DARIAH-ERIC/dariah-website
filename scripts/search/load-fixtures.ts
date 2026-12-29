import { log } from "@acdh-oeaw/lib";

import { resourceDocuments, websiteDocuments } from "#/e2e/fixtures/search.ts";
import { client, resetCollection, resources, website } from "#/scripts/search/collections.ts";

/**
 * Replaces the documents of both collections with the e2e fixtures, see `#/e2e/fixtures/search.ts`. Everything else in
 * them is deleted, so only run this against a typesense instance which exists for testing.
 */
async function main() {
	await resetCollection(resources);
	await client.collection(resources.definition, { name: resources.name }).import(resourceDocuments);
	log.success(`Successfully loaded ${String(resourceDocuments.length)} fixtures into collection "${resources.name}".`);

	await resetCollection(website);
	await client.collection(website.definition, { name: website.name }).import(websiteDocuments);
	log.success(`Successfully loaded ${String(websiteDocuments.length)} fixtures into collection "${website.name}".`);
}

main().catch((error: unknown) => {
	log.error("Failed to load search fixtures.\n", error);
	process.exitCode = 1;
});
