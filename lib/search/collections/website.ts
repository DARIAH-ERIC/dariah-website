import { type DocumentOf, defineCollection } from "@acdh-oeaw/typesense-lib";
import * as v from "valibot";

import { websiteDocumentTypes } from "#/lib/search/document-types.ts";

/**
 * All website content, and the resources of the catalogue, which the knowledge base indexes - see its `search` and
 * `search-website` packages. Only the scripts in `#/scripts/search` create it, for local development and e2e tests.
 */
export const websiteCollection = defineCollection({
	name: "dariah-website",
	documentSchema: v.object({
		id: v.string(),
		/** Resources have no knowledge base entity behind them. */
		kind: v.picklist(["entity", "resource"]),
		/** "dariah-knowledge-base" for entities, and a `ResourceSource` for resources. */
		source: v.string(),
		source_id: v.string(),
		/**
		 * The knowledge base document (entity) a document was derived from, only for entities. An entity may own more than
		 * one document, e.g. an institution has one per country it is located in.
		 */
		entity_id: v.nullish(v.string()),
		/**
		 * Despite the name, what this holds depends on the type - see the knowledge base's `search-website` package: the
		 * event date for events (so upcoming events sort ahead of everything else), the publication date for news items,
		 * impact case studies, pages and spotlight articles, and the last update for all other entities. Resource documents
		 * carry the date their ingest source provides - see `./resources.ts`.
		 */
		source_updated_at: v.nullish(v.pipe(v.number(), v.integer())),
		imported_at: v.number(),
		type: v.picklist(websiteDocumentTypes),
		label: v.string(),
		description: v.string(),
		link: v.nullish(v.string()),
	}),
	fields: {
		source: { facet: true },
		entity_id: {},
		source_updated_at: {},
		type: { facet: true },
		label: { sort: true },
		description: {},
	},
});

export type WebsiteDocument = DocumentOf<typeof websiteCollection>;
