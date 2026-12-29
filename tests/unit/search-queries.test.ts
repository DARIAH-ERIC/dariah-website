import { describe, expect, test } from "bun:test";

import { createTypesenseSearchClient } from "@acdh-oeaw/typesense-lib";

import { resourcesCollection } from "#/lib/search/collections/resources.ts";
import { websiteCollection } from "#/lib/search/collections/website.ts";
import { searchResources, searchWebsite } from "#/lib/search/queries.ts";

const emptyResult = { found: 0, out_of: 0, page: 1, hits: [], facet_counts: [] };

/** Answers every search with no results, and records the params typesense receives. */
function createFakeClient() {
	const searches: Array<Record<string, unknown>> = [];

	const client = createTypesenseSearchClient({
		apiKey: "key",
		url: "http://localhost:8108",
		fetch(input, init) {
			const url = new URL(input instanceof Request ? input.url : input);

			if (url.pathname === "/multi_search") {
				const body = JSON.parse(init?.body as string) as { searches: Array<Record<string, unknown>> };
				searches.push(...body.searches);
				return Promise.resolve(Response.json({ results: body.searches.map(() => emptyResult) }));
			}

			searches.push(Object.fromEntries(url.searchParams));
			return Promise.resolve(Response.json(emptyResult));
		},
	});

	return { client, searches };
}

describe("website search", () => {
	test.each([undefined, "news-item"] as const)(
		"drops query tokens until a page is filled, with type %p",
		async (type) => {
			const { client, searches } = createFakeClient();
			await searchWebsite(client.collection(websiteCollection), { query: "small grants 2026", type, page: 1 });

			expect(searches).toHaveLength(1);
			expect(searches[0]?.drop_tokens_threshold).toBe(searches[0]?.per_page);
		},
	);
});

describe("resources search", () => {
	const options = { query: "small grants 2026", nationalConsortia: [], workingGroups: [], page: 1 };

	test("uses the same drop tokens threshold for facet counts as for the hits", async () => {
		const { client, searches } = createFakeClient();
		await searchResources(client.collection(resourcesCollection), { ...options, types: ["publication"] });

		const [main, ...facetSearches] = searches;
		expect(main?.drop_tokens_threshold).toBe(20);
		expect(facetSearches.length).toBeGreaterThan(0);
		for (const search of facetSearches) {
			expect(search.drop_tokens_threshold).toBe(main?.drop_tokens_threshold);
		}
	});

	test("keeps selected facet values without matches, so they can be unselected", async () => {
		const { client } = createFakeClient();
		const result = await searchResources(client.collection(resourcesCollection), {
			...options,
			types: ["workflow"],
			nationalConsortia: ["unknown"],
		});

		expect(result.facets.type).toEqual([{ value: "workflow", count: 0 }]);
		expect(result.facets.national_consortia).toEqual([{ value: "unknown", count: 0 }]);
	});
});
