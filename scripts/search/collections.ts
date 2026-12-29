import { createTypesenseIndexClient } from "@acdh-oeaw/typesense-lib";

import { resourcesCollection } from "#/lib/search/collections/resources.ts";
import { websiteCollection } from "#/lib/search/collections/website.ts";
import { createSearchUrl } from "#/lib/search/url.ts";
import { env } from "#/scripts/search/env.ts";

export const clientOptions = {
	apiKey: env.TYPESENSE_ADMIN_API_KEY,
	url: createSearchUrl({
		host: env.NEXT_PUBLIC_TYPESENSE_HOST,
		port: env.NEXT_PUBLIC_TYPESENSE_PORT,
		protocol: env.NEXT_PUBLIC_TYPESENSE_PROTOCOL,
	}),
};

export const client = createTypesenseIndexClient(clientOptions);

export const resources = {
	definition: resourcesCollection,
	name: env.NEXT_PUBLIC_TYPESENSE_COLLECTION_NAME_RESOURCES,
};

export const website = {
	definition: websiteCollection,
	name: env.NEXT_PUBLIC_TYPESENSE_COLLECTION_NAME_WEBSITE,
};

type SearchCollection = typeof resources | typeof website;

/** Keeps a collection which exists already. */
export async function createCollection({ definition, name }: SearchCollection): Promise<void> {
	if ((await client.collections.retrieve(name)) == null) {
		await client.collections.create(definition, { name });
	}
}

/**
 * Deletes a collection with all its documents, and creates it again. Not with `indexDocuments()`, which replaces an
 * alias: the knowledge base writes to collections with these names.
 */
export async function resetCollection({ definition, name }: SearchCollection): Promise<void> {
	if ((await client.collections.retrieve(name)) != null) {
		await client.collections.delete(name);
	}

	await client.collections.create(definition, { name });
}
