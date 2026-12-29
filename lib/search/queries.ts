import type { CollectionSearch, FacetCount } from "@acdh-oeaw/typesense-lib";

import type { ResourceDocument, ResourceSource, resourcesCollection } from "#/lib/search/collections/resources.ts";
import type { WebsiteDocument, websiteCollection } from "#/lib/search/collections/website.ts";
import type { ResourceType, WebsiteDocumentType } from "#/lib/search/document-types.ts";

/**
 * The searches behind the website's search pages. Kept free of server-only dependencies, so the same requests can be
 * sent wherever a search runs - see `#/lib/data/search.ts`.
 */

const perPage = 20;

/**
 * Tolerates query tokens that no document matches, e.g. "winners" for a title that says "winning". Typesense drops
 * tokens by position, not the one that does not match, and by default stops as soon as any document matches - which can
 * be a poor match when the unmatched token is not the last one. Dropping tokens until a page is filled also finds the
 * documents that match all but one token. Partial matches rank below full matches.
 */
const dropTokensThreshold = perPage;

/**
 * Best match first, and the most recent `source_updated_at` among equally good matches - which, without a query, is
 * every document, so browsing lists the newest first. What "newest" means depends on the type, e.g. events sort by
 * their event date, furthest in the future first - see the field in `./collections/website.ts`. Documents without a
 * date go last, which is typesense's default for numbers.
 */
const sortBy = [
	{ field: "_text_match", order: "desc" },
	{ field: "source_updated_at", order: "desc" },
] as const;

/** An empty query matches every document. */
function getQuery(query: string): string {
	return query.length > 0 ? query : "*";
}

export interface SearchResult<TDocument> {
	documents: Array<TDocument>;
	total: number;
	totalPages: number;
}

function createSearchResult<TDocument>(result: {
	found: number;
	hits: Array<{ document: TDocument }>;
}): SearchResult<TDocument> {
	return {
		documents: result.hits.map((hit) => hit.document),
		total: result.found,
		totalPages: Math.ceil(result.found / perPage),
	};
}

export interface WebsiteSearchOptions {
	/** An empty query matches every document, e.g. to browse all documents of one type. */
	query: string;
	type?: WebsiteDocumentType;
	page: number;
}

export type WebsiteSearchResult = SearchResult<WebsiteDocument>;

export async function searchWebsite(
	collection: CollectionSearch<typeof websiteCollection>,
	options: WebsiteSearchOptions,
): Promise<WebsiteSearchResult> {
	const { query, type, page } = options;

	const result = await collection.search({
		q: getQuery(query),
		/**
		 * Only the human-readable fields; `source` and `type` are indexed for filtering, not for matching. Without weights,
		 * typesense weights fields by their order here, so a match in the label ranks first.
		 */
		queryBy: ["label", "description"],
		filterBy: (f) => (type != null ? f.eq("type", type) : null),
		sortBy,
		page,
		perPage,
		dropTokensThreshold,
	});

	return createSearchResult(result);
}

export interface ResourcesSearchOptions {
	/** An empty query matches every resource, so the catalogue can be browsed by facets alone. */
	query: string;
	types: ReadonlyArray<ResourceType>;
	nationalConsortia: ReadonlyArray<string>;
	workingGroups: ReadonlyArray<string>;
	page: number;
}

export interface ResourcesSearchResult extends SearchResult<ResourceDocument> {
	/** Selected values are always included, also those without matches, so they can be unselected. */
	facets: {
		type: Array<FacetCount<ResourceType>>;
		national_consortia: Array<FacetCount>;
		working_groups: Array<FacetCount>;
	};
}

/**
 * Includes counts for the resource type, national consortium and working group facets. Each facet is disjunctive, so
 * its counts ignore its own selection.
 */
export async function searchResources(
	collection: CollectionSearch<typeof resourcesCollection>,
	options: ResourcesSearchOptions,
): Promise<ResourcesSearchResult> {
	const { query, types, nationalConsortia, workingGroups, page } = options;

	const result = await collection.facetedSearch({
		q: getQuery(query),
		/** In the order of their weight, as above. */
		queryBy: ["label", "description", "keywords"],
		facets: {
			type: { mode: "or", selected: types },
			national_consortia: { mode: "or", selected: nationalConsortia },
			working_groups: { mode: "or", selected: workingGroups },
		},
		/** Enough to list every consortium and working group, which the facets are rendered as checkboxes for. */
		maxFacetValues: 250,
		sortBy,
		page,
		perPage,
		dropTokensThreshold,
	});

	return { ...createSearchResult(result), facets: result.facets };
}

export async function searchLatestResources(
	collection: CollectionSearch<typeof resourcesCollection>,
	options: { source: ResourceSource; limit: number },
): Promise<Array<ResourceDocument>> {
	const { source, limit } = options;

	const result = await collection.search({
		q: "*",
		queryBy: [],
		filterBy: (f) => f.eq("source", source),
		sortBy: [{ field: "source_updated_at", order: "desc" }],
		perPage: limit,
	});

	return result.hits.map((hit) => hit.document);
}
