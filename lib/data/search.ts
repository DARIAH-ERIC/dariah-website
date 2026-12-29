import "server-only";

import { log } from "@acdh-oeaw/lib";
import { type TypesenseSearchClient, createTypesenseSearchClient } from "@acdh-oeaw/typesense-lib";
import { cacheLife } from "next/cache";
import { connection } from "next/server";

import { env } from "#/configs/env.config.ts";
import { type ResourceDocument, type ResourceSource, resourcesCollection } from "#/lib/search/collections/resources.ts";
import { websiteCollection } from "#/lib/search/collections/website.ts";
import * as queries from "#/lib/search/queries.ts";
import { createSearchUrl } from "#/lib/search/url.ts";

/**
 * A search client. Only the search-only key is used here, never the admin key. Throws when the key is missing, which is
 * optional at build time: it can only be generated once the collections exist.
 */
function createAppSearchClient(): TypesenseSearchClient {
	const apiKey = env.NEXT_PUBLIC_TYPESENSE_SEARCH_API_KEY;

	if (apiKey == null) {
		throw new Error("Missing search api key. Set `NEXT_PUBLIC_TYPESENSE_SEARCH_API_KEY`.");
	}

	return createTypesenseSearchClient({
		apiKey,
		url: createSearchUrl({
			host: env.NEXT_PUBLIC_TYPESENSE_HOST,
			port: env.NEXT_PUBLIC_TYPESENSE_PORT,
			protocol: env.NEXT_PUBLIC_TYPESENSE_PROTOCOL,
		}),
		/** Without it, a request which hangs uses up the whole timeout of 10 seconds, and is not retried. */
		attemptTimeout: 4000,
		/**
		 * The knowledge base writes the collections, and is deployed separately, so a document this app does not understand
		 * is left out, rather than failing the whole search.
		 */
		onInvalidDocument: ({ collection, id, error }) => {
			log.warn(`[search] left out invalid document "${id ?? "unknown"}" in "${collection}"`, error.issues);
		},
	});
}

let client: TypesenseSearchClient | undefined;

/** Created lazily, because the key may be missing at build time. */
function getSearchClient(): TypesenseSearchClient {
	client ??= createAppSearchClient();

	return client;
}

function getResourcesCollection() {
	return getSearchClient().collection(resourcesCollection, {
		name: env.NEXT_PUBLIC_TYPESENSE_COLLECTION_NAME_RESOURCES,
	});
}

function getWebsiteCollection() {
	return getSearchClient().collection(websiteCollection, {
		name: env.NEXT_PUBLIC_TYPESENSE_COLLECTION_NAME_WEBSITE,
	});
}

/**
 * Searches all website content. Not wrapped in `"use cache"`, because queries are unbounded user input, so this opts
 * out of prerendering explicitly. A failed search throws.
 */
export async function searchWebsite(options: queries.WebsiteSearchOptions): Promise<queries.WebsiteSearchResult> {
	await connection();

	return queries.searchWebsite(getWebsiteCollection(), options);
}

/**
 * Searches the resource catalogue, with counts for the resource type, national consortium and working group facets. Not
 * cached for the same reason as `searchWebsite`.
 */
export async function searchResources(options: queries.ResourcesSearchOptions): Promise<queries.ResourcesSearchResult> {
	await connection();

	return queries.searchResources(getResourcesCollection(), options);
}

/**
 * The most recently updated resources from a single ingest source. Unlike the searches above, the inputs are bounded,
 * so this is cached and can be part of a prerendered page. There is no revalidation tag for the resources collection,
 * which is re-synced by the knowledge base on its own schedule, so the entry simply expires.
 */
export async function getLatestResources(source: ResourceSource, limit = 6): Promise<Array<ResourceDocument>> {
	"use cache";
	cacheLife("hours");

	return queries.searchLatestResources(getResourcesCollection(), { source, limit });
}
