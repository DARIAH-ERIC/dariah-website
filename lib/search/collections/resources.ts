import { type DocumentOf, defineCollection } from "@acdh-oeaw/typesense-lib";
import * as v from "valibot";

import { resourceTypes } from "#/lib/search/document-types.ts";

export type ResourceSource =
	| "dariah-campus"
	| "episciences"
	| "hal"
	| "open-aire"
	| "ssh-open-marketplace"
	| "zenodo"
	| "zotero";

/**
 * The resource catalogue, which the knowledge base indexes - see its `search` and `search-resources` packages. Only the
 * scripts in `#/scripts/search` create it, for local development and e2e tests.
 *
 * Typesense drops `null` values of indexed fields, so fields which are `null` for some types of resource are missing
 * from search results, and need `v.nullish()`.
 */
export const resourcesCollection = defineCollection({
	name: "dariah-resources",
	documentSchema: v.object({
		id: v.string(),
		/** A `ResourceSource`, but not checked, so resources from a source added to the knowledge base are not left out. */
		source: v.string(),
		source_id: v.string(),
		/**
		 * Whatever date the ingest source provides - see the knowledge base's `search-resources` package: the publication
		 * date for dariah-campus and episciences, a modification date for all other sources. Missing for some items.
		 */
		source_updated_at: v.nullish(v.pipe(v.number(), v.integer())),
		imported_at: v.number(),
		type: v.picklist(resourceTypes),
		label: v.string(),
		description: v.string(),
		keywords: v.array(v.string()),
		/** For services, "core" or "community". For publications, whatever the ingest source calls it. */
		kind: v.nullish(v.string()),
		/** Link to the resource's details page on the ingest source (e.g. its sshoc or zenodo page). */
		source_url: v.nullish(v.string()),
		links: v.array(v.string()),
		national_consortia: v.nullish(v.array(v.string())),
		working_groups: v.nullish(v.array(v.string())),
		institutions: v.nullish(v.array(v.string())),
		upstream_sources: v.nullish(v.array(v.string())),
		authors: v.nullish(v.array(v.string())),
		year: v.nullish(v.pipe(v.number(), v.integer())),
		pid: v.nullish(v.string()),
	}),
	fields: {
		source: { facet: true },
		source_updated_at: {},
		type: { facet: true },
		label: { sort: true },
		description: {},
		keywords: { facet: true },
		national_consortia: { facet: true },
		working_groups: { facet: true },
		institutions: { facet: true },
		upstream_sources: { facet: true },
		year: { type: "int32", facet: true },
	},
});

export type ResourceDocument = DocumentOf<typeof resourcesCollection>;
